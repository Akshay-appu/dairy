import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionModule,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { copy, type Copy, type Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  LANGUAGE_META_BY_LOCALE,
  normalizeVoiceLocale,
  type VoiceLocale,
} from '../services/regionLanguage';

type NativeSpeechRecognitionModule = typeof ExpoSpeechRecognitionModule;

export type { VoiceLocale };
export type IndianSpeechLocale = VoiceLocale;

export function resolveVoiceLocale(language?: string): VoiceLocale {
  return normalizeVoiceLocale(language) ?? 'en-IN';
}

export function getVoiceLanguageBadge(language?: string): string {
  const locale = resolveVoiceLocale(language);
  return LANGUAGE_META_BY_LOCALE[locale]?.shortBadge ?? 'EN';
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
let preStartExternalStopHook: (() => void) | null = null;

/**
 * Registers an external audio/STT stopper (e.g. from `voiceService`) called right
 * before any field mic starts so field dictation and BS Vaani TTS/STT never collide.
 */
export function registerVoiceInputPreStartHook(hook: () => void): void {
  preStartExternalStopHook = hook;
}

/**
 * Stops and cleans up whichever voice recognition session is currently active.
 * Safe to call when closing modals or switching tabs.
 */
export function stopActiveVoiceSession(): void {
  if (activeSession) {
    activeSession.forceStop();
  }
}

/**
 * Ensures any active voice session is aborted immediately when a modal closes
 * (even on Android where `<Modal visible={false}>` can keep children mounted).
 */
export function useStopVoiceOnHide(visible: boolean): void {
  const prevVisibleRef = useRef(visible);
  useEffect(() => {
    if (prevVisibleRef.current && !visible) {
      stopActiveVoiceSession();
    }
    prevVisibleRef.current = visible;
  }, [visible]);
}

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

type NativeEventSubscription = { remove?: () => void };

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
      const sub = emitter.addListener(name, event => {
        try {
          fn(event);
        } catch (err) {
          console.warn(`[useVoiceInput] Error in native "${name}" handler:`, err);
        }
      });
      if (sub) subs.push(sub);
    } catch (err) {
      console.warn(`[useVoiceInput] Failed to subscribe to "${name}":`, err);
    }
  };
  register('result', event => handlers.onResult(event as ExpoSpeechRecognitionResultEvent));
  register('error', event => handlers.onError(event as ExpoSpeechRecognitionErrorEvent));
  register('end', () => handlers.onEnd());
  return subs;
}

