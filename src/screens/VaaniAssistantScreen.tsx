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
  ChatMessage,
  SuggestedFinanceEntry,
  SuggestedReminder,
  TrustBadge,
  VaaniLang,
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
  roleLabels: Record<VaaniRole, string>;
  trustLabels: Record<TrustBadge, string>;
  roleChips: Record<VaaniRole, VaaniQuickChip[]>;
}

const LANGUAGE_PILLS: { lang: VaaniLang; label: string }[] = [
  { lang: 'en-IN', label: 'English' },
  { lang: 'kn-IN', label: 'ಕನ್ನಡ' },
  { lang: 'hi-IN', label: 'हिन्दी' },
  { lang: 'ta-IN', label: 'தமிழ்' },
];

const ROLE_ORDER: { role: VaaniRole; icon: keyof typeof Ionicons.glyphMap }[] = [
  { role: 'farmer', icon: 'leaf-outline' },
  { role: 'retail', icon: 'storefront-outline' },
  { role: 'wholesaler', icon: 'cube-outline' },
];

const TRUST_BADGE_STYLES: Record<
  TrustBadge,
  { bg: string; border: string; fg: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  live_api: { bg: '#E3F2FD', border: '#90CAF9', fg: '#0D47A1', icon: 'cloud-done-outline' },
  local_ledger: { bg: '#E8F5E9', border: '#A5D6A7', fg: '#1B5E20', icon: 'book-outline' },
  govt_source: { bg: '#EDE7F6', border: '#B39DDB', fg: '#4527A0', icon: 'shield-checkmark-outline' },
  calculator: { bg: '#FFF3E0', border: '#FFCC80', fg: '#E65100', icon: 'calculator-outline' },
  sample_rate: { bg: '#FFF8E1', border: '#FFE082', fg: '#8D6E00', icon: 'pricetag-outline' },
  offline_cache: { bg: '#ECEFF1', border: '#B0BEC5', fg: '#37474F', icon: 'cloud-offline-outline' },
  guardrail: { bg: '#F3F6F4', border: '#CFDCD2', fg: '#455A4B', icon: 'information-circle-outline' },
};

