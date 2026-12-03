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
import { addFinanceEntry } from '../db/financeRepo';
import { Language } from '../i18n/copy';
import { scheduleVaaniSprayReminder } from '../services/notifications';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  getVaaniSavedSnapshot,
  type VaaniSavedSnapshot,
} from '../vaani/localLedgerService';
import {
  DEFAULT_VAANI_LOCATION,
  getUserLocation,
  getVaaniLangNativeBadge,
  loadCachedVaaniLocation,
} from '../vaani/locationService';
import {
  ChatMessage,
  SuggestedFinanceEntry,
  SuggestedReminder,
  TrustBadge,
  VaaniLang,
  VaaniLocation,
  VaaniRole,
} from '../vaani/types';
import { processVaaniQuery } from '../vaani/vaaniController';
import {
  loadVaaniPreferences,
  recordVaaniReminder,
  saveVaaniPreferences,
} from '../vaani/vaaniPrefs';
import { useVaaniVoice } from '../vaani/voiceService';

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
  speedSlow: string;
  speedNormal: string;
  largeTextLabel: string;
  stopAudio: string;
  listen: string;
  stop: string;
  share: string;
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
  };
  roleLabels: Record<VaaniRole, string>;
  trustLabels: Record<TrustBadge, string>;
  roleChips: Record<VaaniRole, VaaniQuickChip[]>;
}

