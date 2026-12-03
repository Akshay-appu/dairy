import React, { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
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
import type { VaaniLang } from '../vaani/types';

export type VoiceSpeechLocale = VoiceLocale;

export const VOICE_LOCALE_STORAGE_KEY = '@bhoomi_voice_locale_v1';
export const MANUAL_LANG_OVERRIDE_KEY = '@bhoomi_manual_lang_override_v1';
export const MANUAL_APP_LANG_KEY = '@bhoomi_manual_app_lang_v1';
export const MANUAL_VAANI_LANG_KEY = '@bhoomi_manual_vaani_lang_v1';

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

export function languageToVaaniLang(code: Language): VaaniLang {
  switch (code) {
    case 'kn':
      return 'kn-IN';
    case 'te':
      return 'te-IN';
    case 'ta':
      return 'ta-IN';
    case 'ml':
      return 'ml-IN';
    case 'hi':
      return 'hi-IN';
    default:
      return 'en-IN';
  }
}

export function vaaniLangToLanguage(lang: VaaniLang): Language {
  switch (lang) {
    case 'kn-IN':
      return 'kn';
    case 'te-IN':
      return 'te';
    case 'ta-IN':
      return 'ta';
    case 'ml-IN':
      return 'ml';
    case 'hi-IN':
      return 'hi';
    default:
      return 'en';
  }
}

export function getLocalizedBrandTitle(language: Language, vaaniLang: VaaniLang): string {
  if (vaaniLang === 'kn-en') return 'BS VAANI · ವಾಣಿ';
  return copy[language]?.brandName || 'BS VAANI';
}

export function getLocalizedVaaniTabLabel(language: Language, vaaniLang: VaaniLang): string {
  if (vaaniLang === 'kn-en') return 'Vaani · ವಾಣಿ';
  return copy[language]?.vaani || 'Vaani';
}

export interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  vaaniLang: VaaniLang;
  setVaaniLang: (lang: VaaniLang) => void;
  applyAutoDetectedLanguage: (lang: Language, stateName?: string | null) => void;
  manualLanguageOverride: boolean;
  setManualLanguageOverride: (override: boolean) => void;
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
  vaaniLang: 'en-IN',
  setVaaniLang: () => {},
  applyAutoDetectedLanguage: () => {},
  manualLanguageOverride: false,
  setManualLanguageOverride: () => {},
  locale: 'en-IN',
  voiceLocale: 'en-IN',
  setVoiceLocale: () => {},
  cycleVoiceLocale: () => 'en-IN',
  priorityLang: 'en',
  detectedStateName: null,
  orderedLanguages: getOrderedLanguages('en'),
  orderedVoiceLocales: getOrderedVoiceLocales('en'),
  t: copy.en,
};

export const LanguageContext = createContext<LanguageContextValue>(defaultContextValue);

