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
import { toSpeechLocale, VaaniLang } from './types';

type NativeSpeechRecognitionModule = typeof ExpoSpeechRecognitionModule;
type NativeEventSubscription = { remove?: () => void };

// Minimal Web Speech API types (matches src/hooks/useVoiceInput.ts)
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
  'hi-IN': {
    browserUnsupported: 'वॉइस इनपुट Chrome या Edge में सबसे अच्छा चलता है। आप नीचे टाइप भी कर सकते हैं।',
    expoGoUnsupported: 'वॉइस पहचान के लिए Android/iOS ऐप बिल्ड आवश्यक है। आप नीचे टाइप कर सकते हैं।',
    deviceUnavailable: 'आपके फोन में इस भाषा के लिए वॉइस पहचान उपलब्ध नहीं है।',
    permissionDenied: 'BS Vaani से बात करने के लिए माइक्रोफोन की अनुमति दें।',
    noSpeech: 'आवाज़ स्पष्ट नहीं सुनी गई। माइक दबाकर फिर से बोलें।',
    network: 'वॉइस पहचान के दौरान नेटवर्क समस्या आई। कृपया कनेक्शन जांचें।',
    generic: 'स्पष्ट सुनाई नहीं दिया। कृपया माइक दबाकर फिर से प्रयास करें।',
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
  'ml-IN': {
    browserUnsupported: 'വോയ്സ് ഇൻപുട്ട് Chrome അല്ലെങ്കിൽ Edge-ൽ മികച്ച രീതിയിൽ പ്രവർത്തിക്കും. താഴെ ടൈപ്പ് ചെയ്യാം.',
    expoGoUnsupported: 'വോയ്സ് തിരിച്ചറിയലിന് Android/iOS ആപ്പ് ബിൽഡ് ആവശ്യമാണ്. താഴെ ടൈപ്പ് ചെയ്യുക.',
    deviceUnavailable: 'ഈ ഭാഷയ്ക്ക് നിങ്ങളുടെ ഫോണിൽ വോയ്സ് തിരിച്ചറിയൽ ലഭ്യമല്ല.',
    permissionDenied: 'BS Vaani യോട് സംസാരിക്കാൻ മൈക്രോഫോൺ അനുമതി നൽകുക.',
    noSpeech: 'ശബ്ദം വ്യക്തമായി കേട്ടില്ല. മൈക്ക് അമർത്തി വീണ്ടും സംസാരിക്കുക.',
    network: 'വോയ്സ് തിരിച്ചറിയലിൽ നെറ്റ്‌വർക്ക് പിശക്. ഇന്റർനെറ്റ് പരിശോധിക്കുക.',
    generic: 'വ്യക്തമായി കേട്ടില്ല. മൈക്ക് അമർത്തി വീണ്ടും ശ്രമിക്കുക.',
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
  rate: number = 0.95
): void {
  stopSpeaking();
  const clean = text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[•*#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) {
    onDone?.();
    return;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    onDone?.();
  };

  try {
    Speech.speak(clean, {
      language: toSpeechLocale(lang),
      rate,
      onDone: finishOnce,
      onStopped: finishOnce,
      onError: finishOnce,
    });
  } catch {
    finishOnce();
  }
}

export function stopSpeaking(): void {
  try {
    void Speech.stop();
  } catch {
    // ignore if idle
  }
}

export async function startVoiceListening(
  lang: VaaniLang,
  onResult: (transcript: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (msg: string) => void
): Promise<void> {
  stopSpeaking();
  stopActiveVoiceSession();
  cleanupActiveRecognition(true);

  const sessionToken = ++activeSessionToken;
  const msgs = VOICE_ERRORS[lang] || VOICE_ERRORS['en-IN'];

  if (Platform.OS === 'web') {
    const SpeechRec = getWebSpeechRecognitionConstructor();
    if (!SpeechRec) {
      onError(msgs.browserUnsupported);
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
        const mapped = mapErrorCode(event?.error, lang);
        if (mapped) {
          onError(mapped);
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
    } catch {
      cleanupActiveRecognition(false);
      onError(msgs.permissionDenied);
      onEnd();
    }
    return;
  }

  // Native Android / iOS via expo-speech-recognition
  const nativeModule = getNativeSpeechModule();
  if (!nativeModule) {
    onError(msgs.expoGoUnsupported);
    onEnd();
    return;
  }

  try {
    if (typeof nativeModule.isRecognitionAvailable === 'function') {
      if (!nativeModule.isRecognitionAvailable()) {
        onError(msgs.deviceUnavailable);
        onEnd();
        return;
      }
    }
  } catch {
    onError(msgs.expoGoUnsupported);
    onEnd();
    return;
  }

  let granted = false;
  try {
    const perm = await nativeModule.requestPermissionsAsync();
    granted = Boolean(perm?.granted);
  } catch {
    onError(msgs.permissionDenied);
    onEnd();
    return;
  }

  // Session may have been cancelled while awaiting permission prompt
  if (activeSessionToken !== sessionToken) {
    return;
  }

  if (!granted) {
    onError(msgs.permissionDenied);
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
      const mapped = mapErrorCode(event?.error, lang);
      if (mapped) {
        onError(mapped);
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
    onError(msgs.generic);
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

export interface UseVaaniVoiceOptions {
  lang: VaaniLang;
  speechRate?: number;
  onFinalTranscript: (transcript: string) => void;
}

export interface UseVaaniVoiceResult {
  isListening: boolean;
  interimTranscript: string;
  voiceError: string | null;
  isSpeaking: boolean;
  speakingMessageId: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
  toggleListening: () => Promise<void>;
  speakMessage: (
    messageId: string,
    text: string,
    overrideLang?: VaaniLang,
    overrideRate?: number
  ) => void;
  stopAudio: () => void;
  clearVoiceError: () => void;
}

export function useVaaniVoice({
  lang,
  speechRate = 0.95,
  onFinalTranscript,
}: UseVaaniVoiceOptions): UseVaaniVoiceResult {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const onFinalRef = useRef(onFinalTranscript);
  const latestTranscriptRef = useRef('');
  const submittedRef = useRef(false);
  const speakSeqRef = useRef(0);
  const stopGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const clearStopGraceTimer = useCallback(() => {
    if (stopGraceTimerRef.current) {
      clearTimeout(stopGraceTimerRef.current);
      stopGraceTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    speakSeqRef.current += 1;
    stopSpeaking();
    if (mountedRef.current) {
      setIsSpeaking(false);
      setSpeakingMessageId(null);
    }
  }, []);

  const speakMessage = useCallback(
    (messageId: string, text: string, overrideLang?: VaaniLang, overrideRate?: number) => {
      const seq = ++speakSeqRef.current;
      if (mountedRef.current) {
        setIsSpeaking(true);
        setSpeakingMessageId(messageId);
      }
      speakText(
        text,
        overrideLang ?? lang,
        () => {
          if (mountedRef.current && speakSeqRef.current === seq) {
            setIsSpeaking(false);
            setSpeakingMessageId(null);
          }
        },
        overrideRate ?? speechRate
      );
    },
    [lang, speechRate]
  );

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  const finalizeListening = useCallback(() => {
    clearStopGraceTimer();
    const pendingText = latestTranscriptRef.current.trim();
    const shouldSubmit = !submittedRef.current && pendingText.length > 0;
    if (shouldSubmit) {
      submittedRef.current = true;
    }
    latestTranscriptRef.current = '';
    if (mountedRef.current) {
      setIsListening(false);
      setInterimTranscript('');
    }
    if (shouldSubmit) {
      onFinalRef.current(pendingText);
    }
  }, [clearStopGraceTimer]);

  const startListening = useCallback(async () => {
    clearStopGraceTimer();
    stopAudio();
    triggerMicHaptic();
    setVoiceError(null);
    latestTranscriptRef.current = '';
    submittedRef.current = false;
    setInterimTranscript('');
    setIsListening(true);

    await startVoiceListening(
      lang,
      (transcript, isFinal) => {
        if (!mountedRef.current) return;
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
      (msg) => {
        if (mountedRef.current) {
          setVoiceError(msg);
        }
      }
    );
  }, [clearStopGraceTimer, finalizeListening, lang, stopAudio]);

  const stopListening = useCallback(() => {
    triggerMicHaptic();
    stopVoiceListening();
    clearStopGraceTimer();
    // Allow brief grace window for final result + end event before forcing cleanup
    stopGraceTimerRef.current = setTimeout(() => {
      cleanupActiveRecognition(true);
      finalizeListening();
    }, 650);
  }, [clearStopGraceTimer, finalizeListening]);

  const toggleListening = useCallback(async () => {
    if (isListening) {
      stopListening();
    } else {
      await startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Stop listening cleanly if user switches language mid-dictation
  useEffect(() => {
    return () => {
      clearStopGraceTimer();
      cleanupActiveRecognition(true);
      latestTranscriptRef.current = '';
      submittedRef.current = false;
      if (mountedRef.current) {
        setIsListening(false);
        setInterimTranscript('');
      }
    };
  }, [lang, clearStopGraceTimer]);

  // Cleanup audio & speech recognition on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearStopGraceTimer();
      cleanupActiveRecognition(true);
      stopSpeaking();
    };
  }, [clearStopGraceTimer]);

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
