import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { BsVaaniLogo } from '../components/BsVaaniLogo';
import { subscribeDataChanged } from '../db/dataChangeBus';
import { addFinanceEntry } from '../db/financeRepo';
import { Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { scheduleVaaniSprayReminder } from '../services/notifications';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  buildCancelConfirmation,
  clearPendingSlot,
  detectVoiceActionCommand,
} from '../vaani/conversationEngine';
import { saveConfirmedKhataEntry } from '../vaani/khataWitness';
import {
  detectExplicitLanguageSwitch,
  detectUserLanguage,
  isStopListeningCommand,
} from '../vaani/languageDetector';
import {
  getVaaniSavedSnapshot,
  type VaaniSavedSnapshot,
} from '../vaani/localLedgerService';
import {
  DEFAULT_VAANI_LOCATION,
  getUserLocation,
  getVaaniLangNativeBadge,
  loadCachedVaaniLocation,
  localizePlaceLabel,
  mapVaaniLangToAppLang,
} from '../vaani/locationService';
import { saveConfirmedMuddyHandsBundle } from '../vaani/muddyHandsBridge';
import {
  ChatMessage,
  PattiAuditStatus,
  SuggestedFarmLogBundle,
  SuggestedFinanceEntry,
  SuggestedKhataEntry,
  SuggestedReminder,
  TrustBadge,
  VaaniLang,
  VaaniLocation,
  VaaniRole,
} from '../vaani/types';
import {
  processVaaniQuery,
  processVaaniQueryInExactLanguage,
} from '../vaani/vaaniController';
import {
  loadVaaniPreferences,
  recordVaaniReminder,
  saveVaaniPreferences,
} from '../vaani/vaaniPrefs';
import {
  getTestAudioPhrase,
  unlockWebAudio,
  useVaaniVoice,
  VAANI_RATE_NORMAL,
  VAANI_RATE_SLOW,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#1B5E20';
const SOFT_USER_BUBBLE = '#DCF5DF';
const CHAT_CANVAS_BG = '#EEF5EE';

interface VaaniQuickChip {
  id: string;
  label: string;
  query: string;
  icon: keyof typeof Ionicons.glyphMap;
}

interface VaaniUiStrings {
  assistantTitle: string;
  assistantSubtitle: string;
  autoSpeakOn: string;
  autoSpeakOff: string;
  liveTalkOn: string;
  liveTalkOff: string;
  liveTalkPausedSilence: string;
  liveTalkPausedUser: string;
  statusListeningIn: string;
  statusWaitingConfirm: string;
  statusSpeaking: string;
  pauseBtn: string;
  testAudioBtn: string;
  autoListenOn: string;
  autoListenOff: string;
  farmLogCardTitle: string;
  farmLogConfirmBtn: string;
  farmLogSavedBtn: string;
  farmLogSavedToast: string;
  speedSlow: string;
  speedNormal: string;
  largeTextLabel: string;
  stopAudio: string;
  listen: string;
  stop: string;
  share: string;
  shareSlipBtn: string;
  sharedToast: string;
  copiedToast: string;
  sourcesLabel: string;
  setReminderBtn: string;
  reminderSetBtn: string;
  reminderRecommendedPrefix: string;
  reminderNativeConfirm: string;
  reminderPermissionDenied: string;
  reminderWebConfirm: string;
  financeCardTitleExpense: string;
  financeCardTitleIncome: string;
  financeConfirmBtn: string;
  financeSavedBtn: string;
  financeSavedToast: string;
  financeDbUnavailable: string;
  khataCardTitle: string;
  khataConfirmBtn: string;
  khataSavedBtn: string;
  khataSavedToast: string;
  khataSlipBtn: string;
  disambigLabel: string;
  fallbackTryLabel: string;
  recoveryWeatherLabel: string;
  recoveryWeatherQuery: string;
  recoveryMandiLabel: string;
  recoveryMandiQuery: string;
  recoverySchemeLabel: string;
  recoverySchemeQuery: string;
  listeningLabel: string;
  tapToSpeakHint: string;
  inputPlaceholder: string;
  thinkingLabel: string;
  welcomeMessage: string;
  savedStripLabels: {
    galla: string;
    khata: string;
    diary: string;
    rateBook: string;
    tapToHear: string;
    noLogs: string;
    billSingular: string;
    billsLabel: string;
    dueLabel: string;
    logSingular: string;
    logsLabel: string;
    itemsLabel: string;
    exp7dPrefix: string;
  };
  roleLabels: Record<VaaniRole, string>;
  trustLabels: Record<TrustBadge, string>;
  roleChips: Record<VaaniRole, VaaniQuickChip[]>;
}

const LANGUAGE_PILLS: { lang: VaaniLang; label: string }[] = [
  { lang: 'en-IN', label: 'English' },
  { lang: 'kn-IN', label: 'ಕನ್ನಡ' },
  { lang: 'kn-en', label: 'English + ಕನ್ನಡ' },
  { lang: 'te-IN', label: 'తెలుగు' },
  { lang: 'ta-IN', label: 'தமிழ்' },
  { lang: 'ml-IN', label: 'മലയാളം' },
  { lang: 'hi-IN', label: 'हिन्दी' },
];

const ROLE_ORDER: { role: VaaniRole; icon: keyof typeof Ionicons.glyphMap }[] = [
  { role: 'farmer', icon: 'leaf-outline' },
  { role: 'retail', icon: 'storefront-outline' },
  { role: 'wholesaler', icon: 'cube-outline' },
  { role: 'market', icon: 'cart-outline' },
];

const TRUST_BADGE_STYLES: Record<
  TrustBadge,
  { bg: string; border: string; fg: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  ready: { bg: '#E8F5E9', border: '#A5D6A7', fg: '#1B5E20', icon: 'sparkles-outline' },
  live_api: { bg: '#E3F2FD', border: '#90CAF9', fg: '#0D47A1', icon: 'cloud-done-outline' },
  local_ledger: { bg: '#E8F5E9', border: '#A5D6A7', fg: '#1B5E20', icon: 'book-outline' },
  govt_source: { bg: '#EDE7F6', border: '#B39DDB', fg: '#4527A0', icon: 'shield-checkmark-outline' },
  calculator: { bg: '#FFF3E0', border: '#FFCC80', fg: '#E65100', icon: 'calculator-outline' },
  sample_rate: { bg: '#FFF8E1', border: '#FFE082', fg: '#8D6E00', icon: 'pricetag-outline' },
  offline_cache: { bg: '#ECEFF1', border: '#B0BEC5', fg: '#37474F', icon: 'cloud-offline-outline' },
  guardrail: { bg: '#F3F6F4', border: '#CFDCD2', fg: '#455A4B', icon: 'information-circle-outline' },
};

const AUDIT_BANNER_STYLES: Record<
  PattiAuditStatus,
  { bg: string; border: string; fg: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  fair: { bg: '#E8F5E9', border: '#81C784', fg: '#1B5E20', icon: 'shield-checkmark' },
  caution: { bg: '#FFF8E1', border: '#FFB74D', fg: '#B45309', icon: 'warning' },
  high_alert: { bg: '#FFEBEE', border: '#EF9A9A', fg: '#C62828', icon: 'alert-circle' },
};

const BASE_EN_UI: VaaniUiStrings = {
  assistantTitle: 'BS VAANI',
  assistantSubtitle: 'Farm, Shop, Mandi & Market Voice Assistant',
  autoSpeakOn: 'Auto-Speak ON',
  autoSpeakOff: 'Auto-Speak OFF',
  liveTalkOn: 'Live Talk ON',
  liveTalkOff: 'Live Talk OFF',
  liveTalkPausedSilence: 'Live Talk paused after 3 minutes of silence. Tap the mic anytime.',
  liveTalkPausedUser: 'Live Talk paused. Tap the mic anytime to resume.',
  statusListeningIn: 'Listening in {lang}… Speak anytime',
  statusWaitingConfirm: 'Waiting for your confirmation (mic stays active)… Say Yes or Cancel',
  statusSpeaking: 'BS Vaani is speaking… Tap mic to interrupt',
  pauseBtn: 'Pause',
  testAudioBtn: 'Test Audio',
  autoListenOn: 'Hands-Free Launch ON',
  autoListenOff: 'Hands-Free Launch',
  farmLogCardTitle: 'Smart Ear Farm Diary & Finance Log',
  farmLogConfirmBtn: 'Save to Farm Diary & Finance',
  farmLogSavedBtn: 'Saved to Farm Diary & Finance',
  farmLogSavedToast: 'Saved farm activities to Diary & Finance.',
  speedSlow: 'Slow 0.82x',
  speedNormal: 'Normal 0.96x',
  largeTextLabel: 'A+',
  stopAudio: 'Stop',
  listen: 'Listen',
  stop: 'Stop',
  share: 'Share',
  shareSlipBtn: 'WhatsApp Slip',
  sharedToast: 'Shared via WhatsApp / system share.',
  copiedToast: 'Copied reply to clipboard for sharing.',
  sourcesLabel: 'Sources',
  setReminderBtn: 'Set Spraying/Sowing Reminder',
  reminderSetBtn: 'Reminder Scheduled',
  reminderRecommendedPrefix: 'Best window:',
  reminderNativeConfirm: 'Spraying/Sowing reminder scheduled for',
  reminderPermissionDenied: 'Please allow notifications in phone settings to schedule farm alarms.',
  reminderWebConfirm:
    'Reminder noted for {time}. Native background alarms work on the Android/iOS BS Vaani app.',
  financeCardTitleExpense: 'Expense Draft (Review & Confirm)',
  financeCardTitleIncome: 'Sale / Income Draft (Review & Confirm)',
  financeConfirmBtn: 'Confirm & Save to Finance',
  financeSavedBtn: 'Saved to Finance',
  financeSavedToast: 'Saved entry to your Finance ledger.',
  financeDbUnavailable: 'Local database is not ready yet. Please try again in a moment.',
  khataCardTitle: 'Voice Khata Witness (Zero-Dispute Credit)',
  khataConfirmBtn: 'Confirm & Save to Khata',
  khataSavedBtn: 'Saved to Customer Khata',
  khataSavedToast: 'Saved counter credit to Customer Khata.',
  khataSlipBtn: 'WhatsApp Credit Slip',
  disambigLabel: 'Pick what you need:',
  fallbackTryLabel: 'Try asking one of these:',
  recoveryWeatherLabel: 'Live Weather',
  recoveryWeatherQuery: 'What is today’s live weather and spray window?',
  recoveryMandiLabel: 'Tomato APMC Rate',
  recoveryMandiQuery: 'What is today’s tomato mandi price?',
  recoverySchemeLabel: 'PM-KISAN Scheme',
  recoverySchemeQuery: 'Tell me about PM-KISAN scheme',
  listeningLabel: 'Listening… speak your question',
  tapToSpeakHint: 'Tap mic to speak',
  inputPlaceholder: 'Ask weather in Karahalli, tomato rate, Galla…',
  thinkingLabel: 'BS Vaani is checking…',
  welcomeMessage:
    'Namaste! I am BS Vaani. Pick your role above (Farmer, Retail Shop, Wholesaler / Mandi, or Market) and tap the mic or any quick chip for live weather, nearby South Indian APMC prices, Mandi Patti math, Daily Rate Boards, or your saved Galla, Khata & Diary.',
  savedStripLabels: {
    galla: 'Today’s Galla',
    khata: 'Pending Khata',
    diary: 'Recent Diary',
    rateBook: 'Rate Book / Logs',
    tapToHear: 'Tap to hear',
    noLogs: 'No logs yet',
    billSingular: 'bill',
    billsLabel: 'bills',
    dueLabel: 'due',
    logSingular: 'log',
    logsLabel: 'logs',
    itemsLabel: 'items',
    exp7dPrefix: '7d exp:',
  },
  roleLabels: {
    farmer: 'Farmer',
    retail: 'Retail Shop',
    wholesaler: 'Wholesaler / Mandi',
    market: 'Market',
  },
  trustLabels: {
    ready: 'BS Vaani Ready',
    live_api: 'Live Weather API',
    local_ledger: 'Your SQLite Ledger',
    govt_source: 'Govt / ICAR Source',
    calculator: 'Exact Calculator',
    sample_rate: 'Nearby APMC Rates',
    offline_cache: 'Offline Cached',
    guardrail: 'Scope Guardrail',
  },
  roleChips: {
    farmer: [
      { id: 'f-weather', label: 'Live Weather & Spray', query: 'What is today’s live weather and spray window?', icon: 'partly-sunny-outline' },
      { id: 'f-auction', label: 'Auction Break-Even', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
      { id: 'f-scheme', label: 'PM-KISAN', query: 'Tell me about PM-KISAN scheme', icon: 'document-text-outline' },
      { id: 'f-tempo', label: 'Split-Load Tempo', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
    ],
    retail: [
      { id: 'r-galla', label: 'Today’s Galla', query: 'What is today’s Galla sales total?', icon: 'cash-outline' },
      { id: 'r-witness', label: 'Voice Khata Witness', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
      { id: 'r-shield', label: '3-Window Spoilage Shield', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      { id: 'r-khata', label: 'Pending Khata', query: 'Check pending customer Khata balances', icon: 'people-outline' },
    ],
    wholesaler: [
      { id: 'w-patti', label: 'Talking Patti Audit', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
      { id: 'w-rates', label: 'Onion & Tomato APMC', query: 'Onion and tomato APMC mandi rates', icon: 'pricetag-outline' },
      { id: 'w-spoilage', label: 'Heat / Spoilage Alert', query: 'Check weather heat and perishable spoilage risk', icon: 'thermometer-outline' },
      { id: 'w-witness', label: 'Voice Khata Witness', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
    ],
    market: [
      { id: 'm-nearby', label: 'Nearby APMC Veg & Fruit', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
      { id: 'm-compare', label: 'Compare 3 Markets', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
      { id: 'm-board', label: '3-Window Rate Board', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
      { id: 'm-tempo', label: 'Split-Load Tempo', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
    ],
  },
};

const UI_STRINGS: Record<VaaniLang, VaaniUiStrings> = {
  'en-IN': BASE_EN_UI,
  'kn-IN': {
    ...BASE_EN_UI,
    assistantTitle: 'ಬಿಎಸ್ ವಾಣಿ',
    assistantSubtitle: 'ಕೃಷಿ, ಅಂಗಡಿ, ಮಂಡಿ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಧ್ವನಿ ಸಹಾಯಕ',
    autoSpeakOn: 'ಧ್ವನಿ: ಚಾಲನೆ',
    autoSpeakOff: 'ಧ್ವನಿ: ಬಂದ್',
    liveTalkOn: 'ಲೈವ್ ಟಾಕ್ ಆನ್',
    liveTalkOff: 'ಲೈವ್ ಟಾಕ್ ಆಫ್',
    liveTalkPausedSilence: '3 ನಿಮಿಷಗಳ ಮೌನದ ನಂತರ ಲೈವ್ ಟಾಕ್ ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ.',
    liveTalkPausedUser: 'ಲೈವ್ ಟಾಕ್ ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ.',
    statusListeningIn: '{lang} ನಲ್ಲಿ ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ಯಾವಾಗ ಬೇಕಾದರೂ ಮಾತನಾಡಿ',
    statusWaitingConfirm: 'ನಿಮ್ಮ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ (ಮೈಕ್ ಸಕ್ರಿಯವಾಗಿದೆ)… ಹೌದು ಅಥವಾ ಬೇಡ ಹೇಳಿ',
    statusSpeaking: 'ಬಿಎಸ್ ವಾಣಿ ಮಾತನಾಡುತ್ತಿದೆ… ತಡೆಯಲು ಮೈಕ್ ಒತ್ತಿ',
    pauseBtn: 'ವಿರಾಮ',
    testAudioBtn: 'ಧ್ವನಿ ಪರೀಕ್ಷೆ',
    autoListenOn: 'ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಲಾಂಚ್ ಆನ್',
    autoListenOff: 'ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಲಾಂಚ್',
    farmLogCardTitle: 'ಕೃಷಿ ಡೈರಿ ಮತ್ತು ಹಣಕಾಸು ದಾಖಲೆ',
    farmLogConfirmBtn: 'ಕೃಷಿ ಡೈರಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಿ',
    farmLogSavedBtn: 'ಡೈರಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    farmLogSavedToast: 'ಕೃಷಿ ಚಟುವಟಿಕೆಗಳನ್ನು ಡೈರಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    speedSlow: 'ನಿಧಾನ 0.82x',
    speedNormal: 'ಸಾಮಾನ್ಯ 0.96x',
    stopAudio: 'ನಿಲ್ಲಿಸಿ',
    listen: 'ಕೇಳಿ',
    stop: 'ನಿಲ್ಲಿಸಿ',
    share: 'ಹಂಚಿ',
    shareSlipBtn: 'ವಾಟ್ಸಾಪ್ ಸ್ಲಿಪ್',
    khataCardTitle: 'ವಾಯ್ಸ್ ಖಾತಾ ಸಾಕ್ಷಿ',
    khataConfirmBtn: 'ದೃಢೀಕರಿಸಿ ಖಾತಾದಲ್ಲಿ ಉಳಿಸಿ',
    khataSavedBtn: 'ಗ್ರಾಹಕರ ಖಾತಾದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    khataSavedToast: 'ಗ್ರಾಹಕರ ಖಾತಾ ದಾಖಲೆಯಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    khataSlipBtn: 'ವಾಟ್ಸಾಪ್ ಕ್ರೆಡಿಟ್ ಸ್ಲಿಪ್',
    sharedToast: 'ವಾಟ್ಸಾಪ್ / ಶೇರ್ ಮೂಲಕ ಹಂಚಲಾಗಿದೆ.',
    copiedToast: 'ಹಂಚಿಕೊಳ್ಳಲು ಪಠ್ಯ ನಕಲಿಸಲಾಗಿದೆ.',
    sourcesLabel: 'ಮೂಲಗಳು',
    setReminderBtn: 'ಸಿಂಪಡಣೆ / ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ ಹೊಂದಿಸಿ',
    reminderSetBtn: 'ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ',
    reminderRecommendedPrefix: 'ಸೂಕ್ತ ಸಮಯ:',
    reminderNativeConfirm: 'ಸಿಂಪಡಣೆ / ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ:',
    financeCardTitleExpense: 'ಖರ್ಚು ಕರಡು (ಪರಿಶೀಲಿಸಿ ಉಳಿಸಿ)',
    financeCardTitleIncome: 'ಮಾರಾಟ / ಆದಾಯ ಕರಡು (ಪರಿಶೀಲಿಸಿ ಉಳಿಸಿ)',
    financeConfirmBtn: 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಿ',
    financeSavedBtn: 'ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    financeSavedToast: 'ನಿಮ್ಮ ಹಣಕಾಸು ದಾಖಲೆಯಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    disambigLabel: 'ನಿಮಗೆ ಬೇಕಾದುದನ್ನು ಆಯ್ಕೆಮಾಡಿ:',
    fallbackTryLabel: 'ಇವುಗಳಲ್ಲಿ ಒಂದನ್ನು ಕೇಳಿ ನೋಡಿ:',
    recoveryWeatherLabel: 'ಲೈವ್ ಹವಾಮಾನ',
    recoveryWeatherQuery: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?',
    recoveryMandiLabel: 'ಟೊಮೆಟೊ ಎಪಿಎಂಸಿ ದರ',
    recoveryMandiQuery: 'ಇಂದಿನ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?',
    recoverySchemeLabel: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ',
    recoverySchemeQuery: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ',
    listeningLabel: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ',
    tapToSpeakHint: 'ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ',
    inputPlaceholder: 'ಹವಾಮಾನ, ಹತ್ತಿರದ ಮಂಡಿ ದರ, ಗಲ್ಲಾ, ಖಾತಾ…',
    thinkingLabel: 'ಬಿಎಸ್ ವಾಣಿ ಪರಿಶೀಲಿಸುತ್ತಿದೆ…',
    welcomeMessage:
      'ನಮಸ್ಕಾರ! ನಾನು ಬಿಎಸ್ ವಾಣಿ. ಮೇಲಿನ ನಿಮ್ಮ ಪಾತ್ರವನ್ನು (ರೈತ, ಅಂಗಡಿ, ಹೋಲ್‌ಸೇಲ್ / ಮಂಡಿ, ಅಥವಾ ಮಾರುಕಟ್ಟೆ) ಆಯ್ಕೆ ಮಾಡಿ ಲೈವ್ ಹವಾಮಾನ, ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರಗಳು, ಪಟ್ಟಿ ಲೆಕ್ಕ, ದರ ಪಟ್ಟಿ ಅಥವಾ ಗಲ್ಲಾ/ಖಾತಾ/ಡೈರಿ ಕೇಳಿ.',
    savedStripLabels: {
      galla: 'ಇಂದಿನ ಗಲ್ಲಾ',
      khata: 'ಬಾಕಿ ಖಾತಾ',
      diary: 'ಇತ್ತೀಚಿನ ಡೈರಿ',
      rateBook: 'ದರ ಪುಸ್ತಕ',
      tapToHear: 'ಕೇಳಲು ಒತ್ತಿ',
      noLogs: 'ದಾಖಲೆಗಳಿಲ್ಲ',
      billSingular: 'ಬಿಲ್',
      billsLabel: 'ಬಿಲ್‌ಗಳು',
      dueLabel: 'ಬಾಕಿ',
      logSingular: 'ದಾಖಲೆ',
      logsLabel: 'ದಾಖಲೆಗಳು',
      itemsLabel: 'ವಸ್ತುಗಳು',
      exp7dPrefix: '7 ದಿನದ ಖರ್ಚು:',
    },
    roleLabels: {
      farmer: 'ರೈತ',
      retail: 'ಅಂಗಡಿ',
      wholesaler: 'ಹೋಲ್‌ಸೇಲ್ / ಮಂಡಿ',
      market: 'ಮಾರುಕಟ್ಟೆ',
    },
    trustLabels: {
      ready: 'ಬಿಎಸ್ ವಾಣಿ ಸಿದ್ಧವಾಗಿದೆ',
      live_api: 'ಲೈವ್ ಹವಾಮಾನ ಮಾಹಿತಿ',
      local_ledger: 'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಲೆಡ್ಜರ್',
      govt_source: 'ಸರ್ಕಾರಿ / ಕೃಷಿ ಮೂಲ',
      calculator: 'ನಿಖರ ಕ್ಯಾಲ್ಕುಲೇಟರ್',
      sample_rate: 'ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರ',
      offline_cache: 'ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹ',
      guardrail: 'ವ್ಯಾಪ್ತಿ ಮಾರ್ಗದರ್ಶಿ',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'ಹವಾಮಾನ & ಸಿಂಪಡಣೆ', query: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'ಹರಾಜು ಬ್ರೇಕ್-ಈವನ್', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'ಪಿಎಂ-ಕಿಸಾನ್', query: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'ಟೆಂಪೋ ಹಂಚಿಕೆ', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ಇಂದಿನ ಗಲ್ಲಾ', query: 'ಇಂದಿನ ಗಲ್ಲಾ ಮಾರಾಟ ಎಷ್ಟು?', icon: 'cash-outline' },
        { id: 'r-witness', label: 'ವಾಯ್ಸ್ ಖಾತಾ ಸಾಕ್ಷಿ', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-shield', label: '3-ವಿಂಡೋ ದರ ಶೀಲ್ಡ್', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
        { id: 'r-khata', label: 'ಬಾಕಿ ಖಾತಾ', query: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರ ಖಾತಾ ತೋರಿಸಿ', icon: 'people-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'ಟಾಕಿಂಗ್ ಪಟ್ಟಿ ಆಡಿಟ್', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'ಈರುಳ್ಳಿ & ಟೊಮೆಟೊ ಮಂಡಿ', query: 'ಈರುಳ್ಳಿ ಮತ್ತು ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'ಬಿಸಿಲು / ಹಾಳಾಗುವ ಎಚ್ಚರಿಕೆ', query: 'ಇಂದಿನ ಬಿಸಿಲು ಮತ್ತು ಹವಾಮಾನ ತಪಾಸಣೆ', icon: 'thermometer-outline' },
        { id: 'w-witness', label: 'ವಾಯ್ಸ್ ಖಾತಾ ಸಾಕ್ಷಿ', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ತರಕಾರಿ & ಹಣ್ಣು', query: 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ದರಗಳು', icon: 'location-outline' },
        { id: 'm-compare', label: '3 ಹತ್ತಿರದ ಮಂಡಿ ಹೋಲಿಕೆ', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-ವಿಂಡೋ ದರ ಪಟ್ಟಿ', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'ಟೆಂಪೋ ಹಂಚಿಕೆ', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
  'kn-en': {
    ...BASE_EN_UI,
    assistantTitle: 'BS VAANI · ವಾಣಿ',
    assistantSubtitle: 'Krishi, Shop, Mandi & Market Voice Assistant',
    welcomeMessage:
      'Namaskara! Naanu BS VAANI · ವಾಣಿ. Mele nimma role select maadi (Farmer, Retail Shop, Wholesaler / Mandi, Market) — live havamana, hattirada APMC veg & fruit rates, Patti lekka, Rate Board athava nimma Galla/Khata/Diary kelabahudu.',
    trustLabels: {
      ...BASE_EN_UI.trustLabels,
      ready: 'BS VAANI · ವಾಣಿ Ready',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'Live Havamana & Spray', query: 'Indina havamana mattu spray window hege ide?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'Auction Break-Even', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'PM-KISAN Yojana', query: 'PM-KISAN scheme bagge heli', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'Split-Load Tempo', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: BASE_EN_UI.roleChips.retail,
      wholesaler: BASE_EN_UI.roleChips.wholesaler,
      market: [
        { id: 'm-nearby', label: 'Hattirada APMC Veg & Fruit', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
        { id: 'm-compare', label: 'Compare 3 Nearby Markets', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-Window Rate Board', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'Split-Load Tempo', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
  'te-IN': {
    ...BASE_EN_UI,
    assistantTitle: 'బిఎస్ వాణి',
    assistantSubtitle: 'రైతు, దుకాణం, మండీ & మార్కెట్ వాయిస్ అసిస్టెంట్',
    autoSpeakOn: 'వాయిస్: ఆన్',
    autoSpeakOff: 'వాయిస్: ఆఫ్',
    liveTalkOn: 'లైవ్ టాక్ ఆన్',
    liveTalkOff: 'లైవ్ టాక్ ఆఫ్',
    liveTalkPausedSilence: '3 నిమిషాల నిశ్శబ్దం తర్వాత లైవ్ టాక్ ఆగింది. మళ్లీ మైక్ నొక్కండి.',
    liveTalkPausedUser: 'లైవ్ టాక్ పాజ్ చేయబడింది. మళ్లీ మైక్ నొక్కండి.',
    statusListeningIn: '{lang} లో వింటోంది… ఎప్పుడైనా మాట్లాడండి',
    statusWaitingConfirm: 'మీ నిర్ధారణ కోసం వేచి ఉంది (మైక్ ఆన్‌లో ఉంది)… అవును లేదా వద్దు చెప్పండి',
    statusSpeaking: 'బిఎస్ వాణి మాట్లాడుతోంది… ఆపడానికి మైక్ నొక్కండి',
    pauseBtn: 'పాజ్',
    testAudioBtn: 'ఆడియో టెస్ట్',
    autoListenOn: 'హ్యాండ్స్-ఫ్రీ లాంచ్ ఆన్',
    autoListenOff: 'హ్యాండ్స్-ఫ్రీ లాంచ్',
    farmLogCardTitle: 'వ్యవసాయ డైరీ & ఫైనాన్స్ నమోదు',
    farmLogConfirmBtn: 'డైరీ & ఫైనాన్స్‌లో సేవ్ చేయండి',
    farmLogSavedBtn: 'డైరీ & ఫైనాన్స్‌లో సేవ్ అయింది',
    farmLogSavedToast: 'వ్యవసాయ పనులు డైరీ & ఫైనాన్స్‌లో సేవ్ అయ్యాయి.',
    speedSlow: 'నెమ్మది 0.82x',
    speedNormal: 'సాధారణం 0.96x',
    stopAudio: 'ఆపు',
    listen: 'వినండి',
    stop: 'ఆపు',
    share: 'షేర్',
    shareSlipBtn: 'వాట్సాప్ స్లిప్',
    khataCardTitle: 'వాయిస్ ఖాతా సాక్షి',
    khataConfirmBtn: 'నిర్ధారించి ఖాతాలో సేవ్ చేయండి',
    khataSavedBtn: 'కస్టమర్ ఖాతాలో సేవ్ అయింది',
    khataSavedToast: 'కస్టమర్ ఖాతాలో సేవ్ చేయబడింది.',
    khataSlipBtn: 'వాట్సాప్ క్రెడిట్ స్లిప్',
    sharedToast: 'వాట్సాప్ / షేర్ ద్వారా పంపబడింది.',
    copiedToast: 'షేర్ చేయడానికి కాపీ చేయబడింది.',
    sourcesLabel: 'ఆధారాలు',
    setReminderBtn: 'పిచికారీ / విత్తన రిమైండర్ పెట్టండి',
    reminderSetBtn: 'రిమైండర్ సెట్ అయింది',
    reminderRecommendedPrefix: 'సరైన సమయం:',
    reminderNativeConfirm: 'పిచికారీ / విత్తన రిమైండర్ సెట్ అయింది:',
    financeCardTitleExpense: 'ఖర్చు డ్రాఫ్ట్ (సరిచూసి సేవ్ చేయండి)',
    financeCardTitleIncome: 'అమ్మకం / ఆదాయం డ్రాఫ్ట్ (సరిచూసి సేవ్ చేయండి)',
    financeConfirmBtn: 'నిర్ధారించి ఫైనాన్స్‌లో సేవ్ చేయండి',
    financeSavedBtn: 'ఫైనాన్స్‌లో సేవ్ అయింది',
    financeSavedToast: 'మీ ఫైనాన్స్ లెడ్జర్‌లో సేవ్ చేయబడింది.',
    disambigLabel: 'మీకు కావలసినది ఎంచుకోండి:',
    fallbackTryLabel: 'వీటిలో ఒకటి అడగండి:',
    recoveryWeatherLabel: 'లైవ్ వాతావరణం',
    recoveryWeatherQuery: 'ఈరోజు వాతావరణం మరియు పిచికారీ సమయం ఎలా ఉంది?',
    recoveryMandiLabel: 'టమాటా ఏపీఎంసీ ధర',
    recoveryMandiQuery: 'ఈరోజు టమాటా మార్కెట్ ధర ఎంత?',
    recoverySchemeLabel: 'పిఎం-కిసాన్ పథకం',
    recoverySchemeQuery: 'పిఎం-కిసాన్ పథకం గురించి చెప్పండి',
    listeningLabel: 'వింటోంది… మీ ప్రశ్న అడగండి',
    tapToSpeakHint: 'మాట్లాడటానికి మైక్ నొక్కండి',
    inputPlaceholder: 'వాతావరణం, సమీప మార్కెట్ ధర, గల్లా, ఖాతా…',
    thinkingLabel: 'బిఎస్ వాణి పరిశీలిస్తోంది…',
    welcomeMessage:
      'నమస్కారం! నేను బిఎస్ వాణి. పైన మీ పాత్రను ఎంచుకుని (రైతు, దుకాణం, హోల్‌సేల్ / మండీ, మార్కెట్) లైవ్ వాతావరణం, సమీప ఏపీఎంసీ ధరలు, పట్టీ లెక్కలు, రేట్ బోర్డ్ లేదా మీ గల్లా/ఖాతా/డైరీ గురించి అడగండి.',
    savedStripLabels: {
      galla: 'నేటి గల్లా',
      khata: 'బాకీ ఖాతా',
      diary: 'ఇటీవలి డైరీ',
      rateBook: 'రేట్ బుక్',
      tapToHear: 'వినడానికి నొక్కండి',
      noLogs: 'నమోదులు లేవు',
      billSingular: 'బిల్లు',
      billsLabel: 'బిల్లులు',
      dueLabel: 'బాకీ',
      logSingular: 'నమోదు',
      logsLabel: 'నమోదులు',
      itemsLabel: 'వస్తువులు',
      exp7dPrefix: '7 రోజుల ఖర్చు:',
    },
    roleLabels: {
      farmer: 'రైతు',
      retail: 'దుకాణం',
      wholesaler: 'హోల్‌సేల్ / మండీ',
      market: 'మార్కెట్',
    },
    trustLabels: {
      ready: 'బిఎస్ వాణి సిద్ధం',
      live_api: 'లైవ్ వాతావరణం',
      local_ledger: 'మీ లోకల్ లెడ్జర్',
      govt_source: 'ప్రభుత్వ / వ్యవసాయ ఆధారం',
      calculator: 'ఖచ్చితమైన క్యాలిక్యులేటర్',
      sample_rate: 'సమీప ఏపీఎంసీ ధరలు',
      offline_cache: 'ఆఫ్‌లైన్ క్యాష్',
      guardrail: 'పరిధి మార్గదర్శి',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'లైవ్ వాతావరణం & స్ప్రే', query: 'ఈరోజు వాతావరణం మరియు పిచికారీ సమయం ఎలా ఉంది?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'వేలం బ్రేక్-ఈవెన్', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'పిఎం-కిసాన్', query: 'పిఎం-కిసాన్ పథకం గురించి చెప్పండి', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'టెంపో షేర్ లెక్క', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'నేటి గల్లా', query: 'నేటి గల్లా మొత్తం ఎంత?', icon: 'cash-outline' },
        { id: 'r-witness', label: 'వాయిస్ ఖాతా సాక్షి', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-shield', label: '3-విండో రేట్ షీల్డ్', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
        { id: 'r-khata', label: 'బాకీ ఖాతా', query: 'కస్టమర్ బాకీ ఖాతా చూపించు', icon: 'people-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'టాకింగ్ పట్టీ ఆడిట్', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'ఉల్లి & టమాటా మండీ', query: 'ఉల్లిపాయ మరియు టమాటా మార్కెట్ ధర ఎంత?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'వేడి / నిల్వ అలర్ట్', query: 'ఈరోజు ఎండ మరియు వాతావరణం తనిఖీ చేయి', icon: 'thermometer-outline' },
        { id: 'w-witness', label: 'వాయిస్ ఖాతా సాక్షి', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'సమీప ఏపీఎంసీ కూరగాయలు & పండ్లు', query: 'సమీప మార్కెట్ ధరలు', icon: 'location-outline' },
        { id: 'm-compare', label: '3 సమీప మార్కెట్ల పోలిక', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-విండో రేట్ బోర్డ్', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'టెంపో షేర్ లెక్క', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
  'ta-IN': {
    ...BASE_EN_UI,
    assistantTitle: 'பிஎஸ் வாணி',
    assistantSubtitle: 'விவசாயம், கடை, மண்டி & சந்தை குரல் உதவியாளர்',
    autoSpeakOn: 'குரல்: ஆன்',
    autoSpeakOff: 'குரல்: ஆஃப்',
    liveTalkOn: 'லைவ் டாக் ஆன்',
    liveTalkOff: 'லைவ் டாக் ஆஃப்',
    liveTalkPausedSilence: '3 நிமிட அமைதிக்குப் பிறகு லைவ் டாக் இடைநிறுத்தப்பட்டது. மீண்டும் மைக்கை அழுத்தவும்.',
    liveTalkPausedUser: 'லைவ் டாக் இடைநிறுத்தப்பட்டது. மீண்டும் பேச மைக்கை அழுத்தவும்.',
    statusListeningIn: '{lang} இல் கேட்கிறது… எப்போது வேண்டுமானாலும் பேசுங்கள்',
    statusWaitingConfirm: 'உங்கள் உறுதிப்படுத்தலுக்காக காத்திருக்கிறது (மைக் செயலில் உள்ளது)… ஆம் அல்லது வேண்டாம் சொல்லுங்கள்',
    statusSpeaking: 'பிஎஸ் வாணி பேசுகிறது… குறுக்கிட மைக்கை அழுத்தவும்',
    pauseBtn: 'இடைநிறுத்து',
    testAudioBtn: 'ஒலி சோதனை',
    autoListenOn: 'ஹேண்ட்ஸ்-ஃப்ரீ லாஞ்ச் ஆன்',
    autoListenOff: 'ஹேண்ட்ஸ்-ஃப்ரீ லாஞ்ச்',
    farmLogCardTitle: 'விவசாய நாட்குறிப்பு & நிதிப் பதிவு',
    farmLogConfirmBtn: 'நாட்குறிப்பு & நிதியில் சேமி',
    farmLogSavedBtn: 'நாட்குறிப்பு & நிதியில் சேமிக்கப்பட்டது',
    farmLogSavedToast: 'விவசாயப் பணிகள் நாட்குறிப்பு & நிதியில் சேமிக்கப்பட்டன.',
    speedSlow: 'மெதுவாக 0.82x',
    speedNormal: 'இயல்பு 0.96x',
    stopAudio: 'நிறுத்து',
    listen: 'கேள்',
    stop: 'நிறுத்து',
    share: 'பகிர்',
    shareSlipBtn: 'வாட்ஸ்அப் சீட்டு',
    khataCardTitle: 'குரல் கணக்கு சாட்சி',
    khataConfirmBtn: 'உறுதிசெய்து கணக்கில் சேமி',
    khataSavedBtn: 'கணக்கில் சேமிக்கப்பட்டது',
    khataSavedToast: 'வாடிக்கையாளர் கணக்கில் சேமிக்கப்பட்டது.',
    khataSlipBtn: 'வாட்ஸ்அப் கடன் சீட்டு',
    sharedToast: 'வாட்ஸ்அப் / பகிர்வு மூலம் பகிரப்பட்டது.',
    copiedToast: 'பகிர்வதற்காக நகலெடுக்கப்பட்டது.',
    sourcesLabel: 'ஆதாரங்கள்',
    setReminderBtn: 'தெளிப்பு / விதைப்பு நினைவூட்டல் அமை',
    reminderSetBtn: 'நினைவூட்டல் அமைக்கப்பட்டது',
    reminderRecommendedPrefix: 'சிறந்த நேரம்:',
    reminderNativeConfirm: 'தெளிப்பு / விதைப்பு நினைவூட்டல் அமைக்கப்பட்டது:',
    financeCardTitleExpense: 'செலவு வரைவு (சரிபார்த்து சேமி)',
    financeCardTitleIncome: 'விற்பனை / வருமானம் வரைவு (சரிபார்த்து சேமி)',
    financeConfirmBtn: 'உறுதிசெய்து நிதியில் சேமி',
    financeSavedBtn: 'நிதியில் சேமிக்கப்பட்டது',
    financeSavedToast: 'உங்கள் நிதிப் பதிவில் சேமிக்கப்பட்டது.',
    disambigLabel: 'தேவையானதைத் தேர்ந்தெடுக்கவும்:',
    fallbackTryLabel: 'இவற்றில் ஒன்றைக் கேளுங்கள்:',
    recoveryWeatherLabel: 'நேரடி வானிலை',
    recoveryWeatherQuery: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?',
    recoveryMandiLabel: 'தக்காளி சந்தை விலை',
    recoveryMandiQuery: 'இன்றைய தக்காளி சந்தை விலை என்ன?',
    recoverySchemeLabel: 'பிஎம்-கிசான் திட்டம்',
    recoverySchemeQuery: 'பிஎம்-கிசான் திட்டம் பற்றி கூறுங்கள்',
    listeningLabel: 'கேட்கிறது… உங்கள் கேள்வியைப் பேசுங்கள்',
    tapToSpeakHint: 'பேச மைக்கை அழுத்தவும்',
    inputPlaceholder: 'வானிலை, அருகிலுள்ள சந்தை, கல்லா, பாக்கி…',
    thinkingLabel: 'பிஎஸ் வாணி சரிபார்க்கிறது…',
    welcomeMessage:
      'வணக்கம்! நான் பிஎஸ் வாணி. மேலே உங்கள் பங்கைத் தேர்ந்தெடுத்து (விவசாயி, கடை, மொத்த / மண்டி, அல்லது சந்தை) வானிலை, அருகிலுள்ள சந்தை விலைகள், மண்டி பட்டி கணக்கு, விலை பலகை அல்லது கல்லா/பாக்கி/நாட்குறிப்பு பற்றி கேளுங்கள்.',
    savedStripLabels: {
      galla: 'இன்றைய கல்லா',
      khata: 'நிலுவை பாக்கி',
      diary: 'சமீப நாட்குறிப்பு',
      rateBook: 'விலை புத்தகம்',
      tapToHear: 'கேட்க தட்டவும்',
      noLogs: 'பதிவு இல்லை',
      billSingular: 'பில்',
      billsLabel: 'பில்கள்',
      dueLabel: 'பாக்கி',
      logSingular: 'பதிவு',
      logsLabel: 'பதிவுகள்',
      itemsLabel: 'பொருட்கள்',
      exp7dPrefix: '7 நாள் செலவு:',
    },
    roleLabels: {
      farmer: 'விவசாயி',
      retail: 'கடை',
      wholesaler: 'மொத்த / மண்டி',
      market: 'சந்தை',
    },
    trustLabels: {
      ready: 'பிஎஸ் வாணி தயார்',
      live_api: 'நேரடி வானிலை',
      local_ledger: 'உங்கள் உள்ளூர் கணக்கு',
      govt_source: 'அரசு / வேளாண் ஆதாரம்',
      calculator: 'துல்லிய கணிப்பான்',
      sample_rate: 'அருகிலுள்ள சந்தை விலை',
      offline_cache: 'ஆஃப்லைன் தரவு',
      guardrail: 'எல்லை வழிகாட்டி',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'வானிலை & தெளிப்பு', query: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'ஏல பிரேக்-ஈவன்', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'பிஎம்-கிசான்', query: 'பிஎம்-கிசான் திட்டம் பற்றி கூறுங்கள்', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'டெம்போ பகிர்வு', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'இன்றைய கல்லா', query: 'இன்றைய கல்லா மொத்த விற்பனை எவ்வளவு?', icon: 'cash-outline' },
        { id: 'r-witness', label: 'குரல் கணக்கு சாட்சி', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-shield', label: '3-விண்டோ விலை பாதுகாப்பு', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
        { id: 'r-khata', label: 'நிலுவை பாக்கி', query: 'வாடிக்கையாளர் நிலுவை கணக்கு பாக்கி காட்டு', icon: 'people-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'மண்டி பட்டி தணிக்கை', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'வெங்காயம் & தக்காளி சந்தை', query: 'வெங்காயம் மற்றும் தக்காளி சந்தை விலை என்ன?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'வெப்பம் / சேமிப்பு எச்சரிக்கை', query: 'இன்றைய வெப்பம் மற்றும் வானிலை தகவல்', icon: 'thermometer-outline' },
        { id: 'w-witness', label: 'குரல் கணக்கு சாட்சி', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'அருகிலுள்ள சந்தை விலைகள்', query: 'அருகிலுள்ள சந்தை விலைகள்', icon: 'location-outline' },
        { id: 'm-compare', label: '3 அருகிலுள்ள சந்தை ஒப்பீடு', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-விண்டோ விலை பலகை', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'டெம்போ பகிர்வு', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
  'ml-IN': {
    ...BASE_EN_UI,
    assistantTitle: 'ബിഎസ് വാണി',
    assistantSubtitle: 'കർഷക, കട, മണ്ടി & മാർക്കറ്റ് വോയ്സ് അസിസ്റ്റന്റ്',
    autoSpeakOn: 'ശബ്ദം: ഓൺ',
    autoSpeakOff: 'ശബ്ദം: ഓഫ്',
    liveTalkOn: 'ലൈവ് ടോക്ക് ഓൺ',
    liveTalkOff: 'ലൈവ് ടോക്ക് ഓഫ്',
    liveTalkPausedSilence: '3 മിനിറ്റ് നിശബ്ദതയ്ക്ക് ശേഷം ലൈവ് ടോക്ക് നിർത്തി. വീണ്ടും മൈക്ക് ടാപ്പ് ചെയ്യുക.',
    liveTalkPausedUser: 'ലൈവ് ടോക്ക് താൽക്കാലികമായി നിർത്തി. വീണ്ടും മൈക്ക് ടാപ്പ് ചെയ്യുക.',
    statusListeningIn: '{lang} ൽ കേൾക്കുന്നു… എപ്പോൾ വേണമെങ്കിലും സംസാരിക്കുക',
    statusWaitingConfirm: 'നിങ്ങളുടെ സ്ഥിരീകരണത്തിനായി കാത്തിരിക്കുന്നു (മൈക്ക് സജീവമാണ്)… അതെ അല്ലെങ്കിൽ വേണ്ട പറയുക',
    statusSpeaking: 'ബിഎസ് വാണി സംസാരിക്കുന്നു… തടസ്സപ്പെടുത്താൻ മൈക്ക് ടാപ്പ് ചെയ്യുക',
    pauseBtn: 'താൽക്കാലികം',
    testAudioBtn: 'ഓഡിയോ ടെസ്റ്റ്',
    autoListenOn: 'ഹാൻഡ്സ്-ഫ്രീ ലോഞ്ച് ഓൺ',
    autoListenOff: 'ഹാൻഡ്സ്-ഫ്രീ ലോഞ്ച്',
    farmLogCardTitle: 'കൃഷി ഡയറി & ഫിനാൻസ് രേഖ',
    farmLogConfirmBtn: 'ഡയറി & ഫിനാൻസിൽ സേവ് ചെയ്യുക',
    farmLogSavedBtn: 'ഡയറി & ഫിനാൻസിൽ സേവ് ചെയ്തു',
    farmLogSavedToast: 'കൃഷി വിവരങ്ങൾ ഡയറിയിലും ഫിനാൻസിലും സേവ് ചെയ്തു.',
    speedSlow: 'പതുക്കെ 0.82x',
    speedNormal: 'സാധാരണം 0.96x',
    stopAudio: 'നിർത്തുക',
    listen: 'കേൾക്കുക',
    stop: 'നിർത്തുക',
    share: 'ഷെയർ',
    shareSlipBtn: 'വാട്ട്‌സ്ആപ്പ് സ്ലിപ്പ്',
    khataCardTitle: 'വോയ്സ് ഖാത സാക്ഷ്യം',
    khataConfirmBtn: 'ഉറപ്പാക്കി ഖാതയിൽ സേവ് ചെയ്യുക',
    khataSavedBtn: 'ഖാതയിൽ സേവ് ചെയ്തു',
    khataSavedToast: 'ഉപഭോക്തൃ ഖാതയിൽ സേവ് ചെയ്തു.',
    khataSlipBtn: 'വാട്ട്‌സ്ആപ്പ് ക്രെഡിറ്റ് സ്ലിപ്പ്',
    sharedToast: 'വാട്ട്‌സ്ആപ്പ് / ഷെയർ വഴി പങ്കിട്ടു.',
    copiedToast: 'പങ്കിടുന്നതിനായി പകർത്തി.',
    sourcesLabel: 'ഉറവിടങ്ങൾ',
    setReminderBtn: 'സ്പ്രേ / വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ',
    reminderSetBtn: 'ഓർമ്മപ്പെടുത്തൽ സജ്ജമാക്കി',
    reminderRecommendedPrefix: 'അനുയോജ്യ സമയം:',
    reminderNativeConfirm: 'സ്പ്രേ / വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ സജ്ജമാക്കി:',
    financeCardTitleExpense: 'ചെലവ് ഡ്രാഫ്റ്റ് (പരിശോധിച്ച് സേവ് ചെയ്യുക)',
    financeCardTitleIncome: 'വിൽപ്പന / വരുമാനം ഡ്രാഫ്റ്റ് (പരിശോധിച്ച് സേവ് ചെയ്യുക)',
    financeConfirmBtn: 'ഉറപ്പാക്കി ഫിനാൻസിൽ സേവ് ചെയ്യുക',
    financeSavedBtn: 'ഫിനാൻസിൽ സേവ് ചെയ്തു',
    financeSavedToast: 'നിങ്ങളുടെ ഫിനാൻസ് ലെഡ്ജറിൽ സേവ് ചെയ്തു.',
    disambigLabel: 'ആവശ്യമുള്ളത് തിരഞ്ഞെടുക്കുക:',
    fallbackTryLabel: 'ഇവയിലൊന്ന് ചോദിക്കൂ:',
    recoveryWeatherLabel: 'തത്സമയ കാലാവസ്ഥ',
    recoveryWeatherQuery: 'ഇന്നത്തെ കാലാവസ്ഥയും സ്പ്രേ സമയവും എങ്ങനെയാണ്?',
    recoveryMandiLabel: 'തക്കാളി മാർക്കറ്റ് നിരക്ക്',
    recoveryMandiQuery: 'ഇന്നത്തെ തക്കാളി മാർക്കറ്റ് നിരക്ക് എത്ര?',
    recoverySchemeLabel: 'പിഎം-കിസാൻ പദ്ധതി',
    recoverySchemeQuery: 'പിഎം-കിസാൻ പദ്ധതിയെക്കുറിച്ച് പറയൂ',
    listeningLabel: 'കേൾക്കുന്നു… നിങ്ങളുടെ ചോദ്യം ചോദിക്കുക',
    tapToSpeakHint: 'സംസാരിക്കാൻ മൈക്ക് ടാപ്പ് ചെയ്യുക',
    inputPlaceholder: 'കാലാവസ്ഥ, സമീപ മാർക്കറ്റ് വില, ഗല്ല, ഖാത…',
    thinkingLabel: 'ബിഎസ് വാണി പരിശോധിക്കുന്നു…',
    welcomeMessage:
      'നമസ്കാരം! ഞാൻ ബിഎസ് വാണി. മുകളിൽ നിങ്ങളുടെ റോൾ തിരഞ്ഞെടുത്ത് (കർഷകൻ, കട, ഹോൾസെയിൽ / മണ്ടി, മാർക്കറ്റ്) കാലാവസ്ഥ, സമീപ എപിഎംസി നിരക്കുകൾ, മണ്ടി പട്ടി കണക്ക്, റേറ്റ് ബോർഡ് അല്ലെങ്കിൽ ഗല്ല/ഖാത/ഡയറി ചോദിക്കാം.',
    savedStripLabels: {
      galla: 'ഇന്നത്തെ ഗല്ല',
      khata: 'ബാക്കി ഖാത',
      diary: 'സമീപ ഡയറി',
      rateBook: 'റേറ്റ് ബുക്ക്',
      tapToHear: 'കേൾക്കാൻ ടാപ്പ്',
      noLogs: 'രേഖകളില്ല',
      billSingular: 'ബിൽ',
      billsLabel: 'ബില്ലുകൾ',
      dueLabel: 'ബാക്കി',
      logSingular: 'രേഖ',
      logsLabel: 'രേഖകൾ',
      itemsLabel: 'ഇനങ്ങൾ',
      exp7dPrefix: '7 ദിവസ ചെലവ്:',
    },
    roleLabels: {
      farmer: 'കർഷകൻ',
      retail: 'കട',
      wholesaler: 'ഹോൾസെയിൽ / മണ്ടി',
      market: 'മാർക്കറ്റ്',
    },
    trustLabels: {
      ready: 'ബിഎസ് വാണി തയ്യാറാണ്',
      live_api: 'തത്സമയ കാലാവസ്ഥ',
      local_ledger: 'നിങ്ങളുടെ ലോക്കൽ ലെഡ്ജർ',
      govt_source: 'സർക്കാർ / കാർഷിക ഉറവിടം',
      calculator: 'കൃത്യമായ കാൽക്കുലേറ്റർ',
      sample_rate: 'സമീപ എപിഎംസി നിരക്കുകൾ',
      offline_cache: 'ഓഫ്‌ലൈൻ കാഷ്',
      guardrail: 'പരിധി മാർഗ്ഗനിർദ്ദേശം',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'കാലാവസ്ഥ & സ്പ്രേ', query: 'ഇന്നത്തെ കാലാവസ്ഥയും സ്പ്രേ സമയവും എങ്ങനെയാണ്?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'ലേല ബ്രേക്ക്-ഈവൻ', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'പിഎം-കിസാൻ', query: 'പിഎം-കിസാൻ പദ്ധതിയെക്കുറിച്ച് പറയൂ', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'ടെമ്പോ ഷെയർ കണക്ക്', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ഇന്നത്തെ ഗല്ല', query: 'ഇന്നത്തെ ഗല്ല ആകെ വിൽപ്പന എത്ര?', icon: 'cash-outline' },
        { id: 'r-witness', label: 'വോയ്സ് ഖാത സാക്ഷ്യം', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-shield', label: '3-വിൻഡോ വില ഷീൽഡ്', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
        { id: 'r-khata', label: 'ബാക്കി ഖാത', query: 'ബാക്കി ഖാത കാണിക്കൂ', icon: 'people-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'ടോക്കിംഗ് പട്ടി ഓഡിറ്റ്', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'സവാള & തക്കാളി മാർക്കറ്റ്', query: 'സവാള തക്കാളി മാർക്കറ്റ് നിരക്ക് എത്ര?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'ചൂട് / സംഭരണ ജാഗ്രത', query: 'ഇന്നത്തെ ചൂടും കാലാവസ്ഥയും പരിശോധിക്കൂ', icon: 'thermometer-outline' },
        { id: 'w-witness', label: 'വോയ്സ് ഖാത സാക്ഷ്യം', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'സമീപ എപിഎംസി നിരക്കുകൾ', query: 'സമീപ മാർക്കറ്റ് നിരക്കുകൾ', icon: 'location-outline' },
        { id: 'm-compare', label: '3 സമീപ മാർക്കറ്റ് താരതമ്യം', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-വിൻഡോ റേറ്റ് ബോർഡ്', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'ടെമ്പോ ഷെയർ കണക്ക്', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
  'hi-IN': {
    ...BASE_EN_UI,
    assistantTitle: 'बीएस वाणी',
    assistantSubtitle: 'किसान, दुकान, मंडी व मार्केट वॉइस सहायक',
    autoSpeakOn: 'बोलें: चालू',
    autoSpeakOff: 'बोलें: बंद',
    liveTalkOn: 'लाइव टॉक चालू',
    liveTalkOff: 'लाइव टॉक बंद',
    liveTalkPausedSilence: '3 मिनट की शांति के बाद लाइव टॉक रोक दिया गया। दोबारा बात करने के लिए माइक दबाएं।',
    liveTalkPausedUser: 'लाइव टॉक रोक दिया गया। दोबारा शुरू करने के लिए माइक दबाएं।',
    statusListeningIn: '{lang} में सुन रही हूँ… कभी भी बोलें',
    statusWaitingConfirm: 'आपकी पुष्टि की प्रतीक्षा है (माइक चालू है)… हाँ या नहीं बोलें',
    statusSpeaking: 'बीएस वाणी बोल रही है… बीच में बोलने के लिए माइक दबाएं',
    pauseBtn: 'रोकें',
    testAudioBtn: 'ऑडियो टेस्ट',
    autoListenOn: 'हैंड्स-फ्री लॉन्च चालू',
    autoListenOff: 'हैंड्स-फ्री लॉन्च',
    farmLogCardTitle: 'स्मार्ट ईयर खेत डायरी व फाइनेंस लॉग',
    farmLogConfirmBtn: 'डायरी व फाइनेंस में सेव करें',
    farmLogSavedBtn: 'डायरी व फाइनेंस में सेव हो गया',
    farmLogSavedToast: 'खेत की प्रविष्टियाँ डायरी और फाइनेंस में सेव हो गईं।',
    speedSlow: 'धीमा 0.82x',
    speedNormal: 'सामान्य 0.96x',
    stopAudio: 'रोकें',
    listen: 'सुनें',
    stop: 'रोकें',
    share: 'शेयर',
    shareSlipBtn: 'व्हाट्सएप पर्ची',
    khataCardTitle: 'वॉइस खाता साक्षी',
    khataConfirmBtn: 'पुष्टि करें और खाता में सेव करें',
    khataSavedBtn: 'खाता में सेव हो गया',
    khataSavedToast: 'ग्राहक खाता में उधार सेव हो गया।',
    khataSlipBtn: 'व्हाट्सएप उधार पर्ची',
    sharedToast: 'व्हाट्सएप / शेयर से भेजा गया।',
    copiedToast: 'शेयर करने के लिए कॉपी किया गया।',
    sourcesLabel: 'स्रोत',
    setReminderBtn: 'छिड़काव / बुवाई रिमाइंडर लगाएं',
    reminderSetBtn: 'रिमाइंडर सेट हो गया',
    reminderRecommendedPrefix: 'सही समय:',
    reminderNativeConfirm: 'छिड़काव / बुवाई रिमाइंडर सेट हो गया:',
    financeCardTitleExpense: 'खर्च ड्राफ्ट (जांचें और सेव करें)',
    financeCardTitleIncome: 'बिक्री / आय ड्राफ्ट (जांचें और सेव करें)',
    financeConfirmBtn: 'पुष्टि करें और फाइनेंस में सेव करें',
    financeSavedBtn: 'फाइनेंस में सेव हो गया',
    financeSavedToast: 'आपके फाइनेंस लेजर में सेव हो गया।',
    disambigLabel: 'अपनी ज़रूरत चुनें:',
    fallbackTryLabel: 'इनमें से कोई एक पूछें:',
    recoveryWeatherLabel: 'लाइव मौसम',
    recoveryWeatherQuery: 'आज का मौसम और छिड़काव का समय कैसा है?',
    recoveryMandiLabel: 'टमाटर मंडी भाव',
    recoveryMandiQuery: 'आज का टमाटर मंडी भाव क्या है?',
    recoverySchemeLabel: 'पीएम-किसान योजना',
    recoverySchemeQuery: 'पीएम-किसान योजना के बारे में बताएं',
    listeningLabel: 'सुन रही हूँ… अपना सवाल बोलें',
    tapToSpeakHint: 'बोलने के लिए माइक दबाएं',
    inputPlaceholder: 'मौसम, नजदीकी मंडी भाव, गल्ला, खाता…',
    thinkingLabel: 'बीएस वाणी जांच रही है…',
    welcomeMessage:
      'नमस्ते! मैं बीएस वाणी हूँ। ऊपर अपनी भूमिका चुनें (किसान, दुकान, होलसेल / मंडी, या मार्केट) और लाइव मौसम, नजदीकी एपीएमसी भाव, पट्टी हिसाब, रेट बोर्ड या अपने गल्ला/खाता/डायरी के बारे में पूछें।',
    savedStripLabels: {
      galla: 'आज का गल्ला',
      khata: 'बकाया खाता',
      diary: 'ताज़ा डायरी',
      rateBook: 'रेट बुक',
      tapToHear: 'सुनने के लिए दबाएं',
      noLogs: 'कोई एंट्री नहीं',
      billSingular: 'बिल',
      billsLabel: 'बिल',
      dueLabel: 'बकाया',
      logSingular: 'एंट्री',
      logsLabel: 'एंट्री',
      itemsLabel: 'आइटम',
      exp7dPrefix: '7 दिन का खर्च:',
    },
    roleLabels: {
      farmer: 'किसान',
      retail: 'दुकान',
      wholesaler: 'होलसेल / मंडी',
      market: 'मार्केट',
    },
    trustLabels: {
      ready: 'बीएस वाणी तैयार है',
      live_api: 'लाइव मौसम',
      local_ledger: 'आपका लोकल लेजर',
      govt_source: 'सरकारी / कृषि स्रोत',
      calculator: 'सटीक कैलकुलेटर',
      sample_rate: 'नजदीकी एपीएमसी भाव',
      offline_cache: 'ऑफ़लाइन कैश',
      guardrail: 'सीमा गाइड',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'लाइव मौसम व छिड़काव', query: 'आज का मौसम और छिड़काव का समय कैसा है?', icon: 'partly-sunny-outline' },
        { id: 'f-auction', label: 'नीलामी ब्रेक-ईवन', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
        { id: 'f-scheme', label: 'पीएम-किसान', query: 'पीएम-किसान योजना के बारे में बताएं', icon: 'document-text-outline' },
        { id: 'f-tempo', label: 'टेम्पो शेयर हिसाब', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'आज का गल्ला', query: 'आज का गल्ला कुल बिक्री कितनी है?', icon: 'cash-outline' },
        { id: 'r-witness', label: 'वॉइस खाता साक्षी', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-shield', label: '3-विंडो रेट शील्ड', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
        { id: 'r-khata', label: 'बकाया खाता', query: 'ग्राहकों का बकाया खाता दिखाएं', icon: 'people-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'टॉकिंग पट्टी ऑडिट', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'प्याज व टमाटर मंडी', query: 'प्याज और टमाटर का मंडी भाव बताएं', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'गर्मी / खराब होने का अलर्ट', query: 'आज की गर्मी और मौसम जांचें', icon: 'thermometer-outline' },
        { id: 'w-witness', label: 'वॉइस खाता साक्षी', query: 'Suresh 3 crates tomato 1200 credit', icon: 'shield-checkmark-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'नजदीकी एपीएमसी सब्जी व फल', query: 'नजदीकी मंडी भाव दिखाएं', icon: 'location-outline' },
        { id: 'm-compare', label: '3 नजदीकी मंडी तुलना', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: '3-विंडो रेट बोर्ड', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'clipboard-outline' },
        { id: 'm-tempo', label: 'टेम्पो शेयर हिसाब', query: 'Akshay 12 crates, Ravi 18 crates, tempo 1500', icon: 'car-outline' },
      ],
    },
  },
};

function formatNowTime(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function createWelcomeMessage(lang: VaaniLang): ChatMessage {
  const text = UI_STRINGS[lang].welcomeMessage;
  return {
    id: 'vaani-welcome',
    role: 'assistant',
    text,
    spokenText: text,
    timestamp: formatNowTime(),
    trustBadge: 'ready',
  };
}

export interface VaaniAssistantScreenProps {
  appLanguage?: Language;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  workspaceId?: string;
  lg?: boolean;
  horizontalPadding?: number;
  contentMaxWidth?: number;
  autoStartSmartEar?: boolean;
  onConsumeAutoStart?: () => void;
  onFinanceSaved?: () => void;
  onShowAlert?: (title: string, message: string) => void;
}

export function VaaniAssistantScreen({
  db = null,
  ownerId = null,
  workspaceId = 'default',
  lg = false,
  horizontalPadding = 14,
  contentMaxWidth = 1120,
  autoStartSmartEar = false,
  onConsumeAutoStart,
  onFinanceSaved,
  onShowAlert,
}: VaaniAssistantScreenProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 380;
  const langCtx = useActiveLanguage();
  const selectedLang = langCtx.vaaniLang;
  const [selectedRole, setSelectedRole] = useState<VaaniRole>('farmer');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoListenOnOpen, setAutoListenOnOpen] = useState(false);
  const [liveTalk, setLiveTalk] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [slowSpeech, setSlowSpeech] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [userLocation, setUserLocation] = useState<VaaniLocation>(DEFAULT_VAANI_LOCATION);
  const [refreshingGps, setRefreshingGps] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<VaaniSavedSnapshot>({
    gallaNetSales: 0,
    gallaBillsCount: 0,
    khataPendingTotal: 0,
    khataPendingCustomers: 0,
    diaryCount: 0,
    latestDiaryTitle: null,
    rateBookCount: 0,
    weekExpensesTotal: 0,
  });
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage(langCtx.vaaniLang)]);
  const [scheduledReminderIds, setScheduledReminderIds] = useState<Record<string, boolean>>({});
  const [savedFinanceIds, setSavedFinanceIds] = useState<Record<string, boolean>>({});
  const [savingFinanceId, setSavingFinanceId] = useState<string | null>(null);
  const [savedKhataIds, setSavedKhataIds] = useState<Record<string, boolean>>({});
  const [savingKhataId, setSavingKhataId] = useState<string | null>(null);
  const [savedFarmLogIds, setSavedFarmLogIds] = useState<Record<string, boolean>>({});
  const [savingFarmLogId, setSavingFarmLogId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const msgCounterRef = useRef(1);
  const selectedLangRef = useRef(selectedLang);
  const autoSpeakRef = useRef(autoSpeak);
  const liveTalkRef = useRef(liveTalk);
  const awaitingConfirmationRef = useRef(awaitingConfirmation);
  const isThinkingRef = useRef(isThinking);
  const speechRateRef = useRef(VAANI_RATE_NORMAL);
  const userLocationRef = useRef(userLocation);
  const ledgerCtxRef = useRef({ db, ownerId, workspaceId });
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef(messages);
  const savedKhataIdsRef = useRef(savedKhataIds);
  const savedFinanceIdsRef = useRef(savedFinanceIds);
  const savedFarmLogIdsRef = useRef(savedFarmLogIds);
  const scheduledReminderIdsRef = useRef(scheduledReminderIds);
  const hasManualLangRef = useRef(langCtx.manualLanguageOverride);
  const applyAutoLangRef = useRef(langCtx.applyAutoDetectedLanguage);
  const setVaaniLangRef = useRef(langCtx.setVaaniLang);

  const speechRate = slowSpeech ? VAANI_RATE_SLOW : VAANI_RATE_NORMAL;

  useEffect(() => {
    hasManualLangRef.current = langCtx.manualLanguageOverride;
    applyAutoLangRef.current = langCtx.applyAutoDetectedLanguage;
    setVaaniLangRef.current = langCtx.setVaaniLang;
  }, [langCtx.applyAutoDetectedLanguage, langCtx.manualLanguageOverride, langCtx.setVaaniLang]);

  const refreshSavedStrip = useCallback(async () => {
    const snap = await getVaaniSavedSnapshot({ db, ownerId, workspaceId });
    setSavedSnapshot(snap);
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    let alive = true;
    const loadNow = () => {
      void getVaaniSavedSnapshot({ db, ownerId, workspaceId }).then((snap) => {
        if (alive) {
          setSavedSnapshot(snap);
        }
      });
    };
    loadNow();
    const unsub = subscribeDataChanged(() => {
      loadNow();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [db, ownerId, workspaceId]);

  // Load persisted prefs + detect user GPS location & auto-language on launch
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [prefs, cachedLoc] = await Promise.all([
        loadVaaniPreferences(),
        loadCachedVaaniLocation(),
      ]);
      if (!alive) return;
      if (cachedLoc) {
        setUserLocation(cachedLoc);
      }
      if (prefs.selectedLang && !hasManualLangRef.current) {
        hasManualLangRef.current = true;
        setVaaniLangRef.current(prefs.selectedLang);
      }
      setSelectedRole(prefs.selectedRole);
      setAutoSpeak(prefs.autoSpeak);
      setAutoListenOnOpen(prefs.autoListenOnOpen);
      setSlowSpeech(prefs.slowSpeech);
      setLargeText(prefs.largeText);
      setPrefsLoaded(true);

      const liveLoc = await getUserLocation();
      if (!alive) return;
      setUserLocation(liveLoc);
      // Auto-switch BOTH app-wide and Vaani language when real GPS resolves and user hasn't manually overridden
      if (!hasManualLangRef.current && liveLoc.source === 'gps') {
        applyAutoLangRef.current(mapVaaniLangToAppLang(liveLoc.autoLang), liveLoc.state);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    void saveVaaniPreferences({
      selectedLang: hasManualLangRef.current ? selectedLang : undefined,
      selectedRole,
      autoSpeak,
      autoListenOnOpen,
      slowSpeech,
      largeText,
    });
  }, [prefsLoaded, selectedLang, selectedRole, autoSpeak, autoListenOnOpen, slowSpeech, largeText]);

  useEffect(() => {
    selectedLangRef.current = selectedLang;
  }, [selectedLang]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    liveTalkRef.current = liveTalk;
  }, [liveTalk]);

  useEffect(() => {
    awaitingConfirmationRef.current = awaitingConfirmation;
  }, [awaitingConfirmation]);

  useEffect(() => {
    isThinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    savedKhataIdsRef.current = savedKhataIds;
  }, [savedKhataIds]);

  useEffect(() => {
    savedFinanceIdsRef.current = savedFinanceIds;
  }, [savedFinanceIds]);

  useEffect(() => {
    savedFarmLogIdsRef.current = savedFarmLogIds;
  }, [savedFarmLogIds]);

  useEffect(() => {
    scheduledReminderIdsRef.current = scheduledReminderIds;
  }, [scheduledReminderIds]);

  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  useEffect(() => {
    userLocationRef.current = userLocation;
  }, [userLocation]);

  useEffect(() => {
    ledgerCtxRef.current = { db, ownerId, workspaceId };
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const showBanner = useCallback((kind: 'success' | 'info' | 'error', text: string) => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
    }
    setStatusBanner({ kind, text });
    bannerTimerRef.current = setTimeout(() => {
      setStatusBanner(null);
      bannerTimerRef.current = null;
    }, 6000);
  }, []);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }, []);

  const handleSubmitQueryRef = useRef<(rawQuery: string) => Promise<void>>(async () => {});
  const liveTalkActive = liveTalk || awaitingConfirmation;

  const voice = useVaaniVoice({
    lang: selectedLang,
    speechRate,
    liveTalkActive,
    onFinalTranscript: (transcript) => {
      void handleSubmitQueryRef.current(transcript);
    },
    onAutoPauseLiveTalk: (reason) => {
      liveTalkRef.current = false;
      awaitingConfirmationRef.current = false;
      setLiveTalk(false);
      setAwaitingConfirmation(false);
      if (reason === 'silence_timeout') {
        showBanner('info', UI_STRINGS[selectedLangRef.current].liveTalkPausedSilence);
      }
    },
  });

  const handlePauseInteractive = useCallback(() => {
    liveTalkRef.current = false;
    awaitingConfirmationRef.current = false;
    setLiveTalk(false);
    setAwaitingConfirmation(false);
    clearPendingSlot();
    voice.stopAudio();
    voice.stopListening();
    showBanner('info', UI_STRINGS[selectedLangRef.current].liveTalkPausedUser);
  }, [showBanner, voice]);

  const handleRefreshLocation = useCallback(async () => {
    if (refreshingGps) return;
    setRefreshingGps(true);
    try {
      const fresh = await getUserLocation({ forceRefresh: true });
      setUserLocation(fresh);
      if (fresh.source === 'gps') {
        hasManualLangRef.current = false;
        langCtx.setManualLanguageOverride(false);
        langCtx.applyAutoDetectedLanguage(mapVaaniLangToAppLang(fresh.autoLang), fresh.state);
        const langName = getVaaniLangNativeBadge(fresh.autoLang);
        const locLabel = localizePlaceLabel(fresh.placeName, fresh.district, fresh.state, fresh.autoLang);
        showBanner('success', `${locLabel} • ${langName}`);
      } else {
        const locLabel = localizePlaceLabel(
          fresh.placeName,
          fresh.district,
          fresh.state,
          selectedLangRef.current
        );
        showBanner('info', locLabel);
      }
    } catch {
      showBanner('error', UI_STRINGS[selectedLangRef.current].financeDbUnavailable);
    } finally {
      setRefreshingGps(false);
    }
  }, [langCtx, refreshingGps, showBanner]);

  const handleConfirmKhataRef = useRef<
    (messageId: string, entry: SuggestedKhataEntry) => Promise<void>
  >(async () => {});
  const handleConfirmFinanceRef = useRef<
    (messageId: string, entry: SuggestedFinanceEntry) => Promise<void>
  >(async () => {});
  const handleConfirmFarmLogRef = useRef<
    (messageId: string, bundle: SuggestedFarmLogBundle) => Promise<void>
  >(async () => {});
  const handleScheduleReminderRef = useRef<
    (messageId: string, reminder: SuggestedReminder) => Promise<void>
  >(async () => {});
  const handleShareTextRef = useRef<(title: string, text: string) => Promise<void>>(async () => {});

  // Hands-Free Smart Ear Launch (deep link bsdiary://vaani or bsdiary://muddy-hands or native Auto-Listen)
  useEffect(() => {
    if (!autoStartSmartEar) return;
    const timer = setTimeout(() => {
      liveTalkRef.current = true;
      setLiveTalk(true);
      setAutoSpeak(true);
      const lang = selectedLangRef.current;
      const greet = getTestAudioPhrase(lang);
      voice.speakMessage(
        `vaani-launch-${Date.now()}`,
        greet,
        lang,
        speechRateRef.current,
        undefined,
        true
      );
      onConsumeAutoStart?.();
    }, 350);
    return () => clearTimeout(timer);
  }, [autoStartSmartEar, onConsumeAutoStart, voice]);

  const handleSubmitQuery = useCallback(
    async (rawQuery: string, options?: { preserveSelectedLang?: boolean }) => {
      const clean = rawQuery.trim();
      if (!clean) return;

      voice.clearVoiceError();
      voice.stopAudio();
      setInputText('');

      // --- Voice Stop / Pause Listening Command ---
      if (isStopListeningCommand(clean)) {
        handlePauseInteractive();
        return;
      }

      // --- Auto-Detect User's Spoken / Typed Language (unless tapping a localized UI chip/box) ---
      const preserveSelectedLang = Boolean(options?.preserveSelectedLang);
      const detectedLang = preserveSelectedLang
        ? selectedLangRef.current
        : detectExplicitLanguageSwitch(clean) ?? detectUserLanguage(clean, selectedLangRef.current);
      const lang = detectedLang;
      if (!preserveSelectedLang && detectedLang !== selectedLangRef.current) {
        selectedLangRef.current = detectedLang;
        hasManualLangRef.current = true;
        langCtx.setVaaniLang(detectedLang);
      }

      // --- Hands-Free Voice Confirm / Cancel / Share on Latest Pending Card ---
      const voiceCmd = detectVoiceActionCommand(clean);
      if (voiceCmd) {
        const latestAssistant = [...messagesRef.current]
          .reverse()
          .find((m) => m.role === 'assistant');

        if (latestAssistant) {
          const hasPendingKhata =
            Boolean(latestAssistant.suggestedKhataEntry) &&
            !savedKhataIdsRef.current[latestAssistant.id];
          const hasPendingFinance =
            Boolean(latestAssistant.suggestedFinanceEntry) &&
            !savedFinanceIdsRef.current[latestAssistant.id];
          const hasPendingFarmLog =
            Boolean(latestAssistant.suggestedFarmLog) &&
            !savedFarmLogIdsRef.current[latestAssistant.id];
          const hasPendingReminder =
            Boolean(latestAssistant.suggestedReminder) &&
            !scheduledReminderIdsRef.current[latestAssistant.id];

          if (voiceCmd === 'share' && (latestAssistant.shareText || latestAssistant.text)) {
            const ui = UI_STRINGS[lang];
            await handleShareTextRef.current(
              ui.assistantTitle,
              latestAssistant.shareText || latestAssistant.text
            );
            return;
          }

          if (
            voiceCmd === 'confirm' &&
            (hasPendingKhata || hasPendingFinance || hasPendingFarmLog || hasPendingReminder)
          ) {
            awaitingConfirmationRef.current = false;
            setAwaitingConfirmation(false);
            const userMsg: ChatMessage = {
              id: `u-${Date.now()}-${msgCounterRef.current++}`,
              role: 'user',
              text: clean,
              timestamp: formatNowTime(),
            };
            setMessages((prev) => [...prev, userMsg]);
            scrollToBottom();

            if (hasPendingFarmLog && latestAssistant.suggestedFarmLog) {
              clearPendingSlot();
              await handleConfirmFarmLogRef.current(
                latestAssistant.id,
                latestAssistant.suggestedFarmLog
              );
              return;
            }
            if (hasPendingKhata && latestAssistant.suggestedKhataEntry) {
              clearPendingSlot();
              await handleConfirmKhataRef.current(
                latestAssistant.id,
                latestAssistant.suggestedKhataEntry
              );
              return;
            }
            if (hasPendingFinance && latestAssistant.suggestedFinanceEntry) {
              clearPendingSlot();
              await handleConfirmFinanceRef.current(
                latestAssistant.id,
                latestAssistant.suggestedFinanceEntry
              );
              return;
            }
            if (hasPendingReminder && latestAssistant.suggestedReminder) {
              clearPendingSlot();
              await handleScheduleReminderRef.current(
                latestAssistant.id,
                latestAssistant.suggestedReminder
              );
              return;
            }
          }

          if (voiceCmd === 'cancel' && (hasPendingKhata || hasPendingFinance || hasPendingFarmLog)) {
            awaitingConfirmationRef.current = false;
            setAwaitingConfirmation(false);
            clearPendingSlot();
            const cancelText = buildCancelConfirmation(lang);
            const assistantId = `a-cancel-${Date.now()}-${msgCounterRef.current++}`;
            setMessages((prev) => [
              ...prev,
              {
                id: `u-${Date.now()}-${msgCounterRef.current++}`,
                role: 'user',
                text: clean,
                timestamp: formatNowTime(),
              },
              {
                id: assistantId,
                role: 'assistant',
                text: cancelText,
                spokenText: cancelText,
                replyLang: lang,
                timestamp: formatNowTime(),
                trustBadge: 'ready',
              },
            ]);
            scrollToBottom();
            if (autoSpeakRef.current) {
              voice.speakMessage(
                assistantId,
                cancelText,
                lang,
                speechRateRef.current,
                undefined,
                liveTalkRef.current
              );
            }
            return;
          }
        }
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${msgCounterRef.current++}`,
        role: 'user',
        text: clean,
        timestamp: formatNowTime(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);
      isThinkingRef.current = true;
      scrollToBottom();

      try {
        const reply = preserveSelectedLang
          ? await processVaaniQueryInExactLanguage(
              clean,
              lang,
              ledgerCtxRef.current,
              userLocationRef.current
            )
          : await processVaaniQuery(
              clean,
              lang,
              ledgerCtxRef.current,
              userLocationRef.current
            );
        const finalReplyLang = reply.replyLang ?? lang;
        if (!preserveSelectedLang && finalReplyLang !== selectedLangRef.current) {
          selectedLangRef.current = finalReplyLang;
          hasManualLangRef.current = true;
          langCtx.setVaaniLang(finalReplyLang);
        }

        const needsFollowUp = Boolean(reply.expectsFollowUp);
        awaitingConfirmationRef.current = needsFollowUp;
        setAwaitingConfirmation(needsFollowUp);

        const assistantId = `a-${Date.now()}-${msgCounterRef.current++}`;
        const assistantMsg: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          text: reply.text,
          spokenText: reply.spokenText,
          replyLang: finalReplyLang,
          sourceQuery: clean,
          timestamp: formatNowTime(),
          trustBadge: reply.trustBadge,
          sources: reply.sources,
          suggestedReminder: reply.suggestedReminder,
          suggestedFinanceEntry: reply.suggestedFinanceEntry,
          suggestedKhataEntry: reply.suggestedKhataEntry,
          suggestedFarmLog: reply.suggestedFarmLog,
          auditStatus: reply.auditStatus,
          pattiAudit: reply.pattiAudit,
          shareText: reply.shareText,
          shareLabel: reply.shareLabel,
          expectsFollowUp: reply.expectsFollowUp,
          disambiguationOptions: reply.disambiguationOptions,
          isFallback: reply.isFallback,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        scrollToBottom();

        const shouldAutoResumeListening = liveTalkRef.current || needsFollowUp;
        if (autoSpeakRef.current) {
          voice.speakMessage(
            assistantId,
            reply.spokenText || reply.text,
            finalReplyLang,
            speechRateRef.current,
            undefined,
            shouldAutoResumeListening
          );
        } else if (shouldAutoResumeListening) {
          void voice.startListening(finalReplyLang);
        }
      } catch {
        const fallbackMsg: ChatMessage = {
          id: `a-err-${Date.now()}-${msgCounterRef.current++}`,
          role: 'assistant',
          text: UI_STRINGS[lang].welcomeMessage,
          replyLang: lang,
          timestamp: formatNowTime(),
          trustBadge: 'guardrail',
          isFallback: true,
        };
        setMessages((prev) => [...prev, fallbackMsg]);
        scrollToBottom();
      } finally {
        setIsThinking(false);
        isThinkingRef.current = false;
      }
    },
    [handlePauseInteractive, langCtx, scrollToBottom, voice]
  );

  useEffect(() => {
    handleSubmitQueryRef.current = handleSubmitQuery;
  }, [handleSubmitQuery]);

  const handleSelectLang = useCallback(
    (nextLang: VaaniLang) => {
      hasManualLangRef.current = true;
      selectedLangRef.current = nextLang;
      langCtx.setVaaniLang(nextLang);
      voice.stopAudio();
      voice.clearVoiceError();
    },
    [langCtx, voice]
  );

  // Instantly re-localize existing displayed assistant chat bubbles when selectedLang changes
  // (via Vaani language pills OR top-right LanguageDropdown) WITHOUT re-triggering TTS.
  const prevRelocalizedLangRef = useRef<VaaniLang>(selectedLang);
  useEffect(() => {
    if (prevRelocalizedLangRef.current === selectedLang) return;
    prevRelocalizedLangRef.current = selectedLang;

    const candidates = messagesRef.current.filter(
      (m) => m.role === 'assistant' && m.id !== 'vaani-welcome' && Boolean(m.sourceQuery)
    );
    if (candidates.length === 0) return;

    let alive = true;
    void Promise.all(
      candidates.map(async (m) => {
        try {
          const fresh = await processVaaniQueryInExactLanguage(
            m.sourceQuery!,
            selectedLang,
            ledgerCtxRef.current,
            userLocationRef.current,
            { skipSlotMutation: true }
          );
          return { id: m.id, fresh };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (!alive) return;
      const byId = new Map(
        results
          .filter((r): r is { id: string; fresh: Awaited<ReturnType<typeof processVaaniQueryInExactLanguage>> } => r !== null)
          .map((r) => [r.id, r.fresh])
      );
      if (byId.size === 0) return;
      setMessages((prev) =>
        prev.map((m) => {
          const updated = byId.get(m.id);
          if (!updated) return m;
          return {
            ...m,
            text: updated.text,
            spokenText: updated.spokenText,
            replyLang: selectedLang,
            sources: updated.sources,
            suggestedReminder: updated.suggestedReminder ?? m.suggestedReminder,
            suggestedFinanceEntry: updated.suggestedFinanceEntry ?? m.suggestedFinanceEntry,
            suggestedKhataEntry: updated.suggestedKhataEntry ?? m.suggestedKhataEntry,
            suggestedFarmLog: updated.suggestedFarmLog ?? m.suggestedFarmLog,
            auditStatus: updated.auditStatus,
            pattiAudit: updated.pattiAudit,
            shareText: updated.shareText,
            shareLabel: updated.shareLabel,
            disambiguationOptions: updated.disambiguationOptions,
          };
        })
      );
    });

    return () => {
      alive = false;
    };
  }, [selectedLang]);

  const handleOpenSource = useCallback(
    async (url: string) => {
      try {
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
        } else {
          showBanner('error', url);
        }
      } catch {
        showBanner('error', url);
      }
    },
    [showBanner]
  );

  const handleShareReply = useCallback(
    async (msg: ChatMessage) => {
      const ui = UI_STRINGS[selectedLangRef.current];
      const sourceFooter =
        msg.sources && msg.sources.length > 0
          ? `\n\nSources: ${msg.sources.map((s) => `${s.name} (${s.url})`).join(', ')}`
          : '';
      const payload = `${ui.assistantTitle} · BhoomiShakti\n${msg.text}${sourceFooter}`;

      try {
        const outcome = await shareTextMessage(ui.assistantTitle, payload);
        if (outcome === 'shared') {
          showBanner('success', ui.sharedToast);
        } else if (outcome === 'copied') {
          showBanner('info', ui.copiedToast);
        }
      } catch {
        try {
          const waUrl = `https://wa.me/?text=${encodeURIComponent(payload)}`;
          await Linking.openURL(waUrl);
          showBanner('success', ui.sharedToast);
        } catch {
          showBanner('error', 'Could not share message on this device.');
        }
      }
    },
    [showBanner]
  );

  const handleShareRawText = useCallback(
    async (title: string, payload: string) => {
      const ui = UI_STRINGS[selectedLangRef.current];
      try {
        const outcome = await shareTextMessage(title, payload);
        if (outcome === 'shared') {
          showBanner('success', ui.sharedToast);
        } else if (outcome === 'copied') {
          showBanner('info', ui.copiedToast);
        }
      } catch {
        showBanner('info', ui.copiedToast);
      }
    },
    [showBanner]
  );

  const handleConfirmKhataEntry = useCallback(
    async (messageId: string, entry: SuggestedKhataEntry) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedKhataIds[messageId] || savingKhataId === messageId) return;

      setSavingKhataId(messageId);
      try {
        await saveConfirmedKhataEntry(db, entry, ownerId, workspaceId);
        setSavedKhataIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${ui.khataSavedToast} (${entry.customerName} · ${formatINR(entry.amount)})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `khata-saved-${messageId}`,
            confirmLine,
            lang,
            speechRateRef.current,
            undefined,
            liveTalkRef.current
          );
        }
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingKhataId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedKhataIds,
      savingKhataId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleConfirmFarmLog = useCallback(
    async (messageId: string, bundle: SuggestedFarmLogBundle) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedFarmLogIds[messageId] || savingFarmLogId === messageId) return;

      setSavingFarmLogId(messageId);
      try {
        await saveConfirmedMuddyHandsBundle(db, bundle, ownerId, workspaceId);
        setSavedFarmLogIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = ui.farmLogSavedToast;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `farmlog-saved-${messageId}`,
            confirmLine,
            lang,
            speechRateRef.current,
            undefined,
            liveTalkRef.current
          );
        }
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingFarmLogId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedFarmLogIds,
      savingFarmLogId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleConfirmFinanceEntry = useCallback(
    async (messageId: string, entry: SuggestedFinanceEntry) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedFinanceIds[messageId] || savingFinanceId === messageId) return;

      setSavingFinanceId(messageId);
      try {
        await addFinanceEntry(db, entry, ownerId, workspaceId);
        setSavedFinanceIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${ui.financeSavedToast} (${formatINR(entry.amount)} · ${entry.category})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `fin-saved-${messageId}`,
            confirmLine,
            lang,
            speechRateRef.current,
            undefined,
            liveTalkRef.current
          );
        }
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingFinanceId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedFinanceIds,
      savingFinanceId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleScheduleReminder = useCallback(
    async (messageId: string, reminder: SuggestedReminder) => {
      const ui = UI_STRINGS[selectedLangRef.current];
      const preferToday = /4:30|today|ಇಂದು|आज|இன்று|ఈరోజు|ഇന്ന്/i.test(reminder.recommendedTime);

      const result = await scheduleVaaniSprayReminder(
        reminder.title,
        `${reminder.detail} (${reminder.recommendedTime})`,
        preferToday
      );

      if (result.isWebFallback) {
        setScheduledReminderIds((prev) => ({ ...prev, [messageId]: true }));
        void recordVaaniReminder(reminder);
        const msg = ui.reminderWebConfirm.replace('{time}', reminder.recommendedTime);
        showBanner('info', msg);
        onShowAlert?.(reminder.title, msg);
        return;
      }

      if (result.permissionDenied) {
        showBanner('error', ui.reminderPermissionDenied);
        onShowAlert?.(reminder.title, ui.reminderPermissionDenied);
        return;
      }

      if (result.scheduled) {
        setScheduledReminderIds((prev) => ({ ...prev, [messageId]: true }));
        void recordVaaniReminder(reminder);
        const formatted = result.scheduledFor
          ? result.scheduledFor.toLocaleString([], {
              weekday: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          : reminder.recommendedTime;
        showBanner('success', `${ui.reminderNativeConfirm} ${formatted}`);
      } else {
        showBanner('error', ui.reminderPermissionDenied);
      }
    },
    [onShowAlert, showBanner]
  );

  useEffect(() => {
    handleConfirmKhataRef.current = handleConfirmKhataEntry;
  }, [handleConfirmKhataEntry]);

  useEffect(() => {
    handleConfirmFinanceRef.current = handleConfirmFinanceEntry;
  }, [handleConfirmFinanceEntry]);

  useEffect(() => {
    handleConfirmFarmLogRef.current = handleConfirmFarmLog;
  }, [handleConfirmFarmLog]);

  useEffect(() => {
    handleScheduleReminderRef.current = handleScheduleReminder;
  }, [handleScheduleReminder]);

  useEffect(() => {
    handleShareTextRef.current = handleShareRawText;
  }, [handleShareRawText]);

  const ui = UI_STRINGS[selectedLang];
  const displayedMessages = useMemo(
    () =>
      messages.map((msg) =>
        msg.id === 'vaani-welcome'
          ? {
              ...msg,
              text: ui.welcomeMessage,
              spokenText: ui.welcomeMessage,
              replyLang: selectedLang,
            }
          : msg
      ),
    [messages, selectedLang, ui.welcomeMessage]
  );
  const activeQuickChips = ui.roleChips[selectedRole];
  const bodyFontSize = largeText ? 18 : 15;
  const bodyLineHeight = largeText ? 27 : 22;
  const chipFontSize = largeText ? 14 : 12;
  const sidePad = isNarrow ? 10 : horizontalPadding;
  const localizedLocationLabel = localizePlaceLabel(
    userLocation.placeName,
    userLocation.district,
    userLocation.state,
    selectedLang
  );
  const activeLangBadge = getVaaniLangNativeBadge(selectedLang);

  return (
    <KeyboardAvoidingView
      style={styles.screenRoot}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 76 : Platform.OS === 'android' ? 56 : 0}
    >
      <View style={[styles.innerFrame, { maxWidth: contentMaxWidth }]}>
        {/* Top Vaani Header — Full-bleed horizontal scroll rows prevent any left clipping on 360px screens */}
        <View style={styles.topPanel}>
          <View style={[styles.titleRow, { paddingHorizontal: sidePad }]}>
            <BsVaaniLogo size={40} accessibilityLabel={ui.assistantTitle} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.titleLine}>
                <Text style={[styles.titleText, lg && styles.titleTextLg]}>{ui.assistantTitle}</Text>
                <View style={styles.liveDot} />
              </View>
              <TouchableOpacity
                style={styles.locationBadgeBtn}
                onPress={() => void handleRefreshLocation()}
                accessibilityRole="button"
                accessibilityLabel="Detect my area and auto-set language"
              >
                {refreshingGps ? (
                  <ActivityIndicator size="small" color={PRIMARY_GREEN} style={{ transform: [{ scale: 0.7 }] }} />
                ) : (
                  <Ionicons name="location-sharp" size={12} color={PRIMARY_GREEN} />
                )}
                <Text style={styles.locationBadgeText} numberOfLines={1}>
                  {localizedLocationLabel}
                </Text>
                <Text style={styles.locationBadgeDot}>•</Text>
                <Ionicons name="language-outline" size={11} color={PRIMARY_GREEN} />
                <Text style={styles.locationBadgeLang} numberOfLines={1}>
                  {activeLangBadge}
                </Text>
                <Ionicons name="refresh-outline" size={11} color={MUTED} />
              </TouchableOpacity>
            </View>

            {voice.isSpeaking && (
              <TouchableOpacity
                style={styles.stopAudioBtn}
                onPress={() => {
                  voice.stopAudio();
                }}
                accessibilityRole="button"
                accessibilityLabel={ui.stopAudio}
              >
                <Ionicons name="stop-circle" size={15} color="#FFFFFF" />
                <Text style={styles.stopAudioText}>{ui.stopAudio}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Accessibility & 7-Language Switcher Scroll Row */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.horizontalScrollInner, { paddingHorizontal: sidePad }]}
          >
            <TouchableOpacity
              style={[styles.controlPill, autoSpeak && styles.controlPillActive]}
              onPress={() => {
                const next = !autoSpeak;
                setAutoSpeak(next);
                if (!next) {
                  liveTalkRef.current = false;
                  setLiveTalk(false);
                  voice.stopAudio();
                }
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoSpeak }}
              accessibilityLabel={autoSpeak ? ui.autoSpeakOn : ui.autoSpeakOff}
            >
              <Ionicons
                name={autoSpeak ? 'volume-high' : 'volume-mute'}
                size={14}
                color={autoSpeak ? '#FFFFFF' : MUTED}
              />
              <Text style={[styles.controlPillText, autoSpeak && styles.controlPillTextActive]}>
                {autoSpeak ? ui.autoSpeakOn : ui.autoSpeakOff}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, liveTalk && styles.controlPillLiveTalkActive]}
              onPress={() => {
                unlockWebAudio();
                const next = !liveTalk;
                liveTalkRef.current = next;
                setLiveTalk(next);
                if (next) {
                  if (!autoSpeak) setAutoSpeak(true);
                  void voice.startListening(selectedLangRef.current);
                } else {
                  awaitingConfirmationRef.current = false;
                  setAwaitingConfirmation(false);
                  if (voice.isListening) voice.stopListening();
                }
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: liveTalk }}
              accessibilityLabel={liveTalk ? ui.liveTalkOn : ui.liveTalkOff}
            >
              <Ionicons
                name={liveTalk ? 'radio' : 'radio-outline'}
                size={14}
                color={liveTalk ? '#FFFFFF' : PRIMARY_GREEN}
              />
              <Text style={[styles.controlPillText, liveTalk ? styles.controlPillTextActive : { color: PRIMARY_GREEN }]}>
                {liveTalk ? ui.liveTalkOn : ui.liveTalkOff}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.controlPill}
              onPress={() => {
                unlockWebAudio();
                const lang = selectedLangRef.current;
                const phrase = getTestAudioPhrase(lang);
                voice.speakMessage(`test-audio-${Date.now()}`, phrase, lang, speechRate);
                showBanner('info', phrase);
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.testAudioBtn}
            >
              <Ionicons name="volume-high-outline" size={14} color={PRIMARY_GREEN} />
              <Text style={[styles.controlPillText, { color: PRIMARY_GREEN }]}>
                {ui.testAudioBtn}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, autoListenOnOpen && styles.controlPillSecondaryActive]}
              onPress={() => {
                unlockWebAudio();
                setAutoListenOnOpen((prev) => !prev);
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoListenOnOpen }}
              accessibilityLabel={autoListenOnOpen ? ui.autoListenOn : ui.autoListenOff}
            >
              <Ionicons
                name={autoListenOnOpen ? 'flash' : 'flash-outline'}
                size={14}
                color={autoListenOnOpen ? PRIMARY_GREEN : MUTED}
              />
              <Text
                style={[
                  styles.controlPillText,
                  autoListenOnOpen && styles.controlPillTextSecondaryActive,
                ]}
              >
                {autoListenOnOpen ? ui.autoListenOn : ui.autoListenOff}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, slowSpeech && styles.controlPillSecondaryActive]}
              onPress={() => setSlowSpeech((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={slowSpeech ? ui.speedSlow : ui.speedNormal}
            >
              <Ionicons
                name="speedometer-outline"
                size={14}
                color={slowSpeech ? PRIMARY_GREEN : MUTED}
              />
              <Text
                style={[
                  styles.controlPillText,
                  slowSpeech && styles.controlPillTextSecondaryActive,
                ]}
              >
                {slowSpeech ? ui.speedSlow : ui.speedNormal}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, largeText && styles.controlPillSecondaryActive]}
              onPress={() => setLargeText((prev) => !prev)}
              accessibilityRole="switch"
              accessibilityState={{ checked: largeText }}
              accessibilityLabel="Toggle Large Text"
            >
              <Text
                style={[
                  styles.controlPillText,
                  { fontWeight: '900' },
                  largeText && styles.controlPillTextSecondaryActive,
                ]}
              >
                {ui.largeTextLabel}
              </Text>
            </TouchableOpacity>

            <View style={styles.controlDivider} />

            {LANGUAGE_PILLS.map((pill) => {
              const active = selectedLang === pill.lang;
              return (
                <TouchableOpacity
                  key={pill.lang}
                  style={[styles.langPill, active && styles.langPillActive]}
                  onPress={() => handleSelectLang(pill.lang)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Switch language to ${pill.label}`}
                >
                  <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
                    {pill.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 4-Pill Scrollable Role Bar: Farmer | Retail Shop | Wholesaler / Mandi | Market */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.roleScrollInner, { paddingHorizontal: sidePad }]}
          >
            {ROLE_ORDER.map(({ role, icon }) => {
              const active = selectedRole === role;
              return (
                <TouchableOpacity
                  key={role}
                  style={[styles.rolePill, active && styles.rolePillActive]}
                  onPress={() => setSelectedRole(role)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={ui.roleLabels[role]}
                >
                  <Ionicons
                    name={icon}
                    size={14}
                    color={active ? '#FFFFFF' : PRIMARY_GREEN}
                  />
                  <Text
                    style={[
                      styles.rolePillText,
                      largeText && { fontSize: 13 },
                      active && styles.rolePillTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {ui.roleLabels[role]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Role-Specific Localized Quick-Ask Demo Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.horizontalScrollInner, { paddingHorizontal: sidePad }]}
          >
            {activeQuickChips.map((chip) => (
              <TouchableOpacity
                key={chip.id}
                style={styles.quickChip}
                onPress={() => {
                  unlockWebAudio();
                  void handleSubmitQuery(chip.query, { preserveSelectedLang: true });
                }}
                disabled={isThinking}
                accessibilityRole="button"
                accessibilityLabel={chip.label}
              >
                <Ionicons name={chip.icon} size={15} color={PRIMARY_GREEN} />
                <Text style={[styles.quickChipText, { fontSize: chipFontSize }]}>{chip.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Live Saved Records & Activities Strip (SQLite-backed, tap to hear spoken summary) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.savedStripInner, { paddingHorizontal: sidePad }]}
          >
            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => {
                unlockWebAudio();
                void handleSubmitQuery('What is today’s Galla sales total?', {
                  preserveSelectedLang: true,
                });
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.savedStripLabels.galla}
            >
              <View style={styles.savedBoxTop}>
                <Ionicons name="cash-outline" size={13} color={PRIMARY_GREEN} />
                <Text style={styles.savedBoxLabel} numberOfLines={1}>
                  {ui.savedStripLabels.galla}
                </Text>
              </View>
              <Text style={styles.savedBoxValue} numberOfLines={1}>
                {formatINR(savedSnapshot.gallaNetSales)}
              </Text>
              <Text style={styles.savedBoxMeta} numberOfLines={1}>
                {savedSnapshot.gallaBillsCount}{' '}
                {savedSnapshot.gallaBillsCount === 1
                  ? ui.savedStripLabels.billSingular
                  : ui.savedStripLabels.billsLabel}{' '}
                • {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => {
                unlockWebAudio();
                void handleSubmitQuery('Check pending customer Khata balances', {
                  preserveSelectedLang: true,
                });
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.savedStripLabels.khata}
            >
              <View style={styles.savedBoxTop}>
                <Ionicons name="people-outline" size={13} color="#B45309" />
                <Text style={styles.savedBoxLabel} numberOfLines={1}>
                  {ui.savedStripLabels.khata}
                </Text>
              </View>
              <Text style={[styles.savedBoxValue, savedSnapshot.khataPendingTotal > 0 && { color: '#B45309' }]} numberOfLines={1}>
                {formatINR(savedSnapshot.khataPendingTotal)}
              </Text>
              <Text style={styles.savedBoxMeta} numberOfLines={1}>
                {savedSnapshot.khataPendingCustomers} {ui.savedStripLabels.dueLabel} •{' '}
                {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => {
                unlockWebAudio();
                void handleSubmitQuery('Show my recent farm diary logs', {
                  preserveSelectedLang: true,
                });
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.savedStripLabels.diary}
            >
              <View style={styles.savedBoxTop}>
                <Ionicons name="book-outline" size={13} color={PRIMARY_GREEN} />
                <Text style={styles.savedBoxLabel} numberOfLines={1}>
                  {ui.savedStripLabels.diary}
                </Text>
              </View>
              <Text style={styles.savedBoxValue} numberOfLines={1}>
                {savedSnapshot.latestDiaryTitle || ui.savedStripLabels.noLogs}
              </Text>
              <Text style={styles.savedBoxMeta} numberOfLines={1}>
                {savedSnapshot.diaryCount}{' '}
                {savedSnapshot.diaryCount === 1
                  ? ui.savedStripLabels.logSingular
                  : ui.savedStripLabels.logsLabel}{' '}
                • {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => {
                unlockWebAudio();
                void handleSubmitQuery(
                  savedSnapshot.rateBookCount > 0
                    ? 'Check my Rate Book prices'
                    : 'This week’s farm expenses',
                  { preserveSelectedLang: true }
                );
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.savedStripLabels.rateBook}
            >
              <View style={styles.savedBoxTop}>
                <Ionicons name="list-outline" size={13} color="#0D47A1" />
                <Text style={styles.savedBoxLabel} numberOfLines={1}>
                  {ui.savedStripLabels.rateBook}
                </Text>
              </View>
              <Text style={styles.savedBoxValue} numberOfLines={1}>
                {savedSnapshot.rateBookCount} {ui.savedStripLabels.itemsLabel}
              </Text>
              <Text style={styles.savedBoxMeta} numberOfLines={1}>
                {ui.savedStripLabels.exp7dPrefix} {formatINR(savedSnapshot.weekExpensesTotal)}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* WhatsApp-Style Chat Message List with generous bottom clearance */}
        <ScrollView
          ref={scrollRef}
          style={styles.chatScroll}
          contentContainerStyle={[
            styles.chatContent,
            { paddingHorizontal: sidePad },
          ]}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={scrollToBottom}
        >
          {displayedMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isWelcome = msg.id === 'vaani-welcome';
            const isThisSpeaking = voice.isSpeaking && voice.speakingMessageId === msg.id;
            const reminderDone = Boolean(scheduledReminderIds[msg.id]);
            const financeSaved = Boolean(savedFinanceIds[msg.id]);
            const financeSaving = savingFinanceId === msg.id;
            const khataSaved = Boolean(savedKhataIds[msg.id]);
            const khataSaving = savingKhataId === msg.id;
            const farmLogSaved = Boolean(savedFarmLogIds[msg.id]);
            const farmLogSaving = savingFarmLogId === msg.id;

            if (isUser) {
              return (
                <View key={msg.id} style={styles.userRow}>
                  <View style={styles.userBubble}>
                    <Text
                      style={[
                        styles.userText,
                        { fontSize: bodyFontSize, lineHeight: bodyLineHeight },
                      ]}
                    >
                      {msg.text}
                    </Text>
                    <Text style={styles.timeRight}>{msg.timestamp}</Text>
                  </View>
                </View>
              );
            }

            const badgeKey: TrustBadge = msg.trustBadge ?? 'ready';
            const badgeStyle = TRUST_BADGE_STYLES[badgeKey];

            return (
              <View key={msg.id} style={styles.assistantRow}>
                <View style={styles.assistantBubble}>
                  <View style={styles.assistantMetaRow}>
                    <View style={styles.assistantBadgeRow}>
                      {isWelcome ? (
                        <BsVaaniLogo size={22} accessibilityLabel={ui.assistantTitle} />
                      ) : (
                        <Ionicons name="mic" size={13} color={PRIMARY_GREEN} />
                      )}
                      <Text style={styles.assistantSender}>{ui.assistantTitle}</Text>
                    </View>
                    <Text style={styles.timeLeft}>{msg.timestamp}</Text>
                  </View>

                  {/* Grounding Trust Badge Pill */}
                  <View
                    style={[
                      styles.trustPill,
                      {
                        backgroundColor: badgeStyle.bg,
                        borderColor: badgeStyle.border,
                      },
                    ]}
                  >
                    <Ionicons name={badgeStyle.icon} size={13} color={badgeStyle.fg} />
                    <Text style={[styles.trustPillText, { color: badgeStyle.fg }]}>
                      {ui.trustLabels[badgeKey]}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.assistantText,
                      { fontSize: bodyFontSize, lineHeight: bodyLineHeight },
                    ]}
                  >
                    {msg.text}
                  </Text>

                  {/* Listen / Stop + 1-Tap Share Action Row */}
                  <View style={styles.bubbleActionsRow}>
                    <TouchableOpacity
                      style={[
                        styles.listenBtn,
                        isThisSpeaking && styles.listenBtnActive,
                      ]}
                      onPress={() => {
                        unlockWebAudio();
                        if (isThisSpeaking) {
                          voice.stopAudio();
                        } else {
                          voice.speakMessage(
                            msg.id,
                            msg.spokenText || msg.text,
                            msg.replyLang ?? selectedLang,
                            speechRate
                          );
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={isThisSpeaking ? ui.stop : ui.listen}
                    >
                      <Ionicons
                        name={isThisSpeaking ? 'stop-circle' : 'volume-high'}
                        size={16}
                        color={isThisSpeaking ? '#FFFFFF' : PRIMARY_GREEN}
                      />
                      <Text
                        style={[
                          styles.listenBtnText,
                          { fontSize: chipFontSize },
                          isThisSpeaking && styles.listenBtnTextActive,
                        ]}
                      >
                        {isThisSpeaking ? ui.stop : ui.listen}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.shareBtn}
                      onPress={() => void handleShareReply(msg)}
                      accessibilityRole="button"
                      accessibilityLabel={ui.share}
                    >
                      <Ionicons name="share-social-outline" size={15} color={PRIMARY_GREEN} />
                      <Text style={[styles.listenBtnText, { fontSize: chipFontSize }]}>
                        {ui.share}
                      </Text>
                    </TouchableOpacity>

                    {!!msg.shareText && (
                      <TouchableOpacity
                        style={styles.whatsappSlipBtn}
                        onPress={() => void handleShareRawText(ui.assistantTitle, msg.shareText!)}
                        accessibilityRole="button"
                        accessibilityLabel={msg.shareLabel || ui.shareSlipBtn}
                      >
                        <Ionicons name="logo-whatsapp" size={15} color="#1B5E20" />
                        <Text style={[styles.listenBtnText, { fontSize: chipFontSize }]}>
                          {msg.shareLabel || ui.shareSlipBtn}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Talking Patti APMC Deduction Audit Banner */}
                  {msg.pattiAudit && (() => {
                    const aStyle = AUDIT_BANNER_STYLES[msg.pattiAudit.status];
                    return (
                      <View
                        style={[
                          styles.auditBanner,
                          { backgroundColor: aStyle.bg, borderColor: aStyle.border },
                        ]}
                      >
                        <View style={styles.auditBannerHeader}>
                          <Ionicons name={aStyle.icon} size={17} color={aStyle.fg} />
                          <Text style={[styles.auditBannerTitle, { color: aStyle.fg }]}>
                            {msg.pattiAudit.title}
                          </Text>
                        </View>
                        <Text style={styles.auditBannerDetail}>{msg.pattiAudit.detail}</Text>
                      </View>
                    );
                  })()}

                  {/* Unified Muddy-Hands Smart Ear Farm Diary & Finance Card */}
                  {msg.suggestedFarmLog && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="leaf-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{ui.farmLogCardTitle}</Text>
                      </View>
                      {msg.suggestedFarmLog.summaryLines.map((line, idx) => (
                        <Text key={`${msg.id}-fl-${idx}`} style={styles.reminderDetail}>
                          • {line}
                        </Text>
                      ))}
                      <TouchableOpacity
                        style={[
                          styles.reminderActionBtn,
                          farmLogSaved && styles.reminderActionBtnDone,
                        ]}
                        onPress={() => {
                          unlockWebAudio();
                          void handleConfirmFarmLog(msg.id, msg.suggestedFarmLog!);
                        }}
                        disabled={farmLogSaved || farmLogSaving}
                        accessibilityRole="button"
                        accessibilityLabel={ui.farmLogConfirmBtn}
                      >
                        {farmLogSaving ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons
                            name={farmLogSaved ? 'checkmark-circle' : 'save-outline'}
                            size={16}
                            color="#FFFFFF"
                          />
                        )}
                        <Text style={[styles.reminderActionText, largeText && { fontSize: 15 }]}>
                          {farmLogSaved ? ui.farmLogSavedBtn : ui.farmLogConfirmBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Voice Khata Witness Confirm & WhatsApp Receipt Card */}
                  {msg.suggestedKhataEntry && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="shield-checkmark-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{ui.khataCardTitle}</Text>
                      </View>
                      <View style={styles.financeMetaRow}>
                        <Text style={[styles.financeAmountText, largeText && { fontSize: 22 }]}>
                          {formatINR(msg.suggestedKhataEntry.amount)}
                        </Text>
                        <View style={styles.financeCatPill}>
                          <Text style={styles.financeCatText}>
                            {msg.suggestedKhataEntry.customerName}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedKhataEntry.date} • {msg.suggestedKhataEntry.itemNote}
                      </Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            khataSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmKhataEntry(msg.id, msg.suggestedKhataEntry!);
                          }}
                          disabled={khataSaved || khataSaving}
                          accessibilityRole="button"
                          accessibilityLabel={ui.khataConfirmBtn}
                        >
                          {khataSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={khataSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {khataSaved ? ui.khataSavedBtn : ui.khataConfirmBtn}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() =>
                            void handleShareRawText(
                              ui.khataSlipBtn,
                              msg.suggestedKhataEntry!.witnessSlipText
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={ui.khataSlipBtn}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText}>{ui.khataSlipBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Disambiguation Chips */}
                  {msg.disambiguationOptions && msg.disambiguationOptions.length > 0 && (
                    <View style={styles.recoveryBox}>
                      <Text style={styles.recoveryLabel}>{ui.disambigLabel}</Text>
                      <View style={styles.recoveryChipsRow}>
                        {msg.disambiguationOptions.map((option, idx) => (
                          <TouchableOpacity
                            key={`${msg.id}-disambig-${idx}`}
                            style={styles.disambigChip}
                            onPress={() => {
                              unlockWebAudio();
                              void handleSubmitQuery(option, { preserveSelectedLang: true });
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={option}
                          >
                            <Ionicons name="arrow-forward-circle-outline" size={15} color={PRIMARY_GREEN} />
                            <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                              {option}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* Confirm & Save to Finance Card */}
                  {msg.suggestedFinanceEntry && (
                    <View style={styles.financeDraftCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons
                          name={
                            msg.suggestedFinanceEntry.type === 'expense'
                              ? 'arrow-up-circle-outline'
                              : 'arrow-down-circle-outline'
                          }
                          size={19}
                          color={
                            msg.suggestedFinanceEntry.type === 'expense'
                              ? '#B71C1C'
                              : PRIMARY_GREEN
                          }
                        />
                        <Text style={styles.reminderTitle}>
                          {msg.suggestedFinanceEntry.type === 'expense'
                            ? ui.financeCardTitleExpense
                            : ui.financeCardTitleIncome}
                        </Text>
                      </View>
                      <View style={styles.financeMetaRow}>
                        <Text style={[styles.financeAmountText, largeText && { fontSize: 22 }]}>
                          {formatINR(msg.suggestedFinanceEntry.amount)}
                        </Text>
                        <View style={styles.financeCatPill}>
                          <Text style={styles.financeCatText}>
                            {msg.suggestedFinanceEntry.category}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedFinanceEntry.date} • “{msg.suggestedFinanceEntry.notes}”
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.reminderActionBtn,
                          financeSaved && styles.reminderActionBtnDone,
                        ]}
                        onPress={() => {
                          unlockWebAudio();
                          void handleConfirmFinanceEntry(msg.id, msg.suggestedFinanceEntry!);
                        }}
                        disabled={financeSaved || financeSaving}
                        accessibilityRole="button"
                        accessibilityLabel={ui.financeConfirmBtn}
                      >
                        {financeSaving ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons
                            name={financeSaved ? 'checkmark-circle' : 'save-outline'}
                            size={16}
                            color="#FFFFFF"
                          />
                        )}
                        <Text style={[styles.reminderActionText, largeText && { fontSize: 15 }]}>
                          {financeSaved ? ui.financeSavedBtn : ui.financeConfirmBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Clickable Source Citation Chips */}
                  {msg.sources && msg.sources.length > 0 && (
                    <View style={styles.sourcesWrap}>
                      <Text style={styles.sourcesLabel}>{ui.sourcesLabel}:</Text>
                      <View style={styles.sourcesChips}>
                        {msg.sources.map((src, idx) => (
                          <TouchableOpacity
                            key={`${msg.id}-src-${idx}`}
                            style={styles.sourceChip}
                            onPress={() => void handleOpenSource(src.url)}
                            accessibilityRole="link"
                            accessibilityLabel={src.name}
                          >
                            <Ionicons name="open-outline" size={13} color={PRIMARY_GREEN} />
                            <Text style={styles.sourceChipText} numberOfLines={1}>
                              {src.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* Actionable Spraying / Sowing Reminder Card */}
                  {msg.suggestedReminder && (
                    <View style={styles.reminderCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="alarm-outline" size={18} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{msg.suggestedReminder.title}</Text>
                      </View>
                      <Text style={styles.reminderDetail}>{msg.suggestedReminder.detail}</Text>
                      <Text style={styles.reminderTime}>
                        {ui.reminderRecommendedPrefix} {msg.suggestedReminder.recommendedTime}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.reminderActionBtn,
                          reminderDone && styles.reminderActionBtnDone,
                        ]}
                        onPress={() => void handleScheduleReminder(msg.id, msg.suggestedReminder!)}
                        accessibilityRole="button"
                        accessibilityLabel={ui.setReminderBtn}
                      >
                        <Ionicons
                          name={reminderDone ? 'checkmark-circle' : 'notifications-outline'}
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={[styles.reminderActionText, largeText && { fontSize: 15 }]}>
                          {reminderDone ? ui.reminderSetBtn : ui.setReminderBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Quick Recovery Chips for Out-of-Scope / Fallback Replies */}
                  {msg.isFallback && (
                    <View style={styles.recoveryBox}>
                      <Text style={styles.recoveryLabel}>{ui.fallbackTryLabel}</Text>
                      <View style={styles.recoveryChipsRow}>
                        <TouchableOpacity
                          style={styles.recoveryChip}
                          onPress={() => {
                            unlockWebAudio();
                            void handleSubmitQuery(ui.recoveryWeatherQuery, {
                              preserveSelectedLang: true,
                            });
                          }}
                          accessibilityRole="button"
                        >
                          <Ionicons name="partly-sunny-outline" size={14} color={PRIMARY_GREEN} />
                          <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                            {ui.recoveryWeatherLabel}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.recoveryChip}
                          onPress={() => {
                            unlockWebAudio();
                            void handleSubmitQuery(ui.recoveryMandiQuery, {
                              preserveSelectedLang: true,
                            });
                          }}
                          accessibilityRole="button"
                        >
                          <Ionicons name="pricetag-outline" size={14} color={PRIMARY_GREEN} />
                          <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                            {ui.recoveryMandiLabel}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.recoveryChip}
                          onPress={() => {
                            unlockWebAudio();
                            void handleSubmitQuery(ui.recoverySchemeQuery, {
                              preserveSelectedLang: true,
                            });
                          }}
                          accessibilityRole="button"
                        >
                          <Ionicons name="document-text-outline" size={14} color={PRIMARY_GREEN} />
                          <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                            {ui.recoverySchemeLabel}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              </View>
            );
          })}

          {isThinking && (
            <View style={styles.assistantRow}>
              <View style={styles.thinkingBubble}>
                <ActivityIndicator size="small" color={PRIMARY_GREEN} />
                <Text style={styles.thinkingText}>{ui.thinkingLabel}</Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Status / Reminder / Voice Error Banners */}
        {statusBanner && (
          <View
            style={[
              styles.banner,
              statusBanner.kind === 'error'
                ? styles.bannerError
                : statusBanner.kind === 'info'
                ? styles.bannerInfo
                : styles.bannerSuccess,
              { marginHorizontal: sidePad },
            ]}
          >
            <Ionicons
              name={
                statusBanner.kind === 'error'
                  ? 'alert-circle'
                  : statusBanner.kind === 'info'
                  ? 'information-circle'
                  : 'checkmark-circle'
              }
              size={18}
              color={statusBanner.kind === 'error' ? DANGER : PRIMARY_GREEN}
            />
            <Text style={styles.bannerText}>{statusBanner.text}</Text>
            <TouchableOpacity onPress={() => setStatusBanner(null)} hitSlop={8}>
              <Ionicons name="close" size={17} color={MUTED} />
            </TouchableOpacity>
          </View>
        )}

        {voice.voiceError && (
          <View style={[styles.banner, styles.bannerError, { marginHorizontal: sidePad }]}>
            <Ionicons name="mic-off" size={17} color={DANGER} />
            <Text style={[styles.bannerText, { color: DANGER }]}>{voice.voiceError}</Text>
            <TouchableOpacity onPress={voice.clearVoiceError} hitSlop={8}>
              <Ionicons name="close" size={17} color={DANGER} />
            </TouchableOpacity>
          </View>
        )}

        {/* Compact Always-Ready Interactive Status Bar directly above Composer */}
        {(voice.isSpeaking || voice.isListening || liveTalkActive) && (
          <View
            style={[
              styles.liveStatusBar,
              voice.isSpeaking
                ? styles.liveStatusBarSpeaking
                : awaitingConfirmation
                  ? styles.liveStatusBarConfirm
                  : styles.liveStatusBarListening,
              { marginHorizontal: sidePad },
            ]}
          >
            {voice.isSpeaking ? (
              <Ionicons name="volume-high" size={17} color="#0D47A1" />
            ) : awaitingConfirmation ? (
              <View style={styles.confirmPulseBadge}>
                <Ionicons name="shield-checkmark" size={13} color="#FFFFFF" />
              </View>
            ) : (
              <View style={styles.listeningPulseGreenDot} />
            )}

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[
                  styles.liveStatusTitle,
                  voice.isSpeaking && { color: '#0D47A1' },
                ]}
                numberOfLines={2}
              >
                {voice.isSpeaking
                  ? ui.statusSpeaking
                  : awaitingConfirmation
                    ? ui.statusWaitingConfirm
                    : ui.statusListeningIn.replace(
                        '{lang}',
                        getVaaniLangNativeBadge(selectedLang)
                      )}
              </Text>
              {!!voice.interimTranscript && !voice.isSpeaking && (
                <Text style={[styles.listeningTranscript, largeText && { fontSize: 16 }]}>
                  “{voice.interimTranscript}”
                </Text>
              )}
            </View>

            {voice.isSpeaking ? (
              <TouchableOpacity
                style={styles.statusActionPill}
                onPress={() => {
                  liveTalkRef.current = true;
                  setLiveTalk(true);
                  void voice.toggleListening();
                }}
                accessibilityRole="button"
                accessibilityLabel={ui.tapToSpeakHint}
              >
                <Ionicons name="mic" size={13} color={PRIMARY_GREEN} />
                <Text style={styles.statusActionPillText}>{ui.stop}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.statusActionPill}
                onPress={handlePauseInteractive}
                accessibilityRole="button"
                accessibilityLabel={ui.pauseBtn}
              >
                <Ionicons name="pause-circle-outline" size={14} color={PRIMARY_GREEN} />
                <Text style={styles.statusActionPillText}>{ui.pauseBtn}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bottom Voice + Text Composer */}
        <View
          style={[
            styles.composerBar,
            {
              paddingHorizontal: sidePad,
              gap: isNarrow ? 8 : 10,
            },
          ]}
        >
          <View style={styles.inputWrap}>
            <TextInput
              style={[styles.textInput, largeText && { fontSize: 17 }]}
              value={inputText}
              onChangeText={setInputText}
              placeholder={ui.inputPlaceholder}
              placeholderTextColor="#7A8A7F"
              returnKeyType="send"
              onSubmitEditing={() => {
                unlockWebAudio();
                void handleSubmitQuery(inputText);
              }}
              editable={!isThinking}
              accessibilityLabel={ui.inputPlaceholder}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!inputText.trim() || isThinking) && styles.sendBtnDisabled,
              ]}
              onPress={() => {
                unlockWebAudio();
                void handleSubmitQuery(inputText);
              }}
              disabled={!inputText.trim() || isThinking}
              accessibilityRole="button"
              accessibilityLabel="Send question"
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.micFab,
              isNarrow && styles.micFabNarrow,
              voice.isListening && styles.micFabActive,
            ]}
            onPress={() => {
              unlockWebAudio();
              // Tap-to-Interrupt (Barge-In): if Vaani is speaking, interrupt immediately & listen in 1 tap
              if (voice.isSpeaking) {
                liveTalkRef.current = true;
                setLiveTalk(true);
                if (!autoSpeak) setAutoSpeak(true);
                void voice.toggleListening();
                return;
              }
              if (voice.isListening) {
                handlePauseInteractive();
                return;
              }
              // Default Live Talk to ON when user taps mic so conversation stays interactively listening
              liveTalkRef.current = true;
              setLiveTalk(true);
              if (!autoSpeak) setAutoSpeak(true);
              void voice.startListening(selectedLangRef.current);
            }}
            accessibilityRole="button"
            accessibilityLabel={voice.isListening ? ui.pauseBtn : ui.tapToSpeakHint}
          >
            <Ionicons
              name={voice.isListening ? 'stop' : 'mic'}
              size={isNarrow ? 24 : 27}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: CHAT_CANVAS_BG,
  },
  innerFrame: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
  topPanel: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
    paddingTop: 8,
    paddingBottom: 9,
    gap: 7,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  avatarBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PRIMARY_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titleText: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  titleTextLg: {
    fontSize: 18,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2E7D32',
  },
  locationBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    alignSelf: 'flex-start',
    backgroundColor: '#F2F9F3',
    borderWidth: 1,
    borderColor: '#D2E5D5',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    maxWidth: '100%',
  },
  locationBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRIMARY_GREEN,
    flexShrink: 1,
  },
  locationBadgeDot: {
    fontSize: 11,
    color: MUTED,
    fontWeight: '700',
  },
  locationBadgeLang: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    flexShrink: 0,
  },
  stopAudioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#C62828',
    flexShrink: 0,
  },
  stopAudioText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  horizontalScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 1,
  },
  controlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D5E3D7',
    backgroundColor: '#F5F9F5',
  },
  controlPillActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  controlPillLiveTalkActive: {
    backgroundColor: '#00695C',
    borderColor: '#00695C',
  },
  controlPillSecondaryActive: {
    backgroundColor: LIGHT_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  controlPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  controlPillTextActive: {
    color: '#FFFFFF',
  },
  controlPillTextSecondaryActive: {
    color: PRIMARY_GREEN,
  },
  controlDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#DCE8DE',
    marginHorizontal: 2,
  },
  langPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CFE0D2',
    backgroundColor: '#F8FCF8',
  },
  langPillActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  langPillTextActive: {
    color: '#FFFFFF',
  },
  roleScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 1,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#EEF5EF',
    borderWidth: 1,
    borderColor: '#D2E4D5',
  },
  rolePillActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  rolePillTextActive: {
    color: '#FFFFFF',
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C8DFCB',
    backgroundColor: LIGHT_GREEN,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  savedStripInner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    paddingTop: 2,
  },
  savedBox: {
    minWidth: 122,
    maxWidth: 158,
    backgroundColor: '#F7FBF7',
    borderWidth: 1,
    borderColor: '#D3E5D6',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  savedBoxTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  savedBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: MUTED,
    flexShrink: 1,
  },
  savedBoxValue: {
    fontSize: 13,
    fontWeight: '900',
    color: INK,
  },
  savedBoxMeta: {
    fontSize: 10,
    color: '#566A5C',
    fontWeight: '600',
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    paddingTop: 14,
    paddingBottom: 44,
    gap: 12,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '84%',
    backgroundColor: SOFT_USER_BUBBLE,
    borderWidth: 1,
    borderColor: '#BBE0C0',
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userText: {
    fontSize: 15,
    lineHeight: 21,
    color: INK,
    fontWeight: '500',
  },
  timeRight: {
    fontSize: 10,
    color: '#4F6A56',
    marginTop: 4,
    textAlign: 'right',
  },
  assistantRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  assistantBubble: {
    maxWidth: '94%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4E6D7',
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  assistantMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  assistantBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  assistantSender: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  timeLeft: {
    fontSize: 10,
    color: MUTED,
  },
  trustPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  trustPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  assistantText: {
    fontSize: 15,
    lineHeight: 22,
    color: INK,
  },
  bubbleActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  listenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C5DEC8',
    backgroundColor: '#F3FAF4',
  },
  listenBtnActive: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C5DEC8',
    backgroundColor: '#FFFFFF',
  },
  whatsappSlipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#81C784',
    backgroundColor: '#E8F5E9',
  },
  auditBanner: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 4,
    marginTop: 2,
  },
  auditBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  auditBannerTitle: {
    fontSize: 12,
    fontWeight: '900',
    flex: 1,
  },
  auditBannerDetail: {
    fontSize: 12,
    lineHeight: 17,
    color: INK,
  },
  khataWitnessCard: {
    backgroundColor: '#F3FAF4',
    borderWidth: 1,
    borderColor: '#9CCC9E',
    borderRadius: 14,
    padding: 12,
    gap: 6,
    marginTop: 2,
  },
  khataActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  khataWhatsappBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#81C784',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  khataWhatsappBtnText: {
    color: PRIMARY_GREEN,
    fontSize: 12,
    fontWeight: '800',
  },
  listenBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  listenBtnTextActive: {
    color: '#FFFFFF',
  },
  sourcesWrap: {
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
    paddingTop: 8,
    gap: 6,
  },
  sourcesLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  sourcesChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F2F8F3',
    borderWidth: 1,
    borderColor: '#CFE2D2',
    maxWidth: '100%',
  },
  sourceChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
    flexShrink: 1,
  },
  financeDraftCard: {
    backgroundColor: '#F7FBF7',
    borderWidth: 1,
    borderColor: '#B8D9BC',
    borderRadius: 14,
    padding: 12,
    gap: 6,
    marginTop: 2,
  },
  financeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  financeAmountText: {
    fontSize: 19,
    fontWeight: '900',
    color: INK,
  },
  financeCatPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C2DEC6',
  },
  financeCatText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  reminderCard: {
    backgroundColor: '#F3FAF4',
    borderWidth: 1,
    borderColor: '#BFDDC3',
    borderRadius: 14,
    padding: 12,
    gap: 5,
    marginTop: 2,
  },
  reminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reminderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    flex: 1,
  },
  reminderDetail: {
    fontSize: 12,
    color: INK,
    lineHeight: 18,
  },
  reminderTime: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E6B38',
  },
  reminderActionBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: PRIMARY_GREEN,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  reminderActionBtnDone: {
    backgroundColor: '#2E7D32',
  },
  reminderActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  recoveryBox: {
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
    paddingTop: 8,
    gap: 6,
  },
  recoveryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  recoveryChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  recoveryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBD8BF',
    backgroundColor: LIGHT_GREEN,
  },
  disambigChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PRIMARY_GREEN,
    backgroundColor: '#F3FAF4',
  },
  recoveryChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4E6D7',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  thinkingText: {
    fontSize: 13,
    color: MUTED,
    fontWeight: '600',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  bannerSuccess: {
    backgroundColor: '#E7F6E9',
    borderColor: '#B6DBBC',
  },
  bannerInfo: {
    backgroundColor: '#EDF7EE',
    borderColor: '#C1DFC5',
  },
  bannerError: {
    backgroundColor: '#FDF1F0',
    borderColor: '#F0C6C3',
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: INK,
  },
  liveStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  liveStatusBarListening: {
    backgroundColor: '#EAF7EC',
    borderColor: '#A5D6A7',
  },
  liveStatusBarConfirm: {
    backgroundColor: '#E0F2F1',
    borderColor: '#80CBC4',
  },
  liveStatusBarSpeaking: {
    backgroundColor: '#E3F2FD',
    borderColor: '#90CAF9',
  },
  listeningPulseGreenDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#2E7D32',
    flexShrink: 0,
  },
  confirmPulseBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#00695C',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  liveStatusTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    lineHeight: 16,
  },
  statusActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDDC3',
    flexShrink: 0,
  },
  statusActionPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  listeningTranscript: {
    fontSize: 14,
    color: INK,
    marginTop: 2,
    fontWeight: '600',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DCE8DE',
  },
  inputWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F6FAF6',
    borderWidth: 1,
    borderColor: '#CFE0D2',
    borderRadius: 26,
    paddingLeft: 14,
    paddingRight: 6,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: INK,
    paddingVertical: 10,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PRIMARY_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#A9C2AD',
  },
  micFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PRIMARY_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E3311',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 4,
    flexShrink: 0,
  },
  micFabNarrow: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  micFabActive: {
    backgroundColor: '#C62828',
  },
});