function detachNativeSpeechListeners(subs: NativeEventSubscription[]): void {
  for (const sub of subs) {
    try {
      sub.remove?.();
    } catch (err) {
      console.warn('[useVoiceInput] Failed to unsubscribe native speech listener:', err);
    }
  }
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
  const mountedRef = useRef(true);
  const baseTextRef = useRef('');
  const valueRef = useRef(value);
  const onChangeTextRef = useRef(onChangeText);
  const maxLengthRef = useRef(maxLength);
  const tRef = useRef(t);
  const webRecognitionRef = useRef<WebSpeechRecognitionInstance | null>(null);
  const nativeSubscriptionsRef = useRef<NativeEventSubscription[]>([]);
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

  const detachNativeListeners = useCallback(() => {
    if (nativeSubscriptionsRef.current.length > 0) {
      detachNativeSpeechListeners(nativeSubscriptionsRef.current);
      nativeSubscriptionsRef.current = [];
    }
  }, []);

  const detachWebRecognition = useCallback((shouldAbort: boolean) => {
    const rec = webRecognitionRef.current;
    webRecognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      if (shouldAbort) {
        try {
          rec.abort();
        } catch {
          // Ignore abort errors on already-stopped recognizer
        }
      }
    }
  }, []);

  const clearError = useCallback(() => {
    clearErrorTimer();
    setErrorMessage(null);
  }, [clearErrorTimer]);

  const showTransientError = useCallback(
    (msg: string | null) => {
      clearErrorTimer();
      if (!mountedRef.current) return;
      setErrorMessage(msg);
      if (msg) {
        errorTimerRef.current = setTimeout(() => {
          if (mountedRef.current) {
            setErrorMessage(null);
          }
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
      if (Platform.OS === 'web') {
        detachWebRecognition(false);
      } else {
        detachNativeListeners();
      }
      if (mountedRef.current) {
        setIsListening(false);
      }
    },
    [clearStopCleanupTimer, detachNativeListeners, detachWebRecognition]
  );

  const forceAbortInternal = useCallback(() => {
    clearStopCleanupTimer();
    const myId = sessionIdRef.current;
    if (myId !== null && activeSession?.id === myId) {
      activeSession = null;
    }
    sessionIdRef.current = null;
    if (mountedRef.current) {
      setIsListening(false);
    }

    if (Platform.OS === 'web') {
      detachWebRecognition(true);
    } else {
      detachNativeListeners();
      const nativeModule = getNativeSpeechModule();
      try {
        nativeModule?.abort?.();
      } catch {
        // Ignore abort errors
      }
    }
  }, [clearStopCleanupTimer, detachNativeListeners, detachWebRecognition]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearErrorTimer();
      clearStopCleanupTimer();
      if (sessionIdRef.current !== null || nativeSubscriptionsRef.current.length > 0 || webRecognitionRef.current) {
        forceAbortInternal();
      }
    };
  }, [clearErrorTimer, clearStopCleanupTimer, forceAbortInternal]);

  const stopListening = useCallback(() => {
    const myId = sessionIdRef.current;
    if (myId === null) {
      if (mountedRef.current) {
        setIsListening(false);
      }
      return;
    }

    // Update UI immediately so user sees stop right away, while allowing a short
    // grace window for the recognizer's trailing final `result` + `end` event.
    if (mountedRef.current) {
      setIsListening(false);
    }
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

    // Stop any active BS Vaani / modal TTS or STT before opening a field mic
    try {
      preStartExternalStopHook?.();
    } catch {
      // non-fatal
    }

    // Stop any currently active session (including our own trailing stop grace window)
    if (activeSession) {
      activeSession.forceStop();
    } else if (sessionIdRef.current !== null) {
      forceAbortInternal();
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
          releaseSession(sessionId);
          const mapped = mapSpeechErrorMessage(event?.error, tRef.current);
          if (mapped) {
            showTransientError(mapped);
          }
        };

        recognition.onend = () => {
          if (sessionIdRef.current === sessionId) {
            releaseSession(sessionId);
          } else if (webRecognitionRef.current === recognition) {
            detachWebRecognition(false);
          }
        };

        webRecognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch (err) {
        console.warn('[useVoiceInput] Web SpeechRecognition start failed:', err);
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

    if (!mountedRef.current) {
      return;
    }

    if (!granted) {
      showTransientError(tRef.current.voicePermissionDenied);
      return;
    }

    // Re-check in case another field started while awaiting permission
    if (activeSession) {
      activeSession.forceStop();
    } else if (sessionIdRef.current !== null) {
      forceAbortInternal();
    }

    const sessionId = nextSessionId++;
    baseTextRef.current = valueRef.current;
    sessionIdRef.current = sessionId;
    activeSession = { id: sessionId, forceStop: forceAbortInternal };

    // Subscribe native listeners strictly for the lifetime of this active session
    detachNativeListeners();
    nativeSubscriptionsRef.current = attachNativeSpeechListeners(nativeModule, {
      onResult: event => {
        if (sessionIdRef.current !== sessionId || activeSession?.id !== sessionId) return;
        const transcript = event?.results?.[0]?.transcript;
        if (typeof transcript === 'string' && transcript.trim().length > 0) {
          const merged = mergeVoiceTranscript(
            baseTextRef.current,
            transcript,
            maxLengthRef.current
          );
          onChangeTextRef.current(merged);
        }
      },
      onError: event => {
        if (sessionIdRef.current !== sessionId) return;
        releaseSession(sessionId);
        const mapped = mapSpeechErrorMessage(event?.error, tRef.current);
        if (mapped) {
          showTransientError(mapped);
        }
      },
      onEnd: () => {
        if (sessionIdRef.current !== sessionId) return;
        releaseSession(sessionId);
      },
    });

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
  }, [
    clearError,
    detachNativeListeners,
    detachWebRecognition,
    forceAbortInternal,
    releaseSession,
    resolvedLocale,
    showTransientError,
  ]);

  const toggleListening = useCallback(async () => {
    if (isListening) {
      stopListening();
    } else {
      await startListening();
    }
  }, [isListening, startListening, stopListening]);

  const cycleVoiceLocale = useCallback((): IndianSpeechLocale => {
    if (activeSession) {
      activeSession.forceStop();
    } else if (sessionIdRef.current !== null) {
      forceAbortInternal();
    }
    return activeContext.cycleVoiceLocale();
  }, [activeContext, forceAbortInternal]);

  const setVoiceLocale = useCallback(
    (next: IndianSpeechLocale) => {
      if (activeSession) {
        activeSession.forceStop();
      } else if (sessionIdRef.current !== null) {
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