const UI_STRINGS: Record<VaaniLang, VaaniUiStrings> = {
  'en-IN': {
    assistantTitle: 'BS Vaani',
    assistantSubtitle: 'Farm, Shop & Mandi Voice Assistant',
    autoSpeakOn: 'Auto-Speak ON',
    autoSpeakOff: 'Auto-Speak OFF',
    speedSlow: 'Slow 0.8x',
    speedNormal: 'Normal 0.95x',
    largeTextLabel: 'A+',
    stopAudio: 'Stop Audio',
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
    recoveryMandiLabel: 'Tomato Mandi Price',
    recoveryMandiQuery: 'What is today’s tomato mandi price?',
    recoverySchemeLabel: 'PM-KISAN Scheme',
    recoverySchemeQuery: 'Tell me about PM-KISAN scheme',
    listeningLabel: 'Listening… speak your question',
    tapToSpeakHint: 'Tap mic to speak',
    inputPlaceholder: 'Ask weather, Galla, Khata, 20 crates @ 450…',
    thinkingLabel: 'BS Vaani is checking…',
    welcomeMessage:
      'Namaste! I am BS Vaani. Switch your role below (Farmer, Retail Shop, or Wholesaler / Mandi) and tap the mic or a quick button for live weather, APMC rates, Mandi Patti calculations, or your Galla, Khata & Diary records.',
    roleLabels: {
      farmer: 'Farmer',
      retail: 'Retail Shop',
      wholesaler: 'Wholesaler / Mandi',
    },
    trustLabels: {
      live_api: 'Live Weather API',
      local_ledger: 'Your SQLite Ledger',
      govt_source: 'Govt / ICAR Source',
      calculator: 'Exact Calculator',
      sample_rate: 'Sample APMC Rate',
      offline_cache: 'Offline Cached',
      guardrail: 'Assistant Guardrail',
    },
    roleChips: {
      farmer: [
        {
          id: 'f-weather',
          label: 'Live Weather & Spray',
          query: 'What is today’s live weather and spray window?',
          icon: 'partly-sunny-outline',
        },
        {
          id: 'f-tomato',
          label: 'Tomato Price',
          query: 'What is today’s tomato mandi price?',
          icon: 'pricetag-outline',
        },
        {
          id: 'f-scheme',
          label: 'PM-KISAN',
          query: 'Tell me about PM-KISAN scheme',
          icon: 'document-text-outline',
        },
        {
          id: 'f-diary',
          label: 'My Recent Diary Logs',
          query: 'Show my recent farm diary logs',
          icon: 'book-outline',
        },
      ],
      retail: [
        {
          id: 'r-galla',
          label: 'Today’s Galla Total',
          query: 'What is today’s Galla sales total?',
          icon: 'cash-outline',
        },
        {
          id: 'r-khata',
          label: 'Pending Khata',
          query: 'Check pending customer Khata balances',
          icon: 'people-outline',
        },
        {
          id: 'r-ratebook',
          label: 'My Rate Book',
          query: 'Check my Rate Book prices',
          icon: 'list-outline',
        },
        {
          id: 'r-expense',
          label: 'Log Expense / Sale',
          query: 'Spent 1200 on urea',
          icon: 'add-circle-outline',
        },
      ],
      wholesaler: [
        {
          id: 'w-patti',
          label: 'Mandi Patti Calc',
          query: '20 crates @ 450, 5% comm',
          icon: 'calculator-outline',
        },
        {
          id: 'w-rates',
          label: 'Onion & Tomato APMC',
          query: 'Onion and tomato APMC mandi rates',
          icon: 'pricetag-outline',
        },
        {
          id: 'w-spoilage',
          label: 'Heat / Spoilage Weather',
          query: 'Check weather heat and perishable spoilage risk',
          icon: 'thermometer-outline',
        },
        {
          id: 'w-khata',
          label: 'Pending Khata',
          query: 'Check pending customer Khata balances',
          icon: 'people-outline',
        },
      ],
    },
  },
  'kn-IN': {
    assistantTitle: 'BS Vaani',
    assistantSubtitle: 'ಕೃಷಿ, ಅಂಗಡಿ ಮತ್ತು ಮಂಡಿ ಧ್ವನಿ ಸಹಾಯಕ',
    autoSpeakOn: 'ಧ್ವನಿ: ಚಾಲನೆ',
    autoSpeakOff: 'ಧ್ವನಿ: ಬಂದ್',
    speedSlow: 'ನಿಧಾನ 0.8x',
    speedNormal: 'ಸಾಮಾನ್ಯ 0.95x',
    largeTextLabel: 'A+',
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
    reminderPermissionDenied: 'ಅಲಾರಾಂ ಹೊಂದಿಸಲು ಫೋನ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡಿ.',
    reminderWebConfirm:
      '{time} ಗೆ ಜ್ಞಾಪನೆ ಗುರುತಿಸಲಾಗಿದೆ. ಫೋನ್ ಅಲಾರಾಂಗಳು BS Vaani Android/iOS ಆ್ಯಪ್‌ನಲ್ಲಿ ಲಭ್ಯವಿವೆ.',
    financeCardTitleExpense: 'ಖರ್ಚು ಕರಡು (ಪರಿಶೀಲಿಸಿ ಉಳಿಸಿ)',
    financeCardTitleIncome: 'ಮಾರಾಟ / ಆದಾಯ ಕರಡು (ಪರಿಶೀಲಿಸಿ ಉಳಿಸಿ)',
    financeConfirmBtn: 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಿ',
    financeSavedBtn: 'ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    financeSavedToast: 'ನಿಮ್ಮ ಹಣಕಾಸು ದಾಖಲೆಯಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    financeDbUnavailable: 'ಸ್ಥಳೀಯ ಡೇಟಾಬೇಸ್ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
    disambigLabel: 'ನಿಮಗೆ ಬೇಕಾದುದನ್ನು ಆಯ್ಕೆಮಾಡಿ:',
    fallbackTryLabel: 'ಇವುಗಳಲ್ಲಿ ಒಂದನ್ನು ಕೇಳಿ ನೋಡಿ:',
    recoveryWeatherLabel: 'ಲೈವ್ ಹವಾಮಾನ',
    recoveryWeatherQuery: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?',
    recoveryMandiLabel: 'ಟೊಮೆಟೊ ಮಂಡಿ ದರ',
    recoveryMandiQuery: 'ಇಂದಿನ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?',
    recoverySchemeLabel: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ',
    recoverySchemeQuery: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ',
    listeningLabel: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ',
    tapToSpeakHint: 'ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ',
    inputPlaceholder: 'ಹವಾಮಾನ, ಗಲ್ಲಾ, ಖಾತಾ, 20 crates @ 450…',
    thinkingLabel: 'BS Vaani ಪರಿಶೀಲಿಸುತ್ತಿದೆ…',
    welcomeMessage:
      'ನಮಸ್ಕಾರ! ನಾನು BS Vaani. ಕೆಳಗೆ ನಿಮ್ಮ ಪಾತ್ರವನ್ನು (ರೈತ, ಅಂಗಡಿ, ಅಥವಾ ಮಂಡಿ ವ್ಯಾಪಾರಿ) ಆಯ್ಕೆ ಮಾಡಿ ಹವಾಮಾನ, ಮಂಡಿ ದರ, ಪಟ್ಟಿ ಲೆಕ್ಕ, ಗಲ್ಲಾ, ಖಾತಾ ಅಥವಾ ಡೈರಿ ದಾಖಲೆಗಳನ್ನು ಕೇಳಿ.',
    roleLabels: {
      farmer: 'ರೈತ',
      retail: 'ಅಂಗಡಿ',
      wholesaler: 'ಹೋಲ್‌ಸೇಲ್ / ಮಂಡಿ',
    },
    trustLabels: {
      live_api: 'ಲೈವ್ ಹವಾಮಾನ API',
      local_ledger: 'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಲೆಡ್ಜರ್',
      govt_source: 'ಸರ್ಕಾರಿ / ICAR ಮೂಲ',
      calculator: 'ನಿಖರ ಕ್ಯಾಲ್ಕುಲೇಟರ್',
      sample_rate: 'ಮಾದರಿ APMC ದರ',
      offline_cache: 'ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹ',
      guardrail: 'ಸಹಾಯಕ ಮಾರ್ಗದರ್ಶಿ',
    },
    roleChips: {
      farmer: [
        {
          id: 'f-weather',
          label: 'ಹವಾಮಾನ & ಸಿಂಪಡಣೆ',
          query: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?',
          icon: 'partly-sunny-outline',
        },
        {
          id: 'f-tomato',
          label: 'ಟೊಮೆಟೊ ದರ',
          query: 'ಇಂದಿನ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?',
          icon: 'pricetag-outline',
        },
        {
          id: 'f-scheme',
          label: 'ಪಿಎಂ-ಕಿಸಾನ್',
          query: 'ಪಿಎಂ-ಕಿಸಾನ್ ಯೋಜನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ',
          icon: 'document-text-outline',
        },
        {
          id: 'f-diary',
          label: 'ನನ್ನ ಡೈರಿ ದಾಖಲೆಗಳು',
          query: 'ನನ್ನ ಇತ್ತೀಚಿನ ಕೃಷಿ ಡೈರಿ ದಾಖಲೆಗಳನ್ನು ತೋರಿಸಿ',
          icon: 'book-outline',
        },
      ],
      retail: [
        {
          id: 'r-galla',
          label: 'ಇಂದಿನ ಗಲ್ಲಾ ಒಟ್ಟು',
          query: 'ಇಂದಿನ ಗಲ್ಲಾ ಮಾರಾಟ ಎಷ್ಟು?',
          icon: 'cash-outline',
        },
        {
          id: 'r-khata',
          label: 'ಬಾಕಿ ಖಾತಾ',
          query: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರ ಖಾತಾ ತೋರಿಸಿ',
          icon: 'people-outline',
        },
        {
          id: 'r-ratebook',
          label: 'ನನ್ನ ದರ ಪುಸ್ತಕ',
          query: 'ನನ್ನ ದರ ಪುಸ್ತಕ (Rate Book) ಬೆಲೆ ತೋರಿಸಿ',
          icon: 'list-outline',
        },
        {
          id: 'r-expense',
          label: 'ಖರ್ಚು / ಮಾರಾಟ ದಾಖಲಿಸಿ',
          query: 'ಯೂರಿಯಾಗೆ 1200 ರೂ ಖರ್ಚು',
          icon: 'add-circle-outline',
        },
      ],
      wholesaler: [
        {
          id: 'w-patti',
          label: 'ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ',
          query: '20 crates @ 450, 5% comm',
          icon: 'calculator-outline',
        },
        {
          id: 'w-rates',
          label: 'ಈರುಳ್ಳಿ & ಟೊಮೆಟೊ APMC',
          query: 'ಈರುಳ್ಳಿ ಮತ್ತು ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ ದರ ಎಷ್ಟು?',
          icon: 'pricetag-outline',
        },
        {
          id: 'w-spoilage',
          label: 'ಬಿಸಿಲು / ಹಾಳಾಗುವ ಎಚ್ಚರಿಕೆ',
          query: 'ಇಂದಿನ ಬಿಸಿಲು ಮತ್ತು ಹವಾಮಾನ ತಪಾಸಣೆ',
          icon: 'thermometer-outline',
        },
        {
          id: 'w-khata',
          label: 'ಬಾಕಿ ಖಾತಾ',
          query: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರ ಖಾತಾ ತೋರಿಸಿ',
          icon: 'people-outline',
        },
      ],
    },
  },
  'hi-IN': {
    assistantTitle: 'BS Vaani',
    assistantSubtitle: 'किसान, दुकान और मंडी वॉइस सहायक',
    autoSpeakOn: 'बोलें: चालू',
    autoSpeakOff: 'बोलें: बंद',
    speedSlow: 'धीमा 0.8x',
    speedNormal: 'सामान्य 0.95x',
    largeTextLabel: 'A+',
    stopAudio: 'रोकें',
    listen: 'सुनें',
    stop: 'रोकें',
    share: 'शेयर',
    sharedToast: 'WhatsApp / शेयर द्वारा भेजा गया।',
    copiedToast: 'शेयर करने के लिए कॉपी किया गया।',
    sourcesLabel: 'स्रोत',
    setReminderBtn: 'छिड़काव / बुवाई रिमाइंडर लगाएं',
    reminderSetBtn: 'रिमाइंडर सेट हो गया',
    reminderRecommendedPrefix: 'उचित समय:',
    reminderNativeConfirm: 'छिड़काव / बुवाई रिमाइंडर सेट किया गया:',
    reminderPermissionDenied: 'अलार्म सेट करने के लिए फोन सेटिंग्स में नोटिफिकेशन अनुमति दें।',
    reminderWebConfirm:
      '{time} के लिए रिमाइंडर नोट किया गया। बैकग्राउंड अलार्म BS Vaani Android/iOS ऐप में चलते हैं।',
    financeCardTitleExpense: 'खर्च ड्राफ्ट (जांचें और सेव करें)',
    financeCardTitleIncome: 'बिक्री / आय ड्राफ्ट (जांचें और सेव करें)',
    financeConfirmBtn: 'पुष्टि करें और फाइनेंस में सेव करें',
    financeSavedBtn: 'फाइनेंस में सेव हो गया',
    financeSavedToast: 'एंट्री आपके फाइनेंस खाते में सेव हो गई।',
    financeDbUnavailable: 'लोकल डेटाबेस अभी तैयार नहीं है। कृपया थोड़ी देर बाद प्रयास करें।',
    disambigLabel: 'अपनी जरूरत चुनें:',
    fallbackTryLabel: 'इनमें से कोई सवाल पूछें:',
    recoveryWeatherLabel: 'लाइव मौसम',
    recoveryWeatherQuery: 'आज का मौसम और छिड़काव का समय कैसा है?',
    recoveryMandiLabel: 'टमाटर मंडी भाव',
    recoveryMandiQuery: 'आज टमाटर का मंडी भाव क्या है?',
    recoverySchemeLabel: 'पीएम-किसान योजना',
    recoverySchemeQuery: 'पीएम-किसान योजना के बारे में बताएं',
    listeningLabel: 'सुन रहा हूँ… अपना सवाल बोलें',
    tapToSpeakHint: 'बोलने के लिए माइक दबाएं',
    inputPlaceholder: 'मौसम, गल्ला, खाता, 20 crates @ 450…',
    thinkingLabel: 'BS Vaani जांच रहा है…',
    welcomeMessage:
      'नमस्ते! मैं BS Vaani हूँ। नीचे अपनी भूमिका चुनें (किसान, दुकान, या होलसेल / मंडी) और लाइव मौसम, मंडी भाव, पट्टी हिसाब, गल्ला, खाता या डायरी के लिए माइक दबाएं।',
    roleLabels: {
      farmer: 'किसान',
      retail: 'दुकान',
      wholesaler: 'होलसेल / मंडी',
    },
    trustLabels: {
      live_api: 'लाइव मौसम API',
      local_ledger: 'आपका लोकल लेजर',
      govt_source: 'सरकारी / ICAR स्रोत',
      calculator: 'सटीक कैलकुलेटर',
      sample_rate: 'नमूना APMC भाव',
      offline_cache: 'ऑफ़लाइन कैश',
      guardrail: 'सहायक गाइड',
    },
    roleChips: {
      farmer: [
        {
          id: 'f-weather',
          label: 'लाइव मौसम व छिड़काव',
          query: 'आज का मौसम और छिड़काव का समय कैसा है?',
          icon: 'partly-sunny-outline',
        },
        {
          id: 'f-tomato',
          label: 'टमाटर भाव',
          query: 'आज टमाटर का मंडी भाव क्या है?',
          icon: 'pricetag-outline',
        },
        {
          id: 'f-scheme',
          label: 'पीएम-किसान',
          query: 'पीएम-किसान योजना के बारे में बताएं',
          icon: 'document-text-outline',
        },
        {
          id: 'f-diary',
          label: 'मेरी खेत डायरी',
          query: 'मेरी हाल की खेत डायरी दिखाएं',
          icon: 'book-outline',
        },
      ],
      retail: [
        {
          id: 'r-galla',
          label: 'आज का गल्ला',
          query: 'आज का गल्ला कुल बिक्री कितनी है?',
          icon: 'cash-outline',
        },
        {
          id: 'r-khata',
          label: 'बकाया खाता',
          query: 'ग्राहकों का बकाया खाता दिखाएं',
          icon: 'people-outline',
        },
        {
          id: 'r-ratebook',
          label: 'मेरी रेट बुक',
          query: 'मेरी रेट बुक के भाव दिखाएं',
          icon: 'list-outline',
        },
        {
          id: 'r-expense',
          label: 'खर्च / बिक्री दर्ज करें',
          query: 'यूरिया पर 1200 खर्च किया',
          icon: 'add-circle-outline',
        },
      ],
      wholesaler: [
        {
          id: 'w-patti',
          label: 'मंडी पट्टी हिसाब',
          query: '20 crates @ 450, 5% comm',
          icon: 'calculator-outline',
        },
        {
          id: 'w-rates',
          label: 'प्याज व टमाटर APMC',
          query: 'प्याज और टमाटर का मंडी भाव बताएं',
          icon: 'pricetag-outline',
        },
        {
          id: 'w-spoilage',
          label: 'गर्मी / खराब होने का अलर्ट',
          query: 'आज की गर्मी और मौसम जांचें',
          icon: 'thermometer-outline',
        },
        {
          id: 'w-khata',
          label: 'बकाया खाता',
          query: 'ग्राहकों का बकाया खाता दिखाएं',
          icon: 'people-outline',
        },
      ],
    },
  },
  'ta-IN': {
    assistantTitle: 'BS Vaani',
    assistantSubtitle: 'விவசாயம், கடை & மண்டி குரல் உதவியாளர்',
    autoSpeakOn: 'குரல்: ON',
    autoSpeakOff: 'குரல்: OFF',
    speedSlow: 'மெதுவாக 0.8x',
    speedNormal: 'இயல்பு 0.95x',
    largeTextLabel: 'A+',
    stopAudio: 'நிறுத்து',
    listen: 'கேள்',
    stop: 'நிறுத்து',
    share: 'பகிர்',
    sharedToast: 'WhatsApp / பகிர்வு மூலம் அனுப்பப்பட்டது.',
    copiedToast: 'பகிர்வதற்காக நகலெடுக்கப்பட்டது.',
    sourcesLabel: 'ஆதாரங்கள்',
    setReminderBtn: 'தெளிப்பு / விதைப்பு நினைவூட்டல் அமை',
    reminderSetBtn: 'நினைவூட்டல் அமைக்கப்பட்டது',
    reminderRecommendedPrefix: 'சிறந்த நேரம்:',
    reminderNativeConfirm: 'தெளிப்பு / விதைப்பு நினைவூட்டல் அமைக்கப்பட்டது:',
    reminderPermissionDenied: 'அலாரம் அமைக்க தொலைபேசி அமைப்புகளில் அறிவிப்பு அனுமதியை வழங்கவும்.',
    reminderWebConfirm:
      '{time} க்கு நினைவூட்டல் குறிக்கப்பட்டது. பின்னணி அலாரங்கள் BS Vaani Android/iOS செயலியில் இயங்கும்.',
    financeCardTitleExpense: 'செலவு வரைவு (சரிபார்த்து சேமி)',
    financeCardTitleIncome: 'விற்பனை / வருமான வரைவு (சரிபார்த்து சேமி)',
    financeConfirmBtn: 'உறுதிசெய்து நிதியில் சேமி',
    financeSavedBtn: 'நிதியில் சேமிக்கப்பட்டது',
    financeSavedToast: 'உங்கள் நிதிப் பதிவில் சேமிக்கப்பட்டது.',
    financeDbUnavailable: 'உள்ளூர் தரவுத்தளம் இன்னும் தயாராக இல்லை. சிறிது நேரம் கழித்து முயற்சிக்கவும்.',
    disambigLabel: 'உங்களுக்கு தேவையானதைத் தேர்ந்தெடுக்கவும்:',
    fallbackTryLabel: 'இவற்றில் ஒன்றைக் கேளுங்கள்:',
    recoveryWeatherLabel: 'நேரடி வானிலை',
    recoveryWeatherQuery: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?',
    recoveryMandiLabel: 'தக்காளி சந்தை விலை',
    recoveryMandiQuery: 'இன்றைய தக்காளி சந்தை விலை என்ன?',
    recoverySchemeLabel: 'பிஎம்-கிசான் திட்டம்',
    recoverySchemeQuery: 'பிஎம்-கிசான் திட்டம் பற்றி கூறுங்கள்',
    listeningLabel: 'கேட்கிறது… உங்கள் கேள்வியைப் பேசுங்கள்',
    tapToSpeakHint: 'பேச மைக்கை அழுத்தவும்',
    inputPlaceholder: 'வானிலை, கல்லா, கணக்கு, 20 crates @ 450…',
    thinkingLabel: 'BS Vaani சரிபார்க்கிறது…',
    welcomeMessage:
      'வணக்கம்! நான் BS Vaani. கீழே உங்கள் பங்கைத் தேர்ந்தெடுத்து (விவசாயி, கடை, அல்லது மொத்த வியாபாரி) வானிலை, சந்தை விலை, மண்டி பட்டி கணக்கு, கல்லா, பாக்கி அல்லது நாட்குறிப்பு பற்றி கேளுங்கள்.',
    roleLabels: {
      farmer: 'விவசாயி',
      retail: 'கடை',
      wholesaler: 'மொத்த / மண்டி',
    },
    trustLabels: {
      live_api: 'நேரடி வானிலை API',
      local_ledger: 'உங்கள் உள்ளூர் கணக்கு',
      govt_source: 'அரசு / ICAR ஆதாரம்',
      calculator: 'துல்லிய கணிப்பான்',
      sample_rate: 'மாதிரி APMC விலை',
      offline_cache: 'ஆஃப்லைன் தரவு',
      guardrail: 'உதவியாளர் வழிகாட்டி',
    },
    roleChips: {
      farmer: [
        {
          id: 'f-weather',
          label: 'வானிலை & தெளிப்பு',
          query: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?',
          icon: 'partly-sunny-outline',
        },
        {
          id: 'f-tomato',
          label: 'தக்காளி விலை',
          query: 'இன்றைய தக்காளி சந்தை விலை என்ன?',
          icon: 'pricetag-outline',
        },
        {
          id: 'f-scheme',
          label: 'பிஎம்-கிசான்',
          query: 'பிஎம்-கிசான் திட்டம் பற்றி கூறுங்கள்',
          icon: 'document-text-outline',
        },
        {
          id: 'f-diary',
          label: 'என் நாட்குறிப்பு',
          query: 'எனது சமீபத்திய விவசாய நாட்குறிப்பு பதிவுகளைக் காட்டு',
          icon: 'book-outline',
        },
      ],
      retail: [
        {
          id: 'r-galla',
          label: 'இன்றைய கல்லா',
          query: 'இன்றைய கல்லா மொத்த விற்பனை எவ்வளவு?',
          icon: 'cash-outline',
        },
        {
          id: 'r-khata',
          label: 'நிலுவை பாக்கி',
          query: 'வாடிக்கையாளர் நிலுவை கணக்கு பாக்கி காட்டு',
          icon: 'people-outline',
        },
        {
          id: 'r-ratebook',
          label: 'என் விலை புத்தகம்',
          query: 'எனது விலை புத்தகம் (Rate Book) காட்டு',
          icon: 'list-outline',
        },
        {
          id: 'r-expense',
          label: 'செலவு / விற்பனை பதிவு',
          query: 'யூரியாவுக்கு 1200 செலவு',
          icon: 'add-circle-outline',
        },
      ],
      wholesaler: [
        {
          id: 'w-patti',
          label: 'மண்டி பட்டி கணக்கு',
          query: '20 crates @ 450, 5% comm',
          icon: 'calculator-outline',
        },
        {
          id: 'w-rates',
          label: 'வெங்காயம் & தக்காளி APMC',
          query: 'வெங்காயம் மற்றும் தக்காளி சந்தை விலை என்ன?',
          icon: 'pricetag-outline',
        },
        {
          id: 'w-spoilage',
          label: 'வெப்பம் / சேமிப்பு வானிலை',
          query: 'இன்றைய வெப்பம் மற்றும் வானிலை தகவல்',
          icon: 'thermometer-outline',
        },
        {
          id: 'w-khata',
          label: 'நிலுவை பாக்கி',
          query: 'வாடிக்கையாளர் நிலுவை கணக்கு பாக்கி காட்டு',
          icon: 'people-outline',
        },
      ],
    },
  },
};

