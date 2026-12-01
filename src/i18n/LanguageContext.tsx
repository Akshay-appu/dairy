import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { copy, Copy, Language } from './copy';
import { getSpeechLocale } from './languageUtils';

export type VoiceSpeechLocale = 'en-IN' | 'kn-IN' | 'hi-IN';

export const VOICE_LOCALE_STORAGE_KEY = '@bhoomi_voice_locale_v1';

export const VOICE_LOCALE_CYCLE: readonly VoiceSpeechLocale[] = [
  'en-IN',
  'kn-IN',
  'hi-IN',
];

export function normalizeVoiceSpeechLocale(raw: string | null | undefined): VoiceSpeechLocale | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'kn' || clean === 'kn-in' || clean.startsWith('kn-')) return 'kn-IN';
  if (clean === 'hi' || clean === 'hi-in' || clean.startsWith('hi-')) return 'hi-IN';
  if (clean === 'en' || clean === 'en-in' || clean.startsWith('en-')) return 'en-IN';
  return null;
}

export function getNextVoiceSpeechLocale(current: VoiceSpeechLocale): VoiceSpeechLocale {
  const idx = VOICE_LOCALE_CYCLE.indexOf(current);
  return VOICE_LOCALE_CYCLE[(idx + 1) % VOICE_LOCALE_CYCLE.length];
}

export interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  locale: string;
  voiceLocale: VoiceSpeechLocale;
  setVoiceLocale: (next: VoiceSpeechLocale) => void;
  cycleVoiceLocale: () => VoiceSpeechLocale;
  t: Copy;
}

const defaultContextValue: LanguageContextValue = {
  language: 'en',
  setLanguage: () => {},
  locale: 'en-IN',
  voiceLocale: 'en-IN',
  setVoiceLocale: () => {},
  cycleVoiceLocale: () => 'kn-IN',
  t: copy.en,
};

export const LanguageContext = createContext<LanguageContextValue>(defaultContextValue);

export function LanguageProvider({
  language,
  setLanguage,
  children,
}: {
  language: Language;
  setLanguage: (lang: Language) => void;
  children: ReactNode;
}) {
  const t = copy[language] ?? copy.en;
  const locale = getSpeechLocale(language);

  // Independent voice dictation locale persisted in AsyncStorage / localStorage.
  // Until the user explicitly picks one, it gracefully falls back to the UI language's locale.
  const [storedVoiceLocale, setStoredVoiceLocale] = useState<VoiceSpeechLocale | null>(null);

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
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const voiceLocale: VoiceSpeechLocale =
    storedVoiceLocale ?? normalizeVoiceSpeechLocale(locale) ?? 'en-IN';

  const setVoiceLocale = (next: VoiceSpeechLocale) => {
    setStoredVoiceLocale(next);
    void AsyncStorage.setItem(VOICE_LOCALE_STORAGE_KEY, next).catch(() => {});
  };

  const cycleVoiceLocale = (): VoiceSpeechLocale => {
    const next = getNextVoiceSpeechLocale(voiceLocale);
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