const LANGUAGE_PILLS: { lang: VaaniLang; label: string }[] = [
  { lang: 'en-IN', label: 'English' },
  { lang: 'kn-IN', label: 'ಕನ್ನಡ' },
  { lang: 'kn-en', label: 'Kanglish' },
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

const BASE_EN_UI: VaaniUiStrings = {
  assistantTitle: 'BS Vaani',
  assistantSubtitle: 'Farm, Shop, Mandi & Market Voice Assistant',
  autoSpeakOn: 'Auto-Speak ON',
  autoSpeakOff: 'Auto-Speak OFF',
  speedSlow: 'Slow 0.8x',
  speedNormal: 'Normal 0.95x',
  largeTextLabel: 'A+',
  stopAudio: 'Stop',
  listen: 'Listen',
  stop: 'Stop',
  share: 'Share',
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
      { id: 'f-tomato', label: 'Tomato Price', query: 'What is today’s tomato mandi price?', icon: 'pricetag-outline' },
      { id: 'f-scheme', label: 'PM-KISAN', query: 'Tell me about PM-KISAN scheme', icon: 'document-text-outline' },
      { id: 'f-diary', label: 'My Recent Diary Logs', query: 'Show my recent farm diary logs', icon: 'book-outline' },
    ],
    retail: [
      { id: 'r-galla', label: 'Today’s Galla Total', query: 'What is today’s Galla sales total?', icon: 'cash-outline' },
      { id: 'r-khata', label: 'Pending Khata', query: 'Check pending customer Khata balances', icon: 'people-outline' },
      { id: 'r-ratebook', label: 'My Rate Book', query: 'Check my Rate Book prices', icon: 'list-outline' },
      { id: 'r-expense', label: 'Log Expense / Sale', query: 'Spent 1200 on urea', icon: 'add-circle-outline' },
    ],
    wholesaler: [
      { id: 'w-patti', label: 'Mandi Patti Calc', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
      { id: 'w-rates', label: 'Onion & Tomato APMC', query: 'Onion and tomato APMC mandi rates', icon: 'pricetag-outline' },
      { id: 'w-spoilage', label: 'Heat / Spoilage Weather', query: 'Check weather heat and perishable spoilage risk', icon: 'thermometer-outline' },
      { id: 'w-khata', label: 'Pending Khata', query: 'Check pending customer Khata balances', icon: 'people-outline' },
    ],
    market: [
      { id: 'm-nearby', label: 'Nearby APMC Veg & Fruit Rates', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
      { id: 'm-compare', label: 'Compare 3 Nearby Markets', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
      { id: 'm-board', label: 'Today’s Rate Board', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
      { id: 'm-fresh', label: 'Heat & Freshness Alert', query: 'Check weather heat and perishable spoilage risk', icon: 'thermometer-outline' },
    ],
  },
};

const UI_STRINGS: Record<VaaniLang, VaaniUiStrings> = {
  'en-IN': BASE_EN_UI,
  'kn-IN': {
    ...BASE_EN_UI,
    assistantSubtitle: 'ಕೃಷಿ, ಅಂಗಡಿ, ಮಂಡಿ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಧ್ವನಿ ಸಹಾಯಕ',
    autoSpeakOn: 'ಧ್ವನಿ: ಚಾಲನೆ',
    autoSpeakOff: 'ಧ್ವನಿ: ಬಂದ್',
    speedSlow: 'ನಿಧಾನ 0.8x',
    speedNormal: 'ಸಾಮಾನ್ಯ 0.95x',
    stopAudio: 'ನಿಲ್ಲಿಸಿ',
    listen: 'ಕೇಳಿ',
    stop: 'ನಿಲ್ಲಿಸಿ',
    share: 'ಹಂಚಿ',
    sharedToast: 'WhatsApp / ಶೇರ್ ಮೂಲಕ ಹಂಚಲಾಗಿದೆ.',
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
    recoveryMandiLabel: 'ಟೊಮೆಟೊ APMC ದರ',
    recoveryMandiQuery: 'ಇಂದಿನ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?',
    recoverySchemeLabel: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ',
    recoverySchemeQuery: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ',
    listeningLabel: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ',
    tapToSpeakHint: 'ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ',
    inputPlaceholder: 'ಹವಾಮಾನ, ಹತ್ತಿರದ ಮಂಡಿ ದರ, ಗಲ್ಲಾ, ಖಾತಾ…',
    thinkingLabel: 'BS Vaani ಪರಿಶೀಲಿಸುತ್ತಿದೆ…',
    welcomeMessage:
      'ನಮಸ್ಕಾರ! ನಾನು BS Vaani. ಮೇಲಿನ ನಿಮ್ಮ ಪಾತ್ರವನ್ನು (ರೈತ, ಅಂಗಡಿ, ಹೋಲ್‌ಸೇಲ್ / ಮಂಡಿ, ಅಥವಾ ಮಾರುಕಟ್ಟೆ) ಆಯ್ಕೆ ಮಾಡಿ ಲೈವ್ ಹವಾಮಾನ, ಹತ್ತಿರದ APMC ದರಗಳು, ಪಟ್ಟಿ ಲೆಕ್ಕ, ದರ ಪಟ್ಟಿ ಅಥವಾ ಗಲ್ಲಾ/ಖಾತಾ/ಡೈರಿ ಕೇಳಿ.',
    savedStripLabels: {
      galla: 'ಇಂದಿನ ಗಲ್ಲಾ',
      khata: 'ಬಾಕಿ ಖಾತಾ',
      diary: 'ಇತ್ತೀಚಿನ ಡೈರಿ',
      rateBook: 'ದರ ಪುಸ್ತಕ',
      tapToHear: 'ಕೇಳಲು ಒತ್ತಿ',
      noLogs: 'ದಾಖಲೆಗಳಿಲ್ಲ',
    },
    roleLabels: {
      farmer: 'ರೈತ',
      retail: 'ಅಂಗಡಿ',
      wholesaler: 'ಹೋಲ್‌ಸೇಲ್ / ಮಂಡಿ',
      market: 'ಮಾರುಕಟ್ಟೆ',
    },
    trustLabels: {
      ready: 'BS Vaani ಸಿದ್ಧವಾಗಿದೆ',
      live_api: 'ಲೈವ್ ಹವಾಮಾನ API',
      local_ledger: 'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಲೆಡ್ಜರ್',
      govt_source: 'ಸರ್ಕಾರಿ / ICAR ಮೂಲ',
      calculator: 'ನಿಖರ ಕ್ಯಾಲ್ಕುಲೇಟರ್',
      sample_rate: 'ಹತ್ತಿರದ APMC ದರ',
      offline_cache: 'ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹ',
      guardrail: 'ವ್ಯಾಪ್ತಿ ಮಾರ್ಗದರ್ಶಿ',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'ಹವಾಮಾನ & ಸಿಂಪಡಣೆ', query: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'ಟೊಮೆಟೊ ದರ', query: 'ಇಂದಿನ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'ಪಿಎಂ-ಕಿಸಾನ್', query: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'ನನ್ನ ಡೈರಿ ದಾಖಲೆಗಳು', query: 'ನನ್ನ ಇತ್ತೀಚಿನ ಕೃಷಿ ಡೈರಿ ದಾಖಲೆಗಳನ್ನು ತೋರಿಸಿ', icon: 'book-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ಇಂದಿನ ಗಲ್ಲಾ ಒಟ್ಟು', query: 'ಇಂದಿನ ಗಲ್ಲಾ ಮಾರಾಟ ಎಷ್ಟು?', icon: 'cash-outline' },
        { id: 'r-khata', label: 'ಬಾಕಿ ಖಾತಾ', query: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರ ಖಾತಾ ತೋರಿಸಿ', icon: 'people-outline' },
        { id: 'r-ratebook', label: 'ನನ್ನ ದರ ಪುಸ್ತಕ', query: 'ನನ್ನ ದರ ಪುಸ್ತಕ (Rate Book) ಬೆಲೆ ತೋರಿಸಿ', icon: 'list-outline' },
        { id: 'r-expense', label: 'ಖರ್ಚು / ಮಾರಾಟ ದಾಖಲಿಸಿ', query: 'ಯೂರಿಯಾಗೆ 1200 ರೂ ಖರ್ಚು', icon: 'add-circle-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'ಈರುಳ್ಳಿ & ಟೊಮೆಟೊ APMC', query: 'ಈರುಳ್ಳಿ ಮತ್ತು ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'ಬಿಸಿಲು / ಹಾಳಾಗುವ ಎಚ್ಚರಿಕೆ', query: 'ಇಂದಿನ ಬಿಸಿಲು ಮತ್ತು ಹವಾಮಾನ ತಪಾಸಣೆ', icon: 'thermometer-outline' },
        { id: 'w-khata', label: 'ಬಾಕಿ ಖಾತಾ', query: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರ ಖಾತಾ ತೋರಿಸಿ', icon: 'people-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'ಹತ್ತಿರದ APMC ತರಕಾರಿ & ಹಣ್ಣು', query: 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ದರಗಳು', icon: 'location-outline' },
        { id: 'm-compare', label: '3 ಹತ್ತಿರದ ಮಂಡಿ ಹೋಲಿಕೆ', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'ಇಂದಿನ ದರ ಪಟ್ಟಿ', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'ಬಿಸಿಲು & ತಾಜಾತನ ಎಚ್ಚರಿಕೆ', query: 'ಇಂದಿನ ಬಿಸಿಲು ಮತ್ತು ಹವಾಮಾನ ತಪಾಸಣೆ', icon: 'thermometer-outline' },
      ],
    },
  },
  'kn-en': {
    ...BASE_EN_UI,
    assistantSubtitle: 'Krishi, Shop, Mandi & Market Voice Assistant',
    welcomeMessage:
      'Namaskara! Naanu BS Vaani. Mele nimma role select maadi (Farmer, Retail Shop, Wholesaler / Mandi, Market) — live havamana, hattirada APMC veg & fruit rates, Patti lekka, Rate Board athava nimma Galla/Khata/Diary kelabahudu.',
    trustLabels: {
      ...BASE_EN_UI.trustLabels,
      ready: 'BS Vaani Ready Ide',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'Live Havamana & Spray', query: 'Indina havamana mattu spray window hege ide?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'Tomato Mandi Rate', query: 'Indina tomato mandi price eshtu?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'PM-KISAN Yojana', query: 'PM-KISAN scheme bagge heli', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'Nanna Diary Logs', query: 'Show my recent farm diary logs', icon: 'book-outline' },
      ],
      retail: BASE_EN_UI.roleChips.retail,
      wholesaler: BASE_EN_UI.roleChips.wholesaler,
      market: [
        { id: 'm-nearby', label: 'Hattirada APMC Veg & Fruit', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
        { id: 'm-compare', label: 'Compare 3 Nearby Markets', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'Indina Rate Board', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'Bisilu / Freshness Alert', query: 'Check weather heat and perishable spoilage risk', icon: 'thermometer-outline' },
      ],
    },
  },
  'te-IN': {
    ...BASE_EN_UI,
    assistantSubtitle: 'రైతు, దుకాణం, మండీ & మార్కెట్ వాయిస్ అసిస్టెంట్',
    autoSpeakOn: 'వాయిస్: ON',
    autoSpeakOff: 'వాయిస్: OFF',
    speedSlow: 'నెమ్మది 0.8x',
    speedNormal: 'సాధారణం 0.95x',
    stopAudio: 'ఆపు',
    listen: 'వినండి',
    stop: 'ఆపు',
    share: 'షేర్',
    sourcesLabel: 'ఆధారాలు',
    setReminderBtn: 'పిచికారీ / విత్తన రిమైండర్ పెట్టండి',
    reminderSetBtn: 'రిమైండర్ సెట్ అయింది',
    financeConfirmBtn: 'నిర్ధారించి ఫైనాన్స్‌లో సేవ్ చేయండి',
    financeSavedBtn: 'ఫైనాన్స్‌లో సేవ్ అయింది',
    listeningLabel: 'వింటోంది… మీ ప్రశ్న అడగండి',
    inputPlaceholder: 'వాతావరణం, సమీప మార్కెట్ ధర, గల్లా, ఖాతా…',
    thinkingLabel: 'BS Vaani పరిశీలిస్తోంది…',
    welcomeMessage:
      'నమస్కారం! నేను BS Vaani. పైన మీ పాత్రను ఎంచుకుని (రైతు, దుకాణం, హోల్‌సేల్ / మండీ, మార్కెట్) లైవ్ వాతావరణం, సమీప APMC ధరలు, పట్టీ లెక్కలు, రేట్ బోర్డ్ లేదా మీ గల్లా/ఖాతా/డైరీ గురించి అడగండి.',
    savedStripLabels: {
      galla: 'నేటి గల్లా',
      khata: 'బాకీ ఖాతా',
      diary: 'ఇటీవలి డైరీ',
      rateBook: 'రేట్ బుక్',
      tapToHear: 'వినడానికి నొక్కండి',
      noLogs: 'నమోదులు లేవు',
    },
    roleLabels: {
      farmer: 'రైతు',
      retail: 'దుకాణం',
      wholesaler: 'హోల్‌సేల్ / మండీ',
      market: 'మార్కెట్',
    },
    trustLabels: {
      ready: 'BS Vaani సిద్ధం',
      live_api: 'లైవ్ వాతావరణం API',
      local_ledger: 'మీ లోకల్ లెడ్జర్',
      govt_source: 'ప్రభుత్వ / ICAR ఆధారం',
      calculator: 'ఖచ్చితమైన క్యాలిక్యులేటర్',
      sample_rate: 'సమీప APMC ధరలు',
      offline_cache: 'ఆఫ్‌లైన్ క్యాష్',
      guardrail: 'పరిధి మార్గదర్శి',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'లైవ్ వాతావరణం & స్ప్రే', query: 'ఈరోజు వాతావరణం మరియు పిచికారీ సమయం ఎలా ఉంది?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'టమాటా ధర', query: 'ఈరోజు టమాటా మార్కెట్ ధర ఎంత?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'పిఎం-కిసాన్', query: 'పిఎం-కిసాన్ పథకం గురించి చెప్పండి', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'నా డైరీ నమోదులు', query: 'నా ఇటీవలి వ్యవసాయ డైరీ చూపించు', icon: 'book-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'నేటి గల్లా మొత్తం', query: 'నేటి గల్లా మొత్తం ఎంత?', icon: 'cash-outline' },
        { id: 'r-khata', label: 'బాకీ ఖాతా', query: 'కస్టమర్ బాకీ ఖాతా చూపించు', icon: 'people-outline' },
        { id: 'r-ratebook', label: 'నా రేట్ బుక్', query: 'నా రేట్ బుక్ ధరలు చూపించు', icon: 'list-outline' },
        { id: 'r-expense', label: 'ఖర్చు / అమ్మకం నమోదు', query: 'Spent 1200 on urea', icon: 'add-circle-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'మండీ పట్టీ లెక్క', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'ఉల్లి & టమాటా APMC', query: 'ఉల్లిపాయ మరియు టమాటా మార్కెట్ ధర ఎంత?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'వేడి / నిల్వ అలర్ట్', query: 'ఈరోజు ఎండ మరియు వాతావరణం తనిఖీ చేయి', icon: 'thermometer-outline' },
        { id: 'w-khata', label: 'బాకీ ఖాతా', query: 'కస్టమర్ బాకీ ఖాతా చూపించు', icon: 'people-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'సమీప APMC కూరగాయలు & పండ్లు', query: 'సమీప మార్కెట్ ధరలు', icon: 'location-outline' },
        { id: 'm-compare', label: '3 సమీప మార్కెట్ల పోలిక', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'నేటి రేట్ బోర్డ్', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'వేడి & తాజాదనం అలర్ట్', query: 'ఈరోజు ఎండ మరియు వాతావరణం తనిఖీ చేయి', icon: 'thermometer-outline' },
      ],
    },
  },
  'ta-IN': {
    ...BASE_EN_UI,
    assistantSubtitle: 'விவசாயம், கடை, மண்டி & சந்தை குரல் உதவியாளர்',
    autoSpeakOn: 'குரல்: ON',
    autoSpeakOff: 'குரல்: OFF',
    speedSlow: 'மெதுவாக 0.8x',
    speedNormal: 'இயல்பு 0.95x',
    stopAudio: 'நிறுத்து',
    listen: 'கேள்',
    stop: 'நிறுத்து',
    share: 'பகிர்',
    sourcesLabel: 'ஆதாரங்கள்',
    setReminderBtn: 'தெளிப்பு / விதைப்பு நினைவூட்டல் அமை',
    reminderSetBtn: 'நினைவூட்டல் அமைக்கப்பட்டது',
    financeConfirmBtn: 'உறுதிசெய்து நிதியில் சேமி',
    financeSavedBtn: 'நிதியில் சேமிக்கப்பட்டது',
    listeningLabel: 'கேட்கிறது… உங்கள் கேள்வியைப் பேசுங்கள்',
    inputPlaceholder: 'வானிலை, அருகிலுள்ள சந்தை, கல்லா, பாக்கி…',
    thinkingLabel: 'BS Vaani சரிபார்க்கிறது…',
    welcomeMessage:
      'வணக்கம்! நான் BS Vaani. மேலே உங்கள் பங்கைத் தேர்ந்தெடுத்து (விவசாயி, கடை, மொத்த / மண்டி, அல்லது சந்தை) வானிலை, அருகிலுள்ள APMC விலைகள், மண்டி பட்டி கணக்கு, விலை பலகை அல்லது கல்லா/பாக்கி/நாட்குறிப்பு பற்றி கேளுங்கள்.',
    savedStripLabels: {
      galla: 'இன்றைய கல்லா',
      khata: 'நிலுவை பாக்கி',
      diary: 'சமீப நாட்குறிப்பு',
      rateBook: 'விலை புத்தகம்',
      tapToHear: 'கேட்க தட்டவும்',
      noLogs: 'பதிவு இல்லை',
    },
    roleLabels: {
      farmer: 'விவசாயி',
      retail: 'கடை',
      wholesaler: 'மொத்த / மண்டி',
      market: 'சந்தை',
    },
    trustLabels: {
      ready: 'BS Vaani தயார்',
      live_api: 'நேரடி வானிலை API',
      local_ledger: 'உங்கள் உள்ளூர் கணக்கு',
      govt_source: 'அரசு / ICAR ஆதாரம்',
      calculator: 'துல்லிய கணிப்பான்',
      sample_rate: 'அருகிலுள்ள APMC விலை',
      offline_cache: 'ஆஃப்லைன் தரவு',
      guardrail: 'எல்லை வழிகாட்டி',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'வானிலை & தெளிப்பு', query: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'தக்காளி விலை', query: 'இன்றைய தக்காளி சந்தை விலை என்ன?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'பிஎம்-கிசான்', query: 'பிஎம்-கிசான் திட்டம் பற்றி கூறுங்கள்', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'என் நாட்குறிப்பு', query: 'எனது சமீபத்திய விவசாய நாட்குறிப்பு பதிவுகளைக் காட்டு', icon: 'book-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'இன்றைய கல்லா', query: 'இன்றைய கல்லா மொத்த விற்பனை எவ்வளவு?', icon: 'cash-outline' },
        { id: 'r-khata', label: 'நிலுவை பாக்கி', query: 'வாடிக்கையாளர் நிலுவை கணக்கு பாக்கி காட்டு', icon: 'people-outline' },
        { id: 'r-ratebook', label: 'என் விலை புத்தகம்', query: 'எனது விலை புத்தகம் (Rate Book) காட்டு', icon: 'list-outline' },
        { id: 'r-expense', label: 'செலவு / விற்பனை பதிவு', query: 'யூரியாவுக்கு 1200 செலவு', icon: 'add-circle-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'மண்டி பட்டி கணக்கு', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'வெங்காயம் & தக்காளி APMC', query: 'வெங்காயம் மற்றும் தக்காளி சந்தை விலை என்ன?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'வெப்பம் / சேமிப்பு எச்சரிக்கை', query: 'இன்றைய வெப்பம் மற்றும் வானிலை தகவல்', icon: 'thermometer-outline' },
        { id: 'w-khata', label: 'நிலுவை பாக்கி', query: 'வாடிக்கையாளர் நிலுவை கணக்கு பாக்கி காட்டு', icon: 'people-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'அருகிலுள்ள APMC விலைகள்', query: 'அருகிலுள்ள சந்தை விலைகள்', icon: 'location-outline' },
        { id: 'm-compare', label: '3 அருகிலுள்ள சந்தை ஒப்பீடு', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'இன்றைய விலை பலகை', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'வெப்பம் & புத்துணர்வு எச்சரிக்கை', query: 'இன்றைய வெப்பம் மற்றும் வானிலை தகவல்', icon: 'thermometer-outline' },
      ],
    },
  },
  'ml-IN': {
    ...BASE_EN_UI,
    assistantSubtitle: 'കർഷക, കട, മണ്ടി & മാർക്കറ്റ് വോയ്സ് അസിസ്റ്റന്റ്',
    autoSpeakOn: 'ശബ്ദം: ON',
    autoSpeakOff: 'ശബ്ദം: OFF',
    speedSlow: 'പതുക്കെ 0.8x',
    speedNormal: 'സാധാരണം 0.95x',
    stopAudio: 'നിർത്തുക',
    listen: 'കേൾക്കുക',
    stop: 'നിർത്തുക',
    share: 'ഷെയർ',
    sourcesLabel: 'ഉറവിടങ്ങൾ',
    setReminderBtn: 'സ്പ്രേ / വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ',
    reminderSetBtn: 'ഓർമ്മപ്പെടുത്തൽ സജ്ജമാക്കി',
    financeConfirmBtn: 'ഉറപ്പാക്കി ഫിനാൻസിൽ സേവ് ചെയ്യുക',
    financeSavedBtn: 'ഫിനാൻസിൽ സേവ് ചെയ്തു',
    listeningLabel: 'കേൾക്കുന്നു… നിങ്ങളുടെ ചോദ്യം ചോദിക്കുക',
    inputPlaceholder: 'കാലാവസ്ഥ, സമീപ മാർക്കറ്റ് വില, ഗല്ല, ഖാത…',
    thinkingLabel: 'BS Vaani പരിശോധിക്കുന്നു…',
    welcomeMessage:
      'നമസ്കാരം! ഞാൻ BS Vaani. മുകളിൽ നിങ്ങളുടെ റോൾ തിരഞ്ഞെടുത്ത് (കർഷകൻ, കട, ഹോൾസെയിൽ / മണ്ടി, മാർക്കറ്റ്) കാലാവസ്ഥ, സമീപ APMC നിരക്കുകൾ, മണ്ടി പട്ടി കണക്ക്, റേറ്റ് ബോർഡ് അല്ലെങ്കിൽ ഗല്ല/ഖാത/ഡയറി ചോദിക്കാം.',
    savedStripLabels: {
      galla: 'ഇന്നത്തെ ഗല്ല',
      khata: 'ബാക്കി ഖാത',
      diary: 'സമീപ ഡയറി',
      rateBook: 'റേറ്റ് ബുക്ക്',
      tapToHear: 'കേൾക്കാൻ ടാപ്പ്',
      noLogs: 'രേഖകളില്ല',
    },
    roleLabels: {
      farmer: 'കർഷകൻ',
      retail: 'കട',
      wholesaler: 'ഹോൾസെയിൽ / മണ്ടി',
      market: 'മാർക്കറ്റ്',
    },
    trustLabels: {
      ready: 'BS Vaani തയ്യാറാണ്',
      live_api: 'തത്സമയ കാലാവസ്ഥ API',
      local_ledger: 'നിങ്ങളുടെ ലോക്കൽ ലെഡ്ജർ',
      govt_source: 'സർക്കാർ / ICAR ഉറവിടം',
      calculator: 'കൃത്യമായ കാൽക്കുലേറ്റർ',
      sample_rate: 'സമീപ APMC നിരക്കുകൾ',
      offline_cache: 'ഓഫ്‌ലൈൻ കാഷ്',
      guardrail: 'പരിധി മാർഗ്ഗനിർദ്ദേശം',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'കാലാവസ്ഥ & സ്പ്രേ', query: 'ഇന്നത്തെ കാലാവസ്ഥയും സ്പ്രേ സമയവും എങ്ങനെയാണ്?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'തക്കാളി വില', query: 'ഇന്നത്തെ തക്കാളി മാർക്കറ്റ് വില എത്ര?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'പിഎം-കിസാൻ', query: 'പിഎം-കിസാൻ പദ്ധതിയെക്കുറിച്ച് പറയൂ', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'എന്റെ ഡയറി', query: 'എന്റെ സമീപകാല കൃഷി ഡയറി കാണിക്കൂ', icon: 'book-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ഇന്നത്തെ ഗല്ല', query: 'ഇന്നത്തെ ഗല്ല ആകെ വിൽപ്പന എത്ര?', icon: 'cash-outline' },
        { id: 'r-khata', label: 'ബാക്കി ഖാത', query: 'ബാക്കി ഖാത കാണിക്കൂ', icon: 'people-outline' },
        { id: 'r-ratebook', label: 'എന്റെ റേറ്റ് ബുക്ക്', query: 'എന്റെ റേറ്റ് ബുക്ക് കാണിക്കൂ', icon: 'list-outline' },
        { id: 'r-expense', label: 'ചെലവ് / വിൽപ്പന', query: 'Spent 1200 on urea', icon: 'add-circle-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'മണ്ടി പട്ടി കണക്ക്', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'ഉള്ളി & തക്കാളി APMC', query: 'സവാള തക്കാളി മാർക്കറ്റ് നിരക്ക് എത്ര?', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'ചൂട് / സംഭരണ ജാഗ്രത', query: 'ഇന്നത്തെ ചൂടും കാലാവസ്ഥയും പരിശോധിക്കൂ', icon: 'thermometer-outline' },
        { id: 'w-khata', label: 'ബാക്കി ഖാത', query: 'ബാക്കി ഖാത കാണിക്കൂ', icon: 'people-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'സമീപ APMC നിരക്കുകൾ', query: 'സമീപ മാർക്കറ്റ് നിരക്കുകൾ', icon: 'location-outline' },
        { id: 'm-compare', label: '3 സമീപ മാർക്കറ്റ് താരതമ്യം', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'ഇന്നത്തെ റേറ്റ് ബോർഡ്', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'ചൂട് & പുതുമ മുന്നറിയിപ്പ്', query: 'ഇന്നത്തെ ചൂടും കാലാവസ്ഥയും പരിശോധിക്കൂ', icon: 'thermometer-outline' },
      ],
    },
  },
  'hi-IN': {
    ...BASE_EN_UI,
    assistantSubtitle: 'किसान, दुकान, मंडी व मार्केट वॉइस सहायक',
    autoSpeakOn: 'बोलें: चालू',
    autoSpeakOff: 'बोलें: बंद',
    speedSlow: 'धीमा 0.8x',
    speedNormal: 'सामान्य 0.95x',
    stopAudio: 'रोकें',
    listen: 'सुनें',
    stop: 'रोकें',
    share: 'शेयर',
    sourcesLabel: 'स्रोत',
    setReminderBtn: 'छिड़काव / बुवाई रिमाइंडर लगाएं',
    reminderSetBtn: 'रिमाइंडर सेट हो गया',
    financeConfirmBtn: 'पुष्टि करें और फाइनेंस में सेव करें',
    financeSavedBtn: 'फाइनेंस में सेव हो गया',
    listeningLabel: 'सुन रहा हूँ… अपना सवाल बोलें',
    inputPlaceholder: 'मौसम, नजदीकी मंडी भाव, गल्ला, खाता…',
    thinkingLabel: 'BS Vaani जांच रहा है…',
    welcomeMessage:
      'नमस्ते! मैं BS Vaani हूँ। ऊपर अपनी भूमिका चुनें (किसान, दुकान, होलसेल / मंडी, या मार्केट) और लाइव मौसम, नजदीकी APMC भाव, पट्टी हिसाब, रेट बोर्ड या अपने गल्ला/खाता/डायरी के बारे में पूछें।',
    savedStripLabels: {
      galla: 'आज का गल्ला',
      khata: 'बकाया खाता',
      diary: 'ताज़ा डायरी',
      rateBook: 'रेट बुक',
      tapToHear: 'सुनने के लिए दबाएं',
      noLogs: 'कोई एंट्री नहीं',
    },
    roleLabels: {
      farmer: 'किसान',
      retail: 'दुकान',
      wholesaler: 'होलसेल / मंडी',
      market: 'मार्केट',
    },
    trustLabels: {
      ready: 'BS Vaani तैयार है',
      live_api: 'लाइव मौसम API',
      local_ledger: 'आपका लोकल लेजर',
      govt_source: 'सरकारी / ICAR स्रोत',
      calculator: 'सटीक कैलकुलेटर',
      sample_rate: 'नजदीकी APMC भाव',
      offline_cache: 'ऑफ़लाइन कैश',
      guardrail: 'सीमा गाइड',
    },
    roleChips: {
      farmer: [
        { id: 'f-weather', label: 'लाइव मौसम व छिड़काव', query: 'आज का मौसम और छिड़काव का समय कैसा है?', icon: 'partly-sunny-outline' },
        { id: 'f-tomato', label: 'टमाटर भाव', query: 'आज टमाटर का मंडी भाव क्या है?', icon: 'pricetag-outline' },
        { id: 'f-scheme', label: 'पीएम-किसान', query: 'पीएम-किसान योजना के बारे में बताएं', icon: 'document-text-outline' },
        { id: 'f-diary', label: 'मेरी खेत डायरी', query: 'मेरी हाल की खेत डायरी दिखाएं', icon: 'book-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'आज का गल्ला', query: 'आज का गल्ला कुल बिक्री कितनी है?', icon: 'cash-outline' },
        { id: 'r-khata', label: 'बकाया खाता', query: 'ग्राहकों का बकाया खाता दिखाएं', icon: 'people-outline' },
        { id: 'r-ratebook', label: 'मेरी रेट बुक', query: 'मेरी रेट बुक के भाव दिखाएं', icon: 'list-outline' },
        { id: 'r-expense', label: 'खर्च / बिक्री दर्ज करें', query: 'यूरिया पर 1200 खर्च किया', icon: 'add-circle-outline' },
      ],
      wholesaler: [
        { id: 'w-patti', label: 'मंडी पट्टी हिसाब', query: '20 crates @ 450, 5% comm', icon: 'calculator-outline' },
        { id: 'w-rates', label: 'प्याज व टमाटर APMC', query: 'प्याज और टमाटर का मंडी भाव बताएं', icon: 'pricetag-outline' },
        { id: 'w-spoilage', label: 'गर्मी / खराब होने का अलर्ट', query: 'आज की गर्मी और मौसम जांचें', icon: 'thermometer-outline' },
        { id: 'w-khata', label: 'बकाया खाता', query: 'ग्राहकों का बकाया खाता दिखाएं', icon: 'people-outline' },
      ],
      market: [
        { id: 'm-nearby', label: 'नजदीकी APMC सब्जी व फल', query: 'नजदीकी मंडी भाव दिखाएं', icon: 'location-outline' },
        { id: 'm-compare', label: '3 नजदीकी मंडी तुलना', query: 'Compare 3 nearby markets for tomato price', icon: 'git-compare-outline' },
        { id: 'm-board', label: 'आज का रेट बोर्ड', query: 'rate board tomato 30 onion 40 banana 55', icon: 'clipboard-outline' },
        { id: 'm-fresh', label: 'गर्मी व ताज़गी अलर्ट', query: 'आज की गर्मी और मौसम जांचें', icon: 'thermometer-outline' },
      ],
    },
  },
};

function mapAppLangToVaaniLang(appLang?: Language): VaaniLang {
  switch (appLang) {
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
    id: `vaani-welcome-${lang}`,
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
  onFinanceSaved?: () => void;
  onShowAlert?: (title: string, message: string) => void;
}

export function VaaniAssistantScreen({
  appLanguage = 'en',
  db = null,
  ownerId = null,
  workspaceId = 'default',
  lg = false,
  horizontalPadding = 14,
  contentMaxWidth = 1120,
  onFinanceSaved,
  onShowAlert,
}: VaaniAssistantScreenProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 380;
  const initialLang = useMemo(() => mapAppLangToVaaniLang(appLanguage), [appLanguage]);
  const [selectedLang, setSelectedLang] = useState<VaaniLang>(initialLang);
  const [selectedRole, setSelectedRole] = useState<VaaniRole>('farmer');
  const [autoSpeak, setAutoSpeak] = useState(true);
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
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage(initialLang)]);
  const [scheduledReminderIds, setScheduledReminderIds] = useState<Record<string, boolean>>({});
  const [savedFinanceIds, setSavedFinanceIds] = useState<Record<string, boolean>>({});
  const [savingFinanceId, setSavingFinanceId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const msgCounterRef = useRef(1);
  const selectedLangRef = useRef(selectedLang);
  const autoSpeakRef = useRef(autoSpeak);
  const speechRateRef = useRef(0.95);
  const userLocationRef = useRef(userLocation);
  const ledgerCtxRef = useRef({ db, ownerId, workspaceId });
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasManualLangRef = useRef(false);

  const speechRate = slowSpeech ? 0.8 : 0.95;

  const refreshSavedStrip = useCallback(async () => {
    const snap = await getVaaniSavedSnapshot({ db, ownerId, workspaceId });
    setSavedSnapshot(snap);
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    let alive = true;
    void getVaaniSavedSnapshot({ db, ownerId, workspaceId }).then((snap) => {
      if (alive) {
        setSavedSnapshot(snap);
      }
    });
    return () => {
      alive = false;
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
      if (prefs.selectedLang) {
        hasManualLangRef.current = true;
        setSelectedLang(prefs.selectedLang);
        setMessages((prev) =>
          prev.length === 1 && prev[0].id.startsWith('vaani-welcome-')
            ? [createWelcomeMessage(prefs.selectedLang!)]
            : prev
        );
      }
      setSelectedRole(prefs.selectedRole);
      setAutoSpeak(prefs.autoSpeak);
      setSlowSpeech(prefs.slowSpeech);
      setLargeText(prefs.largeText);
      setPrefsLoaded(true);

      const liveLoc = await getUserLocation();
      if (!alive) return;
      setUserLocation(liveLoc);
      if (!hasManualLangRef.current && appLanguage === 'en' && liveLoc.autoLang) {
        setSelectedLang(liveLoc.autoLang);
        setMessages((prev) =>
          prev.length === 1 && prev[0].id.startsWith('vaani-welcome-')
            ? [createWelcomeMessage(liveLoc.autoLang)]
            : prev
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [appLanguage]);

  useEffect(() => {
    if (!prefsLoaded) return;
    void saveVaaniPreferences({
      selectedLang: hasManualLangRef.current ? selectedLang : undefined,
      selectedRole,
      autoSpeak,
      slowSpeech,
      largeText,
    });
  }, [prefsLoaded, selectedLang, selectedRole, autoSpeak, slowSpeech, largeText]);

  useEffect(() => {
    selectedLangRef.current = selectedLang;
  }, [selectedLang]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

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

  const voice = useVaaniVoice({
    lang: selectedLang,
    speechRate,
    onFinalTranscript: (transcript) => {
      void handleSubmitQueryRef.current(transcript);
    },
  });

  const handleRefreshLocation = useCallback(async () => {
    if (refreshingGps) return;
    setRefreshingGps(true);
    try {
      const fresh = await getUserLocation({ forceRefresh: true });
      setUserLocation(fresh);
      showBanner('success', `📍 ${fresh.displayLabel} (${fresh.state})`);
    } catch {
      showBanner('error', 'Could not refresh GPS location right now.');
    } finally {
      setRefreshingGps(false);
    }
  }, [refreshingGps, showBanner]);

  const handleSubmitQuery = useCallback(
    async (rawQuery: string) => {
      const clean = rawQuery.trim();
      if (!clean) return;

      const lang = selectedLangRef.current;
      voice.clearVoiceError();
      voice.stopAudio();
      setInputText('');

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${msgCounterRef.current++}`,
        role: 'user',
        text: clean,
        timestamp: formatNowTime(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);
      scrollToBottom();

      try {
        const reply = await processVaaniQuery(
          clean,
          lang,
          ledgerCtxRef.current,
          userLocationRef.current
        );
        const assistantId = `a-${Date.now()}-${msgCounterRef.current++}`;
        const assistantMsg: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          text: reply.text,
          spokenText: reply.spokenText,
          timestamp: formatNowTime(),
          trustBadge: reply.trustBadge,
          sources: reply.sources,
          suggestedReminder: reply.suggestedReminder,
          suggestedFinanceEntry: reply.suggestedFinanceEntry,
          disambiguationOptions: reply.disambiguationOptions,
          isFallback: reply.isFallback,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        scrollToBottom();

        if (autoSpeakRef.current) {
          voice.speakMessage(
            assistantId,
            reply.spokenText || reply.text,
            lang,
            speechRateRef.current
          );
        }
      } catch {
        const fallbackMsg: ChatMessage = {
          id: `a-err-${Date.now()}-${msgCounterRef.current++}`,
          role: 'assistant',
          text: UI_STRINGS[lang].welcomeMessage,
          timestamp: formatNowTime(),
          trustBadge: 'guardrail',
          isFallback: true,
        };
        setMessages((prev) => [...prev, fallbackMsg]);
        scrollToBottom();
      } finally {
        setIsThinking(false);
      }
    },
    [scrollToBottom, voice]
  );

  useEffect(() => {
    handleSubmitQueryRef.current = handleSubmitQuery;
  }, [handleSubmitQuery]);

  const handleSelectLang = useCallback(
    (nextLang: VaaniLang) => {
      hasManualLangRef.current = true;
      voice.stopAudio();
      voice.clearVoiceError();
      setSelectedLang(nextLang);
      setMessages((prev) => {
        if (prev.length === 1 && prev[0].role === 'assistant' && prev[0].id.startsWith('vaani-welcome-')) {
          return [createWelcomeMessage(nextLang)];
        }
        return prev;
      });
    },
    [voice]
  );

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
      const payload = `BS Vaani · BhoomiShakti\n${msg.text}${sourceFooter}`;

      try {
        const outcome = await shareTextMessage('BS Vaani', payload);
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

  const handleConfirmFinanceEntry = useCallback(
    async (messageId: string, entry: SuggestedFinanceEntry) => {
      const ui = UI_STRINGS[selectedLangRef.current];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.('BS Vaani', ui.financeDbUnavailable);
        return;
      }
      if (savedFinanceIds[messageId] || savingFinanceId === messageId) return;

      setSavingFinanceId(messageId);
      try {
        await addFinanceEntry(db, entry, ownerId, workspaceId);
        setSavedFinanceIds((prev) => ({ ...prev, [messageId]: true }));
        onFinanceSaved?.();
        void refreshSavedStrip();
        showBanner('success', `${ui.financeSavedToast} (${formatINR(entry.amount)} · ${entry.category})`);
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingFinanceId(null);
      }
    },
    [db, onFinanceSaved, onShowAlert, ownerId, refreshSavedStrip, savedFinanceIds, savingFinanceId, showBanner, workspaceId]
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

  const ui = UI_STRINGS[selectedLang];
  const activeQuickChips = ui.roleChips[selectedRole];
  const bodyFontSize = largeText ? 18 : 15;
  const bodyLineHeight = largeText ? 27 : 22;
  const chipFontSize = largeText ? 14 : 12;
  const sidePad = isNarrow ? 10 : horizontalPadding;
  const autoLangBadge = getVaaniLangNativeBadge(userLocation.autoLang);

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
            <View style={styles.avatarBadge}>
              <Ionicons name="mic" size={19} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.titleLine}>
                <Text style={[styles.titleText, lg && styles.titleTextLg]}>{ui.assistantTitle}</Text>
                <View style={styles.liveDot} />
              </View>
              <TouchableOpacity
                style={styles.locationBadgeBtn}
                onPress={() => void handleRefreshLocation()}
                accessibilityRole="button"
                accessibilityLabel="Refresh GPS location"
              >
                {refreshingGps ? (
                  <ActivityIndicator size="small" color={PRIMARY_GREEN} style={{ transform: [{ scale: 0.7 }] }} />
                ) : (
                  <Ionicons name="location" size={12} color={PRIMARY_GREEN} />
                )}
                <Text style={styles.locationBadgeText} numberOfLines={1}>
                  {userLocation.placeName}, {userLocation.state} • Auto: {autoLangBadge}
                </Text>
                <Ionicons name="refresh-outline" size={11} color={MUTED} />
              </TouchableOpacity>
            </View>

            {voice.isSpeaking && (
              <TouchableOpacity
                style={styles.stopAudioBtn}
                onPress={voice.stopAudio}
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
                if (!next) voice.stopAudio();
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
                onPress={() => void handleSubmitQuery(chip.query)}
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
              onPress={() => void handleSubmitQuery('What is today’s Galla sales total?')}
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
                {savedSnapshot.gallaBillsCount} bill{savedSnapshot.gallaBillsCount === 1 ? '' : 's'} • {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => void handleSubmitQuery('Check pending customer Khata balances')}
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
                {savedSnapshot.khataPendingCustomers} due • {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() => void handleSubmitQuery('Show my recent farm diary logs')}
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
                {savedSnapshot.diaryCount} log{savedSnapshot.diaryCount === 1 ? '' : 's'} • {ui.savedStripLabels.tapToHear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.savedBox}
              onPress={() =>
                void handleSubmitQuery(
                  savedSnapshot.rateBookCount > 0
                    ? 'Check my Rate Book prices'
                    : 'This week’s farm expenses'
                )
              }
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
                {savedSnapshot.rateBookCount} items
              </Text>
              <Text style={styles.savedBoxMeta} numberOfLines={1}>
                7d exp: {formatINR(savedSnapshot.weekExpensesTotal)}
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
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isThisSpeaking = voice.isSpeaking && voice.speakingMessageId === msg.id;
            const reminderDone = Boolean(scheduledReminderIds[msg.id]);
            const financeSaved = Boolean(savedFinanceIds[msg.id]);
            const financeSaving = savingFinanceId === msg.id;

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
                      <Ionicons name="leaf" size={13} color={PRIMARY_GREEN} />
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
                        if (isThisSpeaking) {
                          voice.stopAudio();
                        } else {
                          voice.speakMessage(
                            msg.id,
                            msg.spokenText || msg.text,
                            selectedLang,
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
                  </View>

                  {/* Disambiguation Chips */}
                  {msg.disambiguationOptions && msg.disambiguationOptions.length > 0 && (
                    <View style={styles.recoveryBox}>
                      <Text style={styles.recoveryLabel}>{ui.disambigLabel}</Text>
                      <View style={styles.recoveryChipsRow}>
                        {msg.disambiguationOptions.map((option, idx) => (
                          <TouchableOpacity
                            key={`${msg.id}-disambig-${idx}`}
                            style={styles.disambigChip}
                            onPress={() => void handleSubmitQuery(option)}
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
                        onPress={() =>
                          void handleConfirmFinanceEntry(msg.id, msg.suggestedFinanceEntry!)
                        }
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
                          onPress={() => void handleSubmitQuery(ui.recoveryWeatherQuery)}
                          accessibilityRole="button"
                        >
                          <Ionicons name="partly-sunny-outline" size={14} color={PRIMARY_GREEN} />
                          <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                            {ui.recoveryWeatherLabel}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.recoveryChip}
                          onPress={() => void handleSubmitQuery(ui.recoveryMandiQuery)}
                          accessibilityRole="button"
                        >
                          <Ionicons name="pricetag-outline" size={14} color={PRIMARY_GREEN} />
                          <Text style={[styles.recoveryChipText, { fontSize: chipFontSize }]}>
                            {ui.recoveryMandiLabel}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.recoveryChip}
                          onPress={() => void handleSubmitQuery(ui.recoverySchemeQuery)}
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

        {/* Live Interim Transcript Preview While Listening */}
        {voice.isListening && (
          <View style={[styles.listeningPreview, { marginHorizontal: sidePad }]}>
            <View style={styles.listeningPulseDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.listeningPreviewTitle}>{ui.listeningLabel}</Text>
              {!!voice.interimTranscript && (
                <Text style={[styles.listeningTranscript, largeText && { fontSize: 17 }]}>
                  “{voice.interimTranscript}”
                </Text>
              )}
            </View>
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
              onSubmitEditing={() => void handleSubmitQuery(inputText)}
              editable={!isThinking}
              accessibilityLabel={ui.inputPlaceholder}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!inputText.trim() || isThinking) && styles.sendBtnDisabled,
              ]}
              onPress={() => void handleSubmitQuery(inputText)}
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
            onPress={() => void voice.toggleListening()}
            accessibilityRole="button"
            accessibilityLabel={voice.isListening ? ui.stop : ui.tapToSpeakHint}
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
  listeningPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF3F2',
    borderWidth: 1,
    borderColor: '#F3C1BD',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  listeningPulseDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#C62828',
  },
  listeningPreviewTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B71C1C',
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
