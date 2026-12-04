import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import * as Speech from 'expo-speech';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionModule,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { stopActiveVoiceSession } from '../hooks/useVoiceInput';
import { VAANI_CONTEXTUAL_STRINGS } from './speechNormalizer';
import { formatTextForSpeech } from './ttsFormatter';
import { toSpeechLocale, VaaniLang } from './types';

type NativeSpeechRecognitionModule = typeof ExpoSpeechRecognitionModule;
type NativeEventSubscription = { remove?: () => void };

export const VAANI_RATE_NORMAL = 0.96;
export const VAANI_RATE_SLOW = 0.82;
export const VAANI_FEMALE_PITCH = 1.03;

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
  referrerPolicy?: string;
  playbackRate: number;
  volume: number;
  onplaying: (() => void) | null;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  onstalled: (() => void) | null;
  onabort: (() => void) | null;
  play: () => Promise<void>;
  pause: () => void;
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

// --- Chrome / Edge Web Audio Activation & GC Pinning ---
const pinnedWebUtterances = new Set<WebSpeechSynthesisUtteranceLike>();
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
let webSpeechWarmedUp = false;
let activeWebAudioElement: WebAudioElementLike | null = null;
let activeChromeKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
let activeWebSpeakDelayTimer: ReturnType<typeof setTimeout> | null = null;
let activeWebStartCheckTimer: ReturnType<typeof setTimeout> | null = null;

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
  if (activeWebAudioElement) {
    const el = activeWebAudioElement;
    activeWebAudioElement = null;
    el.onplaying = null;
    el.onended = null;
    el.onerror = null;
    el.onstalled = null;
    el.onabort = null;
    try {
      el.pause();
      el.src = '';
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

  // 1. Create / resume AudioContext with a silent 1-sample pulse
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

  // 2. Resume speechSynthesis and fire a 0-volume warm-up utterance once
  try {
    const api = getWebSpeechSynthesis();
    if (api) {
      api.synth.resume();
      if (!webSpeechWarmedUp) {
        webSpeechWarmedUp = true;
        const warm = new api.UtteranceCtor(' ');
        warm.volume = 0;
        warm.rate = 2;
        pinnedWebUtterances.add(warm);
        warm.onend = () => pinnedWebUtterances.delete(warm);
        warm.onerror = () => pinnedWebUtterances.delete(warm);
        api.synth.speak(warm);
        api.synth.resume();
      }
    }
  } catch {
    // Non-fatal
  }
}

function splitForNetworkTts(text: string, maxLen: number = 175): string[] {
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

function playSingleWebAudioUrl(
  url: string,
  rate: number,
  playbackId: number
): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  const AudioCtor = (window as unknown as { Audio?: new (src?: string) => WebAudioElementLike })
    .Audio;
  if (!AudioCtor) return Promise.resolve(false);

  return new Promise((resolve) => {
    if (speechGenId !== playbackId) {
      resolve(false);
      return;
    }
    stopActiveWebAudioElement();
    let settled = false;
    let startedPlaying = false;
    let startTimeout: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);
      if (startTimeout) {
        clearTimeout(startTimeout);
        startTimeout = null;
      }
      stopActiveWebAudioElement();
      resolve(ok);
    };

    const guardTimer = setTimeout(() => finish(false), 18000);
    // Fail over quickly (2500ms) if HTML5 Audio stalls, gets 429'd, or is blocked by autoplay
    startTimeout = setTimeout(() => {
      startTimeout = null;
      if (!startedPlaying && !settled) {
        finish(false);
      }
    }, 2500);

    try {
      const audio = new AudioCtor();
      audio.referrerPolicy = 'no-referrer';
      audio.src = url;
      audio.playbackRate = Math.max(0.75, Math.min(1.25, rate || VAANI_RATE_NORMAL));
      audio.volume = 1;
      activeWebAudioElement = audio;
      audio.onplaying = () => {
        if (speechGenId !== playbackId) {
          finish(false);
          return;
        }
        startedPlaying = true;
        if (startTimeout) {
          clearTimeout(startTimeout);
          startTimeout = null;
        }
      };
      audio.onended = () => {
        if (speechGenId !== playbackId) {
          finish(false);
          return;
        }
        finish(true);
      };
      audio.onerror = () => finish(false);
      audio.onstalled = () => {
        if (!startedPlaying) finish(false);
      };
      audio.onabort = () => finish(false);
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => finish(false));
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
): Promise<boolean> {
  const lang2 = targetLocale.toLowerCase().split(/[-_]/)[0] || 'en';
  const subParts = splitForNetworkTts(chunkText, 175);
  if (subParts.length === 0) return true;

  for (const part of subParts) {
    if (speechGenId !== playbackId) return false;
    const url =
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob` +
      `&tl=${encodeURIComponent(lang2)}&q=${encodeURIComponent(part)}`;
    const ok = await playSingleWebAudioUrl(url, rate, playbackId);
    if (!ok) return false;
  }
  return true;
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

async function loadWebVoices(): Promise<WebSpeechSynthesisVoiceLike[]> {
  const api = getWebSpeechSynthesis();
  if (!api) return [];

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

    const timer = setTimeout(finish, 1200);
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

const KANNADA_UNICODE_RE = /[\u0C80-\u0CFF]/;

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

    for (const sentence of rawSentences) {
      if (sentence.length <= 220) {
        chunks.push(sentence);
      } else {
        const subParts = sentence.split(/,\s+/);
        let buf = '';
        for (const part of subParts) {
          if (buf && buf.length + part.length + 2 > 210) {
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
  if (lang === 'kn-en') {
    return KANNADA_UNICODE_RE.test(chunk) ? 'kn-IN' : 'en-IN';
  }
  return toSpeechLocale(lang);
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

export function stopSpeaking(): void {
  speechGenId += 1;
  clearTtsWatchdog();
  clearWebTtsTimers();
  stopActiveWebAudioElement();
  pinnedWebUtterances.clear();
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
  rate: number = VAANI_RATE_NORMAL
): void {
  // Echo Guard: ALWAYS stop active STT before starting TTS so Vaani never transcribes herself
  const hadActiveRec = Boolean(activeWebRecognition || activeNativeSubscriptions.length > 0);
  cleanupActiveRecognition(true);
  stopSpeaking();
  const playbackId = ++speechGenId;
  const chunks = splitIntoSpeechChunks(text, lang).filter((c) => c.trim().length > 0);

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    clearTtsWatchdog();
    clearWebTtsTimers();
    stopActiveWebAudioElement();
    onDone?.();
  };

  if (chunks.length === 0) {
    finishOnce();
    return;
  }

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
        try {
          if (api.synth.speaking || api.synth.pending) {
            api.synth.cancel();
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

        // Wait 60ms after cancel() so Chrome never silently drops the queued utterance
        activeWebSpeakDelayTimer = setTimeout(() => {
          activeWebSpeakDelayTimer = null;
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

            // Pin utterance in module Set so Chrome GC never drops it mid-speech
            pinnedWebUtterances.add(utterance);

            utterance.onstart = () => {
              if (speechGenId !== playbackId) return;
              started = true;
              if (activeWebStartCheckTimer) {
                clearTimeout(activeWebStartCheckTimer);
                activeWebStartCheckTimer = null;
              }
            };
            utterance.onend = () => {
              pinnedWebUtterances.delete(utterance);
              if (speechGenId !== playbackId) return;
              completeOnce();
            };
            utterance.onerror = () => {
              pinnedWebUtterances.delete(utterance);
              if (speechGenId !== playbackId) return;
              if (!started && onStalled) {
                done = true;
                clearWebTtsTimers();
                clearTtsWatchdog();
                onStalled();
                return;
              }
              completeOnce();
            };

            // If utterance.onstart fails to fire within 1000ms, trigger audio fallback
            if (onStalled) {
              activeWebStartCheckTimer = setTimeout(() => {
                activeWebStartCheckTimer = null;
                if (!started && !done && speechGenId === playbackId) {
                  done = true;
                  pinnedWebUtterances.delete(utterance);
                  clearWebTtsTimers();
                  clearTtsWatchdog();
                  try {
                    api.synth.cancel();
                  } catch {
                    // ignore
                  }
                  onStalled();
                }
              }, 1000);
            }

            // Gentle Chrome keep-alive every 10s for long utterances
            activeChromeKeepAliveTimer = setInterval(() => {
              if (speechGenId !== playbackId) {
                clearWebTtsTimers();
                return;
              }
              try {
                if (api.synth.speaking) {
                  api.synth.pause();
                  api.synth.resume();
                }
              } catch {
                // ignore
              }
            }, 10000);

            // Safety watchdog if browser drops utterance.onend
            activeTtsWatchdogTimer = setTimeout(() => {
              if (speechGenId !== playbackId) return;
              pinnedWebUtterances.delete(utterance);
              try {
                api.synth.cancel();
              } catch {
                // ignore
              }
              completeOnce();
            }, estimateChunkWatchdogMs(cleanChunk, rate));

            api.synth.speak(utterance);
            api.synth.resume();
          } catch {
            completeOnce();
          }
        }, 60);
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

        const runHtml5ThenEnglishFallback = () => {
          void playRegionalWebAudioFallback(chunkText, targetLocale, rate, playbackId).then(
            (playedOk) => {
              if (speechGenId !== playbackId) return;
              if (playedOk) {
                advance();
              } else if (api) {
                // Always fall back to clearest local en-IN / en / browser default voice (even if null)
                speakLocalUtterance(chunkText, fallbackEnglishVoice, 'en-IN', advance);
              } else {
                advance();
              }
            }
          );
        };

        // Critical Windows/Desktop Chrome fix: if NO matching regional voice is installed locally,
        // play via HTML5 Audio regional TTS queue immediately (with en-IN/default local fallback).
        if (!api || (isRegional && !bestVoice)) {
          runHtml5ThenEnglishFallback();
          return;
        }

        speakLocalUtterance(
          chunkText,
          bestVoice ?? fallbackEnglishVoice,
          targetLocale,
          advance,
          runHtml5ThenEnglishFallback
        );
      };

      speakChunkAt(0);
      return;
    }

    // Native Android / iOS via expo-speech with best female voice identifier
    // Allow brief 90ms audio-focus release if STT was just aborted so Android never clips/mutes first chunk
    if (hadActiveRec) {
      await new Promise((resolve) => setTimeout(resolve, 90));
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

// --- Active recognition session state (shared by imperative API and hook) ---
let activeWebRecognition: WebSpeechRecognitionInstance | null = null;
let activeNativeSubscriptions: NativeEventSubscription[] = [];
let activeSessionToken = 0;

function cleanupActiveRecognition(abortActive: boolean): void {
  activeSessionToken += 1;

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
}

export async function startVoiceListening(
  lang: VaaniLang,
  onResult: (transcript: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (msg: string, errorCode?: string) => void
): Promise<void> {
  stopSpeaking();
  stopActiveVoiceSession();
  cleanupActiveRecognition(true);

  const sessionToken = ++activeSessionToken;
  const msgs = VOICE_ERRORS[lang] || VOICE_ERRORS['en-IN'];

  if (Platform.OS === 'web') {
    const SpeechRec = getWebSpeechRecognitionConstructor();
    if (!SpeechRec) {
      onError(msgs.browserUnsupported, 'unsupported');
      onEnd();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = toSpeechLocale(lang);
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event: WebSpeechRecognitionEvent) => {
        if (activeSessionToken !== sessionToken) return;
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
          onResult(combined.trim(), anyFinal);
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
        onEnd();
      };

      rec.onend = () => {
        if (activeSessionToken !== sessionToken) return;
        cleanupActiveRecognition(false);
        onEnd();
      };

      activeWebRecognition = rec;
      rec.start();
    } catch (err) {
      cleanupActiveRecognition(true);
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'InvalidStateError') {
        onError('', 'invalid-state');
      } else {
        onError(msgs.permissionDenied, 'not-allowed');
      }
      onEnd();
    }
    return;
  }

  // Native Android / iOS via expo-speech-recognition
  const nativeModule = getNativeSpeechModule();
  if (!nativeModule) {
    onError(msgs.expoGoUnsupported, 'unsupported');
    onEnd();
    return;
  }

  try {
    if (typeof nativeModule.isRecognitionAvailable === 'function') {
      if (!nativeModule.isRecognitionAvailable()) {
        onError(msgs.deviceUnavailable, 'unavailable');
        onEnd();
        return;
      }
    }
  } catch {
    onError(msgs.expoGoUnsupported, 'unsupported');
    onEnd();
    return;
  }

  let granted = false;
  try {
    const perm = await nativeModule.requestPermissionsAsync();
    granted = Boolean(perm?.granted);
  } catch {
    onError(msgs.permissionDenied, 'not-allowed');
    onEnd();
    return;
  }

  if (activeSessionToken !== sessionToken) {
    return;
  }

  if (!granted) {
    onError(msgs.permissionDenied, 'not-allowed');
    onEnd();
    return;
  }

  activeNativeSubscriptions = attachNativeSpeechListeners(nativeModule, {
    onResult: (event) => {
      if (activeSessionToken !== sessionToken) return;
      const transcript = event?.results?.[0]?.transcript ?? '';
      if (transcript.trim()) {
        onResult(transcript.trim(), Boolean(event.isFinal));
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
      onEnd();
    },
    onEnd: () => {
      if (activeSessionToken !== sessionToken) return;
      cleanupActiveRecognition(false);
      onEnd();
    },
  });

  try {
    nativeModule.start({
      lang: toSpeechLocale(lang),
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: VAANI_CONTEXTUAL_STRINGS,
    });
  } catch {
    cleanupActiveRecognition(false);
    onError(msgs.generic, 'start-failed');
    onEnd();
  }
}

export function stopVoiceListening(): void {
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
const AUTO_RESTART_DEBOUNCE_MS = 350;

export interface UseVaaniVoiceOptions {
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
  startListening: (overrideLang?: VaaniLang) => Promise<void>;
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

  const stopAudio = useCallback(() => {
    speakSeqRef.current += 1;
    isSpeakingRef.current = false;
    stopSpeaking();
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
      const seq = ++speakSeqRef.current;
      isSpeakingRef.current = true;
      lastActivityAtRef.current = Date.now();
      if (mountedRef.current) {
        setIsSpeaking(true);
        setSpeakingMessageId(messageId);
      }
      speakText(
        text,
        targetLang,
        () => {
          if (mountedRef.current && speakSeqRef.current === seq) {
            isSpeakingRef.current = false;
            lastActivityAtRef.current = Date.now();
            setIsSpeaking(false);
            setSpeakingMessageId(null);
            onDone?.();
            // Auto-resume interactive listening 350ms after Vaani finishes speaking
            if (
              (liveTalkActiveRef.current || autoResumeAfter) &&
              !manualStopRef.current &&
              !fatalErrorRef.current
            ) {
              scheduleSilentRestart(targetLang);
            }
          }
        },
        overrideRate ?? speechRate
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
        }
      );
    },
    [clearAutoRestartTimer, clearStopGraceTimer, finalizeListening, stopAudio]
  );

  useEffect(() => {
    startListeningInternalRef.current = startListeningInternal;
  }, [startListeningInternal]);

  const startListening = useCallback(
    async (overrideLang?: VaaniLang) => {
      await startListeningInternal(overrideLang, false);
    },
    [startListeningInternal]
  );

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    clearAutoRestartTimer();
    triggerMicHaptic();
    stopVoiceListening();
    clearStopGraceTimer();
    stopGraceTimerRef.current = setTimeout(() => {
      cleanupActiveRecognition(true);
      finalizeListening();
    }, 650);
  }, [clearAutoRestartTimer, clearStopGraceTimer, finalizeListening]);

  // Tap-to-Interrupt (Barge-In): if Vaani is speaking, immediately interrupt TTS & listen in 1 tap
  const toggleListening = useCallback(async () => {
    if (isSpeakingRef.current) {
      stopAudio();
      await startListening(langRef.current);
      return;
    }
    if (isListeningRef.current) {
      stopListening();
    } else {
      await startListening(langRef.current);
    }
  }, [startListening, stopAudio, stopListening]);

  // Cleanup audio & speech recognition on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearStopGraceTimer();
      clearAutoRestartTimer();
      cleanupActiveRecognition(true);
      stopSpeaking();
    };
  }, [clearAutoRestartTimer, clearStopGraceTimer]);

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
