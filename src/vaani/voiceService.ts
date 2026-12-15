import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import * as Speech from 'expo-speech';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionModule,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { registerVoiceInputPreStartHook, stopActiveVoiceSession } from '../hooks/useVoiceInput';
import { VAANI_CONTEXTUAL_STRINGS } from './speechNormalizer';
import { formatTextForSpeech } from './ttsFormatter';
import { toSpeechLocale, VaaniLang } from './types';

type NativeSpeechRecognitionModule = typeof ExpoSpeechRecognitionModule;
type NativeEventSubscription = { remove?: () => void };

export const VAANI_RATE_NORMAL = 0.96;
export const VAANI_RATE_SLOW = 0.82;
export const VAANI_FEMALE_PITCH = 1.03;
export const NATIVE_AUDIO_FOCUS_GAP_MS = 220;
export const POST_TTS_ECHO_GUARD_MS = 300;
const STT_STALL_WATCHDOG_MS = 15_000;

/**
 * Explicit 7-language STT locale resolver.
 * Maps `kn-en` (Kanglish) to `kn-IN` for speech input so Kannada + English numerals transcribe cleanly.
 */
export function resolveSttLocale(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
    case 'kn-en':
      return 'kn-IN';
    case 'te-IN':
      return 'te-IN';
    case 'ta-IN':
      return 'ta-IN';
    case 'ml-IN':
      return 'ml-IN';
    case 'hi-IN':
      return 'hi-IN';
    case 'en-IN':
    default:
      return 'en-IN';
  }
}

/**
 * Explicit 7-language TTS locale resolver.
 * Never substitutes English or Kannada when a specific regional language (e.g. `ta-IN`) is requested.
 */
export function resolveTtsLocale(lang: VaaniLang, chunkText?: string): string {
  if (lang === 'kn-en') {
    return chunkText && /[\u0C80-\u0CFF]/.test(chunkText) ? 'kn-IN' : 'en-IN';
  }
  switch (lang) {
    case 'kn-IN':
      return 'kn-IN';
    case 'te-IN':
      return 'te-IN';
    case 'ta-IN':
      return 'ta-IN';
    case 'ml-IN':
      return 'ml-IN';
    case 'hi-IN':
      return 'hi-IN';
    case 'en-IN':
    default:
      return toSpeechLocale(lang);
  }
}

// --- Centralized Global Voice Coordinator (Single Owner / Mutex) ---
let activeVoiceOwnerId: string | null = null;
let ttsSpeakingActive = false;
let lastSttStoppedAt = 0;
let lastTtsEndedAt = 0;
const ownerYieldCallbacks = new Map<string, () => void>();

export function registerVoiceOwnerYield(ownerId: string, onYield: () => void): () => void {
  ownerYieldCallbacks.set(ownerId, onYield);
  return () => {
    if (ownerYieldCallbacks.get(ownerId) === onYield) {
      ownerYieldCallbacks.delete(ownerId);
    }
  };
}

export function getActiveVoiceOwner(): string | null {
  return activeVoiceOwnerId;
}

export function isSpeaking(): boolean {
  return ttsSpeakingActive;
}

export function isListeningActive(): boolean {
  return Boolean(activeWebRecognition || activeNativeSubscriptions.length > 0);
}

function claimVoiceOwner(nextOwnerId?: string): string {
  const owner = nextOwnerId || 'global';
  if (activeVoiceOwnerId && activeVoiceOwnerId !== owner) {
    const prevOwner = activeVoiceOwnerId;
    activeVoiceOwnerId = owner;
    cleanupActiveRecognition(true);
    stopActiveVoiceSession();
    stopSpeakingInternal();
    const yieldCb = ownerYieldCallbacks.get(prevOwner);
    try {
      yieldCb?.();
    } catch {
      // ignore owner UI cleanup error
    }
  } else {
    activeVoiceOwnerId = owner;
  }
  return owner;
}

/**
 * Stops active STT and TTS globally (or only if `ownerId` matches the current active owner).
 * Safe to call on modal close, tab blur, or component unmount without disrupting another active owner.
 */
export function stopAllVoiceActivity(ownerId?: string): void {
  if (ownerId && activeVoiceOwnerId && activeVoiceOwnerId !== ownerId) {
    return;
  }
  const prevOwner = activeVoiceOwnerId;
  activeVoiceOwnerId = null;
  cleanupActiveRecognition(true);
  stopActiveVoiceSession();
  stopSpeakingInternal();
  if (prevOwner && !ownerId) {
    const yieldCb = ownerYieldCallbacks.get(prevOwner);
    try {
      yieldCb?.();
    } catch {
      // ignore
    }
  }
}

// --- Web Speech Recognition minimal types ---
interface WebSpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface WebSpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: WebSpeechRecognitionAlternative | undefined;
}

interface WebSpeechRecognitionResultList {
  readonly length: number;
  readonly [index: number]: WebSpeechRecognitionResult | undefined;
}

interface WebSpeechRecognitionEvent {
  readonly resultIndex: number;
  readonly results: WebSpeechRecognitionResultList;
}

interface WebSpeechRecognitionErrorEvent {
  readonly error: string;
  readonly message?: string;
}

interface WebSpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: WebSpeechRecognitionEvent) => void) | null;
  onerror: ((event: WebSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type WebSpeechRecognitionConstructor = new () => WebSpeechRecognitionInstance;

function getWebSpeechRecognitionConstructor(): WebSpeechRecognitionConstructor | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: WebSpeechRecognitionConstructor;
    webkitSpeechRecognition?: WebSpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

let cachedNativeModule: NativeSpeechRecognitionModule | null | undefined;

function getNativeSpeechModule(): NativeSpeechRecognitionModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  if (cachedNativeModule !== undefined) {
    return cachedNativeModule;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule?: NativeSpeechRecognitionModule;
    };
    if (pkg && pkg.ExpoSpeechRecognitionModule) {
      cachedNativeModule = pkg.ExpoSpeechRecognitionModule;
      return cachedNativeModule;
    }
  } catch {
    // Unavailable in Expo Go or unsupported platforms
  }
  cachedNativeModule = null;
  return null;
}

function attachNativeSpeechListeners(
  nativeModule: NativeSpeechRecognitionModule,
  handlers: {
    onResult: (event: ExpoSpeechRecognitionResultEvent) => void;
    onError: (event: ExpoSpeechRecognitionErrorEvent) => void;
    onEnd: () => void;
  }
): NativeEventSubscription[] {
  const subs: NativeEventSubscription[] = [];
  if (typeof nativeModule.addListener !== 'function') {
    return subs;
  }
  const emitter = nativeModule as unknown as {
    addListener: (name: string, listener: (event: unknown) => void) => NativeEventSubscription;
  };
  const register = (name: 'result' | 'error' | 'end', fn: (event: unknown) => void) => {
    try {
      const sub = emitter.addListener(name, (event) => {
        try {
          fn(event);
        } catch (err) {
          console.warn(`[vaani/voiceService] Error in native "${name}" listener:`, err);
        }
      });
      if (sub) subs.push(sub);
    } catch (err) {
      console.warn(`[vaani/voiceService] Failed to subscribe to "${name}":`, err);
    }
  };
  register('result', (event) => handlers.onResult(event as ExpoSpeechRecognitionResultEvent));
  register('error', (event) => handlers.onError(event as ExpoSpeechRecognitionErrorEvent));
  register('end', () => handlers.onEnd());
  return subs;
}

function detachNativeSpeechListeners(subs: NativeEventSubscription[]): void {
  for (const sub of subs) {
    try {
      sub.remove?.();
    } catch {
      // ignore cleanup errors
    }
  }
}

const VOICE_ERRORS: Record<
  VaaniLang,
  {
    browserUnsupported: string;
    expoGoUnsupported: string;
    deviceUnavailable: string;
    permissionDenied: string;
    noSpeech: string;
    network: string;
    generic: string;
  }
