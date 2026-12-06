import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Vibration } from 'react-native';
import type { VaaniLang } from '../vaani/types';
import { unlockWebAudio } from '../vaani/voiceService';

export type AlarmRingtoneId =
  | 'temple_bell'
  | 'mandi_bell'
  | 'dawn_flute'
  | 'urgent_pulse'
  | 'voice_only'
  | 'device_default'
  | 'vibrate_silent';

export const DEFAULT_ALARM_RINGTONE_ID: AlarmRingtoneId = 'temple_bell';
export const DEFAULT_RINGTONE_STORAGE_KEY = 'bs_default_alarm_ringtone';

export const ALARM_RINGTONE_IDS: AlarmRingtoneId[] = [
  'temple_bell',
  'mandi_bell',
  'dawn_flute',
  'urgent_pulse',
  'voice_only',
  'device_default',
  'vibrate_silent',
];

const VALID_RINGTONES = new Set<string>(ALARM_RINGTONE_IDS);

export function normalizeAlarmRingtoneId(raw: unknown): AlarmRingtoneId {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_RINGTONES.has(s) ? (s as AlarmRingtoneId) : DEFAULT_ALARM_RINGTONE_ID;
}

export interface AlarmRingtoneProfile {
  id: AlarmRingtoneId;
  icon:
    | 'notifications-outline'
    | 'megaphone-outline'
    | 'musical-notes-outline'
    | 'alert-circle-outline'
    | 'mic-outline'
    | 'phone-portrait-outline'
    | 'volume-mute-outline';
  channelId:
    | 'bs_alarm_temple'
    | 'bs_alarm_mandi'
    | 'bs_alarm_dawn'
    | 'bs_alarm_urgent'
    | 'bs_alarm_default'
    | 'bs_alarm_vibrate';
  vibrationPattern: number[];
  soundMode: 'custom_alarm' | 'system_default' | 'silent';
}

export const ALARM_RINGTONE_PROFILES: Record<AlarmRingtoneId, AlarmRingtoneProfile> = {
  temple_bell: {
    id: 'temple_bell',
    icon: 'notifications-outline',
    channelId: 'bs_alarm_temple',
    vibrationPattern: [0, 500, 220, 650],
    soundMode: 'custom_alarm',
  },
  mandi_bell: {
    id: 'mandi_bell',
    icon: 'megaphone-outline',
    channelId: 'bs_alarm_mandi',
    vibrationPattern: [0, 280, 120, 280, 120, 520],
    soundMode: 'custom_alarm',
  },
  dawn_flute: {
    id: 'dawn_flute',
    icon: 'musical-notes-outline',
    channelId: 'bs_alarm_dawn',
    vibrationPattern: [0, 240, 200, 260],
    soundMode: 'system_default',
  },
  urgent_pulse: {
    id: 'urgent_pulse',
    icon: 'alert-circle-outline',
    channelId: 'bs_alarm_urgent',
    vibrationPattern: [0, 200, 90, 200, 90, 200, 90, 480],
    soundMode: 'custom_alarm',
  },
  voice_only: {
    id: 'voice_only',
    icon: 'mic-outline',
    channelId: 'bs_alarm_default',
    vibrationPattern: [0, 200],
    soundMode: 'system_default',
  },
  device_default: {
    id: 'device_default',
    icon: 'phone-portrait-outline',
    channelId: 'bs_alarm_default',
    vibrationPattern: [0, 450, 250, 450],
    soundMode: 'system_default',
  },
  vibrate_silent: {
    id: 'vibrate_silent',
    icon: 'volume-mute-outline',
    channelId: 'bs_alarm_vibrate',
    vibrationPattern: [0, 380, 180, 380, 180, 520],
    soundMode: 'silent',
  },
};

export interface AlarmRingtoneUiStrings {
  sectionTitle: string;
  defaultToneHint: string;
  toneForNewAlarm: string;
  previewLabel: string;
  stopLabel: string;
  labels: Record<AlarmRingtoneId, string>;
}

