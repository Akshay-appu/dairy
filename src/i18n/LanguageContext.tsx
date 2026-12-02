import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { copy, Copy, Language } from './copy';
import { getSpeechLocale } from './languageUtils';
import {
  detectRegionLanguage,
  getOrderedLanguages,
  getOrderedVoiceLocales,
  languageToVoiceLocale,
  loadCachedRegionLanguage,
  normalizeVoiceLocale,
  type SupportedLanguageCode,
  type VoiceLocale,
} from '../services/regionLanguage';

export type VoiceSpeechLocale = VoiceLocale;

export const VOICE_LOCALE_STORAGE_KEY = '@bhoomi_voice_locale_v1';

export const VOICE_LOCALE_CYCLE: readonly VoiceSpeechLocale[] = [
  'en-IN',
  'kn-IN',
  'te-IN',
  'ta-IN',
  'ml-IN',
  'hi-IN',
];

export function normalizeVoiceSpeechLocale(
  raw: string | null | undefined
): VoiceSpeechLocale | null {
  return normalizeVoiceLocale(raw);
}

export function getNextVoiceSpeechLocale(
  current: VoiceSpeechLocale,
  ordered: readonly VoiceSpeechLocale[] = VOICE_LOCALE_CYCLE
): VoiceSpeechLocale {
  const list = ordered.length > 0 ? ordered : VOICE_LOCALE_CYCLE;
  const idx = list.indexOf(current);
  return list[(idx + 1) % list.length];
}

export interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  locale: string;
  voiceLocale: VoiceSpeechLocale;
  setVoiceLocale: (next: VoiceSpeechLocale) => void;
  cycleVoiceLocale: () => VoiceSpeechLocale;
  priorityLang: SupportedLanguageCode;
  detectedStateName: string | null;
  orderedLanguages: SupportedLanguageCode[];
  orderedVoiceLocales: VoiceSpeechLocale[];
  t: Copy;
}

const defaultContextValue: LanguageContextValue = {
  language: 'en',
  setLanguage: () => {},
  locale: 'en-IN',
  voiceLocale: 'kn-IN',
  setVoiceLocale: () => {},
  cycleVoiceLocale: () => 'kn-IN',
  priorityLang: 'kn',
  detectedStateName: null,
  orderedLanguages: getOrderedLanguages('kn'),
  orderedVoiceLocales: getOrderedVoiceLocales('kn'),
  t: copy.en,
};

export const LanguageContext = createContext<LanguageContextValue>(defaultContextValue);

export function LanguageProvider({
  language,
  setLanguage,
  farmProfileState,
  children,
}: {
  language: Language;
  setLanguage: (lang: Language) => void;
  farmProfileState?: string | null;
  children: ReactNode;
}) {
  const t = copy[language] ?? copy.en;
  const locale = getSpeechLocale(language);

  // User's explicitly chosen voice dictation locale (persisted in AsyncStorage / localStorage).
  const [storedVoiceLocale, setStoredVoiceLocale] = useState<VoiceSpeechLocale | null>(null);
  const [voicePrefLoaded, setVoicePrefLoaded] = useState(false);

  // Location-detected regional language (English stays the default UI language).
  const [priorityLang, setPriorityLang] = useState<SupportedLanguageCode>('kn');
  const [detectedStateName, setDetectedStateName] = useState<string | null>(null);
  const [regionDetected, setRegionDetected] = useState(false);

  // Load persisted manual voice locale preference
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(VOICE_LOCALE_STORAGE_KEY)
      .then(saved => {
        if (!alive) return;
        const normalized = normalizeVoiceSpeechLocale(saved);
        if (normalized) {
          setStoredVoiceLocale(normalized);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setVoicePrefLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Detect user's Indian state on launch (cache-first + GPS reverse geocode + offline bounding box)
  useEffect(() => {
    let alive = true;
    void loadCachedRegionLanguage()
      .then(cached => {
        if (!alive || !cached) return;
        setPriorityLang(cached.priorityLang);
        setDetectedStateName(cached.stateName);
        setRegionDetected(true);
      })
      .catch(() => {});

    void detectRegionLanguage({ farmProfileState })
      .then(detected => {
        if (!alive) return;
        setPriorityLang(detected.priorityLang);
        setDetectedStateName(detected.stateName);
        setRegionDetected(true);
      })
      .catch(() => {
        if (alive) setRegionDetected(true);
      });

    return () => {
      alive = false;
    };
  }, [farmProfileState]);

  const orderedLanguages = useMemo(
    () => getOrderedLanguages(priorityLang),
    [priorityLang]
  );

  const orderedVoiceLocales = useMemo(
    () => getOrderedVoiceLocales(priorityLang),
    [priorityLang]
  );

  // On first launch (when user has NOT manually picked a voiceLocale yet),
  // automatically pre-select the detected state's voiceLocale while keeping app UI in English.
  const voiceLocale: VoiceSpeechLocale =
    storedVoiceLocale ??
    (voicePrefLoaded && regionDetected
      ? languageToVoiceLocale(priorityLang)
      : languageToVoiceLocale(priorityLang) ?? normalizeVoiceSpeechLocale(locale) ?? 'en-IN');

  const setVoiceLocale = (next: VoiceSpeechLocale) => {
    setStoredVoiceLocale(next);
    void AsyncStorage.setItem(VOICE_LOCALE_STORAGE_KEY, next).catch(() => {});
  };

  const cycleVoiceLocale = (): VoiceSpeechLocale => {
    const next = getNextVoiceSpeechLocale(voiceLocale, orderedVoiceLocales);
    setStoredVoiceLocale(next);
    void AsyncStorage.setItem(VOICE_LOCALE_STORAGE_KEY, next).catch(() => {});
    return next;
  };

  const value: LanguageContextValue = {
    language,
    setLanguage,
    locale,
    voiceLocale,
    setVoiceLocale,
    cycleVoiceLocale,
    priorityLang,
    detectedStateName,
    orderedLanguages,
    orderedVoiceLocales,
    t,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useActiveLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