> = {
  'en-IN': {
    browserUnsupported: 'Voice input works best in Chrome or Edge. You can type your question below.',
    expoGoUnsupported: 'Native voice requires the Android/iOS app build. You can type your question below.',
    deviceUnavailable: 'Speech recognition is not available for this language on your device.',
    permissionDenied: 'Please allow microphone permission to speak with BS Vaani.',
    noSpeech: 'Could not hear speech clearly. Tap the mic and speak again.',
    network: 'Network error during voice recognition. Please check your connection.',
    generic: 'Could not hear clearly. Please tap the mic and try again.',
  },
  'kn-IN': {
    browserUnsupported: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ Chrome ಅಥವಾ Edge ನಲ್ಲಿ ಉತ್ತಮವಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಕೆಳಗೆ ಟೈಪ್ ಕೂಡ ಮಾಡಬಹುದು.',
    expoGoUnsupported: 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಗೆ Android/iOS ಆ್ಯಪ್ ಬಿಲ್ಡ್ ಅಗತ್ಯವಿದೆ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ ಕೇಳಬಹುದು.',
    deviceUnavailable: 'ಈ ಸಾಧನದಲ್ಲಿ ಈ ಭಾಷೆಗೆ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ.',
    permissionDenied: 'BS Vaani ಜೊತೆ ಮಾತನಾಡಲು ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನೀಡಿ.',
    noSpeech: 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಮಾತನಾಡಿ.',
    network: 'ಧ್ವನಿ ಗುರುತಿಸುವಾಗ ನೆಟ್‌ವರ್ಕ್ ದೋಷ ಉಂಟಾಯಿತು. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ.',
    generic: 'ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  'kn-en': {
    browserUnsupported: 'Voice input Chrome athava Edge nalli channagi kelasa maadutte. Kelage type kooda maadabahudu.',
    expoGoUnsupported: 'Native voice ge Android/iOS app build beku. Kelage type maadi kelabahudu.',
    deviceUnavailable: 'Ee phone nalli ee bhashege voice recognition illa.',
    permissionDenied: 'BS Vaani jothe maatanadakke microphone permission kodi.',
    noSpeech: 'Dhvani spastavagi kelisalilla. Mic otti matte maatanadi.',
    network: 'Voice recognition network error aayitu. Internet check maadi.',
    generic: 'Spastavagi kelisalilla. Mic otti matte try maadi.',
  },
  'te-IN': {
    browserUnsupported: 'వాయిస్ ఇన్‌పుట్ Chrome లేదా Edge లో బాగా పనిచేస్తుంది. మీరు కింద టైప్ కూడా చేయవచ్చు.',
    expoGoUnsupported: 'వాయిస్ గుర్తింపుకు Android/iOS యాప్ బిల్డ్ అవసరం. కింద టైప్ చేయండి.',
    deviceUnavailable: 'ఈ భాషకు మీ ఫోన్‌లో వాయిస్ గుర్తింపు అందుబాటులో లేదు.',
    permissionDenied: 'BS Vaani తో మాట్లాడటానికి మైక్రోఫోన్ అనుమతి ఇవ్వండి.',
    noSpeech: 'మాట స్పష్టంగా వినిపించలేదు. మైక్ నొక్కి మళ్లీ మాట్లాడండి.',
    network: 'వాయిస్ గుర్తింపులో నెట్‌వర్క్ లోపం వచ్చింది. ఇంటర్నెట్ తనిఖీ చేయండి.',
    generic: 'స్పష్టంగా వినిపించలేదు. దయచేసి మైక్ నొక్కి మళ్లీ ప్రయత్నించండి.',
  },
  'ta-IN': {
    browserUnsupported: 'குரல் உள்ளீடு Chrome அல்லது Edge உலாவியில் சிறப்பாக செயல்படும். கீழே தட்டச்சும் செய்யலாம்.',
    expoGoUnsupported: 'குரல் அங்கீகாரத்திற்கு Android/iOS ஆப் பில்ட் தேவை. கீழே தட்டச்சு செய்யலாம்.',
    deviceUnavailable: 'இந்த மொழிக்கு உங்கள் சாதனத்தில் குரல் அங்கீகாரம் இல்லை.',
    permissionDenied: 'BS Vaani உடன் பேச மைக்ரோபோன் அனுமதி வழங்கவும்.',
    noSpeech: 'குரல் தெளிவாகக் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் பேசுங்கள்.',
    network: 'குரல் அங்கீகாரத்தின்போது இணையப் பிழை ஏற்பட்டது. இணைப்பைச் சரிபார்க்கவும்.',
    generic: 'தெளிவாகக் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் முயற்சிக்கவும்.',
  },
  'ml-IN': {
    browserUnsupported: 'വോയ്സ് ഇൻപുട്ട് Chrome അല്ലെങ്കിൽ Edge-ൽ മികച്ച രീതിയിൽ പ്രവർത്തിക്കും. താഴെ ടൈപ്പ് ചെയ്യാം.',
    expoGoUnsupported: 'വോയ്സ് തിരിച്ചറിയലിന് Android/iOS ആപ്പ് ബിൽഡ് ആവശ്യമാണ്. താഴെ ടൈപ്പ് ചെയ്യുക.',
    deviceUnavailable: 'ഈ ഭാഷയ്ക്ക് നിങ്ങളുടെ ഫോണിൽ വോയ്സ് തിരിച്ചറിയൽ ലഭ്യമല്ല.',
    permissionDenied: 'BS Vaani യോട് സംസാരിക്കാൻ മൈക്രോഫോൺ അനുമതി നൽകുക.',
    noSpeech: 'ശബ്ദം വ്യക്തമായി കേട്ടില്ല. മൈക്ക് അമർത്തി വീണ്ടും സംസാരിക്കുക.',
    network: 'വോയ്സ് തിരിച്ചറിയലിൽ നെറ്റ്‌വർക്ക് പിശക്. ഇന്റർനെറ്റ് പരിശോധിക്കുക.',
    generic: 'വ്യക്തമായി കേട്ടില്ല. മൈക്ക് അമർത്തി വീണ്ടും ശ്രമിക്കുക.',
  },
  'hi-IN': {
    browserUnsupported: 'वॉइस इनपुट Chrome या Edge में सबसे अच्छा चलता है। आप नीचे टाइप भी कर सकते हैं।',
    expoGoUnsupported: 'वॉइस पहचान के लिए Android/iOS ऐप बिल्ड आवश्यक है। आप नीचे टाइप कर सकते हैं।',
    deviceUnavailable: 'आपके फोन में इस भाषा के लिए वॉइस पहचान उपलब्ध नहीं है।',
    permissionDenied: 'BS Vaani से बात करने के लिए माइक्रोफोन की अनुमति दें।',
    noSpeech: 'आवाज़ स्पष्ट नहीं सुनी गई। माइक दबाकर फिर से बोलें।',
    network: 'वॉइस पहचान के दौरान नेटवर्क समस्या आई। कृपया कनेक्शन जांचें।',
    generic: 'स्पष्ट सुनाई नहीं दिया। कृपया माइक दबाकर फिर से प्रयास करें।',
  },
};

function mapErrorCode(code: string | undefined, lang: VaaniLang): string | null {
  const msgs = VOICE_ERRORS[lang] || VOICE_ERRORS['en-IN'];
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return msgs.permissionDenied;
    case 'audio-capture':
      return msgs.permissionDenied;
    case 'no-speech':
    case 'speech-timeout':
      return msgs.noSpeech;
    case 'network':
      return msgs.network;
    case 'language-not-supported':
      return msgs.deviceUnavailable;
    default:
      return msgs.generic;
  }
}

// --- Female-Only Voice Selection & Bilingual Chunking Engine ---

const FEMALE_VOICE_PRIORITIES = [
  'sapna',
  'shruti',
  'pallavi',
  'sobhana',
  'swara',
  'neerja',
  'heera',
  'veena',
  'lekha',
  'kanya',
  'aditi',
  'kalpana',
  'google हिन्दी',
  'google ಕನ್ನಡ',
  'google తెలుగు',
  'google தமிழ்',
  'google മലയാളം',
  'google english',
  'female',
  'kn-in-x-knf',
  'te-in-x-tef',
  'ta-in-x-tac',
  'ml-in-x-mlf',
  'hi-in-x-hia',
  'en-in-x-ena',
  'sfg',
];

const MALE_VOICE_EXCLUSIONS = [
  'ravi',
  'prabhat',
  'madhur',
  'gagan',
  'mohan',
  'valluvar',
  'midhun',
  'hemant',
  'david',
  'mark',
  '-m-',
];

interface NormalizedVoiceCandidate<T> {
  raw: T;
  name: string;
  id: string;
  lang: string;
}

function isExcludedMaleVoice(name: string, id: string): boolean {
  const combined = `${name} ${id}`.toLowerCase();
  // Strip "female" before testing for standalone "male" so female voices are never excluded
  const withoutFemale = combined.replace(/female/g, '');
  if (/\bmale\b/.test(withoutFemale)) {
    return true;
  }
  return MALE_VOICE_EXCLUSIONS.some((token) => combined.includes(token));
}

function scoreFemaleVoice(
  candidate: { name: string; id: string; lang: string },
  targetLocale: string
): number {
  if (isExcludedMaleVoice(candidate.name, candidate.id)) {
    return -1000;
  }

  const targetLower = targetLocale.toLowerCase().replace('_', '-');
  const targetPrefix = targetLower.split('-')[0];
  const voiceLang = candidate.lang.toLowerCase().replace('_', '-');
  const voicePrefix = voiceLang.split('-')[0];

  if (voiceLang !== targetLower && voicePrefix !== targetPrefix) {
    return -500;
  }

  const meta = `${candidate.name} ${candidate.id}`.toLowerCase();
  let score = 0;

  // Locale precision
  if (voiceLang === targetLower) score += 45;
  else if (voicePrefix === targetPrefix) score += 20;

  // Indian accent preference
  if (voiceLang.endsWith('-in') || meta.includes('india')) {
    score += 18;
  }

  // Neural / Natural / Online high-fluency preference
  if (meta.includes('neural') || meta.includes('natural')) score += 35;
  if (meta.includes('online') || meta.includes('enhanced')) score += 16;
  if (meta.includes('google') || meta.includes('microsoft')) score += 8;

  // Explicit Indian female voice ranking
  for (let i = 0; i < FEMALE_VOICE_PRIORITIES.length; i += 1) {
    if (meta.includes(FEMALE_VOICE_PRIORITIES[i])) {
      score += 80 - Math.min(i, 20);
      break;
    }
  }

  return score;
}

function selectBestFemaleVoice<T>(
  candidates: NormalizedVoiceCandidate<T>[],
  targetLocale: string
): T | null {
  let best: T | null = null;
  let bestScore = -1;

  for (const c of candidates) {
    const score = scoreFemaleVoice(c, targetLocale);
    if (score > bestScore) {
      bestScore = score;
      best = c.raw;
    }
  }
  return best;
}

