import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionModule,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { copy, type Copy, type Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';

type NativeSpeechRecognitionModule = typeof ExpoSpeechRecognitionModule;

export type IndianSpeechLocale = 'kn-IN' | 'hi-IN' | 'en-IN';

export function resolveVoiceLocale(language?: string): IndianSpeechLocale {
  const normalized = (language ?? 'en').toLowerCase().trim();
  if (normalized === 'kn' || normalized.startsWith('kn-')) {
    return 'kn-IN';
  }
  if (normalized === 'hi' || normalized.startsWith('hi-')) {
    return 'hi-IN';
  }
  return 'en-IN';
}

export function getVoiceLanguageBadge(language?: string): string {
  const locale = resolveVoiceLocale(language);
  if (locale === 'kn-IN') return 'ಕನ್ನಡ';
  if (locale === 'hi-IN') return 'हिन्दी';
  return 'EN';
}

export function mergeVoiceTranscript(
  baseText: string,
  transcript: string,
  maxLength?: number
): string {
  const spoken = transcript.trim();
  if (!spoken) return baseText;

  let merged: string;
  if (!baseText) {
    merged = spoken;
  } else {
    const needsSpace = !/\s$/.test(baseText);
    merged = `${baseText}${needsSpace ? ' ' : ''}${spoken}`;
  }

  if (typeof maxLength === 'number' && maxLength > 0 && merged.length > maxLength) {
    return merged.slice(0, maxLength);
  }
  return merged;
}

// --- Web Speech API minimal types (avoids relying on DOM lib extensions) ---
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

// --- Safe lazy loader for native ExpoSpeechRecognitionModule (Expo Go guard) ---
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
    // Native module is unavailable (for example, when running inside Expo Go).
  }
  cachedNativeModule = null;
  return null;
}

// --- Module-level coordinator so only one field listens at a time ---
interface ActiveVoiceSession {
  id: number;
  forceStop: () => void;
}

let nextSessionId = 1;
let activeSession: ActiveVoiceSession | null = null;

function mapSpeechErrorMessage(errorCode: string | undefined, t: Copy): string | null {
  switch (errorCode) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return t.voicePermissionDenied;
    case 'no-speech':
    case 'speech-timeout':
      return t.voiceNoSpeech;
    case 'network':
      return t.voiceNetworkError;
    case 'language-not-supported':
      return t.voiceUnavailableDevice;
    default:
      return t.voiceErrorGeneric;
  }
}

function useSafeNativeSpeechEvent<TEvent>(
  eventName: 'result' | 'error' | 'end',
  handler: (event: TEvent) => void
) {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const nativeModule = getNativeSpeechModule();
    if (!nativeModule || typeof nativeModule.addListener !== 'function') {
      return;
    }

    let subscription: { remove?: () => void } | undefined;
    try {
      const emitter = nativeModule as unknown as {
        addListener: (
          name: string,
          listener: (event: TEvent) => void
        ) => { remove?: () => void };
      };
      subscription = emitter.addListener(eventName, (event: TEvent) => {
        try {
          handlerRef.current(event);
        } catch (err) {
          console.warn(`[useVoiceInput] Error in native "${eventName}" handler:`, err);
        }
      });
    } catch (err) {
      console.warn(`[useVoiceInput] Failed to subscribe to "${eventName}":`, err);
    }

    return () => {
      try {
        subscription?.remove?.();
      } catch (err) {
        console.warn(`[useVoiceInput] Failed to unsubscribe from "${eventName}":`, err);
      }
    };
  }, [eventName]);
}

export interface UseVoiceInputOptions {
  language?: Language | string;
  locale?: string;
  value: string;
  onChangeText: (next: string) => void;
  maxLength?: number;
  t?: Copy;
}

export interface UseVoiceInputResult {
  isListening: boolean;
  errorMessage: string | null;
  locale: IndianSpeechLocale;
  languageBadge: string;
  listeningLabel: string;
  startListening: () => Promise<void>;
  stopListening: () => void;
  toggleListening: () => Promise<void>;
  cycleVoiceLocale: () => IndianSpeechLocale;
  setVoiceLocale: (next: IndianSpeechLocale) => void;
  clearError: () => void;
}