export function LanguageProvider({
  language,
  setLanguage: rawSetLanguage,
  vaaniLang: propVaaniLang,
  setVaaniLang: rawSetVaaniLang,
  farmProfileState,
  children,
}: {
  language: Language;
  setLanguage: (lang: Language) => void;
  vaaniLang?: VaaniLang;
  setVaaniLang?: (lang: VaaniLang) => void;
  farmProfileState?: string | null;
  children: ReactNode;
}) {
  const t = copy[language] ?? copy.en;
  const locale = getSpeechLocale(language);

  const [internalVaaniLang, setInternalVaaniLang] = useState<VaaniLang>(() =>
    languageToVaaniLang(language)
  );
  const vaaniLang = propVaaniLang ?? internalVaaniLang;
  const updateVaaniLang = rawSetVaaniLang ?? setInternalVaaniLang;

  const [storedVoiceLocale, setStoredVoiceLocale] = useState<VoiceSpeechLocale | null>(null);
  const [voicePrefLoaded, setVoicePrefLoaded] = useState(false);
  const [manualLanguageOverride, setManualOverrideState] = useState(false);
  const manualOverrideRef = useRef(false);

  // Default before GPS resolves or if GPS is denied: English ('en')
  const [priorityLang, setPriorityLang] = useState<SupportedLanguageCode>('en');
  const [detectedStateName, setDetectedStateName] = useState<string | null>(null);
  const [regionDetected, setRegionDetected] = useState(false);

  const setManualLanguageOverride = (next: boolean) => {
    manualOverrideRef.current = next;
    setManualOverrideState(next);
    void AsyncStorage.setItem(MANUAL_LANG_OVERRIDE_KEY, next ? 'true' : 'false').catch(() => {});
  };

  // Manual user language selection from top dropdown / settings locks preference
  // and immediately syncs BOTH app language and Vaani language.
  const setLanguage = (next: Language) => {
    setManualLanguageOverride(true);
    rawSetLanguage(next);
    const nextVaani = languageToVaaniLang(next);
    updateVaaniLang(nextVaani);
    const nextVoice = languageToVoiceLocale(next);
    setStoredVoiceLocale(nextVoice);
    void AsyncStorage.multiSet([
      [VOICE_LOCALE_STORAGE_KEY, nextVoice],
      [MANUAL_APP_LANG_KEY, next],
      [MANUAL_VAANI_LANG_KEY, nextVaani],
    ]).catch(() => {});
  };

  // Manual selection from Vaani's 7 language pills (including 'kn-en')
  const setVaaniLang = (next: VaaniLang) => {
    setManualLanguageOverride(true);
    updateVaaniLang(next);
    const mappedApp = vaaniLangToLanguage(next);
    rawSetLanguage(mappedApp);
    const nextVoice = languageToVoiceLocale(mappedApp);
    setStoredVoiceLocale(nextVoice);
    void AsyncStorage.multiSet([
      [VOICE_LOCALE_STORAGE_KEY, nextVoice],
      [MANUAL_APP_LANG_KEY, mappedApp],
      [MANUAL_VAANI_LANG_KEY, next],
    ]).catch(() => {});
  };

  // Automatic GPS state-based language switch (updates entire app + Vaani simultaneously)
  const applyAutoDetectedLanguage = (next: Language, stateName?: string | null) => {
    rawSetLanguage(next);
    updateVaaniLang(languageToVaaniLang(next));
    setPriorityLang(next);
    if (stateName !== undefined) {
      setDetectedStateName(stateName);
    }
    const nextVoice = languageToVoiceLocale(next);
    setStoredVoiceLocale(nextVoice);
    void AsyncStorage.setItem(VOICE_LOCALE_STORAGE_KEY, nextVoice).catch(() => {});
  };

  const updateVaaniLangRef = useRef(updateVaaniLang);
  useEffect(() => {
    updateVaaniLangRef.current = updateVaaniLang;
  });

  // Load persisted voice locale + manual override flag, then run GPS region detection
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [savedVoice, savedOverride, savedAppLang, savedVaaniLang, cached] = await Promise.all([
        AsyncStorage.getItem(VOICE_LOCALE_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(MANUAL_LANG_OVERRIDE_KEY).catch(() => null),
        AsyncStorage.getItem(MANUAL_APP_LANG_KEY).catch(() => null),
        AsyncStorage.getItem(MANUAL_VAANI_LANG_KEY).catch(() => null),
        loadCachedRegionLanguage().catch(() => null),
      ]);
      if (!alive) return;

      const isManual = savedOverride === 'true';
      manualOverrideRef.current = isManual;
      setManualOverrideState(isManual);

      if (isManual) {
        if (savedAppLang && (savedAppLang in copy)) {
          rawSetLanguage(savedAppLang as Language);
        }
        const validVaani: VaaniLang[] = ['en-IN', 'kn-IN', 'kn-en', 'te-IN', 'ta-IN', 'ml-IN', 'hi-IN'];
        if (savedVaaniLang && validVaani.includes(savedVaaniLang as VaaniLang)) {
          updateVaaniLangRef.current(savedVaaniLang as VaaniLang);
        } else if (savedAppLang && (savedAppLang in copy)) {
          updateVaaniLangRef.current(languageToVaaniLang(savedAppLang as Language));
        }
      }

      const normalizedVoice = normalizeVoiceSpeechLocale(savedVoice);
      if (normalizedVoice) {
        setStoredVoiceLocale(normalizedVoice);
      }
      setVoicePrefLoaded(true);

      if (cached) {
        setPriorityLang(cached.priorityLang);
        setDetectedStateName(cached.stateName);
        setRegionDetected(true);
      }

      try {
        const detected = await detectRegionLanguage({ farmProfileState });
        if (!alive) return;
        setPriorityLang(detected.priorityLang);
        setDetectedStateName(detected.stateName);
        setRegionDetected(true);

        // Automatically switch app-wide + Vaani language on real GPS resolution unless manually overridden
        if (
          !manualOverrideRef.current &&
          (detected.source === 'reverse_geocode' || detected.source === 'bounding_box')
        ) {
          rawSetLanguage(detected.priorityLang);
          updateVaaniLangRef.current(languageToVaaniLang(detected.priorityLang));
          const autoVoice = languageToVoiceLocale(detected.priorityLang);
          setStoredVoiceLocale(autoVoice);
        }
      } catch {
        if (alive) setRegionDetected(true);
      }
    })();

    return () => {
      alive = false;
    };
  }, [farmProfileState, rawSetLanguage]);

  const orderedLanguages = useMemo(
    () => getOrderedLanguages(priorityLang),
    [priorityLang]
  );

  const orderedVoiceLocales = useMemo(
    () => getOrderedVoiceLocales(priorityLang),
    [priorityLang]
  );

  const voiceLocale: VoiceSpeechLocale =
    storedVoiceLocale ??
    (voicePrefLoaded && regionDetected
      ? languageToVoiceLocale(priorityLang)
      : normalizeVoiceSpeechLocale(locale) ?? 'en-IN');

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
    vaaniLang,
    setVaaniLang,
    applyAutoDetectedLanguage,
    manualLanguageOverride,
    setManualLanguageOverride,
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