// --- Web SpeechSynthesis direct loader (waits for onvoiceschanged up to 1200ms) ---
interface WebSpeechSynthesisVoiceLike {
  name: string;
  voiceURI: string;
  lang: string;
}

interface WebSpeechSynthesisUtteranceLike {
  text: string;
  lang: string;
  pitch: number;
  rate: number;
  volume: number;
  voice: WebSpeechSynthesisVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

interface WebSpeechSynthesisLike {
  getVoices: () => WebSpeechSynthesisVoiceLike[];
  speak: (utterance: WebSpeechSynthesisUtteranceLike) => void;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
  speaking?: boolean;
  pending?: boolean;
  paused?: boolean;
  onvoiceschanged: (() => void) | null;
}

interface WebAudioElementLike {
  src: string;
  preload?: string;
  muted?: boolean;
  playsInline?: boolean;
  currentTime: number;
  referrerPolicy?: string;
  playbackRate: number;
  volume: number;
  onplaying: (() => void) | null;
  ontimeupdate?: (() => void) | null;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  onstalled: (() => void) | null;
  onabort: (() => void) | null;
  play: () => Promise<void>;
  pause: () => void;
  load?: () => void;
}

export type AudioPlaybackEngine =
  | 'web_neural'
  | 'web_audio_stream'
  | 'native_speech'
  | 'blocked';

export interface AudioPlaybackStatus {
  engine: AudioPlaybackEngine;
  voiceName?: string;
  blockedByAutoplay?: boolean;
  locale?: string;
  timestamp: number;
}

export interface AudioSelfTestResult {
  ok: boolean;
  phrase: string;
  status: AudioPlaybackStatus;
  diagnosticMessage: string;
}

let lastAudioPlaybackStatus: AudioPlaybackStatus | null = null;
const audioStatusListeners = new Set<(status: AudioPlaybackStatus) => void>();

function emitAudioPlaybackStatus(status: Omit<AudioPlaybackStatus, 'timestamp'>): AudioPlaybackStatus {
  const full: AudioPlaybackStatus = { ...status, timestamp: Date.now() };
  lastAudioPlaybackStatus = full;
  audioStatusListeners.forEach((cb) => {
    try {
      cb(full);
    } catch {
      // ignore subscriber error
    }
  });
  return full;
}

export function subscribeAudioPlaybackStatus(
  listener: (status: AudioPlaybackStatus) => void
): () => void {
  audioStatusListeners.add(listener);
  return () => {
    audioStatusListeners.delete(listener);
  };
}

export function getLastAudioPlaybackStatus(): AudioPlaybackStatus | null {
  return lastAudioPlaybackStatus;
}

function getWebSpeechSynthesis(): {
  synth: WebSpeechSynthesisLike;
  UtteranceCtor: new (text: string) => WebSpeechSynthesisUtteranceLike;
} | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    speechSynthesis?: WebSpeechSynthesisLike;
    SpeechSynthesisUtterance?: new (text: string) => WebSpeechSynthesisUtteranceLike;
  };
  if (!win.speechSynthesis || !win.SpeechSynthesisUtterance) {
    return null;
  }
  return { synth: win.speechSynthesis, UtteranceCtor: win.SpeechSynthesisUtterance };
}

// --- Persistent Web Audio Activation, Gesture Unlock & GC Pinning ---
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
const activeUtteranceHolders: WebSpeechSynthesisUtteranceLike[] = [];
let sharedWebAudioEl: WebAudioElementLike | null = null;
let sharedWebAudioPrimed = false;
let webAudioStreamBusy = false;
let globalGestureUnlockAttached = false;
let sharedWebAudioCtx: {
  state?: string;
  resume?: () => Promise<void>;
  createBuffer?: (channels: number, length: number, sampleRate: number) => unknown;
  createBufferSource?: () => {
    buffer: unknown;
    connect: (dest: unknown) => void;
    start: (when?: number) => void;
  };
  destination?: unknown;
} | null = null;
let activeChromeKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
let activeWebSpeakDelayTimer: ReturnType<typeof setTimeout> | null = null;
let activeWebStartCheckTimer: ReturnType<typeof setTimeout> | null = null;

function pinWebUtterance(utterance: WebSpeechSynthesisUtteranceLike): void {
  activeUtteranceHolders.push(utterance);
}

function unpinWebUtterance(utterance: WebSpeechSynthesisUtteranceLike): void {
  const idx = activeUtteranceHolders.indexOf(utterance);
  if (idx >= 0) {
    activeUtteranceHolders.splice(idx, 1);
  }
}

function getOrCreateSharedWebAudioEl(): WebAudioElementLike | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  if (sharedWebAudioEl) return sharedWebAudioEl;
  const AudioCtor = (window as unknown as { Audio?: new (src?: string) => WebAudioElementLike })
    .Audio;
  if (!AudioCtor) return null;
  try {
    const el = new AudioCtor();
    el.preload = 'auto';
    el.volume = 1.0;
    el.muted = false;
    el.playsInline = true;
    el.referrerPolicy = 'no-referrer';
    sharedWebAudioEl = el;
    return el;
  } catch {
    return null;
  }
}

function clearWebTtsTimers(): void {
  if (activeChromeKeepAliveTimer) {
    clearInterval(activeChromeKeepAliveTimer);
    activeChromeKeepAliveTimer = null;
  }
  if (activeWebSpeakDelayTimer) {
    clearTimeout(activeWebSpeakDelayTimer);
    activeWebSpeakDelayTimer = null;
  }
  if (activeWebStartCheckTimer) {
    clearTimeout(activeWebStartCheckTimer);
    activeWebStartCheckTimer = null;
  }
}

function stopActiveWebAudioElement(): void {
  webAudioStreamBusy = false;
  if (sharedWebAudioEl) {
    const el = sharedWebAudioEl;
    el.onplaying = null;
    el.ontimeupdate = null;
    el.onended = null;
    el.onerror = null;
    el.onstalled = null;
    el.onabort = null;
    try {
      el.pause();
    } catch {
      // ignore
    }
  }
}

/**
 * Synchronously unlocks Chrome/Edge/Safari Web Audio & SpeechSynthesis inside a user gesture.
 * Call at the very start of EVERY tap handler (Mic, Send, Quick-Ask, Listen, Test Audio, Home Vaani)
 * BEFORE any `await`, so async replies always produce audible sound.
 */
export function unlockWebAudio(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;

  // 1. Create / resume persistent AudioContext with a silent 1-sample pulse
  try {
    const win = window as unknown as {
      AudioContext?: new () => typeof sharedWebAudioCtx;
      webkitAudioContext?: new () => typeof sharedWebAudioCtx;
    };
    const AudioCtxCtor = win.AudioContext || win.webkitAudioContext;
    if (AudioCtxCtor) {
      if (!sharedWebAudioCtx) {
        sharedWebAudioCtx = new AudioCtxCtor();
      }
      if (sharedWebAudioCtx?.state === 'suspended' && typeof sharedWebAudioCtx.resume === 'function') {
        void sharedWebAudioCtx.resume().catch(() => {});
      }
      if (
        sharedWebAudioCtx &&
        typeof sharedWebAudioCtx.createBuffer === 'function' &&
        typeof sharedWebAudioCtx.createBufferSource === 'function' &&
        sharedWebAudioCtx.destination
      ) {
        const buf = sharedWebAudioCtx.createBuffer(1, 1, 22050);
        const src = sharedWebAudioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(sharedWebAudioCtx.destination);
        src.start(0);
      }
    }
  } catch {
    // Non-fatal
  }

  // 2. Prime the persistent shared HTMLAudioElement once (guarded so active speech is NEVER interrupted)
  try {
    const el = getOrCreateSharedWebAudioEl();
    if (el && !sharedWebAudioPrimed && !ttsSpeakingActive && !webAudioStreamBusy) {
      sharedWebAudioPrimed = true;
      el.muted = false;
      el.volume = 1.0;
      el.playsInline = true;
      el.referrerPolicy = 'no-referrer';
      el.src = SILENT_WAV_DATA_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            if (!webAudioStreamBusy && !ttsSpeakingActive) {
              try {
                el.pause();
                el.currentTime = 0;
              } catch {
                // ignore
              }
            }
          })
          .catch(() => {
            // Allow retry on next user gesture if autoplay blocked this attempt
            sharedWebAudioPrimed = false;
          });
      }
    }
  } catch {
    sharedWebAudioPrimed = false;
  }

  // 3. Warm up speechSynthesis voices and resume if paused (without cancelling or speaking dummy text)
  try {
    const api = getWebSpeechSynthesis();
    if (api) {
      const voices = api.synth.getVoices();
      if (voices && voices.length > 0) {
        cachedWebVoices = voices;
      }
      if (api.synth.paused) {
        api.synth.resume();
      }
    }
  } catch {
    // Non-fatal
  }
}

function attachGlobalWebGestureUnlock(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || globalGestureUnlockAttached) {
    return;
  }
  globalGestureUnlockAttached = true;
  const onGesture = () => {
    unlockWebAudio();
    if (sharedWebAudioPrimed && sharedWebAudioCtx?.state === 'running') {
      try {
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('touchstart', onGesture, true);
        window.removeEventListener('keydown', onGesture, true);
      } catch {
        // ignore
      }
    }
  };
  try {
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  } catch {
    // ignore on non-standard environments
  }
}

