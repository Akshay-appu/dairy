import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { VaaniLang, VaaniRole } from './types';

export const VAANI_PREFS_STORAGE_KEY = '@bs_vaani_prefs_v1';

/**
 * Default Hands-Free Launch to ON on native Android/iOS (so "Hey Google, open BS Vaani"
 * works immediately out of the box), and OFF on Web (respecting browser autoplay rules).
 */
export const DEFAULT_AUTO_LISTEN_ON_OPEN = Platform.OS !== 'web';

export interface VaaniSavedReminder {
  id: string;
  title: string;
  detail: string;
  recommendedTime: string;
  scheduledAtIso: string;
}

export interface VaaniPreferences {
  selectedLang?: VaaniLang;
  selectedRole: VaaniRole;
  autoSpeak: boolean;
  autoListenOnOpen: boolean;
  slowSpeech: boolean;
  largeText: boolean;
  savedReminders: VaaniSavedReminder[];
  updatedAt: string;
}

const DEFAULT_VAANI_PREFS: VaaniPreferences = {
  selectedRole: 'farmer',
  autoSpeak: true,
  autoListenOnOpen: DEFAULT_AUTO_LISTEN_ON_OPEN,
  slowSpeech: false,
  largeText: false,
  savedReminders: [],
  updatedAt: '',
};

const VALID_LANGS: VaaniLang[] = ['en-IN', 'kn-IN', 'kn-en', 'te-IN', 'ta-IN', 'ml-IN', 'hi-IN'];
const VALID_ROLES: VaaniRole[] = ['farmer', 'retail', 'wholesaler', 'market', 'customer'];

export function sanitizeVaaniPreferences(raw: unknown): VaaniPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_VAANI_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const selectedLang =
    typeof obj.selectedLang === 'string' && VALID_LANGS.includes(obj.selectedLang as VaaniLang)
      ? (obj.selectedLang as VaaniLang)
      : undefined;
  const selectedRole =
    typeof obj.selectedRole === 'string' && VALID_ROLES.includes(obj.selectedRole as VaaniRole)
      ? (obj.selectedRole as VaaniRole)
      : 'farmer';
  const savedReminders: VaaniSavedReminder[] = Array.isArray(obj.savedReminders)
    ? obj.savedReminders
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .slice(0, 20)
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `rem-${idx}`,
          title: typeof item.title === 'string' ? item.title : '',
          detail: typeof item.detail === 'string' ? item.detail : '',
          recommendedTime: typeof item.recommendedTime === 'string' ? item.recommendedTime : '',
          scheduledAtIso: typeof item.scheduledAtIso === 'string' ? item.scheduledAtIso : '',
        }))
        .filter((r) => Boolean(r.title))
    : [];

  return {
    ...(selectedLang ? { selectedLang } : {}),
    selectedRole,
    autoSpeak: typeof obj.autoSpeak === 'boolean' ? obj.autoSpeak : true,
    autoListenOnOpen:
      typeof obj.autoListenOnOpen === 'boolean'
        ? obj.autoListenOnOpen
        : DEFAULT_AUTO_LISTEN_ON_OPEN,
    slowSpeech: typeof obj.slowSpeech === 'boolean' ? obj.slowSpeech : false,
    largeText: typeof obj.largeText === 'boolean' ? obj.largeText : false,
    savedReminders,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
  };
}

export async function loadVaaniPreferences(): Promise<VaaniPreferences> {
  try {
    const raw = await AsyncStorage.getItem(VAANI_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VAANI_PREFS };
    return sanitizeVaaniPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_VAANI_PREFS };
  }
}

export async function saveVaaniPreferences(
  patch: Partial<VaaniPreferences>
): Promise<VaaniPreferences> {
  const current = await loadVaaniPreferences();
  const merged = sanitizeVaaniPreferences({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  try {
    await AsyncStorage.setItem(VAANI_PREFS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Non-fatal storage error
  }
  return merged;
}

export async function restoreVaaniPreferences(raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') return;
  const sanitized = sanitizeVaaniPreferences(raw);
  try {
    await AsyncStorage.setItem(VAANI_PREFS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Non-fatal storage error
  }
}

export async function recordVaaniReminder(reminder: {
  title: string;
  detail: string;
  recommendedTime: string;
}): Promise<VaaniPreferences> {
  const current = await loadVaaniPreferences();
  const nextEntry: VaaniSavedReminder = {
    id: `vaani-rem-${Date.now()}`,
    title: reminder.title,
    detail: reminder.detail,
    recommendedTime: reminder.recommendedTime,
    scheduledAtIso: new Date().toISOString(),
  };
  const deduped = [
    nextEntry,
    ...current.savedReminders.filter(
      (r) => r.title !== reminder.title || r.recommendedTime !== reminder.recommendedTime
    ),
  ].slice(0, 20);
  return saveVaaniPreferences({ savedReminders: deduped });
}