const RINGTONE_UI: Record<VaaniLang, AlarmRingtoneUiStrings> = {
  'en-IN': {
    sectionTitle: 'Alarm Ringtone',
    defaultToneHint: 'Default tone for new role alarms (tap speaker to preview)',
    toneForNewAlarm: 'Ringtone for this alarm',
    previewLabel: 'Preview',
    stopLabel: 'Stop',
    labels: {
      temple_bell: 'Morning Temple Bell',
      mandi_bell: 'APMC Mandi Auction Bell',
      dawn_flute: 'Gentle Dawn Chime',
      urgent_pulse: 'Urgent Alert Pulse',
      voice_only: 'BS Vaani Voice Only',
      device_default: 'System Default Tone',
      vibrate_silent: 'Vibrate / Silent Only',
    },
  },
  'kn-IN': {
    sectionTitle: 'ಅಲಾರಂ ರಿಂಗ್‌ಟೋನ್',
    defaultToneHint: 'ಹೊಸ ಅಲಾರಂಗಳಿಗೆ ಡೀಫಾಲ್ಟ್ ಧ್ವನಿ (ಕೇಳಲು ಸ್ಪೀಕರ್ ಒತ್ತಿ)',
    toneForNewAlarm: 'ಈ ಅಲಾರಂ ರಿಂಗ್‌ಟೋನ್',
    previewLabel: 'ಕೇಳಿ',
    stopLabel: 'ನಿಲ್ಲಿಸಿ',
    labels: {
      temple_bell: 'ಬೆಳಗಿನ ದೇವಸ್ಥಾನದ ಗಂಟೆ',
      mandi_bell: 'APMC ಮಂಡಿ ಹರಾಜು ಗಂಟೆ',
      dawn_flute: 'ಮೃದು ಮುಂಜಾನೆ ನಾದ',
      urgent_pulse: 'ತುರ್ತು ಎಚ್ಚರಿಕೆ ಧ್ವನಿ',
      voice_only: 'BS ವಾಣಿ ಧ್ವನಿ ಮಾತ್ರ',
      device_default: 'ಫೋನ್ ಡೀಫಾಲ್ಟ್ ಧ್ವನಿ',
      vibrate_silent: 'ವೈಬ್ರೇಟ್ / ಸೈಲೆಂಟ್ ಮಾತ್ರ',
    },
  },
  'kn-en': {
    sectionTitle: 'Alarm Ringtone',
    defaultToneHint: 'Hosa alarm galige default tone (preview ge speaker otti)',
    toneForNewAlarm: 'Ee alarm ringtone',
    previewLabel: 'Keli',
    stopLabel: 'Stop',
    labels: {
      temple_bell: 'Belagina Temple Bell',
      mandi_bell: 'APMC Mandi Auction Bell',
      dawn_flute: 'Soft Dawn Chime',
      urgent_pulse: 'Urgent Alert Pulse',
      voice_only: 'BS Vaani Voice Only',
      device_default: 'Phone Default Tone',
      vibrate_silent: 'Vibrate / Silent Only',
    },
  },
  'te-IN': {
    sectionTitle: 'అలారం రింగ్‌టోన్',
    defaultToneHint: 'కొత్త అలారాలకు డిఫాల్ట్ టోన్ (వినడానికి స్పీకర్ నొక్కండి)',
    toneForNewAlarm: 'ఈ అలారం రింగ్‌టోన్',
    previewLabel: 'వినండి',
    stopLabel: 'ఆపండి',
    labels: {
      temple_bell: 'ఉదయం ఆలయ గంట',
      mandi_bell: 'APMC మండీ వేలం గంట',
      dawn_flute: 'మృదువైన ఉదయపు నాదం',
      urgent_pulse: 'అత్యవసర హెచ్చరిక శబ్దం',
      voice_only: 'BS వాణి వాయిస్ మాత్రమే',
      device_default: 'ఫోన్ డిఫాల్ట్ టోన్',
      vibrate_silent: 'వైబ్రేట్ / సైలెంట్ మాత్రమే',
    },
  },
  'ta-IN': {
    sectionTitle: 'அலாரம் ரிங்டோன்',
    defaultToneHint: 'புதிய அலாரங்களுக்கு இயல்பு ஒலி (கேட்க ஸ்பீக்கரைத் தட்டவும்)',
    toneForNewAlarm: 'இந்த அலாரம் ரிங்டோன்',
    previewLabel: 'கேள்',
    stopLabel: 'நிறுத்து',
    labels: {
      temple_bell: 'காலை கோவில் மணி',
      mandi_bell: 'APMC மண்டி ஏல மணி',
      dawn_flute: 'மென்மையான அதிகாலை ஒலி',
      urgent_pulse: 'அவசர எச்சரிக்கை ஒலி',
      voice_only: 'BS வாணி குரல் மட்டும்',
      device_default: 'கணினி இயல்பு ஒலி',
      vibrate_silent: 'அதிர்வு / அமைதி மட்டும்',
    },
  },
  'ml-IN': {
    sectionTitle: 'അലാറം റിംഗ്‌ടോൺ',
    defaultToneHint: 'പുതിയ അലാറങ്ങൾക്കുള്ള സ്ഥിര ശബ്ദം (കേൾക്കാൻ സ്പീക്കർ അമർത്തുക)',
    toneForNewAlarm: 'ഈ അലാറത്തിന്റെ റിംഗ്‌ടോൺ',
    previewLabel: 'കേൾക്കൂ',
    stopLabel: 'നിർത്തുക',
    labels: {
      temple_bell: 'പ്രഭാത ക്ഷേത്രമണി',
      mandi_bell: 'APMC മണ്ടി ലേലമണി',
      dawn_flute: 'മൃദു പ്രഭാത നാദം',
      urgent_pulse: 'അടിയന്തര മുന്നറിയിപ്പ് ശബ്ദം',
      voice_only: 'BS വാണി ശബ്ദം മാത്രം',
      device_default: 'സിസ്റ്റം ഡിഫോൾട്ട് ടോൺ',
      vibrate_silent: 'വൈബ്രേറ്റ് / സൈലന്റ് മാത്രം',
    },
  },
  'hi-IN': {
    sectionTitle: 'अलार्म रिंगटोन',
    defaultToneHint: 'नए अलार्म के लिए डिफ़ॉल्ट टोन (सुनने के लिए स्पीकर दबाएँ)',
    toneForNewAlarm: 'इस अलार्म की रिंगटोन',
    previewLabel: 'सुनें',
    stopLabel: 'रोकें',
    labels: {
      temple_bell: 'सुबह मंदिर की घंटी',
      mandi_bell: 'APMC मंडी नीलामी घंटी',
      dawn_flute: 'मधुर भोर की धुन',
      urgent_pulse: 'तुरंत अलर्ट पल्स',
      voice_only: 'केवल BS वाणी आवाज़',
      device_default: 'सिस्टम डिफ़ॉल्ट टोन',
      vibrate_silent: 'केवल वाइब्रेट / साइलेंट',
    },
  },
};