attachGlobalWebGestureUnlock();

function splitForNetworkTts(text: string, maxLen: number = 160): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const words = clean.split(/\s+/);
  const parts: string[] = [];
  let current = '';
  for (const w of words) {
    if (current && current.length + w.length + 1 > maxLen) {
      parts.push(current.trim());
      current = w;
    } else {
      current = current ? `${current} ${w}` : w;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

interface WebAudioPlayOutcome {
  ok: boolean;
  blockedByAutoplay?: boolean;
}

function playSingleWebAudioUrl(
  url: string,
  rate: number,
  playbackId: number
): Promise<WebAudioPlayOutcome> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return Promise.resolve({ ok: false });
  }
  const el = getOrCreateSharedWebAudioEl();
  if (!el) return Promise.resolve({ ok: false });

  return new Promise((resolve) => {
    if (speechGenId !== playbackId) {
      resolve({ ok: false });
      return;
    }
    stopActiveWebAudioElement();
    webAudioStreamBusy = true;
    let settled = false;
    let hasProgressed = false;
    let progressTimeout: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean, blockedByAutoplay?: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);
      if (progressTimeout) {
        clearTimeout(progressTimeout);
        progressTimeout = null;
      }
      stopActiveWebAudioElement();
      resolve({ ok, blockedByAutoplay });
    };

    const guardTimer = setTimeout(() => finish(false), 18000);
    // Strict 2800ms progress watchdog: verifies currentTime > 0 (not just onplaying)
    progressTimeout = setTimeout(() => {
      progressTimeout = null;
      if (!settled && (!hasProgressed && (el.currentTime || 0) <= 0)) {
        finish(false);
      }
    }, 2800);

    const markProgressedIfAdvancing = () => {
      if (speechGenId !== playbackId) {
        finish(false);
        return;
      }
      if ((el.currentTime || 0) > 0) {
        hasProgressed = true;
        if (progressTimeout) {
          clearTimeout(progressTimeout);
          progressTimeout = null;
        }
      }
    };

    try {
      el.referrerPolicy = 'no-referrer';
      el.muted = false;
      el.volume = 1.0;
      el.playsInline = true;
      el.playbackRate = Math.max(0.75, Math.min(1.25, rate || VAANI_RATE_NORMAL));
      el.onplaying = () => {
        if (speechGenId !== playbackId) {
          finish(false);
          return;
        }
        markProgressedIfAdvancing();
      };
      el.ontimeupdate = () => {
        markProgressedIfAdvancing();
      };
      el.onended = () => {
        if (speechGenId !== playbackId) {
          finish(false);
          return;
        }
        finish(true);
      };
      el.onerror = () => finish(false);
      el.onstalled = () => {
        if (!hasProgressed && (el.currentTime || 0) <= 0) {
          finish(false);
        }
      };
      el.onabort = () => finish(false);
      el.src = url;
      el.load?.();
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err: unknown) => {
          const errName = err instanceof Error ? err.name : '';
          finish(false, errName === 'NotAllowedError');
        });
      }
    } catch {
      finish(false);
    }
  });
}