function mapAppLangToVaaniLang(appLang?: Language): VaaniLang {
  switch (appLang) {
    case 'kn':
      return 'kn-IN';
    case 'hi':
      return 'hi-IN';
    case 'ta':
      return 'ta-IN';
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
    trustBadge: 'guardrail',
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
  const ledgerCtxRef = useRef({ db, ownerId, workspaceId });
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const speechRate = slowSpeech ? 0.8 : 0.95;

  useEffect(() => {
    let alive = true;
    void loadVaaniPreferences().then((prefs) => {
      if (!alive) return;
      if (prefs.selectedLang) {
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
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    void saveVaaniPreferences({
      selectedLang,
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
        const reply = await processVaaniQuery(clean, lang, ledgerCtxRef.current);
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
        // Fallback to WhatsApp share intent URL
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
        showBanner('success', `${ui.financeSavedToast} (${formatINR(entry.amount)} · ${entry.category})`);
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingFinanceId(null);
      }
    },
    [db, onFinanceSaved, onShowAlert, ownerId, savedFinanceIds, savingFinanceId, showBanner, workspaceId]
  );

  const handleScheduleReminder = useCallback(
    async (messageId: string, reminder: SuggestedReminder) => {
      const ui = UI_STRINGS[selectedLangRef.current];
      const preferToday = /4:30|today|ಇಂದು|आज|இன்று/i.test(reminder.recommendedTime);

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

  return (
    <KeyboardAvoidingView
      style={styles.screenRoot}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 76 : Platform.OS === 'android' ? 56 : 0}
    >
      <View style={[styles.innerFrame, { maxWidth: contentMaxWidth }]}>
        {/* Top Vaani Header, Accessibility Controls, Role & Language Switchers */}
        <View style={[styles.topPanel, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.titleRow}>
            <View style={styles.avatarBadge}>
              <Ionicons name="mic" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.titleLine}>
                <Text style={[styles.titleText, lg && styles.titleTextLg]}>{ui.assistantTitle}</Text>
                <View style={styles.liveDot} />
              </View>
              <Text style={styles.subtitleText} numberOfLines={1}>
                {ui.assistantSubtitle}
              </Text>
            </View>

            {voice.isSpeaking && (
              <TouchableOpacity
                style={styles.stopAudioBtn}
                onPress={voice.stopAudio}
                accessibilityRole="button"
                accessibilityLabel={ui.stopAudio}
              >
                <Ionicons name="stop-circle" size={16} color="#FFFFFF" />
                <Text style={styles.stopAudioText}>{ui.stopAudio}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Accessibility & Speech Controls Row */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.controlsScrollRow}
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

          {/* Compact 3-Pill Role Switcher Bar */}
          <View style={styles.roleBar}>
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
                      isNarrow && { fontSize: 10 },
                      active && styles.rolePillTextActive,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                  >
                    {ui.roleLabels[role]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Role-Specific Localized Quick-Ask Demo Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickChipRow}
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
        </View>

        {/* WhatsApp-Style Chat Message List */}
        <ScrollView
          ref={scrollRef}
          style={styles.chatScroll}
          contentContainerStyle={[
            styles.chatContent,
            { paddingHorizontal: horizontalPadding },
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

            const badgeKey: TrustBadge = msg.trustBadge ?? 'guardrail';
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

                  {/* Disambiguation Chips when query is ambiguous */}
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
              { marginHorizontal: horizontalPadding },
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
          <View style={[styles.banner, styles.bannerError, { marginHorizontal: horizontalPadding }]}>
            <Ionicons name="mic-off" size={17} color={DANGER} />
            <Text style={[styles.bannerText, { color: DANGER }]}>{voice.voiceError}</Text>
            <TouchableOpacity onPress={voice.clearVoiceError} hitSlop={8}>
              <Ionicons name="close" size={17} color={DANGER} />
            </TouchableOpacity>
          </View>
        )}

        {/* Live Interim Transcript Preview While Listening */}
        {voice.isListening && (
          <View style={[styles.listeningPreview, { marginHorizontal: horizontalPadding }]}>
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
              paddingHorizontal: isNarrow ? 10 : horizontalPadding,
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
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
    fontSize: 16,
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
  subtitleText: {
    fontSize: 11,
    color: MUTED,
    marginTop: 1,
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
  controlsScrollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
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
  roleBar: {
    flexDirection: 'row',
    backgroundColor: '#EEF5EF',
    borderRadius: 14,
    padding: 3,
    gap: 4,
  },
  rolePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 11,
  },
  rolePillActive: {
    backgroundColor: PRIMARY_GREEN,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    flexShrink: 1,
  },
  rolePillTextActive: {
    color: '#FFFFFF',
  },
  quickChipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '82%',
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
    maxWidth: '92%',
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