export function getAlarmRingtoneUiStrings(lang: VaaniLang): AlarmRingtoneUiStrings {
  return RINGTONE_UI[lang] || RINGTONE_UI['en-IN'];
}

export async function loadDefaultAlarmRingtone(): Promise<AlarmRingtoneId> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      const localVal = window.localStorage.getItem(DEFAULT_RINGTONE_STORAGE_KEY);
      if (localVal) return normalizeAlarmRingtoneId(localVal);
    }
    const stored = await AsyncStorage.getItem(DEFAULT_RINGTONE_STORAGE_KEY);
    return normalizeAlarmRingtoneId(stored);
  } catch {
    return DEFAULT_ALARM_RINGTONE_ID;
  }
}

export async function saveDefaultAlarmRingtone(id: AlarmRingtoneId): Promise<AlarmRingtoneId> {
  const safe = normalizeAlarmRingtoneId(id);
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEFAULT_RINGTONE_STORAGE_KEY, safe);
    }
    await AsyncStorage.setItem(DEFAULT_RINGTONE_STORAGE_KEY, safe);
  } catch {
    // Non-fatal storage error
  }
  return safe;
}

// --- Offline Web AudioContext Synthesizer & Preview Guard ---

interface WebSynthCtx {
  state: string;
  currentTime: number;
  destination: unknown;
  resume: () => Promise<void>;
  createOscillator: () => {
    type: string;
    frequency: { setValueAtTime: (val: number, time: number) => void };
    connect: (node: unknown) => void;
    start: (time?: number) => void;
    stop: (time?: number) => void;
    disconnect?: () => void;
  };
  createGain: () => {
    gain: {
      setValueAtTime: (val: number, time: number) => void;
      linearRampToValueAtTime: (val: number, time: number) => void;
      exponentialRampToValueAtTime: (val: number, time: number) => void;
    };
    connect: (node: unknown) => void;
    disconnect?: () => void;
  };
}

let sharedChimeCtx: WebSynthCtx | null = null;
let activePreviewToken = 0;
let activePreviewEndTimer: ReturnType<typeof setTimeout> | null = null;
let activeOscillators: { stop: (t?: number) => void; disconnect?: () => void }[] = [];

function getWebChimeContext(): WebSynthCtx | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  if (sharedChimeCtx) return sharedChimeCtx;
  const win = window as unknown as {
    AudioContext?: new () => WebSynthCtx;
    webkitAudioContext?: new () => WebSynthCtx;
  };
  const Ctor = win.AudioContext || win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedChimeCtx = new Ctor();
    return sharedChimeCtx;
  } catch {
    return null;
  }
}

export function stopAlarmRingtonePreview(): void {
  activePreviewToken += 1;
  if (activePreviewEndTimer) {
    clearTimeout(activePreviewEndTimer);
    activePreviewEndTimer = null;
  }
  const oscs = activeOscillators;
  activeOscillators = [];
  for (const osc of oscs) {
    try {
      osc.stop();
      osc.disconnect?.();
    } catch {
      // ignore already stopped oscillator
    }
  }
  if (Platform.OS !== 'web') {
    try {
      Vibration.cancel();
    } catch {
      // ignore
    }
  }
}