async function playRegionalWebAudioFallback(
  chunkText: string,
  targetLocale: string,
  rate: number,
  playbackId: number
): Promise<WebAudioPlayOutcome> {
  const lang2 = targetLocale.toLowerCase().split(/[-_]/)[0] || 'en';
  const subParts = splitForNetworkTts(chunkText, 160);
  if (subParts.length === 0) return { ok: true };

  for (const part of subParts) {
    if (speechGenId !== playbackId) return { ok: false };
    const url =
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob` +
      `&tl=${encodeURIComponent(lang2)}&q=${encodeURIComponent(part)}`;
    const outcome = await playSingleWebAudioUrl(url, rate, playbackId);
    if (!outcome.ok) return outcome;
  }
  return { ok: true };
}

export function getTestAudioPhrase(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಧ್ವನಿ ಸಿದ್ಧವಾಗಿದೆ! ನಮಸ್ಕಾರ.';
    case 'kn-en':
      return 'Audio ready! Namaskara.';
    case 'te-IN':
      return 'ఆడియో సిద్ధంగా ఉంది! నమస్కారం.';
    case 'ta-IN':
      return 'ஒலி தயாராக உள்ளது! வணக்கம்.';
    case 'ml-IN':
      return 'ശബ്ദം തയ്യാറാണ്! നമസ്കാരം.';
    case 'hi-IN':
      return 'आवाज़ तैयार है! नमस्ते।';
    default:
      return 'Audio ready! Namaste.';
  }
}

let cachedWebVoices: WebSpeechSynthesisVoiceLike[] = [];
let webVoicesListenerAttached = false;

function ensureWebVoicesListener(): void {
  if (webVoicesListenerAttached || Platform.OS !== 'web') return;
  const api = getWebSpeechSynthesis();
  if (!api) return;
  webVoicesListenerAttached = true;
  const refresh = () => {
    try {
      const list = api.synth.getVoices() || [];
      if (list.length > 0) {
        cachedWebVoices = list;
      }
    } catch {
      // ignore
    }
  };
  refresh();
  const emitter = api.synth as unknown as {
    addEventListener?: (type: string, cb: () => void) => void;
  };
  if (typeof emitter.addEventListener === 'function') {
    try {
      emitter.addEventListener('voiceschanged', refresh);
    } catch {
      // ignore
    }
  }
}

ensureWebVoicesListener();

export async function waitForWebVoices(
  timeoutMs: number = 1200
): Promise<WebSpeechSynthesisVoiceLike[]> {
  const api = getWebSpeechSynthesis();
  if (!api) return [];
  ensureWebVoicesListener();

  const immediate = api.synth.getVoices();
  if (immediate && immediate.length > 0) {
    cachedWebVoices = immediate;
    return immediate;
  }
  if (cachedWebVoices.length > 0) {
    return cachedWebVoices;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      const list = api.synth.getVoices() || [];
      if (list.length > 0) {
        cachedWebVoices = list;
      }
      resolve(list);
    };

    const timer = setTimeout(finish, timeoutMs);
    const prevHandler = api.synth.onvoiceschanged;
    api.synth.onvoiceschanged = () => {
      clearTimeout(timer);
      api.synth.onvoiceschanged = prevHandler;
      try {
        prevHandler?.();
      } catch {
        // ignore
      }
      finish();
    };
  });
}

async function loadWebVoices(): Promise<WebSpeechSynthesisVoiceLike[]> {
  return waitForWebVoices(1200);
}

// --- Native Android/iOS voice loader with cold-start warmup retry ---
let cachedNativeVoices: Speech.Voice[] = [];

async function loadNativeVoices(): Promise<Speech.Voice[]> {
  if (Platform.OS === 'web') return [];
  if (cachedNativeVoices.length > 0) return cachedNativeVoices;
  try {
    let list = await Speech.getAvailableVoicesAsync();
    if (!list || list.length === 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      list = await Speech.getAvailableVoicesAsync();
    }
    if (list && list.length > 0) {
      cachedNativeVoices = list;
    }
    return list || [];
  } catch {
    return [];
  }
}

export function cleanTextForSpeech(raw: string, lang: VaaniLang = 'en-IN'): string {
  return formatTextForSpeech(raw, lang);
}

/**
 * Splits long replies into natural sentence chunks (splitting on `. `, `? `, `! `,
 * `। `, and newlines) and expands units/measurements per chunk in the active language
 * so browsers and Android TTS read naturally without truncation.
 */
export function splitIntoSpeechChunks(rawText: string, lang: VaaniLang = 'en-IN'): string[] {
  const lines = rawText
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of lines) {
    const rawSentences = line
      .split(/(?<=[.?!।])\s+/)
      .map((s) => {
        const formatted = formatTextForSpeech(s, lang).trim();
        if (formatted) return formatted;
        // Safety net: never drop a valid utterance if formatter stripped all chars
        return s.replace(/[•▪►▸★☆✓✔→←↔|]+/g, ' ').replace(/\s+/g, ' ').trim();
      })
      .filter(Boolean);

    // Keep Web chunks <= 150 chars to defeat Chrome's 14-second speechSynthesis cutoff bug
    const maxChunkLen = Platform.OS === 'web' ? 150 : 220;
    for (const sentence of rawSentences) {
      if (sentence.length <= maxChunkLen) {
        chunks.push(sentence);
      } else {
        const subParts = sentence.split(/[,;:]\s+/);
        let buf = '';
        for (const part of subParts) {
          if (part.length > maxChunkLen) {
            if (buf.trim()) {
              chunks.push(buf.trim());
              buf = '';
            }
            const wordChunks = splitForNetworkTts(part, maxChunkLen);
            chunks.push(...wordChunks);
          } else if (buf && buf.length + part.length + 2 > maxChunkLen) {
            chunks.push(buf.trim());
            buf = part;
          } else {
            buf = buf ? `${buf}, ${part}` : part;
          }
        }
        if (buf.trim()) chunks.push(buf.trim());
      }
    }
  }
  return chunks;
}

function resolveChunkLocale(chunk: string, lang: VaaniLang): string {
  return resolveTtsLocale(lang, chunk);
}

// --- Monotonic Speech Generation Token (`speechGenId`) & Watchdog ---
let speechGenId = 0;
let activeTtsWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

function clearTtsWatchdog(): void {
  if (activeTtsWatchdogTimer) {
    clearTimeout(activeTtsWatchdogTimer);
    activeTtsWatchdogTimer = null;
  }
}

function estimateChunkWatchdogMs(chunkText: string, rate: number): number {
  const safeRate = Math.max(0.5, Math.min(2.0, rate || VAANI_RATE_NORMAL));
  // Generous reading time (~90ms per character at 1.0x) + 4000ms Chrome/Edge safety buffer
  const estMs = Math.round((chunkText.length / safeRate) * 90) + 4000;
  return Math.max(5500, Math.min(35000, estMs));
}

function stopSpeakingInternal(): void {
  const wasSpeaking = ttsSpeakingActive;
  ttsSpeakingActive = false;
  if (wasSpeaking) {
    lastTtsEndedAt = Date.now();
  }
  speechGenId += 1;
  clearTtsWatchdog();
  clearWebTtsTimers();
  stopActiveWebAudioElement();
  activeUtteranceHolders.length = 0;
  if (Platform.OS === 'web') {
    const api = getWebSpeechSynthesis();
    try {
      api?.synth.cancel();
    } catch {
      // ignore
    }
  }
  try {
    void Speech.stop();
  } catch {
    // ignore if idle
  }
}

export function stopSpeaking(ownerId?: string): void {
  if (ownerId && activeVoiceOwnerId && activeVoiceOwnerId !== ownerId) {
    return;
  }
  stopSpeakingInternal();
}

export function triggerMicHaptic(): void {
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(40);
  } catch {
    // ignore on devices without vibration support
  }
}

export function speakText(
  text: string,
  lang: VaaniLang,
  onDone?: () => void,
  rate: number = VAANI_RATE_NORMAL,
  ownerId?: string
): void {
  unlockWebAudio();
  claimVoiceOwner(ownerId);
  // Echo Guard: ALWAYS stop active STT before starting TTS so Vaani never transcribes herself
  const hadActiveRec = Boolean(activeWebRecognition || activeNativeSubscriptions.length > 0);
  cleanupActiveRecognition(true);
  stopActiveVoiceSession();
  stopSpeakingInternal();
  const playbackId = ++speechGenId;
  const formattedInput = formatTextForSpeech(text, lang);
  const chunks = splitIntoSpeechChunks(formattedInput || text, lang).filter((c) => c.trim().length > 0);

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (speechGenId === playbackId) {
      ttsSpeakingActive = false;
      lastTtsEndedAt = Date.now();
    }
    clearTtsWatchdog();
    clearWebTtsTimers();
    stopActiveWebAudioElement();
    onDone?.();
  };

  if (chunks.length === 0) {
    finishOnce();
    return;
  }

  ttsSpeakingActive = true;

  void (async () => {
    if (Platform.OS === 'web') {
      const api = getWebSpeechSynthesis();
      const webVoices = api ? await loadWebVoices() : [];
      if (speechGenId !== playbackId) return;

      const normalizedCandidates: NormalizedVoiceCandidate<WebSpeechSynthesisVoiceLike>[] =
        webVoices.map((v) => ({
          raw: v,
          name: v.name || '',
          id: v.voiceURI || '',
          lang: v.lang || '',
        }));

      const fallbackEnglishVoice =
        selectBestFemaleVoice(normalizedCandidates, 'en-IN') ??
        selectBestFemaleVoice(normalizedCandidates, 'en-US') ??
        webVoices[0] ??
        null;

      const speakLocalUtterance = (
        chunkText: string,
        voiceToUse: WebSpeechSynthesisVoiceLike | null,
        localeToUse: string,
        onFinished: () => void,
        onStalled?: () => void
      ) => {
        const cleanChunk = chunkText.trim();
        if (!api || !cleanChunk || speechGenId !== playbackId) {
          onFinished();
          return;
        }
        clearWebTtsTimers();
        clearTtsWatchdog();

        // Clear any stuck speaking/pending queue state before scheduling the next utterance
        let didCancel = false;
        try {
          if (api.synth.speaking || api.synth.pending) {
            api.synth.cancel();
            didCancel = true;
          }
        } catch {
          // ignore
        }

        let done = false;
        let started = false;
        const completeOnce = () => {
          if (done || speechGenId !== playbackId) return;
          done = true;
          clearWebTtsTimers();
          clearTtsWatchdog();
          onFinished();
        };

        const scheduleSpeak = () => {
          if (done || speechGenId !== playbackId) return;

          try {
            const utterance = new api.UtteranceCtor(cleanChunk);
            utterance.lang = voiceToUse?.lang || localeToUse;
            utterance.pitch = VAANI_FEMALE_PITCH;
            utterance.rate = rate;
            utterance.volume = 1;
            if (voiceToUse) {
              utterance.voice = voiceToUse;
            }

            // Pin utterance in module array so Chrome GC never kills it mid-sentence
            pinWebUtterance(utterance);

            utterance.onstart = () => {
              if (speechGenId !== playbackId) return;
              started = true;
              emitAudioPlaybackStatus({
                engine: 'web_neural',
                voiceName: voiceToUse?.name || localeToUse,
                locale: utterance.lang,
              });
              if (activeWebStartCheckTimer) {
                clearTimeout(activeWebStartCheckTimer);
                activeWebStartCheckTimer = null;
              }
            };
            utterance.onend = () => {
              unpinWebUtterance(utterance);
              if (speechGenId !== playbackId) return;
              completeOnce();
            };
            utterance.onerror = () => {
              unpinWebUtterance(utterance);
              if (speechGenId !== playbackId) return;
              if (!started && onStalled) {
                done = true;
                clearWebTtsTimers();
                clearTtsWatchdog();
                onStalled();
                return;
              }
              if (!started) {
                emitAudioPlaybackStatus({
                  engine: 'blocked',
                  blockedByAutoplay: true,
                  locale: utterance.lang,
                });
              }
              completeOnce();
            };

            // Real Audibility Watchdog (2200ms): if onstart never fires, cancel cleanly & advance to fallback
            activeWebStartCheckTimer = setTimeout(() => {
              activeWebStartCheckTimer = null;
              if (!started && !done && speechGenId === playbackId) {
                done = true;
                unpinWebUtterance(utterance);
                clearWebTtsTimers();
                clearTtsWatchdog();
                try {
                  api.synth.cancel();
                } catch {
                  // ignore
                }
                if (onStalled) {
                  onStalled();
                } else {
                  emitAudioPlaybackStatus({
                    engine: 'blocked',
                    blockedByAutoplay: true,
                    locale: utterance.lang,
                  });
                  onFinished();
                }
              }
            }, 2200);

            // Gentle resume-only heartbeat (NEVER call synth.pause() which kills Edge Neural voices)
            activeChromeKeepAliveTimer = setInterval(() => {
              if (speechGenId !== playbackId) {
                clearWebTtsTimers();
                return;
              }
              try {
                if (api.synth.paused) {
                  api.synth.resume();
                }
              } catch {
                // ignore
              }
            }, 3500);

            // Safety watchdog if browser drops utterance.onend
            activeTtsWatchdogTimer = setTimeout(() => {
              if (speechGenId !== playbackId) return;
              unpinWebUtterance(utterance);
              try {
                api.synth.cancel();
              } catch {
                // ignore
              }
              completeOnce();
            }, estimateChunkWatchdogMs(cleanChunk, rate));

            if (api.synth.paused) {
              api.synth.resume();
            }
            api.synth.speak(utterance);
            if (api.synth.paused) {
              api.synth.resume();
            }
          } catch {
            completeOnce();
          }
        };

        // Never call cancel() and speak() in the same synchronous tick: wait 65ms after cancel()
        activeWebSpeakDelayTimer = setTimeout(() => {
          activeWebSpeakDelayTimer = null;
          scheduleSpeak();
        }, didCancel ? 65 : 20);
      };

      const speakChunkAt = (index: number) => {
        if (speechGenId !== playbackId) return;
        clearTtsWatchdog();
        clearWebTtsTimers();
        if (index >= chunks.length) {
          finishOnce();
          return;
        }
        const chunkText = chunks[index].trim();
        if (!chunkText) {
          speakChunkAt(index + 1);
          return;
        }
        const targetLocale = resolveChunkLocale(chunkText, lang);
        const langPrefix = targetLocale.toLowerCase().split('-')[0];
        const isRegional = ['kn', 'te', 'ta', 'ml', 'hi'].includes(langPrefix);
        const bestVoice = selectBestFemaleVoice(normalizedCandidates, targetLocale);

        const advance = () => speakChunkAt(index + 1);

        const runHtml5ThenLocalFallback = () => {
          void playRegionalWebAudioFallback(chunkText, targetLocale, rate, playbackId).then(
            (outcome) => {
              if (speechGenId !== playbackId) return;
              if (outcome.ok) {
                emitAudioPlaybackStatus({
                  engine: 'web_audio_stream',
                  voiceName: `Regional Stream (${targetLocale})`,
                  locale: targetLocale,
                });
                advance();
              } else if (api) {
                // Graceful fallback to Web Speech API if stream is blocked/offline
                const offlineFallbackVoice = bestVoice ?? fallbackEnglishVoice;
                speakLocalUtterance(
                  chunkText,
                  offlineFallbackVoice,
                  bestVoice ? targetLocale : offlineFallbackVoice?.lang || targetLocale,
                  advance
                );
              } else {
                emitAudioPlaybackStatus({
                  engine: 'blocked',
                  blockedByAutoplay: Boolean(outcome.blockedByAutoplay),
                  locale: targetLocale,
                });
                advance();
              }
            }
          );
        };

        // Smart Engine Routing on Web:
        // 1) If browser has a genuine installed voice matching target language -> Web Speech API FIRST
        // 2) If missing installed voice for regional script -> persistent unlocked sharedWebAudioEl FIRST
        if (!api || (isRegional && !bestVoice)) {
          runHtml5ThenLocalFallback();
          return;
        }

        speakLocalUtterance(
          chunkText,
          bestVoice ?? (isRegional ? null : fallbackEnglishVoice),
          targetLocale,
          advance,
          runHtml5ThenLocalFallback
        );
      };

      speakChunkAt(0);
      return;
    }

    // Native Android / iOS via expo-speech with best female voice identifier.
    // Enforce the full 220ms Android AudioFocus release gap after stopping STT so the first chunk never clips/mutes.
    const elapsedSinceStt = Date.now() - lastSttStoppedAt;
    const neededGapMs = hadActiveRec
      ? NATIVE_AUDIO_FOCUS_GAP_MS
      : Math.max(0, NATIVE_AUDIO_FOCUS_GAP_MS - elapsedSinceStt);
    if (neededGapMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, neededGapMs));
      if (speechGenId !== playbackId) return;
    }

    const nativeVoices = await loadNativeVoices();
    if (speechGenId !== playbackId) return;

    const normalizedCandidates: NormalizedVoiceCandidate<Speech.Voice>[] = nativeVoices.map(
      (v) => ({
        raw: v,
        name: v.name || '',
        id: v.identifier || '',
        lang: v.language || '',
      })
    );

    const speakNativeChunkAt = (index: number) => {
      if (speechGenId !== playbackId) return;
      clearTtsWatchdog();
      if (index >= chunks.length) {
        finishOnce();
        return;
      }
      const chunkText = chunks[index].trim();
      if (!chunkText) {
        speakNativeChunkAt(index + 1);
        return;
      }
      const targetLocale = resolveChunkLocale(chunkText, lang);
      const bestVoice = selectBestFemaleVoice(normalizedCandidates, targetLocale);

      let advanced = false;
      const advanceOnce = () => {
        if (advanced || speechGenId !== playbackId) return;
        advanced = true;
        clearTtsWatchdog();
        speakNativeChunkAt(index + 1);
      };

      try {
        activeTtsWatchdogTimer = setTimeout(() => {
          if (speechGenId !== playbackId) return;
          advanceOnce();
        }, estimateChunkWatchdogMs(chunkText, rate));

        Speech.speak(chunkText, {
          language: bestVoice?.language || targetLocale,
          ...(bestVoice?.identifier ? { voice: bestVoice.identifier } : {}),
          pitch: VAANI_FEMALE_PITCH,
          rate,
          onStart: () => {
            if (speechGenId !== playbackId) return;
            emitAudioPlaybackStatus({
              engine: 'native_speech',
              voiceName: bestVoice?.name || targetLocale,
              locale: bestVoice?.language || targetLocale,
            });
          },
          onDone: () => {
            if (speechGenId !== playbackId) return;
            advanceOnce();
          },
          onStopped: () => {
            clearTtsWatchdog();
            if (speechGenId === playbackId) {
              finishOnce();
            }
          },
          onError: () => {
            if (speechGenId !== playbackId) return;
            advanceOnce();
          },
        });
      } catch {
        finishOnce();
      }
    };

    speakNativeChunkAt(0);
  })();
}

function formatAudioSelfTestDiagnostic(
  lang: VaaniLang,
  status: AudioPlaybackStatus
): string {
  const voiceLabel = status.voiceName || status.locale || lang;
  if (status.engine === 'blocked') {
    const blockedText: Record<VaaniLang, string> = {
      'en-IN': 'Browser blocked audio — tap here to enable sound.',
      'kn-IN': 'ಬ್ರೌಸರ್ ಧ್ವನಿಯನ್ನು ತಡೆದಿದೆ — ಧ್ವನಿ ಸಕ್ರಿಯಗೊಳಿಸಲು ಇಲ್ಲಿ ಒತ್ತಿ.',
      'kn-en': 'Browser audio block maadide — sound enable maadakke illi otti.',
      'te-IN': 'బ్రౌజర్ ఆడియోను ఆపింది — శబ్దాన్ని ఆన్ చేయడానికి ఇక్కడ నొక్కండి.',
      'ta-IN': 'உலாவி ஒலியைத் தடுத்துள்ளது — ஒலியை இயக்க இங்கே தட்டவும்.',
      'ml-IN': 'ബ്രൗസർ ശബ്ദം തടഞ്ഞു — ശബ്ദം ഓണാക്കാൻ ഇവിടെ ടാപ്പ് ചെയ്യുക.',
      'hi-IN': 'ब्राउज़र ने आवाज़ रोकी है — ध्वनि चालू करने के लिए यहाँ टैप करें।',
    };
    return blockedText[lang] || blockedText['en-IN'];
  }
  const activeText: Record<VaaniLang, string> = {
    'en-IN': `Audio Active: ${voiceLabel}`,
    'kn-IN': `ಧ್ವನಿ ಸಕ್ರಿಯವಾಗಿದೆ: ${voiceLabel}`,
    'kn-en': `Audio Active: ${voiceLabel}`,
    'te-IN': `ఆడియో సక్రియంగా ఉంది: ${voiceLabel}`,
    'ta-IN': `ஒலி செயலில் உள்ளது: ${voiceLabel}`,
    'ml-IN': `ശബ്ദം സജീവമാണ്: ${voiceLabel}`,
    'hi-IN': `आवाज़ सक्रिय है: ${voiceLabel}`,
  };
  return activeText[lang] || activeText['en-IN'];
}

/**
 * Synchronously unlocks audio, speaks a short localized test sentence in the active language,
 * and returns exact diagnostic status (engine + voice name, or actionable blocked message).
 */
export function runAudioSelfTest(
  lang: VaaniLang,
  rate: number = VAANI_RATE_NORMAL,
  ownerId: string = 'vaani_assistant'
): Promise<AudioSelfTestResult> {
  unlockWebAudio();
  const phrase = formatTextForSpeech(getTestAudioPhrase(lang), lang);
  return new Promise((resolve) => {
    let observedStatus: AudioPlaybackStatus | null = null;
    const unsub = subscribeAudioPlaybackStatus((status) => {
      observedStatus = status;
    });
    const finish = () => {
      unsub();
      const finalStatus: AudioPlaybackStatus = observedStatus ?? {
        engine: Platform.OS === 'web' ? 'blocked' : 'native_speech',
        blockedByAutoplay: Platform.OS === 'web',
        locale: resolveTtsLocale(lang, phrase),
        timestamp: Date.now(),
      };
      resolve({
        ok: finalStatus.engine !== 'blocked',
        phrase,
        status: finalStatus,
        diagnosticMessage: formatAudioSelfTestDiagnostic(lang, finalStatus),
      });
    };
    speakText(phrase, lang, finish, rate, ownerId);
  });
}

// Register external pre-start stopper so any field VoiceTextInput mic cleanly stops BS Vaani STT/TTS
registerVoiceInputPreStartHook(() => {
  stopAllVoiceActivity();
});

// --- Active recognition session state (shared by imperative API and hook) ---
let activeWebRecognition: WebSpeechRecognitionInstance | null = null;
let activeNativeSubscriptions: NativeEventSubscription[] = [];
let activeSessionToken = 0;
let activeSttWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

function clearSttWatchdog(): void {
  if (activeSttWatchdogTimer) {
    clearTimeout(activeSttWatchdogTimer);
    activeSttWatchdogTimer = null;
  }
}

function cleanupActiveRecognition(abortActive: boolean): void {
  const hadActive = Boolean(activeWebRecognition || activeNativeSubscriptions.length > 0);
  activeSessionToken += 1;
  clearSttWatchdog();

  if (activeWebRecognition) {
    const rec = activeWebRecognition;
    activeWebRecognition = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    if (abortActive) {
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }

  if (activeNativeSubscriptions.length > 0) {
    detachNativeSpeechListeners(activeNativeSubscriptions);
    activeNativeSubscriptions = [];
  }

  if (abortActive && Platform.OS !== 'web') {
    const nativeModule = getNativeSpeechModule();
    try {
      nativeModule?.abort?.();
    } catch {
      // ignore
    }
  }

  if (hadActive) {
    lastSttStoppedAt = Date.now();
  }
}

export interface StartVoiceListeningOptions {
  ownerId?: string;
  /** When true (hands-free / auto-relay loops), enforces the 300ms post-TTS echo-guard cooldown. */
  respectEchoGuard?: boolean;
}

export async function startVoiceListening(
  lang: VaaniLang,
  onResult: (transcript: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (msg: string, errorCode?: string) => void,
  options?: StartVoiceListeningOptions
): Promise<void> {
  unlockWebAudio();
  claimVoiceOwner(options?.ownerId);
  if (isSpeaking()) {
    stopSpeakingInternal();
  } else {
    stopSpeakingInternal();
  }
  stopActiveVoiceSession();
  cleanupActiveRecognition(true);

  const sessionToken = ++activeSessionToken;
  const msgs = VOICE_ERRORS[lang] || VOICE_ERRORS['en-IN'];
  const sttLocale = resolveSttLocale(lang);

  // Enforce 300ms post-TTS echo-guard cooldown for hands-free loops so the mic never records speaker tail
  if (options?.respectEchoGuard && lastTtsEndedAt > 0) {
    const elapsedSinceTts = Date.now() - lastTtsEndedAt;
    if (elapsedSinceTts < POST_TTS_ECHO_GUARD_MS) {
      await new Promise((resolve) =>
        setTimeout(resolve, POST_TTS_ECHO_GUARD_MS - elapsedSinceTts)
      );
      if (activeSessionToken !== sessionToken) return;
    }
  }

  // Deduplicate rapid duplicate `isFinal` callbacks fired by Chrome/Android
  let lastFinalNormalized = '';
  const emitResultSafely = (rawTranscript: string, isFinal: boolean) => {
    const trimmed = rawTranscript.trim();
    if (!trimmed) return;
    if (isFinal) {
      const normKey = trimmed.toLowerCase();
      if (normKey === lastFinalNormalized) {
        return;
      }
      lastFinalNormalized = normKey;
    }
    onResult(trimmed, isFinal);
  };

  let ended = false;
  const finishEndOnce = () => {
    if (ended) return;
    ended = true;
    clearSttWatchdog();
    onEnd();
  };

  const armStallWatchdog = () => {
    clearSttWatchdog();
    activeSttWatchdogTimer = setTimeout(() => {
      activeSttWatchdogTimer = null;
      if (activeSessionToken !== sessionToken) return;
      cleanupActiveRecognition(true);
      finishEndOnce();
    }, STT_STALL_WATCHDOG_MS);
  };

  if (Platform.OS === 'web') {
    const SpeechRec = getWebSpeechRecognitionConstructor();
    if (!SpeechRec) {
      onError(msgs.browserUnsupported, 'unsupported');
      finishEndOnce();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = sttLocale;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event: WebSpeechRecognitionEvent) => {
        if (activeSessionToken !== sessionToken) return;
        armStallWatchdog();
        let combined = '';
        let anyFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          const seg = item?.[0]?.transcript ?? '';
          if (seg) {
            combined += seg;
          }
          if (item?.isFinal) {
            anyFinal = true;
          }
        }
        if (combined.trim()) {
          emitResultSafely(combined, anyFinal);
        }
      };

      rec.onerror = (event: WebSpeechRecognitionErrorEvent) => {
        if (activeSessionToken !== sessionToken) return;
        cleanupActiveRecognition(false);
        const code = event?.error;
        const mapped = mapErrorCode(code, lang);
        if (mapped) {
          onError(mapped, code);
        }
        finishEndOnce();
      };

      rec.onend = () => {
        if (activeSessionToken !== sessionToken) return;
        cleanupActiveRecognition(false);
        finishEndOnce();
      };

      activeWebRecognition = rec;
      armStallWatchdog();
      rec.start();
    } catch (err) {
      cleanupActiveRecognition(true);
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'InvalidStateError') {
        onError('', 'invalid-state');
      } else {
        onError(msgs.permissionDenied, 'not-allowed');
      }
      finishEndOnce();
    }
    return;
  }

  // Native Android / iOS via expo-speech-recognition
  const nativeModule = getNativeSpeechModule();
  if (!nativeModule) {
    onError(msgs.expoGoUnsupported, 'unsupported');
    finishEndOnce();
    return;
  }

  try {
    if (typeof nativeModule.isRecognitionAvailable === 'function') {
      if (!nativeModule.isRecognitionAvailable()) {
        onError(msgs.deviceUnavailable, 'unavailable');
        finishEndOnce();
        return;
      }
    }
  } catch {
    onError(msgs.expoGoUnsupported, 'unsupported');
    finishEndOnce();
    return;
  }

  let granted = false;
  try {
    const perm = await nativeModule.requestPermissionsAsync();
    granted = Boolean(perm?.granted);
  } catch {
    onError(msgs.permissionDenied, 'not-allowed');
    finishEndOnce();
    return;
  }

  if (activeSessionToken !== sessionToken) {
    return;
  }

  if (!granted) {
    onError(msgs.permissionDenied, 'not-allowed');
    finishEndOnce();
    return;
  }

  activeNativeSubscriptions = attachNativeSpeechListeners(nativeModule, {
    onResult: (event) => {
      if (activeSessionToken !== sessionToken) return;
      armStallWatchdog();
      const transcript = event?.results?.[0]?.transcript ?? '';
      if (transcript.trim()) {
        emitResultSafely(transcript, Boolean(event.isFinal));
      }
    },
    onError: (event) => {
      if (activeSessionToken !== sessionToken) return;
      cleanupActiveRecognition(false);
      const code = event?.error;
      const mapped = mapErrorCode(code, lang);
      if (mapped) {
        onError(mapped, code);
      }
      finishEndOnce();
    },
    onEnd: () => {
      if (activeSessionToken !== sessionToken) return;
      cleanupActiveRecognition(false);
      finishEndOnce();
    },
  });

  try {
    armStallWatchdog();
    nativeModule.start({
      lang: sttLocale,
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: VAANI_CONTEXTUAL_STRINGS,
    });
  } catch {
    cleanupActiveRecognition(false);
    onError(msgs.generic, 'start-failed');
    finishEndOnce();
  }
}

export function stopVoiceListening(ownerId?: string): void {
  if (ownerId && activeVoiceOwnerId && activeVoiceOwnerId !== ownerId) {
    return;
  }
  clearSttWatchdog();
  if (Platform.OS === 'web') {
    if (activeWebRecognition) {
      try {
        activeWebRecognition.stop();
      } catch {
        cleanupActiveRecognition(true);
      }
    }
    return;
  }

  const nativeModule = getNativeSpeechModule();
  if (nativeModule) {
    try {
      nativeModule.stop();
      return;
    } catch {
      // fall through to force cleanup
    }
  }
  cleanupActiveRecognition(true);
}

/** 3-minute continuous silence battery safety cap for hands-free Live Talk */
export const VAANI_SILENCE_SAFETY_CAP_MS = 180_000;
const AUTO_RESTART_DEBOUNCE_MS = POST_TTS_ECHO_GUARD_MS;

export interface UseVaaniVoiceOptions {
  /** Unique screen/modal owner ID for the global voice mutex (e.g. 'vaani_assistant', 'trade_bridge', 'home_vaani') */
  ownerId?: string;
  lang: VaaniLang;
  speechRate?: number;
  /** True while Live Talk is ON or a confirmation/follow-up slot awaits reply */
  liveTalkActive?: boolean;
  onFinalTranscript: (transcript: string) => void;
  onListenComplete?: (hadSpeech: boolean) => void;
  /** Called if the 180-second battery safety cap expires or permission is denied */
  onAutoPauseLiveTalk?: (reason: 'silence_timeout' | 'permission_denied') => void;
}

export interface UseVaaniVoiceResult {
  isListening: boolean;
  interimTranscript: string;
  voiceError: string | null;
  isSpeaking: boolean;
  speakingMessageId: string | null;
  startListening: (overrideLang?: VaaniLang, respectEchoGuard?: boolean) => Promise<void>;
  stopListening: () => void;
  toggleListening: () => Promise<void>;
  speakMessage: (
    messageId: string,
    text: string,
    overrideLang?: VaaniLang,
    overrideRate?: number,
    onDone?: () => void,
    autoResumeAfter?: boolean
  ) => void;
  stopAudio: () => void;
  clearVoiceError: () => void;
}

export function useVaaniVoice({
  ownerId = 'vaani_hook',
  lang,
  speechRate = VAANI_RATE_NORMAL,
  liveTalkActive = false,
  onFinalTranscript,
  onListenComplete,
  onAutoPauseLiveTalk,
}: UseVaaniVoiceOptions): UseVaaniVoiceResult {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const ownerIdRef = useRef(ownerId);
  const langRef = useRef(lang);
  const liveTalkActiveRef = useRef(liveTalkActive);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const manualStopRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const lastActivityAtRef = useRef<number>(0);
  const onFinalRef = useRef(onFinalTranscript);
  const onListenCompleteRef = useRef(onListenComplete);
  const onAutoPauseRef = useRef(onAutoPauseLiveTalk);
  const latestTranscriptRef = useRef('');
  const submittedRef = useRef(false);
  const speakSeqRef = useRef(0);
  const stopGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startListeningInternalRef = useRef<
    (overrideLang?: VaaniLang, silentRestart?: boolean) => Promise<void>
  >(async () => {});

  useEffect(() => {
    ownerIdRef.current = ownerId;
  }, [ownerId]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    liveTalkActiveRef.current = liveTalkActive;
    if (liveTalkActive) {
      lastActivityAtRef.current = Date.now();
    } else if (autoRestartTimerRef.current) {
      clearTimeout(autoRestartTimerRef.current);
      autoRestartTimerRef.current = null;
    }
  }, [liveTalkActive]);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onListenCompleteRef.current = onListenComplete;
  }, [onListenComplete]);

  useEffect(() => {
    onAutoPauseRef.current = onAutoPauseLiveTalk;
  }, [onAutoPauseLiveTalk]);

  // Warm up voices once when the assistant mounts so first utterance is instant
  useEffect(() => {
    if (Platform.OS === 'web') {
      void loadWebVoices();
    } else {
      void loadNativeVoices();
    }
  }, []);

  const clearStopGraceTimer = useCallback(() => {
    if (stopGraceTimerRef.current) {
      clearTimeout(stopGraceTimerRef.current);
      stopGraceTimerRef.current = null;
    }
  }, []);

  const clearAutoRestartTimer = useCallback(() => {
    if (autoRestartTimerRef.current) {
      clearTimeout(autoRestartTimerRef.current);
      autoRestartTimerRef.current = null;
    }
  }, []);

  const scheduleSilentRestart = useCallback(
    (targetLang?: VaaniLang) => {
      clearAutoRestartTimer();
      if (
        !mountedRef.current ||
        !liveTalkActiveRef.current ||
        isSpeakingRef.current ||
        manualStopRef.current ||
        fatalErrorRef.current
      ) {
        return;
      }
      if (
        lastActivityAtRef.current > 0 &&
        Date.now() - lastActivityAtRef.current >= VAANI_SILENCE_SAFETY_CAP_MS
      ) {
        onAutoPauseRef.current?.('silence_timeout');
        return;
      }
      autoRestartTimerRef.current = setTimeout(() => {
        autoRestartTimerRef.current = null;
        if (
          mountedRef.current &&
          liveTalkActiveRef.current &&
          !isSpeakingRef.current &&
          !manualStopRef.current &&
          !fatalErrorRef.current
        ) {
          void startListeningInternalRef.current(targetLang ?? langRef.current, true);
        }
      }, AUTO_RESTART_DEBOUNCE_MS);
    },
    [clearAutoRestartTimer]
  );

  // Register yield callback so if another screen/modal claims voice ownership, this hook resets UI cleanly
  useEffect(() => {
    return registerVoiceOwnerYield(ownerId, () => {
      speakSeqRef.current += 1;
      clearAutoRestartTimer();
      clearStopGraceTimer();
      isSpeakingRef.current = false;
      isListeningRef.current = false;
      latestTranscriptRef.current = '';
      if (mountedRef.current) {
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        setIsListening(false);
        setInterimTranscript('');
      }
    });
  }, [clearAutoRestartTimer, clearStopGraceTimer, ownerId]);

  const stopAudio = useCallback(() => {
    speakSeqRef.current += 1;
    isSpeakingRef.current = false;
    stopSpeaking(ownerIdRef.current);
    if (mountedRef.current) {
      setIsSpeaking(false);
      setSpeakingMessageId(null);
    }
  }, []);

  const speakMessage = useCallback(
    (
      messageId: string,
      text: string,
      overrideLang?: VaaniLang,
      overrideRate?: number,
      onDone?: () => void,
      autoResumeAfter?: boolean
    ) => {
      // Echo Guard: stop any active STT & pending restarts before speaking
      unlockWebAudio();
      clearAutoRestartTimer();
      clearStopGraceTimer();
      cleanupActiveRecognition(true);
      latestTranscriptRef.current = '';
      isListeningRef.current = false;
      if (mountedRef.current) {
        setIsListening(false);
        setInterimTranscript('');
      }

      const targetLang = overrideLang ?? langRef.current;
      const formattedSpeech = formatTextForSpeech(text, targetLang) || text;
      const seq = ++speakSeqRef.current;
      isSpeakingRef.current = true;
      lastActivityAtRef.current = Date.now();
      if (mountedRef.current) {
        setIsSpeaking(true);
        setSpeakingMessageId(messageId);
      }
      speakText(
        formattedSpeech,
        targetLang,
        () => {
          if (mountedRef.current && speakSeqRef.current === seq) {
            isSpeakingRef.current = false;
            lastActivityAtRef.current = Date.now();
            setIsSpeaking(false);
            setSpeakingMessageId(null);
            onDone?.();
            // Auto-resume interactive listening after 300ms post-TTS echo guard
            if (
              (liveTalkActiveRef.current || autoResumeAfter) &&
              !manualStopRef.current &&
              !fatalErrorRef.current
            ) {
              scheduleSilentRestart(targetLang);
            }
          }
        },
        overrideRate ?? speechRate,
        ownerIdRef.current
      );
    },
    [clearAutoRestartTimer, clearStopGraceTimer, scheduleSilentRestart, speechRate]
  );

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  const finalizeListening = useCallback(() => {
    clearStopGraceTimer();
    const pendingText = latestTranscriptRef.current.trim();
    const alreadySubmitted = submittedRef.current;
    const shouldSubmit = !alreadySubmitted && pendingText.length > 0;
    const hadSpeech = alreadySubmitted || shouldSubmit;
    if (shouldSubmit) {
      submittedRef.current = true;
      lastActivityAtRef.current = Date.now();
    }
    latestTranscriptRef.current = '';
    isListeningRef.current = false;
    if (mountedRef.current) {
      setIsListening(false);
      setInterimTranscript('');
    }
    if (shouldSubmit) {
      onFinalRef.current(pendingText);
    }
    onListenCompleteRef.current?.(hadSpeech);

    // Always-Ready Loop: if recognition timed out on silence while Live Talk / confirmation is active
    // and Vaani isn't speaking, seamlessly restart after 350ms (up to 180s battery safety cap).
    if (!hadSpeech && liveTalkActiveRef.current && !isSpeakingRef.current && !manualStopRef.current) {
      scheduleSilentRestart(langRef.current);
    }
  }, [clearStopGraceTimer, scheduleSilentRestart]);

  const startListeningInternal = useCallback(
    async (overrideLang?: VaaniLang, silentRestart: boolean = false) => {
      clearStopGraceTimer();
      clearAutoRestartTimer();
      manualStopRef.current = false;
      fatalErrorRef.current = false;
      stopAudio();
      if (!silentRestart) {
        lastActivityAtRef.current = Date.now();
        triggerMicHaptic();
      }
      setVoiceError(null);
      latestTranscriptRef.current = '';
      submittedRef.current = false;
      setInterimTranscript('');
      isListeningRef.current = true;
      setIsListening(true);

      const effectiveLang = overrideLang ?? langRef.current;

      await startVoiceListening(
        effectiveLang,
        (transcript, isFinal) => {
          if (!mountedRef.current) return;
          lastActivityAtRef.current = Date.now();
          latestTranscriptRef.current = transcript;
          setInterimTranscript(transcript);
          if (isFinal && !submittedRef.current && transcript.trim()) {
            submittedRef.current = true;
            latestTranscriptRef.current = '';
            setInterimTranscript('');
            onFinalRef.current(transcript.trim());
          }
        },
        () => {
          finalizeListening();
        },
        (msg, errorCode) => {
          if (!mountedRef.current) return;
          // During always-ready Live Talk, swallow transient no-speech / timeout / InvalidStateError
          // so the 350ms auto-restart keeps the mic continuously ready without error banners.
          const isTransientSilence =
            errorCode === 'no-speech' ||
            errorCode === 'speech-timeout' ||
            errorCode === 'aborted' ||
            errorCode === 'invalid-state';

          if (isTransientSilence && liveTalkActiveRef.current) {
            return;
          }

          if (
            errorCode === 'not-allowed' ||
            errorCode === 'service-not-allowed' ||
            errorCode === 'unsupported' ||
            errorCode === 'unavailable'
          ) {
            fatalErrorRef.current = true;
            if (liveTalkActiveRef.current) {
              onAutoPauseRef.current?.('permission_denied');
            }
          }

          if (msg) {
            setVoiceError(msg);
          }
        },
        {
          ownerId: ownerIdRef.current,
          respectEchoGuard: silentRestart,
        }
      );
    },
    [clearAutoRestartTimer, clearStopGraceTimer, finalizeListening, stopAudio]
  );

  useEffect(() => {
    startListeningInternalRef.current = startListeningInternal;
  }, [startListeningInternal]);

  const startListening = useCallback(
    async (overrideLang?: VaaniLang, respectEchoGuard: boolean = false) => {
      unlockWebAudio();
      await startListeningInternal(overrideLang, respectEchoGuard);
    },
    [startListeningInternal]
  );

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    clearAutoRestartTimer();
    triggerMicHaptic();
    stopVoiceListening(ownerIdRef.current);
    clearStopGraceTimer();
    stopGraceTimerRef.current = setTimeout(() => {
      cleanupActiveRecognition(true);
      finalizeListening();
    }, 650);
  }, [clearAutoRestartTimer, clearStopGraceTimer, finalizeListening]);

  // Tap-to-Interrupt (Barge-In): if Vaani is speaking, immediately interrupt TTS & listen in 1 tap
  const toggleListening = useCallback(async () => {
    unlockWebAudio();
    if (isSpeakingRef.current) {
      stopAudio();
      await startListening(langRef.current, false);
      return;
    }
    if (isListeningRef.current) {
      stopListening();
    } else {
      await startListening(langRef.current, false);
    }
  }, [startListening, stopAudio, stopListening]);

  // Cleanup audio & speech recognition on unmount (scoped to this ownerId so we never clobber another active modal)
  useEffect(() => {
    mountedRef.current = true;
    const myOwner = ownerId;
    return () => {
      mountedRef.current = false;
      clearStopGraceTimer();
      clearAutoRestartTimer();
      stopAllVoiceActivity(myOwner);
    };
  }, [clearAutoRestartTimer, clearStopGraceTimer, ownerId]);

  return {
    isListening,
    interimTranscript,
    voiceError,
    isSpeaking,
    speakingMessageId,
    startListening,
    stopListening,
    toggleListening,
    speakMessage,
    stopAudio,
    clearVoiceError,
  };
}