export function useVoiceInput({
  language: propLanguage,
  locale: propLocale,
  value,
  onChangeText,
  maxLength,
  t: propT,
}: UseVoiceInputOptions): UseVoiceInputResult {
  const activeContext = useActiveLanguage();
  // Prioritize explicit locale prop -> user's independent voiceLocale preference -> UI language fallback.
  // Passing `language={uiLanguage}` from screens will NOT override the user's independent voiceLocale pill.
  const resolvedLocale = resolveVoiceLocale(
    propLocale || activeContext.voiceLocale || propLanguage || activeContext.language || 'en'
  );
  const languageBadge = getVoiceLanguageBadge(resolvedLocale);
  const t = propT || activeContext.t || copy.en;

  const [isListening, setIsListening] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sessionIdRef = useRef<number | null>(null);
  const baseTextRef = useRef('');
  const valueRef = useRef(value);
  const onChangeTextRef = useRef(onChangeText);
  const maxLengthRef = useRef(maxLength);
  const tRef = useRef(t);
  const webRecognitionRef = useRef<WebSpeechRecognitionInstance | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    valueRef.current = value;
    onChangeTextRef.current = onChangeText;
    maxLengthRef.current = maxLength;
    tRef.current = t;
  }, [value, onChangeText, maxLength, t]);

  const clearErrorTimer = useCallback(() => {
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
  }, []);

  const clearStopCleanupTimer = useCallback(() => {
    if (stopCleanupTimerRef.current) {
      clearTimeout(stopCleanupTimerRef.current);
      stopCleanupTimerRef.current = null;
    }
  }, []);

  const clearError = useCallback(() => {
    clearErrorTimer();
    setErrorMessage(null);
  }, [clearErrorTimer]);

  const showTransientError = useCallback(
    (msg: string | null) => {
      clearErrorTimer();
      setErrorMessage(msg);
      if (msg) {
        errorTimerRef.current = setTimeout(() => {
          setErrorMessage(null);
          errorTimerRef.current = null;
        }, 6000);
      }
    },
    [clearErrorTimer]
  );

  const releaseSession = useCallback(
    (expectedId?: number) => {
      clearStopCleanupTimer();
      const currentId = sessionIdRef.current;
      if (expectedId !== undefined && currentId !== expectedId) {
        return;
      }
      if (currentId !== null && activeSession?.id === currentId) {
        activeSession = null;
      }
      sessionIdRef.current = null;
      setIsListening(false);
    },
    [clearStopCleanupTimer]
  );

  const forceAbortInternal = useCallback(() => {
    clearStopCleanupTimer();
    const myId = sessionIdRef.current;
    if (myId !== null && activeSession?.id === myId) {
      activeSession = null;
    }
    sessionIdRef.current = null;
    setIsListening(false);

    if (Platform.OS === 'web') {
      const rec = webRecognitionRef.current;
      webRecognitionRef.current = null;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.abort();
        } catch {
          // Ignore abort errors on already-stopped recognizer
        }
      }
    } else {
      const nativeModule = getNativeSpeechModule();
      try {
        nativeModule?.abort?.();
      } catch {
        // Ignore abort errors
      }
    }
  }, [clearStopCleanupTimer]);

  const isOwnedSession = useCallback(() => {
    const myId = sessionIdRef.current;
    return myId !== null && activeSession?.id === myId;
  }, []);

  // Native speech recognition events (Android Google Speech Services / iOS SFSpeechRecognizer)
  useSafeNativeSpeechEvent<ExpoSpeechRecognitionResultEvent>('result', event => {
    if (!isOwnedSession()) return;
    const transcript = event?.results?.[0]?.transcript;
    if (typeof transcript === 'string' && transcript.trim().length > 0) {
      const merged = mergeVoiceTranscript(
        baseTextRef.current,
        transcript,
        maxLengthRef.current
      );
      onChangeTextRef.current(merged);
    }
  });

  useSafeNativeSpeechEvent<ExpoSpeechRecognitionErrorEvent>('error', event => {
    if (!isOwnedSession()) return;
    releaseSession();
    const mapped = mapSpeechErrorMessage(event?.error, tRef.current);
    if (mapped) {
      showTransientError(mapped);
    }
  });

  useSafeNativeSpeechEvent<null>('end', () => {
    if (!isOwnedSession()) return;
    releaseSession();
  });

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearErrorTimer();
      clearStopCleanupTimer();
      if (sessionIdRef.current !== null) {
        forceAbortInternal();
      }
    };
  }, [clearErrorTimer, clearStopCleanupTimer, forceAbortInternal]);

  const stopListening = useCallback(() => {
    const myId = sessionIdRef.current;
    if (myId === null) {
      setIsListening(false);
      return;
    }

    // Update UI immediately so user sees stop right away, while allowing a short
    // grace window for the recognizer's trailing final `result` + `end` event.
    setIsListening(false);
    clearStopCleanupTimer();
    stopCleanupTimerRef.current = setTimeout(() => {
      releaseSession(myId);
    }, 650);

    if (Platform.OS === 'web') {
      const rec = webRecognitionRef.current;
      try {
        rec?.stop();
      } catch {
        releaseSession(myId);
      }
    } else {
      const nativeModule = getNativeSpeechModule();
      try {
        nativeModule?.stop?.();
      } catch {
        releaseSession(myId);
      }
    }
  }, [clearStopCleanupTimer, releaseSession]);

  const startListening = useCallback(async () => {
    clearError();

    // Stop any other field that is currently listening
    if (activeSession && activeSession.id !== sessionIdRef.current) {
      activeSession.forceStop();
    }

    // --- Web Speech API path ---
    if (Platform.OS === 'web') {
      const SpeechRecognitionCtor = getWebSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) {
        showTransientError(tRef.current.voiceUnsupportedBrowser);
        return;
      }

      const sessionId = nextSessionId++;
      baseTextRef.current = valueRef.current;
      sessionIdRef.current = sessionId;
      activeSession = { id: sessionId, forceStop: forceAbortInternal };

      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = resolvedLocale;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: WebSpeechRecognitionEvent) => {
          if (sessionIdRef.current !== sessionId || activeSession?.id !== sessionId) {
            return;
          }
          let combined = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const segment = event.results[i]?.[0]?.transcript ?? '';
            if (segment) {
              combined += segment;
            }
          }
          if (combined.trim().length > 0) {
            const merged = mergeVoiceTranscript(
              baseTextRef.current,
              combined,
              maxLengthRef.current
            );
            onChangeTextRef.current(merged);
          }
        };

        recognition.onerror = (event: WebSpeechRecognitionErrorEvent) => {
          if (sessionIdRef.current !== sessionId) return;
          webRecognitionRef.current = null;
          releaseSession(sessionId);
          const mapped = mapSpeechErrorMessage(event?.error, tRef.current);
          if (mapped) {
            showTransientError(mapped);
          }
        };

        recognition.onend = () => {
          if (webRecognitionRef.current === recognition) {
            webRecognitionRef.current = null;
          }
          if (sessionIdRef.current === sessionId) {
            releaseSession(sessionId);
          }
        };

        webRecognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch (err) {
        console.warn('[useVoiceInput] Web SpeechRecognition start failed:', err);
        webRecognitionRef.current = null;
        releaseSession(sessionId);
        showTransientError(tRef.current.voiceErrorGeneric);
      }
      return;
    }

    // --- Native Android / iOS path (ExpoSpeechRecognitionModule) ---
    const nativeModule = getNativeSpeechModule();
    if (!nativeModule) {
      showTransientError(tRef.current.voiceExpoGoUnsupported);
      return;
    }

    try {
      if (typeof nativeModule.isRecognitionAvailable === 'function') {
        const available = Boolean(nativeModule.isRecognitionAvailable());
        if (!available) {
          showTransientError(tRef.current.voiceUnavailableDevice);
          return;
        }
      }
    } catch (err) {
      console.warn('[useVoiceInput] isRecognitionAvailable failed:', err);
      showTransientError(tRef.current.voiceExpoGoUnsupported);
      return;
    }

    let granted = false;
    try {
      const permResponse = await nativeModule.requestPermissionsAsync();
      granted = Boolean(permResponse?.granted);
    } catch (err) {
      console.warn('[useVoiceInput] requestPermissionsAsync failed:', err);
      showTransientError(tRef.current.voicePermissionDenied);
      return;
    }

    if (!granted) {
      showTransientError(tRef.current.voicePermissionDenied);
      return;
    }

    // Re-check in case another field started while awaiting permission
    if (activeSession && activeSession.id !== sessionIdRef.current) {
      activeSession.forceStop();
    }

    const sessionId = nextSessionId++;
    baseTextRef.current = valueRef.current;
    sessionIdRef.current = sessionId;
    activeSession = { id: sessionId, forceStop: forceAbortInternal };
    setIsListening(true);

    try {
      nativeModule.start({
        lang: resolvedLocale,
        interimResults: true,
        continuous: false,
      });
    } catch (err) {
      console.warn('[useVoiceInput] ExpoSpeechRecognitionModule.start failed:', err);
      releaseSession(sessionId);
      showTransientError(tRef.current.voiceErrorGeneric);
    }
  }, [clearError, forceAbortInternal, releaseSession, resolvedLocale, showTransientError]);

  const toggleListening = useCallback(async () => {
    if (isListening) {
      stopListening();
    } else {
      await startListening();
    }
  }, [isListening, startListening, stopListening]);

  const cycleVoiceLocale = useCallback((): IndianSpeechLocale => {
    if (sessionIdRef.current !== null) {
      forceAbortInternal();
    }
    return activeContext.cycleVoiceLocale();
  }, [activeContext, forceAbortInternal]);

  const setVoiceLocale = useCallback(
    (next: IndianSpeechLocale) => {
      if (sessionIdRef.current !== null) {
        forceAbortInternal();
      }
      activeContext.setVoiceLocale(next);
    },
    [activeContext, forceAbortInternal]
  );

  return {
    isListening,
    errorMessage,
    locale: resolvedLocale,
    languageBadge,
    listeningLabel: `${t.voiceListening} (${languageBadge})`,
    startListening,
    stopListening,
    toggleListening,
    cycleVoiceLocale,
    setVoiceLocale,
    clearError,
  };
}