function scheduleTone(
  ctx: WebSynthCtx,
  params: {
    freq: number;
    startOffset: number;
    duration: number;
    peakGain: number;
    type?: 'sine' | 'triangle' | 'square' | 'sawtooth';
  }
): void {
  const now = ctx.currentTime + params.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = params.type ?? 'sine';
  osc.frequency.setValueAtTime(params.freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(params.peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + params.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + params.duration + 0.03);
  activeOscillators.push(osc);
}

/**
 * Plays a crisp offline chime preview for any of the 7 alarm ringtones.
 * On Web: synthesizes pure Web AudioContext melodies with zero external network fetches.
 * On Native: triggers the matching distinct Vibration haptic pattern.
 */
export function playAlarmRingtonePreview(
  ringtoneId: AlarmRingtoneId,
  onFinished?: () => void
): void {
  unlockWebAudio();
  stopAlarmRingtonePreview();
  const token = ++activePreviewToken;
  const safeId = normalizeAlarmRingtoneId(ringtoneId);
  const profile = ALARM_RINGTONE_PROFILES[safeId];

  if (Platform.OS !== 'web') {
    try {
      Vibration.vibrate(profile.vibrationPattern);
    } catch {
      // ignore devices without vibration
    }
    activePreviewEndTimer = setTimeout(() => {
      if (activePreviewToken === token) {
        activePreviewEndTimer = null;
        onFinished?.();
      }
    }, 900);
    return;
  }

  if (safeId === 'vibrate_silent') {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(profile.vibrationPattern);
      }
    } catch {
      // ignore
    }
    activePreviewEndTimer = setTimeout(() => {
      if (activePreviewToken === token) {
        activePreviewEndTimer = null;
        onFinished?.();
      }
    }, 650);
    return;
  }

  if (safeId === 'voice_only') {
    activePreviewEndTimer = setTimeout(() => {
      if (activePreviewToken === token) {
        activePreviewEndTimer = null;
        onFinished?.();
      }
    }, 120);
    return;
  }

  const ctx = getWebChimeContext();
  if (!ctx) {
    onFinished?.();
    return;
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  let totalDurationMs = 1500;

  if (safeId === 'temple_bell') {
    // Warm resonant harmonic morning temple bell struck twice
    const strikes = [0, 0.95];
    for (const s of strikes) {
      scheduleTone(ctx, { freq: 528, startOffset: s, duration: 1.05, peakGain: 0.24, type: 'sine' });
      scheduleTone(ctx, { freq: 1056, startOffset: s, duration: 0.72, peakGain: 0.11, type: 'sine' });
      scheduleTone(ctx, { freq: 1584, startOffset: s, duration: 0.45, peakGain: 0.06, type: 'triangle' });
    }
    totalDurationMs = 2100;
  } else if (safeId === 'mandi_bell') {
    // Bright rhythmic APMC Mandi auction double-ring chime
    const hits = [0, 0.22, 0.72, 0.94];
    for (const h of hits) {
      scheduleTone(ctx, { freq: 880, startOffset: h, duration: 0.24, peakGain: 0.22, type: 'triangle' });
      scheduleTone(ctx, { freq: 1320, startOffset: h, duration: 0.2, peakGain: 0.13, type: 'sine' });
    }
    totalDurationMs = 1350;
  } else if (safeId === 'dawn_flute') {
    // Gentle ascending pentatonic dawn chime (C5 -> D5 -> E5 -> G5 -> A5)
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    notes.forEach((freq, idx) => {
      scheduleTone(ctx, {
        freq,
        startOffset: idx * 0.22,
        duration: 0.55,
        peakGain: 0.16,
        type: 'sine',
      });
    });
    totalDurationMs = 1650;
  } else if (safeId === 'urgent_pulse') {
    // Distinct triple high-contrast alert pulse
    const pulses = [0, 0.28, 0.56];
    for (const p of pulses) {
      scheduleTone(ctx, { freq: 960, startOffset: p, duration: 0.14, peakGain: 0.24, type: 'square' });
      scheduleTone(ctx, { freq: 1280, startOffset: p + 0.11, duration: 0.13, peakGain: 0.2, type: 'triangle' });
    }
    totalDurationMs = 1050;
  } else {
    // device_default: clean dual system chime
    scheduleTone(ctx, { freq: 659.25, startOffset: 0, duration: 0.35, peakGain: 0.2, type: 'sine' });
    scheduleTone(ctx, { freq: 880.0, startOffset: 0.28, duration: 0.55, peakGain: 0.22, type: 'sine' });
    totalDurationMs = 950;
  }

  activePreviewEndTimer = setTimeout(() => {
    if (activePreviewToken === token) {
      activePreviewEndTimer = null;
      activeOscillators = [];
      onFinished?.();
    }
  }, totalDurationMs);
}
