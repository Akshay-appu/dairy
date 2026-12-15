import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import QRCode from 'react-native-qrcode-svg';
import { BrandLogo } from '../components/BrandLogo';
import { DairyShieldModal } from '../components/DairyShieldModal';
import { GallaSummaryModal } from '../components/GallaSummaryModal';
import { NegotiationBridgeModal } from '../components/NegotiationBridgeModal';
import { PortableHorizontalBar } from '../components/PortableHorizontalBar';
import { SafeHarvestPassportModal } from '../components/SafeHarvestPassportModal';
import { ShopUpiSetupCard } from '../components/ShopUpiSetupCard';
import { SmartAlarmsModal } from '../components/SmartAlarmsModal';
import {
  WholesaleProcurementModal,
  type QuickBillOrderPrefill,
} from '../components/WholesaleProcurementModal';
import { getTradeRelayUiStrings, type WholesaleHubTab } from '../vaani/tradeRelayI18n';
import { getWholesaleBridgeStrings } from '../vaani/wholesaleBridgeI18n';
import { subscribeDataChanged } from '../db/dataChangeBus';
import { addFinanceEntry } from '../db/financeRepo';
import type { Crop, FarmProfile } from '../db/schema';
import { listSmartAlarms, type SmartAlarmRecord } from '../db/smartAlarmsRepo';
import { copy, Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { scheduleVaaniSprayReminder } from '../services/notifications';
import {
  playAlarmRingtonePreview,
  stopAlarmRingtonePreview,
} from '../services/alarmRingtoneService';
import {
  saveAndScheduleSmartAlarm,
  startWebSmartAlarmWatcher,
} from '../services/smartAlarmsService';
import {
  buildSplitPaymentSpeech,
  buildUpiPayUri,
  computeSplitUpiAmounts,
  getCachedUpiSettings,
  getUpiSettings,
  getUpiUiStrings,
  resolveEffectiveUpiSettings,
  SPLIT_CASH_PRESETS,
  subscribeUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { getVetFinderUiStrings } from '../services/vetFinderService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import { formatINR } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  buildCancelConfirmation,
  clearPendingSlot,
  detectVoiceActionCommand,
} from '../vaani/conversationEngine';
import {
  localizeContainerWord,
  saveConfirmedCrateEntry,
} from '../vaani/crateCustodyEngine';
import { exportBankKccCreditPassportPdf } from '../vaani/creditPassportEngine';
import { getCustomerHubUiStrings, type CustomerHubTab } from '../vaani/customerHubI18n';
import {
  saveConfirmedCowAlert,
  saveConfirmedCowWeight,
  saveConfirmedMilkPour,
} from '../vaani/dairyShieldEngine';
import {
  collectDailyActivitySnapshot,
  type DailyActivitySnapshot,
  type DailyActivityTile,
} from '../vaani/dailyActivityAggregator';
import { getDailyPulseUiStrings } from '../vaani/dailyPulseI18n';
import { getDairyCareStrings, getDairyUiStrings } from '../vaani/dairyShieldI18n';
import { saveConfirmedGlutIntent } from '../vaani/glutRadarEngine';
import { buildKhataSlipWithUpi, saveConfirmedKhataEntry } from '../vaani/khataWitness';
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
  DairyShieldTab,
  PattiAuditStatus,
  SuggestedCrateEntry,
  SuggestedCreditPassportCard,
  SuggestedCowAlert,
  SuggestedCowWeight,
  SuggestedFarmLogBundle,
  SuggestedFinanceEntry,
  SuggestedGlutCard,
  SuggestedKhataEntry,
  SuggestedMilkPour,
  SuggestedReminder,
  SuggestedSmartAlarm,
  TrustBadge,
  VaaniLang,
  VaaniLocation,
  VaaniRole,
} from '../vaani/types';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import {
  processVaaniQuery,
  processVaaniQueryInExactLanguage,
} from '../vaani/vaaniController';
import {
  DEFAULT_AUTO_LISTEN_ON_OPEN,
  loadVaaniPreferences,
  recordVaaniReminder,
  saveVaaniPreferences,
} from '../vaani/vaaniPrefs';
import {
  POST_TTS_ECHO_GUARD_MS,
  runAudioSelfTest,
  stopAllVoiceActivity,
  subscribeAudioPlaybackStatus,
  unlockWebAudio,
  useVaaniVoice,
  VAANI_RATE_NORMAL,
  VAANI_RATE_SLOW,
} from '../vaani/voiceService';
import { getLocalizedUnits } from '../vaani/vaaniI18n';
import {
  getIrrigationUiStrings,
  getShortDayLabelForOffset,
} from '../vaani/weatherService';

const PRIMARY_GREEN = '#1B5E20';
const SOFT_USER_BUBBLE = '#DCF5DF';
const CHAT_CANVAS_BG = '#EEF5EE';

if (
  Platform.OS === 'android' &&
  typeof UIManager.setLayoutAnimationEnabledExperimental === 'function' &&
  !(globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PULSE_DRAWER_LABELS: Record<
  VaaniLang,
  {
    diaryShort: string;
    openedToast: string;
    closedToast: string;
    swipeHintOpen: string;
    swipeHintClose: string;
  }
> = {
  'en-IN': {
    diaryShort: 'Diary',
    openedToast: 'Today’s Live Pulse opened.',
    closedToast: 'Today’s Live Pulse hidden.',
    swipeHintOpen: 'Tap or swipe down to open Today’s Live Pulse',
    swipeHintClose: 'Tap or swipe up to hide Today’s Live Pulse',
  },
  'kn-IN': {
    diaryShort: 'ಡೈರಿ',
    openedToast: 'ಇಂದಿನ ಲೈವ್ ಚಟುವಟಿಕೆ ತೆರೆಯಲಾಗಿದೆ.',
    closedToast: 'ಇಂದಿನ ಲೈವ್ ಚಟುವಟಿಕೆ ಮರೆಮಾಡಲಾಗಿದೆ.',
    swipeHintOpen: 'ಇಂದಿನ ಲೈವ್ ಚಟುವಟಿಕೆ ತೆರೆಯಲು ಒತ್ತಿ ಅಥವಾ ಕೆಳಗೆ ಸ್ವೈಪ್ ಮಾಡಿ',
    swipeHintClose: 'ಇಂದಿನ ಲೈವ್ ಚಟುವಟಿಕೆ ಮರೆಮಾಡಲು ಒತ್ತಿ ಅಥವಾ ಮೇಲೆ ಸ್ವೈಪ್ ಮಾಡಿ',
  },
  'kn-en': {
    diaryShort: 'Diary',
    openedToast: 'Indina Live Pulse open aagide.',
    closedToast: 'Indina Live Pulse hide aagide.',
    swipeHintOpen: 'Indina Live Pulse open maadakke tap athava swipe down maadi',
    swipeHintClose: 'Indina Live Pulse hide maadakke tap athava swipe up maadi',
  },
  'te-IN': {
    diaryShort: 'డైరీ',
    openedToast: 'నేటి లైవ్ కార్యకలాపాలు తెరవబడ్డాయి.',
    closedToast: 'నేటి లైవ్ కార్యకలాపాలు దాచబడ్డాయి.',
    swipeHintOpen: 'నేటి లైవ్ కార్యకలాపాలు తెరవడానికి నొక్కండి లేదా కిందికి స్వైప్ చేయండి',
    swipeHintClose: 'నేటి లైవ్ కార్యకలాపాలు దాచడానికి నొక్కండి లేదా పైకి స్వైప్ చేయండి',
  },
  'ta-IN': {
    diaryShort: 'டைரி',
    openedToast: 'இன்றைய நேரடி செயல்பாடுகள் திறக்கப்பட்டன.',
    closedToast: 'இன்றைய நேரடி செயல்பாடுகள் மறைக்கப்பட்டன.',
    swipeHintOpen: 'இன்றைய நேரடி செயல்பாடுகளைத் திறக்க தட்டவும் அல்லது கீழே ஸ்வைப் செய்யவும்',
    swipeHintClose: 'இன்றைய நேரடி செயல்பாடுகளை மறைக்க தட்டவும் அல்லது மேலே ஸ்வைப் செய்யவும்',
  },
  'ml-IN': {
    diaryShort: 'ഡയറി',
    openedToast: 'ഇന്നത്തെ ലൈവ് പ്രവർത്തനങ്ങൾ തുറന്നു.',
    closedToast: 'ഇന്നത്തെ ലൈവ് പ്രവർത്തനങ്ങൾ മറച്ചു.',
    swipeHintOpen: 'ഇന്നത്തെ ലൈവ് പ്രവർത്തനങ്ങൾ തുറക്കാൻ ടാപ്പ് ചെയ്യുക അല്ലെങ്കിൽ താഴേക്ക് സ്വൈപ്പ് ചെയ്യുക',
    swipeHintClose: 'ഇന്നത്തെ ലൈവ് പ്രവർത്തനങ്ങൾ മറയ്ക്കാൻ ടാപ്പ് ചെയ്യുക അല്ലെങ്കിൽ മുകളിലേക്ക് സ്വൈപ്പ് ചെയ്യുക',
  },
  'hi-IN': {
    diaryShort: 'डायरी',
    openedToast: 'आज की लाइव गतिविधियाँ खुल गई हैं।',
    closedToast: 'आज की लाइव गतिविधियाँ छिपा दी गई हैं।',
    swipeHintOpen: 'आज की लाइव गतिविधियाँ खोलने के लिए टैप या नीचे स्वाइप करें',
    swipeHintClose: 'आज की लाइव गतिविधियाँ छिपाने के लिए टैप या ऊपर स्वाइप करें',
  },
};

function detectPulseDrawerVoiceToggle(rawText: string): 'open' | 'close' | null {
  const normalized = rawText
    .trim()
    .toLowerCase()
    .replace(/[.!?।,]+$/g, '')
    .replace(/\s+/g, ' ');
  if (
    /^(show|open|expand)\s+(today'?s\s+)?(live\s+)?(pulse|dashboard)(\s+(drawer|panel|bar))?$/.test(
      normalized
    ) ||
    /^(live\s+pulse|pulse|dashboard)\s+(torsi|open\s+maadi|tegeyiri|dikhaye|dikhao|kholo)$/.test(
      normalized
    )
  ) {
    return 'open';
  }
  if (
    /^(hide|close|collapse|minimize)\s+(today'?s\s+)?(live\s+)?(pulse|dashboard)(\s+(drawer|panel|bar))?$/.test(
      normalized
    ) ||
    /^(live\s+pulse|pulse|dashboard)\s+(hide\s+maadi|muchchi|chhipao|band\s+karo)$/.test(
      normalized
    )
  ) {
    return 'close';
  }
  return null;
}

function isVerticalPulseDrawerSwipe(
  _: unknown,
  gestureState: { dx: number; dy: number }
): boolean {
  return (
    Math.abs(gestureState.dy) > 10 &&
    Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.2
  );
}

const HEADER_AUDIO_LABELS: Record<
  VaaniLang,
  {
    moreControls: string;
    toggleLanguages: string;
    tapToEnableSound: string;
    enableAndReplayBtn: string;
    testingAudio: string;
  }
> = {
  'en-IN': {
    moreControls: 'More controls',
    toggleLanguages: 'Show or hide languages',
    tapToEnableSound: 'Browser blocked sound — tap to enable sound & replay',
    enableAndReplayBtn: 'Enable Sound & Replay',
    testingAudio: 'Testing voice audio...',
  },
  'kn-IN': {
    moreControls: 'ಹೆಚ್ಚುವರಿ ಆಯ್ಕೆಗಳು',
    toggleLanguages: 'ಭಾಷೆಗಳನ್ನು ತೋರಿಸಿ ಅಥವಾ ಮರೆಮಾಡಿ',
    tapToEnableSound: 'ಬ್ರೌಸರ್ ಧ್ವನಿ ತಡೆದಿದೆ — ಧ್ವನಿ ಸಕ್ರಿಯಗೊಳಿಸಿ ಮತ್ತೆ ಕೇಳಿ',
    enableAndReplayBtn: 'ಧ್ವನಿ ಆನ್ ಮಾಡಿ ಕೇಳಿ',
    testingAudio: 'ಧ್ವನಿ ಪರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ...',
  },
  'kn-en': {
    moreControls: 'More controls',
    toggleLanguages: 'Languages show athava hide maadi',
    tapToEnableSound: 'Browser sound block maadide — audio on maadi matte keli',
    enableAndReplayBtn: 'Sound On & Replay',
    testingAudio: 'Audio test maadta iddini...',
  },
  'te-IN': {
    moreControls: 'మరిన్ని ఎంపికలు',
    toggleLanguages: 'భాషలను చూపించు లేదా దాచు',
    tapToEnableSound: 'బ్రౌజర్ శబ్దాన్ని ఆపింది — ఆడియో ఆన్ చేసి మళ్లీ వినండి',
    enableAndReplayBtn: 'శబ్దం ఆన్ చేసి వినండి',
    testingAudio: 'వాయిస్ ఆడియో పరీక్షిస్తోంది...',
  },
  'ta-IN': {
    moreControls: 'கூடுதல் அமைப்புகள்',
    toggleLanguages: 'மொழிகளைக் காட்டு அல்லது மறை',
    tapToEnableSound: 'உலாவி ஒலியைத் தடுத்துள்ளது — ஒலியை இயக்கி மீண்டும் கேளுங்கள்',
    enableAndReplayBtn: 'ஒலியை இயக்கி கேள்',
    testingAudio: 'குரல் ஒலி சோதிக்கப்படுகிறது...',
  },
  'ml-IN': {
    moreControls: 'കൂടുതൽ നിയന്ത്രണങ്ങൾ',
    toggleLanguages: 'ഭാഷകൾ കാണിക്കുക അല്ലെങ്കിൽ മറയ്ക്കുക',
    tapToEnableSound: 'ബ്രൗസർ ശബ്ദം തടഞ്ഞു — ശബ്ദം ഓണാക്കി വീണ്ടും കേൾക്കുക',
    enableAndReplayBtn: 'ശബ്ദം ഓണാക്കി കേൾക്കൂ',
    testingAudio: 'വോയ്‌സ് ഓഡിയോ പരിശോധിക്കുന്നു...',
  },
  'hi-IN': {
    moreControls: 'अन्य विकल्प',
    toggleLanguages: 'भाषाएँ दिखाएँ या छिपाएँ',
    tapToEnableSound: 'ब्राउज़र ने आवाज़ रोकी है — ध्वनि चालू करें और फिर सुनें',
    enableAndReplayBtn: 'ध्वनि चालू कर सुनें',
    testingAudio: 'आवाज़ की जाँच हो रही है...',
  },
};

// Tracks the latest handled voice/shortcut trigger token across tab switches so
// switching tabs inside the app never repeats the greeting, while a fresh Gemini
// or pinned-shortcut deep link (new triggerId) greets and listens cleanly again.
const lastHandledVoiceLaunchTriggerRef = { current: 0 };

const LAUNCH_GREETING_BY_LANG: Record<VaaniLang, string> = {
  'en-IN':
    'Namaste! I am BS Vaani. What do you need? Ask me anything about agriculture, market prices, or tell me what to save.',
  'kn-IN':
    'ನಮಸ್ಕಾರ! ನಾನು ಬಿಎಸ್ ವಾಣಿ. ನಿಮಗೆ ಏನು ಬೇಕು? ಕೃಷಿ, ಮಾರುಕಟ್ಟೆ ದರಗಳ ಬಗ್ಗೆ ಕೇಳಿ ಅಥವಾ ಏನಾದರೂ ದಾಖಲಿಸಲು ಹೇಳಿ.',
  'kn-en':
    'Namaskara! Naanu BS Vaani. Nimge enu beku? Krishi, mandi rates bagge keli athava enadaru save maadakke heli.',
  'te-IN':
    'నమస్కారం! నేను బిఎస్ వాణి. మీకు ఏమి కావాలి? వ్యవసాయం, మార్కెట్ ధరల గురించి అడగండి లేదా ఏదైనా సేవ్ చేయమని చెప్పండి.',
  'ta-IN':
    'வணக்கம்! நான் பிஎஸ் வாணி. உங்களுக்கு என்ன வேண்டும்? விவசாயம், சந்தை விலைகள் பற்றி கேளுங்கள் அல்லது பதிவு செய்யச் சொல்லுங்கள்.',
  'ml-IN':
    'നമസ്കാരം! ഞാൻ ബിഎസ് വാணி. നിങ്ങൾക്ക് എന്താണ് വേണ്ടത്? കൃഷി, മാർക്കറ്റ് വിലകൾ ചോദിക്കുക അല്ലെങ്കിൽ എന്തെങ്കിലും സേവ് ചെയ്യാൻ പറയൂ.',
  'hi-IN':
    'नमस्ते! मैं बीएस वाणी हूँ। आपको क्या चाहिए? खेती, मंडी भाव के बारे में कुछ भी पूछें या कुछ सेव करने के लिए कहें।',
};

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
  tradeBridgeBtn: string;
  crateCardTitle: string;
  crateConfirmBtn: string;
  crateSavedBtn: string;
  crateSavedToast: string;
  crateReminderBtn: string;
  crateSentLabel: string;
  crateReturnedLabel: string;
  cratePendingLabel: string;
  safeHarvestOpenQrBtn: string;
  speakBuyerPassportLabel: string;
  gradeSplitCardTitle: string;
  gradeMixedLabel: string;
  gradeSortedLabel: string;
  gradeExtraLabel: string;
  gradeShrinkageLabel: string;
  gradeShareBtn: string;
  creditPassportCardTitle: string;
  creditExportPdfBtn: string;
  creditExportedToast: string;
  creditIncomeLabel: string;
  creditExpenseLabel: string;
  creditMarginLabel: string;
  glutCardTitle: string;
  glutConfirmBtn: string;
  glutSavedBtn: string;
  glutSavedToast: string;
  glutShareCodeBtn: string;
  glutAltMarketPrefix: string;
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
    crates: string;
    crateRiskPrefix: string;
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
  { role: 'customer', icon: 'basket-outline' },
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
  agmarknet_live: { bg: '#DCFCE7', border: '#86EFAC', fg: '#15803D', icon: 'radio-outline' },
  mandi_reference: { bg: '#FFF8E1', border: '#FFE082', fg: '#8D6E00', icon: 'pricetag-outline' },
  offline_cache: { bg: '#ECEFF1', border: '#B0BEC5', fg: '#37474F', icon: 'cloud-offline-outline' },
  gemini_ai: { bg: '#E8F0FE', border: '#90CAF9', fg: '#1565C0', icon: 'sparkles' },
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
  tradeBridgeBtn: 'Trade Bridge',
  crateCardTitle: 'Ghost Crate & Bardana Custody',
  crateConfirmBtn: 'Confirm & Save Crate Entry',
  crateSavedBtn: 'Saved to Crate Ledger',
  crateSavedToast: 'Saved crate custody entry.',
  crateReminderBtn: 'WhatsApp Crate Reminder',
  crateSentLabel: 'Sent',
  crateReturnedLabel: 'Returned',
  cratePendingLabel: 'Pending',
  safeHarvestOpenQrBtn: 'Open QR Passport',
  speakBuyerPassportLabel: 'Speak Buyer Passport:',
  gradeSplitCardTitle: 'Sort vs. Mixed Profit Simulator',
  gradeMixedLabel: 'Mixed Sale',
  gradeSortedLabel: 'Sorted Net',
  gradeExtraLabel: 'Extra Profit',
  gradeShrinkageLabel: 'Heat Shrinkage',
  gradeShareBtn: 'WhatsApp Grade-Lot Card',
  creditPassportCardTitle: '6-Month Bank & KCC Credit Passport',
  creditExportPdfBtn: 'Export Bank/KCC PDF Report',
  creditExportedToast: 'Bank / KCC Credit Passport PDF ready.',
  creditIncomeLabel: 'Income (180d)',
  creditExpenseLabel: 'Expenses',
  creditMarginLabel: 'Net Margin',
  glutCardTitle: 'Village Glut Radar (12h Warning)',
  glutConfirmBtn: 'Confirm & Save Harvest Intent',
  glutSavedBtn: 'Saved to Glut Radar',
  glutSavedToast: 'Harvest intent saved to Village Glut Radar.',
  glutShareCodeBtn: 'Share Village WhatsApp Code',
  glutAltMarketPrefix: 'Alternative APMC:',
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
    crates: 'Pending Crates',
    crateRiskPrefix: 'at risk:',
  },
  roleLabels: {
    farmer: 'Farmer',
    customer: 'Customer',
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
    agmarknet_live: 'Official Agmarknet Live',
    mandi_reference: 'Offline Reference',
    offline_cache: 'Offline Cached',
    gemini_ai: 'BS Vaani AI',
    guardrail: 'Scope Guardrail',
  },
  roleChips: {
    farmer: [
      { id: 'f-irrigation', label: 'Irrigate Today?', query: 'Should I irrigate today? Check soil moisture', icon: 'water-outline' },
      { id: 'f-vet', label: 'Emergency Vet 1962', query: 'Nearest veterinary hospital', icon: 'medkit-outline' },
      { id: 'f-dairy-pour', label: 'Log Milk Pour', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
      { id: 'f-dairy-fat', label: 'Milk FAT Doctor', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
      { id: 'f-dairy-profit', label: 'Dairy Profit & Subsidy', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
      { id: 'f-dairy-cow', label: 'Cow Heat & Withdrawal', query: 'Check cow heat dates', icon: 'calendar-outline' },
      { id: 'f-weather', label: 'Live Weather & Spray', query: 'What is today’s live weather and spray window?', icon: 'partly-sunny-outline' },
      { id: 'f-glut', label: 'Village Glut Radar', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
      { id: 'f-grade', label: 'Grade-Split Profit', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      { id: 'f-bank', label: 'Bank/KCC Report', query: 'Make my bank income report', icon: 'document-attach-outline' },
      { id: 'f-safe', label: 'Safe Harvest Check', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      { id: 'f-auction', label: 'Auction Break-Even', query: 'auction 440 per crate 40 crates tomato', icon: 'hammer-outline' },
    ],
    retail: [
      { id: 'r-galla', label: 'Today’s Galla', query: 'What is today’s Galla sales total?', icon: 'cash-outline' },
      { id: 'r-bank', label: 'Bank/KCC Report', query: 'KCC credit passport', icon: 'document-attach-outline' },
      { id: 'r-witness', label: 'Voice Khata Witness', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
      { id: 'r-crates', label: 'Ghost Crates', query: 'Pending crates list', icon: 'cube-outline' },
      { id: 'r-shield', label: '3-Window Spoilage Shield', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
    ],
    wholesaler: [
      { id: 'w-suppliers', label: 'Suppliers & POs', query: 'Open wholesaler suppliers', icon: 'business-outline' },
      { id: 'w-merge', label: 'Merge Pending Orders', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
      { id: 'w-bridge', label: 'Border Trade Bridge', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
      { id: 'w-grade', label: 'Grade-Split Profit', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
      { id: 'w-crates', label: 'Ghost Crates', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
      { id: 'w-patti', label: 'Talking Patti Audit', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
      { id: 'w-bank', label: 'Bank/KCC Report', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
    ],
    market: [
      { id: 'm-bridge', label: 'Border Trade Bridge', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
      { id: 'm-glut', label: 'Village Glut Radar', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
      { id: 'm-nearby', label: 'Nearby APMC Veg & Fruit', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
      { id: 'm-crates', label: 'Ghost Crates', query: 'Pending crates list', icon: 'cube-outline' },
      { id: 'm-grade', label: 'Grade-Split Profit', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
    ],
    customer: [
      { id: 'c-fair', label: 'Fair Price Check', query: 'Is 70 rupees fair for tomato today?', icon: 'pricetag-outline' },
      { id: 'c-dart', label: 'Pure Milk DART Test', query: 'Pure milk test for water and detergent adulteration', icon: 'shield-checkmark-outline' },
      { id: 'c-stall', label: 'Stall Bill & Change', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
      { id: 'c-kitchen', label: 'Kitchen Storage', query: 'How to store tomato and coriander in kitchen?', icon: 'leaf-outline' },
      { id: 'c-bulk', label: 'Neighbour Bulk Split', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
    tradeBridgeBtn: 'ವ್ಯಾಪಾರ ಸೇತುವೆ',
    crateCardTitle: 'ಖಾಲಿ ಕ್ರೇಟ್ ಮತ್ತು ಬಾರ್ಡಾನ ಲೆಕ್ಕ',
    crateConfirmBtn: 'ದೃಢೀಕರಿಸಿ ಕ್ರೇಟ್ ಲೆಕ್ಕ ಉಳಿಸಿ',
    crateSavedBtn: 'ಕ್ರೇಟ್ ಲೆಕ್ಕದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    crateSavedToast: 'ಕ್ರೇಟ್ ದಾಖಲೆ ಉಳಿಸಲಾಗಿದೆ.',
    crateReminderBtn: 'ವಾಟ್ಸಾಪ್ ಕ್ರೇಟ್ ಜ್ಞಾಪನೆ',
    crateSentLabel: 'ಕಳುಹಿಸಿದ್ದು',
    crateReturnedLabel: 'ವಾಪಸ್',
    cratePendingLabel: 'ಬಾಕಿ',
    safeHarvestOpenQrBtn: 'ಕ್ಯೂಆರ್ ಪಾಸ್‌ಪೋರ್ಟ್ ತೆರೆಯಿರಿ',
    speakBuyerPassportLabel: 'ಖರೀದಿದಾರರ ಭಾಷೆಯಲ್ಲಿ ಕೇಳಿ:',
    gradeSplitCardTitle: 'ಗ್ರೇಡ್-ವಿಭಜನೆ ಲಾಭ ಲೆಕ್ಕಾಚಾರ',
    gradeMixedLabel: 'ಮಿಶ್ರ ಮಾರಾಟ',
    gradeSortedLabel: 'ವಿಂಗಡಿಸಿದ ನಿವ್ವಳ',
    gradeExtraLabel: 'ಹೆಚ್ಚುವರಿ ಲಾಭ',
    gradeShrinkageLabel: 'ಬಿಸಿಲು ನಷ್ಟ',
    gradeShareBtn: 'ವಾಟ್ಸಾಪ್ ಗ್ರೇಡ್ ಕಾರ್ಡ್',
    creditPassportCardTitle: '6 ತಿಂಗಳ ಬ್ಯಾಂಕ್ & ಕೆಸಿಸಿ ಕ್ರೆಡಿಟ್ ಪಾಸ್‌ಪೋರ್ಟ್',
    creditExportPdfBtn: 'ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ಪಿಡಿಎಫ್ ವರದಿ ಪಡೆಯಿರಿ',
    creditExportedToast: 'ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ಪಿಡಿಎಫ್ ವರದಿ ಸಿದ್ಧವಾಗಿದೆ.',
    creditIncomeLabel: 'ಆದಾಯ (180 ದಿನ)',
    creditExpenseLabel: 'ಖರ್ಚು',
    creditMarginLabel: 'ನಿವ್ವಳ ಅಂತರ',
    glutCardTitle: 'ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್ (12 ಗಂ ಎಚ್ಚರಿಕೆ)',
    glutConfirmBtn: 'ದೃಢೀಕರಿಸಿ ಕೊಯ್ಲು ಯೋಜನೆ ಉಳಿಸಿ',
    glutSavedBtn: 'ಆವಕ ರಾಡಾರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    glutSavedToast: 'ಕೊಯ್ಲು ಯೋಜನೆ ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    glutShareCodeBtn: 'ಗ್ರಾಮ ವಾಟ್ಸಾಪ್ ಕೋಡ್ ಹಂಚಿ',
    glutAltMarketPrefix: 'ಪರ್ಯಾಯ ಎಪಿಎಂಸಿ:',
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
      crates: 'ಬಾಕಿ ಕ್ರೇಟ್‌ಗಳು',
      crateRiskPrefix: 'ಠೇವಣಿ:',
    },
    roleLabels: {
      farmer: 'ರೈತ',
      customer: 'ಗ್ರಾಹಕ',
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
      agmarknet_live: 'ಅಧಿಕೃತ ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ ಲೈವ್',
      mandi_reference: 'ಆಫ್‌ಲೈನ್ ಉಲ್ಲೇಖ ದರ',
      offline_cache: 'ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹ',
      gemini_ai: 'ಬಿಎಸ್ ವಾಣಿ ಎಐ',
      guardrail: 'ವ್ಯಾಪ್ತಿ ಮಾರ್ಗದರ್ಶಿ',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'ನೀರು ಹಾಯಿಸಬೇಕಾ?', query: 'ಇಂದು ನೀರು ಹಾಯಿಸಬೇಕಾ? ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ', icon: 'water-outline' },
        { id: 'f-vet', label: 'ಪಶು ಆಸ್ಪತ್ರೆ 1962', query: 'ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆ', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'ಹಾಲು ದಾಖಲಿಸಿ', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'ಹಾಲಿನ ಫ್ಯಾಟ್ ಡಾಕ್ಟರ್', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'ಡೈರಿ ಲಾಭ & ಸಹಾಯಧನ', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'ಹಸು ಬೆದೆ & ಔಷಧಿ ಲಾಕ್', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'ಹವಾಮಾನ & ಸಿಂಪಡಣೆ', query: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'ಗ್ರೇಡ್-ವಿಭಜನೆ ಲಾಭ', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ವರದಿ', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ತಪಾಸಣೆ', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ಇಂದಿನ ಗಲ್ಲಾ', query: 'ಇಂದಿನ ಗಲ್ಲಾ ಮಾರಾಟ ಎಷ್ಟು?', icon: 'cash-outline' },
        { id: 'r-bank', label: 'ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ವರದಿ', query: 'KCC credit passport', icon: 'document-attach-outline' },
        { id: 'r-witness', label: 'ವಾಯ್ಸ್ ಖಾತಾ ಸಾಕ್ಷಿ', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-crates', label: 'ಖಾಲಿ ಕ್ರೇಟ್ ಬಾಕಿ', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'r-shield', label: '3-ವಿಂಡೋ ದರ ಶೀಲ್ಡ್', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      ],
      wholesaler: [
        { id: 'w-suppliers', label: 'ಪೂರೈಕೆದಾರರು & ಪಿಒ', query: 'Open wholesaler suppliers', icon: 'business-outline' },
        { id: 'w-merge', label: 'ಬಾಕಿ ಆರ್ಡರ್ ಸೇರಿಸಿ', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
        { id: 'w-bridge', label: 'ಗಡಿ ವ್ಯಾಪಾರ ಸೇತುವೆ', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'w-grade', label: 'ಗ್ರೇಡ್-ವಿಭಜನೆ ಲಾಭ', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
        { id: 'w-crates', label: 'ಖಾಲಿ ಕ್ರೇಟ್ ಲೆಕ್ಕ', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
        { id: 'w-patti', label: 'ಟಾಕಿಂಗ್ ಪಟ್ಟಿ ಆಡಿಟ್', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-bank', label: 'ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ವರದಿ', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
      ],
      market: [
        { id: 'm-bridge', label: 'ಗಡಿ ವ್ಯಾಪಾರ ಸೇತುವೆ', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ತರಕಾರಿ & ಹಣ್ಣು', query: 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ದರಗಳು', icon: 'location-outline' },
        { id: 'm-crates', label: 'ಖಾಲಿ ಕ್ರೇಟ್ ಬಾಕಿ', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'ಗ್ರೇಡ್-ವಿಭಜನೆ ಲಾಭ', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'ನ್ಯಾಯ ದರ ತಪಾಸಣೆ', query: 'ಟೊಮೆಟೊ 70 ರೂಪಾಯಿ ನ್ಯಾಯವೇ?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'ಶುದ್ಧ ಹಾಲು ಪರೀಕ್ಷೆ', query: 'ಶುದ್ಧ ಹಾಲು ಪರೀಕ್ಷೆ ಕಲಬೆರಕೆ', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'ಅಂಗಡಿ ಬಿಲ್ & ಚಿಲ್ಲರೆ', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'ಅಡುಗೆಮನೆ ಸಂಗ್ರಹ', query: 'ಟೊಮೆಟೊ ಅಡುಗೆಮನೆ ಸಂಗ್ರಹ ಹೇಗೆ?', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'ಗುಂಪು ಕ್ರೇಟ್ ಹಂಚಿಕೆ', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
      agmarknet_live: 'Official Agmarknet Live',
      mandi_reference: 'Offline Reference Rate',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'Neeru Haayisabeka?', query: 'Should I irrigate today? Check soil moisture', icon: 'water-outline' },
        { id: 'f-vet', label: 'Pashu Aaspatre 1962', query: 'Nearest veterinary hospital', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'Haalu Pour Log', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'Haalu FAT Doctor', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'Dairy Laabha & Subsidy', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'Hasu Bede & Lock', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'Live Havamana & Spray', query: 'Indina havamana mattu spray window hege ide?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'Village Glut Radar', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'Grade-Split Profit', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'Bank/KCC Report', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'Safe Harvest Check', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: BASE_EN_UI.roleChips.retail,
      wholesaler: BASE_EN_UI.roleChips.wholesaler,
      market: [
        { id: 'm-bridge', label: 'Border Trade Bridge', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'Village Glut Radar', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'Hattirada APMC Veg & Fruit', query: 'Nearby APMC veg and fruit rates today', icon: 'location-outline' },
        { id: 'm-crates', label: 'Ghost Crates', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'Grade-Split Profit', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'Fair Price Check', query: 'Is 70 rupees fair for tomato today?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'Pure Haalu DART Test', query: 'Pure milk test for water and detergent adulteration', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'Stall Bill & Change', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'Kitchen Storage', query: 'How to store tomato in kitchen?', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'Neighbour Bulk Split', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
    tradeBridgeBtn: 'ట్రేడ్ బ్రిడ్జ్',
    crateCardTitle: 'ఖాళీ క్రేట్ & బార్దానా లెక్క',
    crateConfirmBtn: 'నిర్ధారించి క్రేట్ లెక్క సేవ్ చేయండి',
    crateSavedBtn: 'క్రేట్ లెక్కలో సేవ్ అయింది',
    crateSavedToast: 'క్రేట్ వివరాలు సేవ్ చేయబడ్డాయి.',
    crateReminderBtn: 'వాట్సాప్ క్రేట్ రిమైండర్',
    crateSentLabel: 'పంపినవి',
    crateReturnedLabel: 'తిరిగి వచ్చినవి',
    cratePendingLabel: 'బాకీ',
    safeHarvestOpenQrBtn: 'క్యూఆర్ పాస్‌పోర్ట్ తెరవండి',
    speakBuyerPassportLabel: 'కొనుగోలుదారు భాషలో వినండి:',
    gradeSplitCardTitle: 'గ్రేడ్-విభజన లాభ సిమ్యులేటర్',
    gradeMixedLabel: 'కలగలిపి అమ్మకం',
    gradeSortedLabel: 'గ్రేడ్ నికర విలువ',
    gradeExtraLabel: 'అదనపు లాభం',
    gradeShrinkageLabel: 'వేడి తరుగు',
    gradeShareBtn: 'వాట్సాప్ గ్రేడ్ కార్డ్',
    creditPassportCardTitle: '6 నెలల బ్యాంక్ & కెసిసి క్రెడిట్ పాస్‌పోర్ట్',
    creditExportPdfBtn: 'బ్యాంక్ / కెసిసి పిడిఎఫ్ నివేదిక',
    creditExportedToast: 'బ్యాంక్ / కెసిసి పిడిఎఫ్ నివేదిక సిద్ధం.',
    creditIncomeLabel: 'ఆదాయం (180 రోజులు)',
    creditExpenseLabel: 'ఖర్చు',
    creditMarginLabel: 'నికర మార్జిన్',
    glutCardTitle: 'గ్రామ గ్లట్ రాడార్ (12 గం హెచ్చరిక)',
    glutConfirmBtn: 'నిర్ధారించి కోత ప్రణాళిక సేవ్ చేయండి',
    glutSavedBtn: 'గ్లట్ రాడార్‌లో సేవ్ అయింది',
    glutSavedToast: 'కోత ప్రణాళిక గ్లట్ రాడార్‌లో సేవ్ అయింది.',
    glutShareCodeBtn: 'గ్రామ వాట్సాప్ కోడ్ షేర్',
    glutAltMarketPrefix: 'ప్రత్యామ్నాయ ఏపీఎంసీ:',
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
      crates: 'బాకీ క్రేట్లు',
      crateRiskPrefix: 'డిపాజిట్:',
    },
    roleLabels: {
      farmer: 'రైతు',
      customer: 'కస్టమర్',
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
      agmarknet_live: 'అధికారిక అగ్మార్క్‌నెట్ లైవ్',
      mandi_reference: 'ఆఫ్‌లైన్ రిఫరెన్స్ ధర',
      offline_cache: 'ఆఫ్‌లైన్ క్యాష్',
      gemini_ai: 'బిఎస్ వాణి ఏఐ',
      guardrail: 'పరిధి మార్గదర్శి',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'ఈరోజు నీరు పెట్టాలా?', query: 'ఈరోజు నీరు పెట్టాలా? నేల తేమ తనిఖీ చేయండి', icon: 'water-outline' },
        { id: 'f-vet', label: 'పశు ఆసుపత్రి 1962', query: 'సమీప పశువుల ఆసుపత్రి', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'పాలు నమోదు చేయండి', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'పాల ఫ్యాట్ డాక్టర్', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'డైరీ లాభం & సబ్సిడీ', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'ఆవు ఎద & ఔషధ లాక్', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'లైవ్ వాతావరణం & స్ప్రే', query: 'ఈరోజు వాతావరణం మరియు పిచికారీ సమయం ఎలా ఉంది?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'గ్రామ గ్లట్ రాడార్', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'గ్రేడ్-విభజన లాభం', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'బ్యాంక్ / కెసిసి నివేదిక', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'సురక్షిత కోత తనిఖీ', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'నేటి గల్లా', query: 'నేటి గల్లా మొత్తం ఎంత?', icon: 'cash-outline' },
        { id: 'r-bank', label: 'బ్యాంక్ / కెసిసి నివేదిక', query: 'KCC credit passport', icon: 'document-attach-outline' },
        { id: 'r-witness', label: 'వాయిస్ ఖాతా సాక్షి', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-crates', label: 'ఖాళీ క్రేట్ బాకీ', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'r-shield', label: '3-విండో రేట్ షీల్డ్', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      ],
      wholesaler: [
        { id: 'w-suppliers', label: 'సప్లయర్స్ & PO', query: 'Open wholesaler suppliers', icon: 'business-outline' },
        { id: 'w-merge', label: 'పెండింగ్ ఆర్డర్లు కలపండి', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
        { id: 'w-bridge', label: 'సరిహద్దు ట్రేడ్ బ్రిడ్జ్', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'w-grade', label: 'గ్రేడ్-విభజన లాభం', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
        { id: 'w-crates', label: 'ఖాళీ క్రేట్ లెక్క', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
        { id: 'w-patti', label: 'టాకింగ్ పట్టీ ఆడిట్', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-bank', label: 'బ్యాంక్ / కెసిసి నివేదిక', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
      ],
      market: [
        { id: 'm-bridge', label: 'సరిహద్దు ట్రేడ్ బ్రిడ్జ్', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'గ్రామ గ్లట్ రాడార్', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'సమీప ఏపీఎంసీ కూరగాయలు & పండ్లు', query: 'సమీప మార్కెట్ ధరలు', icon: 'location-outline' },
        { id: 'm-crates', label: 'ఖాళీ క్రేట్ బాకీ', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'గ్రేడ్-విభజన లాభం', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'సరైన ధర తనిఖీ', query: 'టమాటా 70 రూపాయలు సరైన ధర ఏనా?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'స్వచ్ఛ పాలు పరీక్ష', query: 'స్వచ్ఛ పాలు కల్తీ పరీక్ష', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'స్టాల్ బిల్ & చిల్లర', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'కిచెన్ నిల్వ', query: 'టమాటా కిచెన్ నిల్వ ఎలా?', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'గ్రూప్ క్రేట్ పంచు', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
    tradeBridgeBtn: 'வர்த்தக பாலம்',
    crateCardTitle: 'காலி கிரேட் & சாக்கு கணக்கு',
    crateConfirmBtn: 'உறுதிசெய்து கிரேட் கணக்கில் சேமி',
    crateSavedBtn: 'கிரேட் கணக்கில் சேமிக்கப்பட்டது',
    crateSavedToast: 'கிரேட் பதிவு சேமிக்கப்பட்டது.',
    crateReminderBtn: 'வாட்ஸ்அப் கிரேட் நினைவூட்டல்',
    crateSentLabel: 'அனுப்பியது',
    crateReturnedLabel: 'திரும்பியது',
    cratePendingLabel: 'பாக்கி',
    safeHarvestOpenQrBtn: 'க்யூஆர் பாஸ்போர்ட் திற',
    speakBuyerPassportLabel: 'வாங்குபவர் மொழியில் கேள்:',
    gradeSplitCardTitle: 'தரம் பிரிப்பு லாபக் கணக்கு',
    gradeMixedLabel: 'கலப்பு விற்பனை',
    gradeSortedLabel: 'பிரித்த நிகரம்',
    gradeExtraLabel: 'கூடுதல் லாபம்',
    gradeShrinkageLabel: 'வெப்ப இழப்பு',
    gradeShareBtn: 'வாட்ஸ்அப் தரம் அட்டை',
    creditPassportCardTitle: '6 மாத வங்கி & கேசிசி கடன் பாஸ்போர்ட்',
    creditExportPdfBtn: 'வங்கி / கேசிசி பிடிஎஃப் அறிக்கை',
    creditExportedToast: 'வங்கி / கேசிசி பிடிஎஃப் அறிக்கை தயார்.',
    creditIncomeLabel: 'வருமானம் (180 நா)',
    creditExpenseLabel: 'செலவு',
    creditMarginLabel: 'நிகர லாபம்',
    glutCardTitle: 'கிராம வரத்து ரேடார் (12 மணி எச்சரிக்கை)',
    glutConfirmBtn: 'உறுதிசெய்து அறுவடைத் திட்டம் சேமி',
    glutSavedBtn: 'வரத்து ரேடாரில் சேமிக்கப்பட்டது',
    glutSavedToast: 'அறுவடைத் திட்டம் கிராம ரேடாரில் சேமிக்கப்பட்டது.',
    glutShareCodeBtn: 'கிராம வாட்ஸ்அப் குறியீடு பகிர்',
    glutAltMarketPrefix: 'மாற்று சந்தை:',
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
      crates: 'பாக்கி கிரேட்கள்',
      crateRiskPrefix: 'வைப்பு:',
    },
    roleLabels: {
      farmer: 'விவசாயி',
      customer: 'வாடிக்கையாளர்',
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
      agmarknet_live: 'அதிகாரப்பூர்வ அக்மார்க்நெட் நேரலை',
      mandi_reference: 'ஆஃப்லைன் குறிப்பு விலை',
      offline_cache: 'ஆஃப்லைன் தரவு',
      gemini_ai: 'பிஎஸ் வாணி ஏஐ',
      guardrail: 'எல்லை வழிகாட்டி',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'இன்று நீர் பாய்ச்சலாமா?', query: 'இன்று நீர் பாய்ச்சலாமா? மண் ஈரப்பதம் சரிபார்', icon: 'water-outline' },
        { id: 'f-vet', label: 'கால்நடை மருத்துவமனை 1962', query: 'அருகிலுள்ள கால்நடை மருத்துவமனை', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'பால் பதிவு செய்க', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'பால் கொழுப்பு மருத்துவர்', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'பால் லாபம் & மானியம்', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'பசு சினை & மருந்து தடை', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'வானிலை & தெளிப்பு', query: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'கிராம வரத்து ரேடார்', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'தரம் பிரிப்பு லாபம்', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'வங்கி / கேசிசி அறிக்கை', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'பாதுகாப்பான அறுவடை சோதனை', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'இன்றைய கல்லா', query: 'இன்றைய கல்லா மொத்த விற்பனை எவ்வளவு?', icon: 'cash-outline' },
        { id: 'r-bank', label: 'வங்கி / கேசிசி அறிக்கை', query: 'KCC credit passport', icon: 'document-attach-outline' },
        { id: 'r-witness', label: 'குரல் கணக்கு சாட்சி', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-crates', label: 'காலி கிரேட் பாக்கி', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'r-shield', label: '3-விண்டோ விலை பாதுகாப்பு', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      ],
      wholesaler: [
        { id: 'w-suppliers', label: 'சப்ளையர் & PO', query: 'Open wholesaler suppliers', icon: 'business-outline' },
        { id: 'w-merge', label: 'நிலுவை ஆர்டர் இணை', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
        { id: 'w-bridge', label: 'எல்லை வர்த்தக பாலம்', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'w-grade', label: 'தரம் பிரிப்பு லாபம்', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
        { id: 'w-crates', label: 'காலி கிரேட் கணக்கு', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
        { id: 'w-patti', label: 'மண்டி பட்டி தணிக்கை', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-bank', label: 'வங்கி / கேசிசி அறிக்கை', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
      ],
      market: [
        { id: 'm-bridge', label: 'எல்லை வர்த்தக பாலம்', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'கிராம வரத்து ரேடார்', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'அருகிலுள்ள சந்தை விலைகள்', query: 'அருகிலுள்ள சந்தை விலைகள்', icon: 'location-outline' },
        { id: 'm-crates', label: 'காலி கிரேட் பாக்கி', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'தரம் பிரிப்பு லாபம்', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'நியாய விலை சரிபார்', query: 'தக்காளி 70 ரூபாய் நியாய விலை தானா?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'தூய பால் சோதனை', query: 'தூய பால் கலப்பட சோதனை', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'கடை பில் & சில்லறை', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'சமையலறை சேமிப்பு', query: 'தக்காளி சமையலறை சேமிப்பு', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'குழு கிரேட் பகிர்வு', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
    tradeBridgeBtn: 'ട്രേഡ് ബ്രിഡ്ജ്',
    crateCardTitle: 'ഒഴിഞ്ഞ ക്രേറ്റ് & ചാക്ക് കണക്ക്',
    crateConfirmBtn: 'ഉറപ്പാക്കി ക്രേറ്റ് ലെഡ്ജറിൽ സേവ്',
    crateSavedBtn: 'ക്രേറ്റ് ലെഡ്ജറിൽ സേവ് ചെയ്തു',
    crateSavedToast: 'ക്രേറ്റ് വിവരം സേവ് ചെയ്തു.',
    crateReminderBtn: 'വാട്ട്‌സ്ആപ്പ് ക്രേറ്റ് ഓർമ്മപ്പെടുത്തൽ',
    crateSentLabel: 'അയച്ചത്',
    crateReturnedLabel: 'തിരിച്ചു കിട്ടിയത്',
    cratePendingLabel: 'ബാക്കി',
    safeHarvestOpenQrBtn: 'ക്യുആർ പാസ്‌പോർട്ട് തുറക്കുക',
    speakBuyerPassportLabel: 'വാങ്ങുന്നയാളുടെ ഭാഷയിൽ കേൾക്കുക:',
    gradeSplitCardTitle: 'ഗ്രേഡ്-വിഭജന ലാഭ കണക്ക്',
    gradeMixedLabel: 'മിക്സഡ് വിൽപ്പന',
    gradeSortedLabel: 'വേർതിരിച്ച തുക',
    gradeExtraLabel: 'അധിക ലാഭം',
    gradeShrinkageLabel: 'ചൂട് കുറവ്',
    gradeShareBtn: 'വാട്ട്‌സ്ആപ്പ് ഗ്രേഡ് കാർഡ്',
    creditPassportCardTitle: '6 മാസ ബാങ്ക് & കെസിസി ക്രെഡിറ്റ് പാസ്‌പോർട്ട്',
    creditExportPdfBtn: 'ബാങ്ക് / കെസിസി പിഡിഎഫ് റിപ്പോർട്ട്',
    creditExportedToast: 'ബാങ്ക് / കെസിസി പിഡിഎഫ് റിപ്പോർട്ട് തയ്യാറാണ്.',
    creditIncomeLabel: 'വരുമാനം (180 ദി)',
    creditExpenseLabel: 'ചെലവ്',
    creditMarginLabel: 'അറ്റാദായം',
    glutCardTitle: 'ഗ്രാമ ഗ്ലട്ട് റഡാർ (12 മണിക്കൂർ മുന്നറിയിപ്പ്)',
    glutConfirmBtn: 'ഉറപ്പാക്കി വിളവെടുപ്പ് പദ്ധതി സേവ്',
    glutSavedBtn: 'ഗ്ലട്ട് റഡാറിൽ സേവ് ചെയ്തു',
    glutSavedToast: 'വിളവെടുപ്പ് പദ്ധതി ഗ്ലട്ട് റഡാറിൽ സേവ് ചെയ്തു.',
    glutShareCodeBtn: 'ഗ്രാമ വാട്ട്‌സ്ആപ്പ് കോഡ് പങ്കിടുക',
    glutAltMarketPrefix: 'പകരമുള്ള മാർക്കറ്റ്:',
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
      crates: 'ബാക്കി ക്രേറ്റുകൾ',
      crateRiskPrefix: 'നിക്ഷേപം:',
    },
    roleLabels: {
      farmer: 'കർഷകൻ',
      customer: 'ഉപഭോക്താവ്',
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
      agmarknet_live: 'ഔദ്യോഗിക അഗ്മാർക്ക്‌നെറ്റ് ലൈവ്',
      mandi_reference: 'ഓഫ്‌ലൈൻ റഫറൻസ് നിരക്ക്',
      offline_cache: 'ഓഫ്‌ലൈൻ കാഷ്',
      gemini_ai: 'ബിഎസ് വാണി എഐ',
      guardrail: 'പരിധി മാർഗ്ഗനിർദ്ദേശം',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'ഇന്ന് നനയ്ക്കണോ?', query: 'ഇന്ന് ജലസേചനം വേണോ? മണ്ണിലെ ഈർപ്പം പരിശോധിക്കുക', icon: 'water-outline' },
        { id: 'f-vet', label: 'മൃഗാശുപത്രി 1962', query: 'സമീപ മൃഗാശുപത്രി', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'പാൽ രേഖപ്പെടുത്തുക', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'പാൽ ഫാറ്റ് ഡോക്ടർ', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'ഡയറി ലാഭം & സബ്സിഡി', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'പശു ചൂട് & മരുന്ന് ലോക്ക്', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'കാലാവസ്ഥ & സ്പ്രേ', query: 'ഇന്നത്തെ കാലാവസ്ഥയും സ്പ്രേ സമയവും എങ്ങനെയാണ്?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'ഗ്രാമ ഗ്ലട്ട് റഡാർ', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'ഗ്രേഡ്-വിഭജന ലാഭം', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'ബാങ്ക് / കെസിസി റിപ്പോർട്ട്', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'സുരക്ഷിത വിളവെടുപ്പ് പരിശോധന', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'ഇന്നത്തെ ഗല്ല', query: 'ഇന്നത്തെ ഗല്ല ആകെ വിൽപ്പന എത്ര?', icon: 'cash-outline' },
        { id: 'r-bank', label: 'ബാങ്ക് / കെസിസി റിപ്പോർട്ട്', query: 'KCC credit passport', icon: 'document-attach-outline' },
        { id: 'r-witness', label: 'വോയ്സ് ഖാത സാക്ഷ്യം', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-crates', label: 'ഒഴിഞ്ഞ ക്രേറ്റ് ബാക്കി', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'r-shield', label: '3-വിൻഡോ വില ഷീൽഡ്', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      ],
      wholesaler: [
        { id: 'w-suppliers', label: 'സപ്ലയർ & PO', query: 'Open wholesaler suppliers', icon: 'business-outline' },
        { id: 'w-merge', label: 'ബാക്കി ഓർഡർ ചേർക്കൂ', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
        { id: 'w-bridge', label: 'അതിർത്തി ട്രേഡ് ബ്രിഡ്ജ്', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'w-grade', label: 'ഗ്രേഡ്-വിഭജന ലാഭം', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
        { id: 'w-crates', label: 'ഒഴിഞ്ഞ ക്രേറ്റ് കണക്ക്', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
        { id: 'w-patti', label: 'ടോക്കിംഗ് പട്ടി ഓഡിറ്റ്', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-bank', label: 'ബാങ്ക് / കെസിസി റിപ്പോർട്ട്', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
      ],
      market: [
        { id: 'm-bridge', label: 'അതിർത്തി ട്രേഡ് ബ്രിഡ്ജ്', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'ഗ്രാമ ഗ്ലട്ട് റഡാർ', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'സമീപ എപിഎംസി നിരക്കുകൾ', query: 'സമീപ മാർക്കറ്റ് നിരക്കുകൾ', icon: 'location-outline' },
        { id: 'm-crates', label: 'ഒഴിഞ്ഞ ക്രേറ്റ് ബാക്കി', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'ഗ്രേഡ്-വിഭജന ലാഭം', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'ന്യായവില പരിശോധന', query: 'തക്കാളി 70 രൂപ ന്യായവില ആണോ?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'ശുദ്ധ പാൽ പരിശോധന', query: 'ശുദ്ധ പാൽ മായം പരിശോധന', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'കട ബിൽ & ബാക്കി', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'കിച്ചൺ സംഭരണം', query: 'തക്കാളി കിച്ചൺ സംഭരണം', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'ഗ്രൂപ്പ് ക്രേറ്റ് പങ്കിടൽ', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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
    tradeBridgeBtn: 'ट्रेड ब्रिज',
    crateCardTitle: 'खाली क्रेट व बारदाना हिसाब',
    crateConfirmBtn: 'पुष्टि करें और क्रेट लेजर में सेव करें',
    crateSavedBtn: 'क्रेट लेजर में सेव हो गया',
    crateSavedToast: 'क्रेट हिसाब सेव हो गया।',
    crateReminderBtn: 'व्हाट्सएप क्रेट रिमाइंडर',
    crateSentLabel: 'भेजे गए',
    crateReturnedLabel: 'वापस',
    cratePendingLabel: 'बकाया',
    safeHarvestOpenQrBtn: 'क्यूआर पासपोर्ट खोलें',
    speakBuyerPassportLabel: 'खरीदार की भाषा में सुनें:',
    gradeSplitCardTitle: 'ग्रेड-छंटाई लाभ सिम्युलेटर',
    gradeMixedLabel: 'मिक्स बिक्री',
    gradeSortedLabel: 'छंटाई शुद्ध',
    gradeExtraLabel: 'अतिरिक्त लाभ',
    gradeShrinkageLabel: 'गर्मी हानि',
    gradeShareBtn: 'व्हाट्सएप ग्रेड कार्ड',
    creditPassportCardTitle: '6 महीने का बैंक व केसीसी क्रेडिट पासपोर्ट',
    creditExportPdfBtn: 'बैंक / केसीसी पीडीएफ रिपोर्ट',
    creditExportedToast: 'बैंक / केसीसी पीडीएफ रिपोर्ट तैयार है।',
    creditIncomeLabel: 'आय (180 दिन)',
    creditExpenseLabel: 'खर्च',
    creditMarginLabel: 'शुद्ध मार्जिन',
    glutCardTitle: 'गाँव आवक रडार (12 घंटे चेतावनी)',
    glutConfirmBtn: 'पुष्टि करें और कटाई योजना सेव करें',
    glutSavedBtn: 'आवक रडार में सेव हो गया',
    glutSavedToast: 'कटाई योजना गाँव आवक रडार में सेव हो गई।',
    glutShareCodeBtn: 'गाँव व्हाट्सएप कोड शेयर करें',
    glutAltMarketPrefix: 'वैकल्पिक मंडी:',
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
      crates: 'बकाया क्रेट',
      crateRiskPrefix: 'जमानत:',
    },
    roleLabels: {
      farmer: 'किसान',
      customer: 'ग्राहक',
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
      agmarknet_live: 'आधिकारिक एगमार्कनेट लाइव',
      mandi_reference: 'ऑफ़लाइन संदर्भ भाव',
      offline_cache: 'ऑफ़लाइन कैश',
      gemini_ai: 'बीएस वाणी एआई',
      guardrail: 'सीमा गाइड',
    },
    roleChips: {
      farmer: [
        { id: 'f-irrigation', label: 'आज सिंचाई करें?', query: 'क्या आज सिंचाई करनी चाहिए? मिट्टी की नमी जांचें', icon: 'water-outline' },
        { id: 'f-vet', label: 'पशु अस्पताल 1962', query: 'नजदीकी पशु अस्पताल', icon: 'medkit-outline' },
        { id: 'f-dairy-pour', label: 'दूध दर्ज करें', query: 'Morning 12.5 litre milk, fat 3.6, SNF 8.5, CLR 29, rate 34', icon: 'water-outline' },
        { id: 'f-dairy-fat', label: 'दूध फैट डॉक्टर', query: 'Why is my milk fat low?', icon: 'medkit-outline' },
        { id: 'f-dairy-profit', label: 'डेयरी लाभ व सब्सिडी', query: 'Monthly milk bill and dairy profit', icon: 'cash-outline' },
        { id: 'f-dairy-cow', label: 'गाय हीट व दवा रोक', query: 'Check cow heat dates', icon: 'calendar-outline' },
        { id: 'f-weather', label: 'लाइव मौसम व छिड़काव', query: 'आज का मौसम और छिड़काव का समय कैसा है?', icon: 'partly-sunny-outline' },
        { id: 'f-glut', label: 'गाँव आवक रडार', query: 'Check tomato glut tomorrow', icon: 'pulse-outline' },
        { id: 'f-grade', label: 'ग्रेड-छंटाई लाभ', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
        { id: 'f-bank', label: 'बैंक / केसीसी रिपोर्ट', query: 'Make my bank income report', icon: 'document-attach-outline' },
        { id: 'f-safe', label: 'सुरक्षित कटाई जांच', query: 'Can I harvest Plot 2? Safe harvest status', icon: 'shield-checkmark-outline' },
      ],
      retail: [
        { id: 'r-galla', label: 'आज का गल्ला', query: 'आज का गल्ला कुल बिक्री कितनी है?', icon: 'cash-outline' },
        { id: 'r-bank', label: 'बैंक / केसीसी रिपोर्ट', query: 'KCC credit passport', icon: 'document-attach-outline' },
        { id: 'r-witness', label: 'वॉइस खाता साक्षी', query: 'Ramesh 2 crates onion 900 credit', icon: 'shield-checkmark-outline' },
        { id: 'r-crates', label: 'खाली क्रेट बकाया', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'r-shield', label: '3-विंडो रेट शील्ड', query: 'bought 40 kg tomato at 22, 30 kg banana at 38', icon: 'sunny-outline' },
      ],
      wholesaler: [
        { id: 'w-suppliers', label: 'सप्लायर व PO', query: 'Open wholesaler suppliers', icon: 'business-outline' },
        { id: 'w-merge', label: 'बकाया ऑर्डर जोड़ें', query: 'Merge pending orders into PO', icon: 'git-merge-outline' },
        { id: 'w-bridge', label: 'बॉर्डर ट्रेड ब्रिज', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'w-grade', label: 'ग्रेड-छंटाई लाभ', query: 'sort vs mixed 30 crates onion', icon: 'layers-outline' },
        { id: 'w-crates', label: 'खाली क्रेट हिसाब', query: 'Sent 20 crates tomato to Ravi, he returned 12 empty', icon: 'cube-outline' },
        { id: 'w-patti', label: 'टॉकिंग पट्टी ऑडिट', query: '20 crates @ 450, 8% comm, 300 transport', icon: 'calculator-outline' },
        { id: 'w-bank', label: 'बैंक / केसीसी रिपोर्ट', query: '6 month cashflow PDF', icon: 'document-attach-outline' },
      ],
      market: [
        { id: 'm-bridge', label: 'बॉर्डर ट्रेड ब्रिज', query: 'Open trade bridge', icon: 'swap-horizontal-outline' },
        { id: 'm-glut', label: 'गाँव आवक रडार', query: 'Picking 30 crates tomato tomorrow for Kolar', icon: 'pulse-outline' },
        { id: 'm-nearby', label: 'नजदीकी एपीएमसी सब्जी व फल', query: 'नजदीकी मंडी भाव दिखाएं', icon: 'location-outline' },
        { id: 'm-crates', label: 'खाली क्रेट बकाया', query: 'Pending crates list', icon: 'cube-outline' },
        { id: 'm-grade', label: 'ग्रेड-छंटाई लाभ', query: '40 crates tomato: 25 Grade A, 10 Grade B, 5 small, 3-hour trip', icon: 'layers-outline' },
      ],
      customer: [
        { id: 'c-fair', label: 'सही दाम जांच', query: 'क्या टमाटर 70 रुपये सही दाम है?', icon: 'pricetag-outline' },
        { id: 'c-dart', label: 'शुद्ध दूध जांच', query: 'शुद्ध दूध मिलावट जांच कैसे करें?', icon: 'shield-checkmark-outline' },
        { id: 'c-stall', label: 'ठेला बिल व छुट्टा', query: '2.5 kg onion at 35, 1.5 kg tomato at 40, gave 500', icon: 'calculator-outline' },
        { id: 'c-kitchen', label: 'किचन भंडारण', query: 'टमाटर किचन में कैसे रखें?', icon: 'leaf-outline' },
        { id: 'c-bulk', label: 'पड़ोसी ग्रुप बंटवारा', query: '25 kg tomato crate 500 rupees: Suma 5 kg, Ravi 8 kg, Priya 12 kg', icon: 'people-outline' },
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

const GLUT_RISK_LABELS: Record<VaaniLang, Record<'low' | 'moderate' | 'high', string>> = {
  'en-IN': { low: 'LOW RISK', moderate: 'MODERATE RISK', high: 'HIGH GLUT RISK' },
  'kn-IN': { low: 'ಕಡಿಮೆ ಅಪಾಯ', moderate: 'ಮಧ್ಯಮ ಅಪಾಯ', high: 'ಹೆಚ್ಚಿನ ಆವಕ ಅಪಾಯ' },
  'kn-en': { low: 'LOW RISK', moderate: 'MODERATE RISK', high: 'HIGH GLUT RISK' },
  'te-IN': { low: 'తక్కువ ప్రమాదం', moderate: 'మధ్యస్థ ప్రమాదం', high: 'అధిక గ్లట్ ప్రమాదం' },
  'ta-IN': { low: 'குறைந்த அபாயம்', moderate: 'மிதமான அபாயம்', high: 'அதிக வரத்து அபாயம்' },
  'ml-IN': { low: 'കുറഞ്ഞ അപകടം', moderate: 'മിതമായ അപകടം', high: 'ഉയർന്ന ഗ്ലട്ട് അപകടം' },
  'hi-IN': { low: 'कम जोखिम', moderate: 'मध्यम जोखिम', high: 'उच्च आवक जोखिम' },
};

function getGlutRiskVisual(riskLevel: 'low' | 'moderate' | 'high', lang: VaaniLang) {
  const palette =
    riskLevel === 'high'
      ? { bg: '#FFEBEE', border: '#EF9A9A', fg: '#B71C1C', icon: 'alert-circle' as const }
      : riskLevel === 'moderate'
        ? { bg: '#FFF8E1', border: '#FFCC80', fg: '#B45309', icon: 'warning-outline' as const }
        : { bg: '#E8F5E9', border: '#A5D6A7', fg: PRIMARY_GREEN, icon: 'checkmark-circle' as const };
  const label = (GLUT_RISK_LABELS[lang] || GLUT_RISK_LABELS['en-IN'])[riskLevel];
  return { ...palette, label };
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
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
  crops?: Crop[];
  isMobile?: boolean;
  lg?: boolean;
  horizontalPadding?: number;
  contentMaxWidth?: number;
  /** Monotonic trigger token incremented ONLY on bsdiary://vaani (Gemini / pinned shortcut) launches */
  voiceLaunchTriggerId?: number;
  autoStartSmartEar?: boolean;
  onConsumeAutoStart?: () => void;
  onFinanceSaved?: () => void;
  onOpenCustomerHub?: (subTab?: CustomerHubTab) => void;
  onOpenQuickBillWithPrefill?: (prefill: QuickBillOrderPrefill) => void;
  onShowAlert?: (title: string, message: string) => void;
}

export function VaaniAssistantScreen({
  appLanguage = 'en',
  db = null,
  ownerId = null,
  workspaceId = 'default',
  workspaceName = '',
  farmProfile = null,
  crops = [],
  isMobile = true,
  lg = false,
  horizontalPadding = 14,
  contentMaxWidth = 1120,
  voiceLaunchTriggerId = 0,
  autoStartSmartEar = false,
  onConsumeAutoStart,
  onFinanceSaved,
  onOpenCustomerHub,
  onOpenQuickBillWithPrefill,
  onShowAlert,
}: VaaniAssistantScreenProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 380;
  const isDesktopWeb = Platform.OS === 'web' && windowWidth >= 768;
  const langCtx = useActiveLanguage();
  const selectedLang = langCtx.vaaniLang;
  const [selectedRole, setSelectedRole] = useState<VaaniRole>('farmer');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoListenOnOpen, setAutoListenOnOpen] = useState(DEFAULT_AUTO_LISTEN_ON_OPEN);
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
    pendingCratesCount: 0,
    pendingCratesValue: 0,
  });
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage(langCtx.vaaniLang)]);
  const [scheduledReminderIds, setScheduledReminderIds] = useState<Record<string, boolean>>({});
  const [savedFinanceIds, setSavedFinanceIds] = useState<Record<string, boolean>>({});
  const [savingFinanceId, setSavingFinanceId] = useState<string | null>(null);
  const [savedKhataIds, setSavedKhataIds] = useState<Record<string, boolean>>({});
  const [savingKhataId, setSavingKhataId] = useState<string | null>(null);
  const [expandedKhataQrIds, setExpandedKhataQrIds] = useState<Record<string, boolean>>({});
  const [khataSplitCashByMsg, setKhataSplitCashByMsg] = useState<Record<string, string>>({});
  const [storedUpiSettings, setStoredUpiSettings] = useState<UpiSettings>(() => getCachedUpiSettings());
  const [savedFarmLogIds, setSavedFarmLogIds] = useState<Record<string, boolean>>({});
  const [savingFarmLogId, setSavingFarmLogId] = useState<string | null>(null);
  const [savedCrateIds, setSavedCrateIds] = useState<Record<string, boolean>>({});
  const [savingCrateId, setSavingCrateId] = useState<string | null>(null);
  const [savedGlutIds, setSavedGlutIds] = useState<Record<string, boolean>>({});
  const [savingGlutId, setSavingGlutId] = useState<string | null>(null);
  const [savedMilkPourIds, setSavedMilkPourIds] = useState<Record<string, boolean>>({});
  const [savingMilkPourId, setSavingMilkPourId] = useState<string | null>(null);
  const [savedCowAlertIds, setSavedCowAlertIds] = useState<Record<string, boolean>>({});
  const [savingCowAlertId, setSavingCowAlertId] = useState<string | null>(null);
  const [savedCowWeightIds, setSavedCowWeightIds] = useState<Record<string, boolean>>({});
  const [savingCowWeightId, setSavingCowWeightId] = useState<string | null>(null);
  const [exportingCreditId, setExportingCreditId] = useState<string | null>(null);
  const [showTradeBridge, setShowTradeBridge] = useState(false);
  const [showDairyShield, setShowDairyShield] = useState(false);
  const [dairyShieldInitialTab, setDairyShieldInitialTab] = useState<DairyShieldTab | undefined>(
    undefined
  );
  const [bridgeInitialBuyerLang, setBridgeInitialBuyerLang] = useState<VaaniLang | null>(null);
  const [showPassportModal, setShowPassportModal] = useState(false);
  const [passportInitialCrop, setPassportInitialCrop] = useState<string | undefined>(undefined);
  const [showWholesaleHub, setShowWholesaleHub] = useState(false);
  const [wholesaleInitialTab, setWholesaleInitialTab] = useState<WholesaleHubTab | undefined>(undefined);
  const [wholesaleInitialPoText, setWholesaleInitialPoText] = useState<string | undefined>(undefined);
  const [wholesaleInitialFarmerOffer, setWholesaleInitialFarmerOffer] = useState(false);
  const [showB2bRateBridge, setShowB2bRateBridge] = useState(false);
  const [showSmartAlarms, setShowSmartAlarms] = useState(false);
  const [showLangStrip, setShowLangStrip] = useState(true);
  const [showMoreControls, setShowMoreControls] = useState(false);
  const [audioDiagBanner, setAudioDiagBanner] = useState<{
    kind: 'ok' | 'blocked' | 'testing';
    text: string;
  } | null>(null);
  const [pulseSnapshot, setPulseSnapshot] = useState<DailyActivitySnapshot | null>(null);
  const [isPulseDrawerOpen, setIsPulseDrawerOpen] = useState(() => windowWidth >= 768);
  const [smartAlarms, setSmartAlarms] = useState<SmartAlarmRecord[]>([]);
  const [liveAlarmBanner, setLiveAlarmBanner] = useState<SmartAlarmRecord | null>(null);
  const [savedAlarmIds, setSavedAlarmIds] = useState<Record<string, boolean>>({});
  const [savingAlarmId, setSavingAlarmId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);
  const audioDiagTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSpokenPayloadRef = useRef<{ id: string; text: string; lang: VaaniLang } | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const msgCounterRef = useRef(1);
  const selectedLangRef = useRef(selectedLang);
  const autoSpeakRef = useRef(autoSpeak);
  const liveTalkRef = useRef(liveTalk);
  const awaitingConfirmationRef = useRef(awaitingConfirmation);
  const isThinkingRef = useRef(isThinking);
  const speechRateRef = useRef(VAANI_RATE_NORMAL);
  const userLocationRef = useRef(userLocation);
  const ledgerCtxRef = useRef({ db, ownerId, workspaceId, activeRole: selectedRole });
  const smartAlarmsRef = useRef(smartAlarms);
  const savedAlarmIdsRef = useRef(savedAlarmIds);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef(messages);
  const savedKhataIdsRef = useRef(savedKhataIds);
  const savedFinanceIdsRef = useRef(savedFinanceIds);
  const savedFarmLogIdsRef = useRef(savedFarmLogIds);
  const savedCrateIdsRef = useRef(savedCrateIds);
  const savedGlutIdsRef = useRef(savedGlutIds);
  const savedMilkPourIdsRef = useRef(savedMilkPourIds);
  const savedCowAlertIdsRef = useRef(savedCowAlertIds);
  const savedCowWeightIdsRef = useRef(savedCowWeightIds);
  const scheduledReminderIdsRef = useRef(scheduledReminderIds);
  const hasManualLangRef = useRef(langCtx.manualLanguageOverride);
  const applyAutoLangRef = useRef(langCtx.applyAutoDetectedLanguage);
  const setVaaniLangRef = useRef(langCtx.setVaaniLang);
  const locationReadyRef = useRef(false);
  const onLocationReadyRef = useRef<(() => void) | null>(null);

  const speechRate = slowSpeech ? VAANI_RATE_SLOW : VAANI_RATE_NORMAL;

  useEffect(() => {
    hasManualLangRef.current = langCtx.manualLanguageOverride;
    applyAutoLangRef.current = langCtx.applyAutoDetectedLanguage;
    setVaaniLangRef.current = langCtx.setVaaniLang;
  }, [langCtx.applyAutoDetectedLanguage, langCtx.manualLanguageOverride, langCtx.setVaaniLang]);

  useEffect(() => {
    let alive = true;
    void getUpiSettings().then((s) => {
      if (alive) setStoredUpiSettings(s);
    });
    const unsub = subscribeUpiSettings((s) => {
      if (alive) setStoredUpiSettings(s);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  const effectiveUpiSettings = useMemo(
    () => resolveEffectiveUpiSettings(storedUpiSettings, farmProfile, workspaceName),
    [farmProfile, storedUpiSettings, workspaceName]
  );
  const upiUi = getUpiUiStrings(selectedLang);
  const dairyUi = getDairyUiStrings(selectedLang);
  const tradeRelayUi = getTradeRelayUiStrings(selectedLang);
  const wholesaleBridgeUi = getWholesaleBridgeStrings(selectedLang);
  const dairyCareUi = getDairyCareStrings(selectedLang);
  const customerHubUi = getCustomerHubUiStrings(selectedLang);
  const vetUi = getVetFinderUiStrings(selectedLang);
  const irrUi = getIrrigationUiStrings(selectedLang);
  const pulseUi = getDailyPulseUiStrings(selectedLang);
  const pulseDrawerUi = PULSE_DRAWER_LABELS[selectedLang] || PULSE_DRAWER_LABELS['en-IN'];
  const vaaniUnits = getLocalizedUnits(selectedLang);
  const activeAlarmsCount = useMemo(
    () => smartAlarms.filter((a) => a.enabled).length,
    [smartAlarms]
  );

  const triggerPulseDrawerAnimation = useCallback(() => {
    if (Platform.OS !== 'web' && typeof LayoutAnimation?.configureNext === 'function') {
      try {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      } catch {
        // Safely ignore if LayoutAnimation is unsupported in the current runtime
      }
    }
  }, []);

  const setPulseDrawerOpen = useCallback(
    (next: boolean) => {
      triggerPulseDrawerAnimation();
      setIsPulseDrawerOpen(next);
    },
    [triggerPulseDrawerAnimation]
  );

  const togglePulseDrawer = useCallback(() => {
    triggerPulseDrawerAnimation();
    setIsPulseDrawerOpen((prev) => !prev);
  }, [triggerPulseDrawerAnimation]);

  const pulseDrawerHeaderPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: isVerticalPulseDrawerSwipe,
        onMoveShouldSetPanResponderCapture: isVerticalPulseDrawerSwipe,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 18 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx)) {
            setPulseDrawerOpen(true);
          } else if (
            gestureState.dy < -18 &&
            Math.abs(gestureState.dy) > Math.abs(gestureState.dx)
          ) {
            setPulseDrawerOpen(false);
          }
        },
      }),
    [setPulseDrawerOpen]
  );

  const pulseDrawerBodyPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: isVerticalPulseDrawerSwipe,
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 18 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx)) {
            setPulseDrawerOpen(true);
          } else if (
            gestureState.dy < -18 &&
            Math.abs(gestureState.dy) > Math.abs(gestureState.dx)
          ) {
            setPulseDrawerOpen(false);
          }
        },
      }),
    [setPulseDrawerOpen]
  );

  const refreshSavedStrip = useCallback(async () => {
    const [snap, pulse, alarms] = await Promise.all([
      getVaaniSavedSnapshot({ db, ownerId, workspaceId }),
      collectDailyActivitySnapshot(db, ownerId, workspaceId, selectedRole, selectedLang),
      db ? listSmartAlarms(db, workspaceId).catch(() => []) : Promise.resolve([]),
    ]);
    setSavedSnapshot(snap);
    setPulseSnapshot(pulse);
    setSmartAlarms(alarms);
  }, [db, ownerId, selectedLang, selectedRole, workspaceId]);

  useEffect(() => {
    let alive = true;
    const loadNow = () => {
      void Promise.all([
        getVaaniSavedSnapshot({ db, ownerId, workspaceId }),
        collectDailyActivitySnapshot(db, ownerId, workspaceId, selectedRole, selectedLang),
        db ? listSmartAlarms(db, workspaceId).catch(() => []) : Promise.resolve([]),
      ]).then(([snap, pulse, alarms]) => {
        if (alive) {
          setSavedSnapshot(snap);
          setPulseSnapshot(pulse);
          setSmartAlarms(alarms);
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
  }, [db, ownerId, selectedLang, selectedRole, workspaceId]);

  useEffect(() => {
    smartAlarmsRef.current = smartAlarms;
  }, [smartAlarms]);

  useEffect(() => {
    savedAlarmIdsRef.current = savedAlarmIds;
  }, [savedAlarmIds]);

  useEffect(() => {
    return startWebSmartAlarmWatcher({
      getAlarms: () => smartAlarmsRef.current,
      onTrigger: (alarm) => {
        setLiveAlarmBanner(alarm);
        if (alarm.ringtoneId !== 'voice_only') {
          playAlarmRingtonePreview(alarm.ringtoneId);
        }
      },
    });
  }, []);

  // Subscribe to global Web/Native audio playback status so blocked autoplay surfaces an actionable 1-tap banner
  useEffect(() => {
    const unsub = subscribeAudioPlaybackStatus((status) => {
      if (status.engine === 'blocked') {
        const lbl = HEADER_AUDIO_LABELS[selectedLangRef.current] || HEADER_AUDIO_LABELS['en-IN'];
        setAudioDiagBanner({ kind: 'blocked', text: lbl.tapToEnableSound });
      }
    });
    return () => {
      unsub();
      if (audioDiagTimerRef.current) {
        clearTimeout(audioDiagTimerRef.current);
        audioDiagTimerRef.current = null;
      }
    };
  }, []);

  const handleRunAudioSelfTest = useCallback(() => {
    unlockWebAudio();
    const lang = selectedLangRef.current;
    const lbl = HEADER_AUDIO_LABELS[lang] || HEADER_AUDIO_LABELS['en-IN'];
    if (audioDiagTimerRef.current) {
      clearTimeout(audioDiagTimerRef.current);
      audioDiagTimerRef.current = null;
    }
    setAudioDiagBanner({ kind: 'testing', text: lbl.testingAudio });
    void runAudioSelfTest(lang, speechRateRef.current, 'vaani_assistant').then((res) => {
      setAudioDiagBanner({
        kind: res.ok ? 'ok' : 'blocked',
        text: res.diagnosticMessage,
      });
      if (res.ok) {
        audioDiagTimerRef.current = setTimeout(() => {
          setAudioDiagBanner(null);
          audioDiagTimerRef.current = null;
        }, 7000);
      }
    });
  }, []);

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
        selectedLangRef.current = liveLoc.autoLang;
        applyAutoLangRef.current(mapVaaniLangToAppLang(liveLoc.autoLang), liveLoc.state);
      }
      locationReadyRef.current = true;
      const pendingCb = onLocationReadyRef.current;
      onLocationReadyRef.current = null;
      pendingCb?.();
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
    savedCrateIdsRef.current = savedCrateIds;
  }, [savedCrateIds]);

  useEffect(() => {
    savedGlutIdsRef.current = savedGlutIds;
  }, [savedGlutIds]);

  useEffect(() => {
    savedMilkPourIdsRef.current = savedMilkPourIds;
  }, [savedMilkPourIds]);

  useEffect(() => {
    savedCowAlertIdsRef.current = savedCowAlertIds;
  }, [savedCowAlertIds]);

  useEffect(() => {
    savedCowWeightIdsRef.current = savedCowWeightIds;
  }, [savedCowWeightIds]);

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
    ledgerCtxRef.current = { db, ownerId, workspaceId, activeRole: selectedRole };
  }, [db, ownerId, selectedRole, workspaceId]);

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
  const anyNestedModalOpen =
    showTradeBridge ||
    showDairyShield ||
    showPassportModal ||
    showWholesaleHub ||
    showSmartAlarms;
  const liveTalkActive = (liveTalk || awaitingConfirmation) && !anyNestedModalOpen;

  const voice = useVaaniVoice({
    ownerId: 'vaani_assistant',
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

  // Auto-release Vaani's mic & speaker cleanly whenever a nested modal (Trade Bridge, Dairy Shield, Passport) opens
  useEffect(() => {
    if (anyNestedModalOpen) {
      liveTalkRef.current = false;
      stopAllVoiceActivity('vaani_assistant');
    }
  }, [anyNestedModalOpen]);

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
  const handleConfirmCrateRef = useRef<
    (messageId: string, entry: SuggestedCrateEntry) => Promise<void>
  >(async () => {});
  const handleConfirmGlutRef = useRef<
    (messageId: string, card: SuggestedGlutCard) => Promise<void>
  >(async () => {});
  const handleConfirmMilkPourRef = useRef<
    (messageId: string, pour: SuggestedMilkPour) => Promise<void>
  >(async () => {});
  const handleConfirmCowAlertRef = useRef<
    (messageId: string, alert: SuggestedCowAlert) => Promise<void>
  >(async () => {});
  const handleConfirmCowWeightRef = useRef<
    (messageId: string, weight: SuggestedCowWeight) => Promise<void>
  >(async () => {});
  const handleScheduleReminderRef = useRef<
    (messageId: string, reminder: SuggestedReminder) => Promise<void>
  >(async () => {});
  const handleConfirmSmartAlarmRef = useRef<
    (messageId: string, alarm: SuggestedSmartAlarm) => Promise<void>
  >(async () => {});
  const handleShareTextRef = useRef<(title: string, text: string) => Promise<void>>(async () => {});

  // Hands-Free "Hey Google, open BS Vaani" / Pinned Shortcut Launch Greeting & Auto-Listening
  // Fires ONLY for a fresh voiceLaunchTriggerId (or explicit autoStartSmartEar).
  // Preserves exact 1200ms GPS settle, AppState guard, warm localized greeting, and 350ms mic auto-open.
  useEffect(() => {
    const effectiveTriggerId =
      voiceLaunchTriggerId > 0
        ? voiceLaunchTriggerId
        : autoStartSmartEar
          ? lastHandledVoiceLaunchTriggerRef.current + 1
          : 0;
    if (effectiveTriggerId <= lastHandledVoiceLaunchTriggerRef.current) {
      if (autoStartSmartEar) onConsumeAutoStart?.();
      return;
    }

    let cancelled = false;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    let micResumeTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerGreeting = () => {
      if (cancelled || effectiveTriggerId <= lastHandledVoiceLaunchTriggerRef.current) return;
      if (AppState.currentState !== 'active') return;
      lastHandledVoiceLaunchTriggerRef.current = effectiveTriggerId;
      onLocationReadyRef.current = null;
      if (deadlineTimer) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }

      liveTalkRef.current = true;
      setLiveTalk(true);
      setAutoSpeak(true);

      const lang = selectedLangRef.current;
      const greeting = LAUNCH_GREETING_BY_LANG[lang] || LAUNCH_GREETING_BY_LANG['en-IN'];
      voice.speakMessage(
        `vaani-launch-${Date.now()}`,
        greeting,
        lang,
        speechRateRef.current,
        () => {
          if (cancelled || !liveTalkRef.current || AppState.currentState !== 'active') return;
          micResumeTimer = setTimeout(() => {
            micResumeTimer = null;
            if (!cancelled && liveTalkRef.current && AppState.currentState === 'active') {
              void voice.startListening(selectedLangRef.current, true);
            }
          }, POST_TTS_ECHO_GUARD_MS);
        },
        false
      );
      onConsumeAutoStart?.();
    };

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        if (deadlineTimer) {
          clearTimeout(deadlineTimer);
          deadlineTimer = null;
        }
        if (micResumeTimer) {
          clearTimeout(micResumeTimer);
          micResumeTimer = null;
        }
        onLocationReadyRef.current = null;
      }
    });

    if (locationReadyRef.current) {
      deadlineTimer = setTimeout(triggerGreeting, 120);
    } else {
      onLocationReadyRef.current = triggerGreeting;
      deadlineTimer = setTimeout(triggerGreeting, 1200);
    }

    return () => {
      cancelled = true;
      onLocationReadyRef.current = null;
      if (deadlineTimer) clearTimeout(deadlineTimer);
      if (micResumeTimer) clearTimeout(micResumeTimer);
      appStateSub.remove();
    };
  }, [autoStartSmartEar, onConsumeAutoStart, voice, voiceLaunchTriggerId]);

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

      // --- Quick UI Toggle Voice Command for Live Pulse Drawer (strictly scoped, non-interfering) ---
      const pulseDrawerVoiceToggle = detectPulseDrawerVoiceToggle(clean);
      if (pulseDrawerVoiceToggle) {
        const shouldOpen = pulseDrawerVoiceToggle === 'open';
        setPulseDrawerOpen(shouldOpen);
        const drawerLabels = PULSE_DRAWER_LABELS[lang] || PULSE_DRAWER_LABELS['en-IN'];
        showBanner('info', shouldOpen ? drawerLabels.openedToast : drawerLabels.closedToast);
        return;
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
          const hasPendingCrate =
            Boolean(latestAssistant.suggestedCrateEntry) &&
            !savedCrateIdsRef.current[latestAssistant.id];
          const hasPendingGlut =
            Boolean(
              latestAssistant.suggestedGlutCard &&
                (latestAssistant.suggestedGlutCard.mode === 'log_intent' ||
                  latestAssistant.suggestedGlutCard.mode === 'import_code')
            ) && !savedGlutIdsRef.current[latestAssistant.id];
          const hasPendingMilkPour =
            Boolean(latestAssistant.suggestedMilkPour) &&
            !savedMilkPourIdsRef.current[latestAssistant.id];
          const hasPendingCowAlert =
            Boolean(latestAssistant.suggestedCowAlert) &&
            !savedCowAlertIdsRef.current[latestAssistant.id];
          const hasPendingCowWeight =
            Boolean(latestAssistant.suggestedCowWeight) &&
            !savedCowWeightIdsRef.current[latestAssistant.id];
          const hasPendingReminder =
            Boolean(latestAssistant.suggestedReminder) &&
            !scheduledReminderIdsRef.current[latestAssistant.id];
          const hasPendingSmartAlarm =
            Boolean(latestAssistant.suggestedSmartAlarm) &&
            !savedAlarmIdsRef.current[latestAssistant.id];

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
            (hasPendingKhata ||
              hasPendingFinance ||
              hasPendingFarmLog ||
              hasPendingCrate ||
              hasPendingGlut ||
              hasPendingMilkPour ||
              hasPendingCowAlert ||
              hasPendingReminder ||
              hasPendingSmartAlarm)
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

            if (hasPendingMilkPour && latestAssistant.suggestedMilkPour) {
              clearPendingSlot();
              await handleConfirmMilkPourRef.current(
                latestAssistant.id,
                latestAssistant.suggestedMilkPour
              );
              return;
            }
            if (hasPendingCowAlert && latestAssistant.suggestedCowAlert) {
              clearPendingSlot();
              await handleConfirmCowAlertRef.current(
                latestAssistant.id,
                latestAssistant.suggestedCowAlert
              );
              return;
            }
            if (hasPendingCowWeight && latestAssistant.suggestedCowWeight) {
              clearPendingSlot();
              await handleConfirmCowWeightRef.current(
                latestAssistant.id,
                latestAssistant.suggestedCowWeight
              );
              return;
            }
            if (hasPendingGlut && latestAssistant.suggestedGlutCard) {
              clearPendingSlot();
              await handleConfirmGlutRef.current(
                latestAssistant.id,
                latestAssistant.suggestedGlutCard
              );
              return;
            }
            if (hasPendingCrate && latestAssistant.suggestedCrateEntry) {
              clearPendingSlot();
              await handleConfirmCrateRef.current(
                latestAssistant.id,
                latestAssistant.suggestedCrateEntry
              );
              return;
            }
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
            if (hasPendingSmartAlarm && latestAssistant.suggestedSmartAlarm) {
              clearPendingSlot();
              await handleConfirmSmartAlarmRef.current(
                latestAssistant.id,
                latestAssistant.suggestedSmartAlarm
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

          if (
            voiceCmd === 'cancel' &&
            (hasPendingKhata ||
              hasPendingFinance ||
              hasPendingFarmLog ||
              hasPendingCrate ||
              hasPendingGlut ||
              hasPendingMilkPour ||
              hasPendingCowAlert ||
              hasPendingCowWeight ||
              hasPendingSmartAlarm)
          ) {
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
          suggestedCrateEntry: reply.suggestedCrateEntry,
          suggestedSafeHarvest: reply.suggestedSafeHarvest,
          suggestedGradeSplit: reply.suggestedGradeSplit,
          suggestedCreditPassport: reply.suggestedCreditPassport,
          suggestedGlutCard: reply.suggestedGlutCard,
          suggestedMilkPour: reply.suggestedMilkPour,
          suggestedCowAlert: reply.suggestedCowAlert,
          suggestedCowWeight: reply.suggestedCowWeight,
          suggestedVetCard: reply.suggestedVetCard,
          suggestedIrrigationCard: reply.suggestedIrrigationCard,
          suggestedCustomerHub: reply.suggestedCustomerHub,
          suggestedTradeRelay: reply.suggestedTradeRelay,
          suggestedSmartAlarm: reply.suggestedSmartAlarm,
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

        if (reply.openNegotiationBridge) {
          setBridgeInitialBuyerLang(reply.openNegotiationBridge.buyerLang ?? null);
          setShowTradeBridge(true);
        }
        if (reply.openDairyShield) {
          setDairyShieldInitialTab(reply.openDairyShieldTab);
          setShowDairyShield(true);
        }
        if (reply.openSmartAlarms) {
          liveTalkRef.current = false;
          setLiveTalk(false);
          stopAllVoiceActivity('vaani_assistant');
          setShowSmartAlarms(true);
        }

        const shouldAutoResumeListening = liveTalkRef.current || needsFollowUp;
        const replySpeechText = reply.spokenText || reply.text;
        lastSpokenPayloadRef.current = {
          id: assistantId,
          text: replySpeechText,
          lang: finalReplyLang,
        };
        if (autoSpeakRef.current) {
          voice.speakMessage(
            assistantId,
            replySpeechText,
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
    [handlePauseInteractive, langCtx, scrollToBottom, setPulseDrawerOpen, showBanner, voice]
  );

  useEffect(() => {
    handleSubmitQueryRef.current = handleSubmitQuery;
  }, [handleSubmitQuery]);

  const handleSelectLang = useCallback(
    (nextLang: VaaniLang) => {
      unlockWebAudio();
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
            suggestedCrateEntry: updated.suggestedCrateEntry ?? m.suggestedCrateEntry,
            suggestedSafeHarvest: updated.suggestedSafeHarvest ?? m.suggestedSafeHarvest,
            suggestedGradeSplit: updated.suggestedGradeSplit ?? m.suggestedGradeSplit,
            suggestedCreditPassport: updated.suggestedCreditPassport ?? m.suggestedCreditPassport,
            suggestedGlutCard: updated.suggestedGlutCard ?? m.suggestedGlutCard,
            suggestedMilkPour: updated.suggestedMilkPour ?? m.suggestedMilkPour,
            suggestedCowAlert: updated.suggestedCowAlert ?? m.suggestedCowAlert,
            suggestedCowWeight: updated.suggestedCowWeight ?? m.suggestedCowWeight,
            suggestedVetCard: updated.suggestedVetCard ?? m.suggestedVetCard,
            suggestedIrrigationCard: updated.suggestedIrrigationCard ?? m.suggestedIrrigationCard,
            suggestedCustomerHub: updated.suggestedCustomerHub ?? m.suggestedCustomerHub,
            suggestedTradeRelay: updated.suggestedTradeRelay ?? m.suggestedTradeRelay,
            suggestedSmartAlarm: updated.suggestedSmartAlarm ?? m.suggestedSmartAlarm,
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
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          if (url.startsWith('tel:')) {
            window.location.href = url;
          } else {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
          return;
        }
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
      unlockWebAudio();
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
      unlockWebAudio();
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
      unlockWebAudio();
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

  const handleConfirmCrateEntry = useCallback(
    async (messageId: string, entry: SuggestedCrateEntry) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedCrateIds[messageId] || savingCrateId === messageId) return;

      setSavingCrateId(messageId);
      try {
        await saveConfirmedCrateEntry(db, entry, ownerId, workspaceId);
        setSavedCrateIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${ui.crateSavedToast} (${entry.partyName})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `crate-saved-${messageId}`,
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
        setSavingCrateId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedCrateIds,
      savingCrateId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleConfirmGlutIntent = useCallback(
    async (messageId: string, card: SuggestedGlutCard) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedGlutIds[messageId] || savingGlutId === messageId) return;

      setSavingGlutId(messageId);
      try {
        await saveConfirmedGlutIntent(db, card, ownerId, workspaceId);
        setSavedGlutIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${ui.glutSavedToast} (${card.cropName} · ${card.targetMarketName})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `glut-saved-${messageId}`,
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
        setSavingGlutId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedGlutIds,
      savingGlutId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleExportCreditPassportPdf = useCallback(
    async (messageId: string, card: SuggestedCreditPassportCard) => {
      unlockWebAudio();
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      if (exportingCreditId === messageId) return;
      setExportingCreditId(messageId);
      try {
        await exportBankKccCreditPassportPdf(card, lang);
        showBanner('success', ui.creditExportedToast);
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setExportingCreditId(null);
      }
    },
    [exportingCreditId, showBanner]
  );

  const handleConfirmMilkPour = useCallback(
    async (messageId: string, pour: SuggestedMilkPour) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      const dUi = getDairyUiStrings(lang);
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedMilkPourIds[messageId] || savingMilkPourId === messageId) return;

      setSavingMilkPourId(messageId);
      try {
        await saveConfirmedMilkPour(db, pour, ownerId, workspaceId);
        setSavedMilkPourIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${dUi.vaaniPourSavedToast} (${pour.litres} L · ${formatINR(pour.totalAmount)})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `milk-pour-saved-${messageId}`,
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
        setSavingMilkPourId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedMilkPourIds,
      savingMilkPourId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleConfirmCowAlert = useCallback(
    async (messageId: string, alert: SuggestedCowAlert) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      const dUi = getDairyUiStrings(lang);
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedCowAlertIds[messageId] || savingCowAlertId === messageId) return;

      setSavingCowAlertId(messageId);
      try {
        await saveConfirmedCowAlert(db, alert, ownerId, workspaceId);
        setSavedCowAlertIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${dUi.vaaniCowSavedToast} (${alert.cowName})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `cow-alert-saved-${messageId}`,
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
        setSavingCowAlertId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedCowAlertIds,
      savingCowAlertId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleConfirmCowWeight = useCallback(
    async (messageId: string, weight: SuggestedCowWeight) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      const cUi = getDairyCareStrings(lang);
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedCowWeightIds[messageId] || savingCowWeightId === messageId) return;

      setSavingCowWeightId(messageId);
      try {
        await saveConfirmedCowWeight(db, weight, ownerId, workspaceId);
        setSavedCowWeightIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        onFinanceSaved?.();
        void refreshSavedStrip();
        const confirmLine = `${cUi.vaaniWeightSavedToast} (${weight.cowName} · ${weight.estimatedKg} kg)`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `cow-weight-saved-${messageId}`,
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
        setSavingCowWeightId(null);
      }
    },
    [
      db,
      onFinanceSaved,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedCowWeightIds,
      savingCowWeightId,
      showBanner,
      voice,
      workspaceId,
    ]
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
    handleConfirmCrateRef.current = handleConfirmCrateEntry;
  }, [handleConfirmCrateEntry]);

  useEffect(() => {
    handleConfirmGlutRef.current = handleConfirmGlutIntent;
  }, [handleConfirmGlutIntent]);

  useEffect(() => {
    handleConfirmMilkPourRef.current = handleConfirmMilkPour;
  }, [handleConfirmMilkPour]);

  useEffect(() => {
    handleConfirmCowAlertRef.current = handleConfirmCowAlert;
  }, [handleConfirmCowAlert]);

  useEffect(() => {
    handleConfirmCowWeightRef.current = handleConfirmCowWeight;
  }, [handleConfirmCowWeight]);

  const handleConfirmSmartAlarm = useCallback(
    async (messageId: string, alarm: SuggestedSmartAlarm) => {
      const lang = selectedLangRef.current;
      const ui = UI_STRINGS[lang];
      const pUi = getDailyPulseUiStrings(lang);
      if (!db) {
        showBanner('error', ui.financeDbUnavailable);
        onShowAlert?.(ui.assistantTitle, ui.financeDbUnavailable);
        return;
      }
      if (savedAlarmIds[messageId] || savingAlarmId === messageId) return;

      setSavingAlarmId(messageId);
      try {
        await saveAndScheduleSmartAlarm(
          db,
          {
            roleScope: alarm.roleScope,
            category: alarm.category,
            title: alarm.title,
            voiceMessage: alarm.voiceMessage,
            triggerTimeHhmm: alarm.triggerTimeHhmm,
            triggerDate: alarm.triggerDate ?? null,
            repeatDaily: alarm.repeatDaily,
            enabled: true,
          },
          ownerId,
          workspaceId
        );
        setSavedAlarmIds((prev) => ({ ...prev, [messageId]: true }));
        awaitingConfirmationRef.current = false;
        setAwaitingConfirmation(false);
        void refreshSavedStrip();
        const confirmLine = `${pUi.alarmSavedToast} · ${alarm.title} (${alarm.triggerTimeHhmm})`;
        showBanner('success', confirmLine);
        if (autoSpeakRef.current) {
          voice.speakMessage(
            `smart-alarm-saved-${messageId}`,
            formatTextForSpeech(confirmLine, lang),
            lang,
            speechRateRef.current,
            undefined,
            liveTalkRef.current
          );
        }
      } catch {
        showBanner('error', ui.financeDbUnavailable);
      } finally {
        setSavingAlarmId(null);
      }
    },
    [
      db,
      onShowAlert,
      ownerId,
      refreshSavedStrip,
      savedAlarmIds,
      savingAlarmId,
      showBanner,
      voice,
      workspaceId,
    ]
  );

  const handleEnableSoundAndReplay = useCallback(() => {
    unlockWebAudio();
    const last = lastSpokenPayloadRef.current;
    if (last && last.text.trim()) {
      setAudioDiagBanner(null);
      voice.speakMessage(
        last.id,
        formatTextForSpeech(last.text, last.lang),
        last.lang,
        speechRateRef.current,
        undefined,
        false
      );
      return;
    }
    handleRunAudioSelfTest();
  }, [handleRunAudioSelfTest, voice]);

  const handleSpeakTodayBrief = useCallback(() => {
    unlockWebAudio();
    if (!pulseSnapshot) return;
    if (voice.isSpeaking && voice.speakingMessageId === 'daily-pulse-brief') {
      voice.stopAudio();
      return;
    }
    const lang = selectedLangRef.current;
    const spoken = formatTextForSpeech(pulseSnapshot.fullSpokenBriefing, lang);
    voice.speakMessage(
      'daily-pulse-brief',
      spoken,
      lang,
      speechRateRef.current,
      undefined,
      false
    );
  }, [pulseSnapshot, voice]);

  const handleTapPulseTile = useCallback(
    (tile: DailyActivityTile) => {
      unlockWebAudio();
      const lang = selectedLangRef.current;
      const assistantId = `a-pulse-${tile.id}-${Date.now()}-${msgCounterRef.current++}`;
      const spoken = formatTextForSpeech(tile.spokenDetail, lang);
      const msg: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: `${tile.label}: ${tile.primaryValue} (${tile.secondaryMeta})\n${tile.spokenDetail}`,
        spokenText: spoken,
        replyLang: lang,
        timestamp: formatNowTime(),
        trustBadge: 'local_ledger',
      };
      setMessages((prev) => [...prev, msg]);
      scrollToBottom();
      voice.speakMessage(
        assistantId,
        spoken,
        lang,
        speechRateRef.current,
        undefined,
        false
      );
    },
    [scrollToBottom, voice]
  );

  useEffect(() => {
    handleScheduleReminderRef.current = handleScheduleReminder;
  }, [handleScheduleReminder]);

  useEffect(() => {
    handleConfirmSmartAlarmRef.current = handleConfirmSmartAlarm;
  }, [handleConfirmSmartAlarm]);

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
  const headerAudioUi = HEADER_AUDIO_LABELS[selectedLang] || HEADER_AUDIO_LABELS['en-IN'];
  const collapsedPulseSummary = `${pulseUi.tileGalla} ${formatINR(savedSnapshot.gallaNetSales)} · ${pulseUi.tileKhata} ${savedSnapshot.khataPendingCustomers} · ${pulseDrawerUi.diaryShort} ${savedSnapshot.diaryCount}`;

  return (
    <KeyboardAvoidingView
      style={styles.screenRoot}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 76 : Platform.OS === 'android' ? 56 : 0}
    >
      <View style={[styles.innerFrame, { maxWidth: contentMaxWidth }]}>
        {/* Top Vaani Header — 3 clean, portable rows (Identity & Voice | 7 Languages | Roles & Tools) */}
        <View style={styles.topPanel}>
          {/* ROW 1: Compact Identity + Clickable Language Pill + Primary Voice Controls */}
          <View style={[styles.titleRow, styles.row1Wrap, { paddingHorizontal: sidePad }]}>
            <View style={styles.row1Identity}>
              <BrandLogo size={isNarrow ? 34 : 38} accessibilityLabel={ui.assistantTitle} />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                <View style={styles.titleLine}>
                  <Text style={[styles.titleText, lg && styles.titleTextLg]} numberOfLines={1}>
                    {ui.assistantTitle}
                  </Text>
                  <View style={styles.liveDot} />
                </View>
                <View style={styles.row1MetaBadges}>
                  <TouchableOpacity
                    style={styles.locationBadgeBtn}
                    onPress={() => void handleRefreshLocation()}
                    accessibilityRole="button"
                    accessibilityLabel={localizedLocationLabel}
                  >
                    {refreshingGps ? (
                      <ActivityIndicator
                        size="small"
                        color={PRIMARY_GREEN}
                        style={{ transform: [{ scale: 0.7 }] }}
                      />
                    ) : (
                      <Ionicons name="location-sharp" size={11} color={PRIMARY_GREEN} />
                    )}
                    <Text style={styles.locationBadgeText} numberOfLines={1}>
                      {localizedLocationLabel}
                    </Text>
                    <Ionicons name="refresh-outline" size={11} color={MUTED} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickLangToggleBtn,
                      showLangStrip && styles.quickLangToggleBtnActive,
                    ]}
                    onPress={() => setShowLangStrip((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={headerAudioUi.toggleLanguages}
                  >
                    <Ionicons name="language-outline" size={12} color={PRIMARY_GREEN} />
                    <Text style={styles.quickLangToggleText} numberOfLines={1}>
                      {activeLangBadge}
                    </Text>
                    <Ionicons
                      name={showLangStrip ? 'chevron-up' : 'chevron-down'}
                      size={11}
                      color={PRIMARY_GREEN}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={styles.row1RightControls}>
              <TouchableOpacity
                style={[styles.controlPill, autoSpeak && styles.controlPillActive]}
                onPress={() => {
                  unlockWebAudio();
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
                  size={13}
                  color={autoSpeak ? '#FFFFFF' : MUTED}
                />
                <Text
                  style={[styles.controlPillText, autoSpeak && styles.controlPillTextActive]}
                  numberOfLines={1}
                >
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
                  size={13}
                  color={liveTalk ? '#FFFFFF' : PRIMARY_GREEN}
                />
                <Text
                  style={[
                    styles.controlPillText,
                    liveTalk ? styles.controlPillTextActive : { color: PRIMARY_GREEN },
                  ]}
                  numberOfLines={1}
                >
                  {liveTalk ? ui.liveTalkOn : ui.liveTalkOff}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.controlPill}
                onPress={handleRunAudioSelfTest}
                accessibilityRole="button"
                accessibilityLabel={ui.testAudioBtn}
              >
                <Ionicons name="volume-high-outline" size={13} color={PRIMARY_GREEN} />
                <Text style={[styles.controlPillText, { color: PRIMARY_GREEN }]} numberOfLines={1}>
                  {ui.testAudioBtn}
                </Text>
              </TouchableOpacity>

              {voice.isSpeaking && (
                <TouchableOpacity
                  style={styles.stopAudioBtn}
                  onPress={() => {
                    voice.stopAudio();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={ui.stopAudio}
                >
                  <Ionicons name="stop-circle" size={14} color="#FFFFFF" />
                  <Text style={styles.stopAudioText}>{ui.stopAudio}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.moreControlsBtn,
                  showMoreControls && styles.moreControlsBtnActive,
                ]}
                onPress={() => setShowMoreControls((prev) => !prev)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showMoreControls }}
                accessibilityLabel={headerAudioUi.moreControls}
              >
                <Ionicons
                  name="options-outline"
                  size={15}
                  color={showMoreControls ? '#FFFFFF' : PRIMARY_GREEN}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Expandable Secondary Controls Tray (Hands-Free Launch, Speed, Font A+) */}
          {showMoreControls && (
            <PortableHorizontalBar
              wrapOnDesktop
              contentContainerStyle={[styles.secondaryTrayInner, { paddingHorizontal: sidePad }]}
            >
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
                accessibilityLabel={ui.largeTextLabel}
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
            </PortableHorizontalBar>
          )}

          {/* ROW 2: Dedicated 7-Language Strip — Wraps cleanly on Desktop/Tablet, scrolls with cues on Mobile */}
          {showLangStrip && (
            <PortableHorizontalBar
              wrapOnDesktop
              contentContainerStyle={[styles.langRowInner, { paddingHorizontal: sidePad }]}
              accessibilityLabel={headerAudioUi.toggleLanguages}
            >
              {LANGUAGE_PILLS.map((pill) => {
                const active = selectedLang === pill.lang;
                return (
                  <TouchableOpacity
                    key={pill.lang}
                    style={[styles.langPill, active && styles.langPillActive]}
                    onPress={() => handleSelectLang(pill.lang)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={pill.label}
                  >
                    <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
                      {pill.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </PortableHorizontalBar>
          )}

          {/* ROW 3: Role Switcher + Action Shortcuts (Trade Bridge, Dairy Shield, Suppliers & Orders, Smart Alarms) */}
          <PortableHorizontalBar
            wrapOnDesktop={isDesktopWeb && windowWidth >= 1024}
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
                    size={13}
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

            <View style={styles.controlDivider} />

            <TouchableOpacity
              style={[styles.controlPill, styles.tradeBridgePill]}
              onPress={() => {
                unlockWebAudio();
                liveTalkRef.current = false;
                setLiveTalk(false);
                stopAllVoiceActivity('vaani_assistant');
                setBridgeInitialBuyerLang(null);
                setShowTradeBridge(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.tradeBridgeBtn}
            >
              <Ionicons name="swap-horizontal" size={13} color="#FFFFFF" />
              <Text style={[styles.controlPillText, styles.controlPillTextActive]} numberOfLines={1}>
                {ui.tradeBridgeBtn}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, styles.dairyShieldPill]}
              onPress={() => {
                unlockWebAudio();
                liveTalkRef.current = false;
                setLiveTalk(false);
                stopAllVoiceActivity('vaani_assistant');
                setShowDairyShield(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={dairyUi.vaaniHeaderBtn}
            >
              <Ionicons name="water-outline" size={13} color="#FFFFFF" />
              <Text style={[styles.controlPillText, styles.controlPillTextActive]} numberOfLines={1}>
                {dairyUi.vaaniHeaderBtn}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlPill, styles.tradeBridgePill]}
              onPress={() => {
                unlockWebAudio();
                liveTalkRef.current = false;
                setLiveTalk(false);
                stopAllVoiceActivity('vaani_assistant');
                setWholesaleInitialTab(
                  selectedRole === 'retail' || selectedRole === 'farmer' ? 'inbox' : 'suppliers'
                );
                setWholesaleInitialPoText(undefined);
                setWholesaleInitialFarmerOffer(selectedRole === 'farmer');
                setShowWholesaleHub(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={tradeRelayUi.headerPillBtn}
            >
              <Ionicons name="business-outline" size={13} color="#FFFFFF" />
              <Text style={[styles.controlPillText, styles.controlPillTextActive]} numberOfLines={1}>
                {tradeRelayUi.headerPillBtn}
              </Text>
            </TouchableOpacity>

            {(selectedRole === 'retail' || selectedRole === 'wholesaler') && (
              <TouchableOpacity
                style={[styles.controlPill, styles.b2bRatesPill]}
                onPress={() => {
                  unlockWebAudio();
                  liveTalkRef.current = false;
                  setLiveTalk(false);
                  stopAllVoiceActivity('vaani_assistant');
                  setShowB2bRateBridge(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={wholesaleBridgeUi.roleEntryPillBtn}
              >
                <Ionicons name="lock-closed-outline" size={13} color="#FFFFFF" />
                <Text style={[styles.controlPillText, styles.controlPillTextActive]} numberOfLines={1}>
                  {wholesaleBridgeUi.roleEntryPillBtn}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.pulseAlarmBtn}
              onPress={() => {
                unlockWebAudio();
                liveTalkRef.current = false;
                setLiveTalk(false);
                stopAllVoiceActivity('vaani_assistant');
                setShowSmartAlarms(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={pulseUi.alarmsBtn}
            >
              <Ionicons name="alarm-outline" size={13} color={PRIMARY_GREEN} />
              <Text style={styles.pulseAlarmBtnText} numberOfLines={1}>
                {pulseUi.alarmsBtn}
              </Text>
              {activeAlarmsCount > 0 && (
                <View style={styles.pulseAlarmBadge}>
                  <Text style={styles.pulseAlarmBadgeText}>{activeAlarmsCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </PortableHorizontalBar>

          {/* In-App Live Alarm Banner (Web 30s Foreground Watcher) */}
          {liveAlarmBanner && (
            <View style={[styles.liveAlarmBanner, { marginHorizontal: sidePad }]}>
              <View style={styles.liveAlarmTopRow}>
                <Ionicons name="alarm" size={18} color="#B45309" />
                <Text style={styles.liveAlarmHeading} numberOfLines={1}>
                  {pulseUi.liveAlarmBannerTitle} · {liveAlarmBanner.triggerTimeHhmm}
                </Text>
              </View>
              <Text style={styles.liveAlarmBody} numberOfLines={2}>
                {liveAlarmBanner.title} — {liveAlarmBanner.voiceMessage || liveAlarmBanner.title}
              </Text>
              <View style={styles.liveAlarmActions}>
                <TouchableOpacity
                  style={styles.liveAlarmSpeakBtn}
                  onPress={() => {
                    unlockWebAudio();
                    stopAlarmRingtonePreview();
                    const spoken = formatTextForSpeech(
                      liveAlarmBanner.voiceMessage || liveAlarmBanner.title,
                      selectedLang
                    );
                    voice.speakMessage(
                      `live-alarm-${liveAlarmBanner.id}`,
                      spoken,
                      selectedLang,
                      speechRateRef.current,
                      undefined,
                      false
                    );
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={pulseUi.listenAloudBtn}
                >
                  <Ionicons name="volume-high" size={14} color="#FFFFFF" />
                  <Text style={styles.liveAlarmSpeakText}>{pulseUi.listenAloudBtn}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.liveAlarmDismissBtn}
                  onPress={() => {
                    stopAlarmRingtonePreview();
                    voice.stopAudio();
                    setLiveAlarmBanner(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={pulseUi.dismissBtn}
                >
                  <Ionicons name="close" size={14} color={INK} />
                  <Text style={styles.liveAlarmDismissText}>{pulseUi.dismissBtn}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Collapsible & Swipeable Today's Live Pulse Quick-Dashboard Drawer */}
          <View
            style={[
              styles.pulseDrawerWrap,
              !isPulseDrawerOpen && styles.pulseDrawerWrapCollapsed,
              { marginHorizontal: sidePad },
            ]}
            {...pulseDrawerBodyPanResponder.panHandlers}
          >
            {/* Compact High-Contrast Drawer Header / Swipe Grip Area */}
            <View
              style={styles.pulseDrawerGripArea}
              {...pulseDrawerHeaderPanResponder.panHandlers}
            >
              <View style={styles.pulseDrawerGripBar} />
              <View style={styles.pulseDrawerHeaderRow}>
                <TouchableOpacity
                  style={styles.pulseDrawerHeaderHit}
                  onPress={togglePulseDrawer}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isPulseDrawerOpen }}
                  accessibilityLabel={
                    isPulseDrawerOpen ? pulseUi.collapsePulseLabel : pulseUi.expandPulseLabel
                  }
                  accessibilityHint={
                    isPulseDrawerOpen ? pulseDrawerUi.swipeHintClose : pulseDrawerUi.swipeHintOpen
                  }
                >
                  <Ionicons name="pulse-outline" size={16} color={PRIMARY_GREEN} />
                  <Text style={styles.pulseHeaderTitle} numberOfLines={1}>
                    {pulseUi.pulseBarTitle}
                  </Text>
                  {!isPulseDrawerOpen && (
                    <View style={styles.pulseStatusPill}>
                      <Ionicons name="stats-chart-outline" size={11} color={PRIMARY_GREEN} />
                      <Text style={styles.pulseStatusPillText} numberOfLines={1}>
                        {collapsedPulseSummary}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.pulseChevronToggleBtn,
                    isPulseDrawerOpen && styles.pulseChevronToggleBtnOpen,
                  ]}
                  onPress={togglePulseDrawer}
                  activeOpacity={0.78}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isPulseDrawerOpen }}
                  accessibilityLabel={
                    isPulseDrawerOpen ? pulseUi.collapsePulseLabel : pulseUi.expandPulseLabel
                  }
                >
                  <Ionicons
                    name={isPulseDrawerOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={isPulseDrawerOpen ? '#FFFFFF' : PRIMARY_GREEN}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {isPulseDrawerOpen && (
              <View style={styles.pulseDrawerBody}>
                {/* Today's Live Daily Activity Pulse Controls + Live Tiles */}
                {pulseSnapshot && (
                  <View style={styles.pulseDrawerSection}>
                    <View style={styles.pulseHeaderActions}>
                      <TouchableOpacity
                        style={[
                          styles.pulseBriefBtn,
                          voice.isSpeaking &&
                            voice.speakingMessageId === 'daily-pulse-brief' &&
                            styles.pulseBriefBtnActive,
                        ]}
                        onPress={handleSpeakTodayBrief}
                        accessibilityRole="button"
                        accessibilityLabel={pulseUi.speakBriefBtn}
                      >
                        <Ionicons
                          name={
                            voice.isSpeaking && voice.speakingMessageId === 'daily-pulse-brief'
                              ? 'stop-circle'
                              : 'volume-high'
                          }
                          size={14}
                          color="#FFFFFF"
                        />
                        <Text style={styles.pulseBriefBtnText} numberOfLines={1}>
                          {voice.isSpeaking && voice.speakingMessageId === 'daily-pulse-brief'
                            ? pulseUi.stopBriefBtn
                            : pulseUi.speakBriefBtn}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.pulseAlarmBtn}
                        onPress={() => {
                          unlockWebAudio();
                          liveTalkRef.current = false;
                          setLiveTalk(false);
                          stopAllVoiceActivity('vaani_assistant');
                          setShowSmartAlarms(true);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={pulseUi.alarmsBtn}
                      >
                        <Ionicons name="alarm-outline" size={14} color={PRIMARY_GREEN} />
                        <Text style={styles.pulseAlarmBtnText} numberOfLines={1}>
                          {pulseUi.alarmsBtn}
                        </Text>
                        {activeAlarmsCount > 0 && (
                          <View style={styles.pulseAlarmBadge}>
                            <Text style={styles.pulseAlarmBadgeText}>{activeAlarmsCount}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>

                    <PortableHorizontalBar contentContainerStyle={styles.pulseTilesRow}>
                      {pulseSnapshot.tiles.map((tile) => {
                        const accentColor =
                          tile.tone === 'alert'
                            ? DANGER
                            : tile.tone === 'caution'
                              ? '#B45309'
                              : tile.tone === 'good'
                                ? PRIMARY_GREEN
                                : MUTED;
                        const bgTint =
                          tile.tone === 'alert'
                            ? '#FEF2F2'
                            : tile.tone === 'caution'
                              ? '#FFFBEB'
                              : tile.tone === 'good'
                                ? '#F0FDF4'
                                : '#F8FAFC';
                        const borderTint =
                          tile.tone === 'alert'
                            ? '#FECACA'
                            : tile.tone === 'caution'
                              ? '#FDE68A'
                              : tile.tone === 'good'
                                ? '#BBF7D0'
                                : '#E2E8F0';
                        return (
                          <TouchableOpacity
                            key={tile.id}
                            style={[
                              styles.pulseTileCard,
                              { backgroundColor: bgTint, borderColor: borderTint },
                            ]}
                            onPress={() => handleTapPulseTile(tile)}
                            accessibilityRole="button"
                            accessibilityLabel={`${tile.label} ${tile.primaryValue}`}
                          >
                            <View style={styles.pulseTileTop}>
                              <Ionicons name={tile.icon} size={14} color={accentColor} />
                              <Text style={styles.pulseTileLabel} numberOfLines={1}>
                                {tile.label}
                              </Text>
                            </View>
                            <Text
                              style={[styles.pulseTileValue, { color: accentColor }]}
                              numberOfLines={1}
                            >
                              {tile.primaryValue}
                            </Text>
                            <Text style={styles.pulseTileMeta} numberOfLines={1}>
                              {tile.secondaryMeta}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </PortableHorizontalBar>
                  </View>
                )}

                {/* Role-Specific Localized Quick-Ask Demo Chips */}
                <PortableHorizontalBar contentContainerStyle={styles.horizontalScrollInner}>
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
                      <Text style={[styles.quickChipText, { fontSize: chipFontSize }]}>
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </PortableHorizontalBar>

                {/* Live Saved Records & Activities Strip (SQLite-backed, tap to hear spoken summary) */}
                <PortableHorizontalBar contentContainerStyle={styles.savedStripInner}>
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
                    <Text
                      style={[
                        styles.savedBoxValue,
                        savedSnapshot.khataPendingTotal > 0 && { color: '#B45309' },
                      ]}
                      numberOfLines={1}
                    >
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

                  <TouchableOpacity
                    style={styles.savedBox}
                    onPress={() => {
                      unlockWebAudio();
                      void handleSubmitQuery('Pending crates list', {
                        preserveSelectedLang: true,
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={ui.savedStripLabels.crates}
                  >
                    <View style={styles.savedBoxTop}>
                      <Ionicons name="cube-outline" size={13} color="#B45309" />
                      <Text style={styles.savedBoxLabel} numberOfLines={1}>
                        {ui.savedStripLabels.crates}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.savedBoxValue,
                        savedSnapshot.pendingCratesCount > 0 && { color: '#B45309' },
                      ]}
                      numberOfLines={1}
                    >
                      {savedSnapshot.pendingCratesCount}{' '}
                      {localizeContainerWord('crate', selectedLang, savedSnapshot.pendingCratesCount)}
                    </Text>
                    <Text style={styles.savedBoxMeta} numberOfLines={1}>
                      {ui.savedStripLabels.crateRiskPrefix}{' '}
                      {formatINR(savedSnapshot.pendingCratesValue)}
                    </Text>
                  </TouchableOpacity>
                </PortableHorizontalBar>
              </View>
            )}
          </View>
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
            const crateSaved = Boolean(savedCrateIds[msg.id]);
            const crateSaving = savingCrateId === msg.id;
            const glutSaved = Boolean(savedGlutIds[msg.id]);
            const glutSaving = savingGlutId === msg.id;
            const milkPourSaved = Boolean(savedMilkPourIds[msg.id]);
            const milkPourSaving = savingMilkPourId === msg.id;
            const cowAlertSaved = Boolean(savedCowAlertIds[msg.id]);
            const cowAlertSaving = savingCowAlertId === msg.id;
            const cowWeightSaved = Boolean(savedCowWeightIds[msg.id]);
            const cowWeightSaving = savingCowWeightId === msg.id;
            const creditExporting = exportingCreditId === msg.id;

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
                        <BrandLogo size={22} variant="icon" accessibilityLabel={ui.assistantTitle} />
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
                          const targetLang = msg.replyLang ?? selectedLang;
                          voice.speakMessage(
                            msg.id,
                            formatTextForSpeech(msg.spokenText || msg.text, targetLang),
                            targetLang,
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

                  {/* Phase 2: Grade-Split & Heat-Shrinkage Profit Comparison Card */}
                  {msg.suggestedGradeSplit && (
                    <View style={styles.phase2Card}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="layers-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{ui.gradeSplitCardTitle}</Text>
                      </View>
                      <View style={styles.kpiRow}>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.gradeMixedLabel}</Text>
                          <Text style={styles.kpiValue}>
                            {formatINR(msg.suggestedGradeSplit.mixedTotal)}
                          </Text>
                        </View>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.gradeSortedLabel}</Text>
                          <Text style={[styles.kpiValue, { color: PRIMARY_GREEN }]}>
                            {formatINR(msg.suggestedGradeSplit.sortedNetTotal)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.kpiBox,
                            msg.suggestedGradeSplit.recommendSort ? styles.kpiBoxGood : styles.kpiBoxWarn,
                          ]}
                        >
                          <Text style={styles.kpiLabel}>{ui.gradeExtraLabel}</Text>
                          <Text
                            style={[
                              styles.kpiValue,
                              {
                                color: msg.suggestedGradeSplit.recommendSort
                                  ? PRIMARY_GREEN
                                  : '#B45309',
                              },
                            ]}
                          >
                            {msg.suggestedGradeSplit.extraProfit >= 0 ? '+' : ''}
                            {formatINR(msg.suggestedGradeSplit.extraProfit)}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedGradeSplit.cropName} ({msg.suggestedGradeSplit.totalCrates}) • A:
                        {msg.suggestedGradeSplit.gradeACrates} / B:{msg.suggestedGradeSplit.gradeBCrates} / C:
                        {msg.suggestedGradeSplit.gradeCCrates} • {ui.gradeShrinkageLabel}:{' '}
                        {msg.suggestedGradeSplit.shrinkagePct}% ({msg.suggestedGradeSplit.tempC}°C)
                      </Text>
                      <TouchableOpacity
                        style={styles.khataWhatsappBtn}
                        onPress={() => {
                          unlockWebAudio();
                          void handleShareRawText(
                            ui.gradeShareBtn,
                            msg.suggestedGradeSplit!.gradeLotSlipText
                          );
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={ui.gradeShareBtn}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                        <Text style={styles.khataWhatsappBtnText}>{ui.gradeShareBtn}</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Phase 2: 6-Month Bank & KCC Digital Credit Passport Card */}
                  {msg.suggestedCreditPassport && (
                    <View style={styles.phase2Card}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="document-attach-outline" size={19} color="#0D47A1" />
                        <Text style={[styles.reminderTitle, { color: '#0D47A1' }]}>
                          {ui.creditPassportCardTitle}
                        </Text>
                      </View>
                      <View style={styles.kpiRow}>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.creditIncomeLabel}</Text>
                          <Text style={[styles.kpiValue, { color: PRIMARY_GREEN }]}>
                            {formatINR(msg.suggestedCreditPassport.totalIncome)}
                          </Text>
                        </View>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.creditExpenseLabel}</Text>
                          <Text style={[styles.kpiValue, { color: '#B71C1C' }]}>
                            {formatINR(msg.suggestedCreditPassport.totalExpenses)}
                          </Text>
                        </View>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.creditMarginLabel}</Text>
                          <Text style={styles.kpiValue}>
                            {msg.suggestedCreditPassport.netMarginPct}%
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedCreditPassport.farmerName} • {msg.suggestedCreditPassport.periodStart}{' '}
                        → {msg.suggestedCreditPassport.periodEnd}
                      </Text>
                      <TouchableOpacity
                        style={[styles.reminderActionBtn, { backgroundColor: '#0D47A1' }]}
                        onPress={() =>
                          void handleExportCreditPassportPdf(msg.id, msg.suggestedCreditPassport!)
                        }
                        disabled={creditExporting}
                        accessibilityRole="button"
                        accessibilityLabel={ui.creditExportPdfBtn}
                      >
                        {creditExporting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />
                        )}
                        <Text style={[styles.reminderActionText, largeText && { fontSize: 15 }]}>
                          {ui.creditExportPdfBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Phase 2: Village Glut Radar (12-Hour Early Warning) Card */}
                  {msg.suggestedGlutCard && (
                    <View
                      style={[
                        styles.phase2Card,
                        {
                          borderColor: getGlutRiskVisual(
                            msg.suggestedGlutCard.riskLevel,
                            selectedLang
                          ).border,
                          backgroundColor: getGlutRiskVisual(
                            msg.suggestedGlutCard.riskLevel,
                            selectedLang
                          ).bg,
                        },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons
                          name="pulse-outline"
                          size={19}
                          color={
                            getGlutRiskVisual(msg.suggestedGlutCard.riskLevel, selectedLang).fg
                          }
                        />
                        <Text
                          style={[
                            styles.reminderTitle,
                            {
                              color: getGlutRiskVisual(
                                msg.suggestedGlutCard.riskLevel,
                                selectedLang
                              ).fg,
                            },
                          ]}
                        >
                          {ui.glutCardTitle}
                        </Text>
                      </View>
                      <View style={styles.financeMetaRow}>
                        <Text
                          style={[
                            styles.financeAmountText,
                            {
                              color: getGlutRiskVisual(
                                msg.suggestedGlutCard.riskLevel,
                                selectedLang
                              ).fg,
                            },
                          ]}
                        >
                          {msg.suggestedGlutCard.totalLoggedCrates}{' '}
                          {localizeContainerWord(
                            'crate',
                            selectedLang,
                            msg.suggestedGlutCard.totalLoggedCrates
                          )}
                        </Text>
                        <View
                          style={[
                            styles.glutRiskPill,
                            {
                              borderColor: getGlutRiskVisual(
                                msg.suggestedGlutCard.riskLevel,
                                selectedLang
                              ).border,
                              backgroundColor: '#FFFFFF',
                            },
                          ]}
                        >
                          <Ionicons
                            name={
                              getGlutRiskVisual(msg.suggestedGlutCard.riskLevel, selectedLang).icon
                            }
                            size={13}
                            color={
                              getGlutRiskVisual(msg.suggestedGlutCard.riskLevel, selectedLang).fg
                            }
                          />
                          <Text
                            style={[
                              styles.glutRiskPillText,
                              {
                                color: getGlutRiskVisual(
                                  msg.suggestedGlutCard.riskLevel,
                                  selectedLang
                                ).fg,
                              },
                            ]}
                          >
                            {
                              getGlutRiskVisual(msg.suggestedGlutCard.riskLevel, selectedLang)
                                .label
                            }
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedGlutCard.cropName} • {msg.suggestedGlutCard.targetMarketName} •{' '}
                        {msg.suggestedGlutCard.targetDate}
                      </Text>
                      {!!msg.suggestedGlutCard.alternativeMarketHint && (
                        <Text style={styles.reminderTime}>
                          {ui.glutAltMarketPrefix} {msg.suggestedGlutCard.alternativeMarketHint}
                        </Text>
                      )}
                      <View style={styles.khataActionsRow}>
                        {(msg.suggestedGlutCard.mode === 'log_intent' ||
                          msg.suggestedGlutCard.mode === 'import_code') && (
                          <TouchableOpacity
                            style={[
                              styles.reminderActionBtn,
                              { flex: 1 },
                              glutSaved && styles.reminderActionBtnDone,
                            ]}
                            onPress={() => {
                              unlockWebAudio();
                              void handleConfirmGlutIntent(msg.id, msg.suggestedGlutCard!);
                            }}
                            disabled={glutSaved || glutSaving}
                            accessibilityRole="button"
                            accessibilityLabel={ui.glutConfirmBtn}
                          >
                            {glutSaving ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <Ionicons
                                name={glutSaved ? 'checkmark-circle' : 'save-outline'}
                                size={16}
                                color="#FFFFFF"
                              />
                            )}
                            <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                              {glutSaved ? ui.glutSavedBtn : ui.glutConfirmBtn}
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            void handleShareRawText(
                              ui.glutShareCodeBtn,
                              msg.suggestedGlutCard!.whatsappShareText
                            );
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={ui.glutShareCodeBtn}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText}>{ui.glutShareCodeBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Dairy Shield: Confirm-First Milk Pour Card */}
                  {msg.suggestedMilkPour && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="water-outline" size={19} color="#0E7490" />
                        <Text style={styles.reminderTitle}>{dairyUi.vaaniPourCardTitle}</Text>
                      </View>
                      {msg.suggestedMilkPour.activeWithdrawalWarning ? (
                        <View style={styles.dairyWarnBanner}>
                          <Ionicons name="warning-outline" size={16} color="#B91C1C" />
                          <Text style={styles.dairyWarnBannerText}>
                            {msg.suggestedMilkPour.activeWithdrawalWarning}
                          </Text>
                        </View>
                      ) : null}
                      <View style={styles.financeMetaRow}>
                        <Text style={[styles.financeAmountText, { color: '#0E7490' }, largeText && { fontSize: 22 }]}>
                          {msg.suggestedMilkPour.litres} L • {formatINR(msg.suggestedMilkPour.totalAmount)}
                        </Text>
                        <View style={styles.financeCatPill}>
                          <Text style={styles.financeCatText}>
                            {msg.suggestedMilkPour.shift === 'morning'
                              ? dairyUi.shiftMorning
                              : dairyUi.shiftEvening}{' '}
                            ·{' '}
                            {msg.suggestedMilkPour.animalType === 'buffalo'
                              ? dairyUi.speciesBuffalo
                              : dairyUi.speciesCow}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {dairyUi.fatLabel}: {msg.suggestedMilkPour.fat || '-'}% • {dairyUi.snfLabel}:{' '}
                        {msg.suggestedMilkPour.snf || '-'}% • {dairyUi.clrLabel}:{' '}
                        {msg.suggestedMilkPour.clr || '-'} • {dairyUi.rateLabel}:{' '}
                        {formatINR(msg.suggestedMilkPour.ratePerLitre)}
                      </Text>
                      <Text
                        style={[
                          styles.reminderDetail,
                          {
                            fontWeight: '700',
                            color:
                              msg.suggestedMilkPour.diagnosisSeverity === 'alert'
                                ? '#B91C1C'
                                : msg.suggestedMilkPour.diagnosisSeverity === 'caution'
                                  ? '#B45309'
                                  : PRIMARY_GREEN,
                          },
                        ]}
                      >
                        {msg.suggestedMilkPour.diagnosisHeadline}
                      </Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            milkPourSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmMilkPour(msg.id, msg.suggestedMilkPour!);
                          }}
                          disabled={milkPourSaved || milkPourSaving}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniPourConfirmBtn}
                        >
                          {milkPourSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={milkPourSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {milkPourSaved
                              ? dairyUi.vaaniPourSavedBtn
                              : dairyUi.vaaniPourConfirmBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            setDairyShieldInitialTab('cows');
                            setShowDairyShield(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniOpenShieldBtn}
                        >
                          <Ionicons name="shield-checkmark-outline" size={16} color="#0E7490" />
                          <Text style={[styles.khataWhatsappBtnText, { color: '#0E7490' }]}>
                            {dairyUi.vaaniOpenShieldBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Dairy Shield: Zero-Scale Cow Weight Confirm Card */}
                  {msg.suggestedCowWeight && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        { borderColor: '#A7F3D0', backgroundColor: '#F0FDF4' },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons name="scale-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>
                          {dairyCareUi.vaaniWeightCardTitle} · {msg.suggestedCowWeight.cowName}
                        </Text>
                      </View>
                      <Text style={styles.reminderDetail}>{msg.suggestedCowWeight.summaryText}</Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            cowWeightSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmCowWeight(msg.id, msg.suggestedCowWeight!);
                          }}
                          disabled={cowWeightSaved || cowWeightSaving}
                          accessibilityRole="button"
                          accessibilityLabel={dairyCareUi.vaaniWeightConfirmBtn}
                        >
                          {cowWeightSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={cowWeightSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {cowWeightSaved
                              ? dairyCareUi.vaaniWeightSavedBtn
                              : dairyCareUi.vaaniWeightConfirmBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            setDairyShieldInitialTab('forecast');
                            setShowDairyShield(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniOpenShieldBtn}
                        >
                          <Ionicons name="shield-checkmark-outline" size={16} color="#0E7490" />
                          <Text style={[styles.khataWhatsappBtnText, { color: '#0E7490' }]}>
                            {dairyUi.vaaniOpenShieldBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Dairy Shield: Confirm-First Cow Health / Breeding / Withdrawal Card */}
                  {msg.suggestedCowAlert && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        msg.suggestedCowAlert.action === 'withdrawal' && {
                          borderColor: '#FCA5A5',
                          backgroundColor: '#FFF5F5',
                        },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons
                          name={
                            msg.suggestedCowAlert.action === 'withdrawal'
                              ? 'medkit-outline'
                              : 'calendar-outline'
                          }
                          size={19}
                          color={msg.suggestedCowAlert.action === 'withdrawal' ? '#B91C1C' : '#0E7490'}
                        />
                        <Text style={styles.reminderTitle}>
                          {dairyUi.vaaniCowCardTitle} · {msg.suggestedCowAlert.cowName}
                        </Text>
                      </View>
                      <Text style={styles.reminderDetail}>{msg.suggestedCowAlert.summaryText}</Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            msg.suggestedCowAlert.action === 'withdrawal' && {
                              backgroundColor: '#B91C1C',
                            },
                            cowAlertSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmCowAlert(msg.id, msg.suggestedCowAlert!);
                          }}
                          disabled={cowAlertSaved || cowAlertSaving}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniCowConfirmBtn}
                        >
                          {cowAlertSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={cowAlertSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {cowAlertSaved
                              ? dairyUi.vaaniCowSavedBtn
                              : dairyUi.vaaniCowConfirmBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            setDairyShieldInitialTab('cows');
                            setShowDairyShield(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniOpenShieldBtn}
                        >
                          <Ionicons name="shield-checkmark-outline" size={16} color="#0E7490" />
                          <Text style={[styles.khataWhatsappBtnText, { color: '#0E7490' }]}>
                            {dairyUi.vaaniOpenShieldBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Dairy Shield: Zero-Scale Cow Weight Confirm Card */}
                  {msg.suggestedCowWeight && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        { borderColor: '#A7F3D0', backgroundColor: '#F0FDF4' },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons name="scale-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>
                          {dairyCareUi.vaaniWeightCardTitle} · {msg.suggestedCowWeight.cowName}
                        </Text>
                      </View>
                      <Text style={styles.reminderDetail}>{msg.suggestedCowWeight.summaryText}</Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            cowWeightSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmCowWeight(msg.id, msg.suggestedCowWeight!);
                          }}
                          disabled={cowWeightSaved || cowWeightSaving}
                          accessibilityRole="button"
                          accessibilityLabel={dairyCareUi.vaaniWeightConfirmBtn}
                        >
                          {cowWeightSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={cowWeightSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {cowWeightSaved
                              ? dairyCareUi.vaaniWeightSavedBtn
                              : dairyCareUi.vaaniWeightConfirmBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            setDairyShieldInitialTab('forecast');
                            setShowDairyShield(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={dairyUi.vaaniOpenShieldBtn}
                        >
                          <Ionicons name="shield-checkmark-outline" size={16} color="#0E7490" />
                          <Text style={[styles.khataWhatsappBtnText, { color: '#0E7490' }]}>
                            {dairyUi.vaaniOpenShieldBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Emergency Vet & 1962 Helpline Card */}
                  {msg.suggestedVetCard && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        { borderColor: '#FCA5A5', backgroundColor: '#FFFDFD' },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons name="medkit" size={19} color="#B91C1C" />
                        <Text style={styles.reminderTitle}>
                          {vetUi.cardTitle} · {msg.suggestedVetCard.locationLabel}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.vetCall1962Btn}
                        onPress={() => {
                          unlockWebAudio();
                          void handleOpenSource(msg.suggestedVetCard!.helplineTelUrl);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={vetUi.call1962Btn}
                      >
                        <Ionicons name="call" size={16} color="#FFFFFF" />
                        <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                          {vetUi.call1962Btn}
                        </Text>
                      </TouchableOpacity>

                      {msg.suggestedVetCard.places.length > 0 ? (
                        <View style={{ gap: 7, marginTop: 4 }}>
                          {msg.suggestedVetCard.places.slice(0, 3).map((place) => (
                            <View key={place.id} style={styles.vetClinicRow}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={styles.vetClinicName} numberOfLines={1}>
                                  {place.name}
                                </Text>
                                <Text style={styles.vetClinicMeta} numberOfLines={2}>
                                  {place.type === 'vet_pharmacy'
                                    ? vetUi.vetPharmacyTag
                                    : vetUi.vetHospitalTag}{' '}
                                  · {place.distanceKm} {vaaniUnits.km}
                                  {place.address ? ` · ${place.address}` : ''}
                                  {place.phone ? ` · ${place.phone}` : ''}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                {place.telUrl && (
                                  <TouchableOpacity
                                    style={styles.vetMiniCallBtn}
                                    onPress={() => {
                                      unlockWebAudio();
                                      void handleOpenSource(place.telUrl!);
                                    }}
                                  >
                                    <Ionicons name="call-outline" size={14} color="#FFFFFF" />
                                    <Text style={styles.vetMiniCallText}>{vetUi.callClinicBtn}</Text>
                                  </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                  style={styles.vetMiniDirBtn}
                                  onPress={() => {
                                    unlockWebAudio();
                                    void handleOpenSource(place.directionsUrl);
                                  }}
                                >
                                  <Ionicons name="navigate-outline" size={14} color={PRIMARY_GREEN} />
                                  <Text style={styles.vetMiniDirText}>{vetUi.directionsBtn}</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <Text style={styles.reminderDetail}>{vetUi.offlineFallbackHint}</Text>
                      )}

                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[styles.khataWhatsappBtn, { flex: 1 }]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleOpenSource(msg.suggestedVetCard!.mapsSearchUrl);
                          }}
                        >
                          <Ionicons name="map-outline" size={16} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText} numberOfLines={1}>
                            {vetUi.searchMapsBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            void handleShareRawText(
                              vetUi.shareWhatsAppBtn,
                              msg.suggestedVetCard!.whatsappBriefText
                            );
                          }}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText} numberOfLines={1}>
                            {vetUi.shareWhatsAppBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Zero-Sensor Smart Irrigation / Soil Moisture & 7-Day Dairy THI Card */}
                  {msg.suggestedIrrigationCard && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        { borderColor: '#93C5FD', backgroundColor: '#F8FBFF' },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons
                          name={
                            msg.suggestedIrrigationCard.mode === 'thi_forecast'
                              ? 'thermometer-outline'
                              : 'water-outline'
                          }
                          size={19}
                          color={
                            msg.suggestedIrrigationCard.mode === 'thi_forecast'
                              ? '#C62828'
                              : '#0369A1'
                          }
                        />
                        <Text style={styles.reminderTitle}>
                          {msg.suggestedIrrigationCard.mode === 'thi_forecast'
                            ? irrUi.thiCardTitle
                            : irrUi.irrigationCardTitle}{' '}
                          · {msg.suggestedIrrigationCard.locationLabel}
                        </Text>
                      </View>

                      {msg.suggestedIrrigationCard.mode === 'soil_irrigation' && (
                        <>
                          <View
                            style={[
                              styles.irrVerdictPill,
                              msg.suggestedIrrigationCard.verdict === 'skip_irrigation'
                                ? { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }
                                : msg.suggestedIrrigationCard.verdict === 'irrigate_today'
                                  ? { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' }
                                  : { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
                            ]}
                          >
                            <Ionicons
                              name={
                                msg.suggestedIrrigationCard.verdict === 'skip_irrigation'
                                  ? 'checkmark-circle-outline'
                                  : msg.suggestedIrrigationCard.verdict === 'irrigate_today'
                                    ? 'water'
                                    : 'time-outline'
                              }
                              size={16}
                              color={
                                msg.suggestedIrrigationCard.verdict === 'skip_irrigation'
                                  ? '#15803D'
                                  : msg.suggestedIrrigationCard.verdict === 'irrigate_today'
                                    ? '#1D4ED8'
                                    : '#B45309'
                              }
                            />
                            <Text
                              style={[
                                styles.irrVerdictText,
                                {
                                  color:
                                    msg.suggestedIrrigationCard.verdict === 'skip_irrigation'
                                      ? '#15803D'
                                      : msg.suggestedIrrigationCard.verdict === 'irrigate_today'
                                        ? '#1D4ED8'
                                        : '#B45309',
                                },
                              ]}
                            >
                              {msg.suggestedIrrigationCard.verdictLabel}
                            </Text>
                          </View>

                          <View style={styles.irrMetricsRow}>
                            <View style={styles.irrMetricChip}>
                              <Text style={styles.irrMetricLbl}>{irrUi.topsoilLabel}</Text>
                              <Text style={styles.irrMetricVal}>
                                {Math.round(msg.suggestedIrrigationCard.topsoilMoisture * 100)}%
                              </Text>
                            </View>
                            <View style={styles.irrMetricChip}>
                              <Text style={styles.irrMetricLbl}>{irrUi.rootZoneLabel}</Text>
                              <Text style={styles.irrMetricVal}>
                                {Math.round(msg.suggestedIrrigationCard.rootZoneMoisture * 100)}%
                              </Text>
                            </View>
                            <View style={styles.irrMetricChip}>
                              <Text style={styles.irrMetricLbl}>{irrUi.et0Label}</Text>
                              <Text style={styles.irrMetricVal}>
                                {msg.suggestedIrrigationCard.et0MmDay} mm
                              </Text>
                            </View>
                            <View style={styles.irrMetricChip}>
                              <Text style={styles.irrMetricLbl}>{irrUi.rain48hLabel}</Text>
                              <Text style={styles.irrMetricVal}>
                                {msg.suggestedIrrigationCard.rainNext48hMm} mm
                              </Text>
                            </View>
                          </View>
                        </>
                      )}

                      {msg.suggestedIrrigationCard.thiForecast7d.length > 0 &&
                        (msg.suggestedIrrigationCard.mode === 'thi_forecast' ||
                          msg.suggestedIrrigationCard.nextHighThiDay !== null) && (
                          <View style={{ gap: 6, marginTop: 4 }}>
                            <Text style={styles.irrMetricLbl}>{irrUi.thi7dStripTitle}</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                              <View style={{ flexDirection: 'row', gap: 6 }}>
                                {msg.suggestedIrrigationCard.thiForecast7d.map((day) => {
                                  const tone =
                                    day.severity === 'severe' || day.severity === 'alert'
                                      ? '#C62828'
                                      : day.severity === 'caution'
                                        ? '#B45309'
                                        : PRIMARY_GREEN;
                                  const bg =
                                    day.severity === 'severe' || day.severity === 'alert'
                                      ? '#FEF2F2'
                                      : day.severity === 'caution'
                                        ? '#FFFBEB'
                                        : '#F0FDF4';
                                  return (
                                    <View
                                      key={day.dateYmd}
                                      style={[
                                        styles.vaaniThiPill,
                                        { borderColor: tone, backgroundColor: bg },
                                      ]}
                                    >
                                      <Text style={styles.irrMetricLbl}>
                                        {getShortDayLabelForOffset(day, selectedLang)}
                                      </Text>
                                      <Text style={[styles.irrMetricVal, { color: tone }]}>
                                        {day.peakThi}
                                      </Text>
                                    </View>
                                  );
                                })}
                              </View>
                            </ScrollView>
                          </View>
                        )}

                      <Text style={styles.reminderDetail}>
                        {msg.suggestedIrrigationCard.explanation}
                      </Text>

                      {msg.suggestedIrrigationCard.mode === 'thi_forecast' && (
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            setDairyShieldInitialTab('doctor');
                            setShowDairyShield(true);
                          }}
                        >
                          <Ionicons name="shield-checkmark-outline" size={16} color="#0E7490" />
                          <Text style={[styles.khataWhatsappBtnText, { color: '#0E7490' }]}>
                            {dairyUi.vaaniOpenShieldBtn}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Customer Hub Action Card + 1-Tap Deep Jump */}
                  {msg.suggestedCustomerHub && (
                    <View
                      style={[
                        styles.khataWitnessCard,
                        {
                          borderColor:
                            msg.suggestedCustomerHub.severity === 'alert'
                              ? '#FCA5A5'
                              : msg.suggestedCustomerHub.severity === 'caution'
                                ? '#FCD34D'
                                : '#A5D6A7',
                          backgroundColor: '#F8FBF9',
                        },
                      ]}
                    >
                      <View style={styles.reminderHeader}>
                        <Ionicons name="basket-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={[styles.reminderTitle, { flex: 1 }]}>
                          {msg.suggestedCustomerHub.title}
                        </Text>
                        <View style={styles.financeCatPill}>
                          <Text style={styles.financeCatText}>
                            {msg.suggestedCustomerHub.badgeLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedCustomerHub.summary}
                      </Text>
                      <View style={styles.khataActionsRow}>
                        {onOpenCustomerHub && (
                          <TouchableOpacity
                            style={[styles.reminderActionBtn, { flex: 1 }]}
                            onPress={() => {
                              unlockWebAudio();
                              onOpenCustomerHub(msg.suggestedCustomerHub!.tab);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={customerHubUi.openInCustomerHubBtn}
                          >
                            <Ionicons name="basket" size={16} color="#FFFFFF" />
                            <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                              {customerHubUi.openInCustomerHubBtn}
                            </Text>
                          </TouchableOpacity>
                        )}
                        {msg.suggestedCustomerHub.whatsappText && (
                          <TouchableOpacity
                            style={styles.khataWhatsappBtn}
                            onPress={() => {
                              unlockWebAudio();
                              void handleShareRawText(
                                msg.suggestedCustomerHub!.title,
                                msg.suggestedCustomerHub!.whatsappText!
                              );
                            }}
                          >
                            <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                            <Text style={styles.khataWhatsappBtnText}>
                              {customerHubUi.shareWhatsappBtn}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Wholesaler Supplier Book & 4-Role Order Relay Action Card */}
                  {msg.suggestedTradeRelay && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="business-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{msg.suggestedTradeRelay.title}</Text>
                      </View>
                      <Text style={styles.reminderDetail}>{msg.suggestedTradeRelay.summary}</Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={styles.reminderActionBtn}
                          onPress={() => {
                            unlockWebAudio();
                            liveTalkRef.current = false;
                            setLiveTalk(false);
                            stopAllVoiceActivity('vaani_assistant');
                            setWholesaleInitialTab(msg.suggestedTradeRelay!.tab);
                            setWholesaleInitialPoText(msg.suggestedTradeRelay!.prefillPoText);
                            setWholesaleInitialFarmerOffer(
                              Boolean(msg.suggestedTradeRelay!.openFarmerBroadcast)
                            );
                            setShowWholesaleHub(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={tradeRelayUi.vaaniOpenHubBtn}
                        >
                          <Ionicons name="business" size={16} color="#FFFFFF" />
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {tradeRelayUi.vaaniOpenHubBtn}
                          </Text>
                        </TouchableOpacity>
                        {msg.suggestedTradeRelay.whatsappText && (
                          <TouchableOpacity
                            style={styles.khataWhatsappBtn}
                            onPress={() => {
                              unlockWebAudio();
                              void handleShareRawText(
                                msg.suggestedTradeRelay!.title,
                                msg.suggestedTradeRelay!.whatsappText!
                              );
                            }}
                          >
                            <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                            <Text style={styles.khataWhatsappBtnText}>
                              {tradeRelayUi.whatsappBtn}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Smart Role Alarm Confirm-First Card */}
                  {msg.suggestedSmartAlarm && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="alarm-outline" size={19} color={PRIMARY_GREEN} />
                        <Text style={styles.reminderTitle}>{pulseUi.confirmAlarmCardTitle}</Text>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {msg.suggestedSmartAlarm.title} · {msg.suggestedSmartAlarm.triggerTimeHhmm}{' '}
                        ({msg.suggestedSmartAlarm.repeatDaily ? pulseUi.dailyBadge : pulseUi.oneShotBadge})
                      </Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            savedAlarmIds[msg.id] && styles.reminderActionBtnDone,
                          ]}
                          disabled={Boolean(savedAlarmIds[msg.id]) || savingAlarmId === msg.id}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmSmartAlarm(msg.id, msg.suggestedSmartAlarm!);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={pulseUi.confirmAlarmBtn}
                        >
                          <Ionicons
                            name={savedAlarmIds[msg.id] ? 'checkmark-circle' : 'alarm'}
                            size={16}
                            color="#FFFFFF"
                          />
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {savedAlarmIds[msg.id]
                              ? pulseUi.alarmConfirmedBtn
                              : pulseUi.confirmAlarmBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.khataWhatsappBtn}
                          onPress={() => {
                            unlockWebAudio();
                            liveTalkRef.current = false;
                            setLiveTalk(false);
                            stopAllVoiceActivity('vaani_assistant');
                            setShowSmartAlarms(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={pulseUi.alarmsBtn}
                        >
                          <Ionicons name="settings-outline" size={15} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText}>{pulseUi.alarmsBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Ghost Crate & Bardana Custody Confirm Card */}
                  {msg.suggestedCrateEntry && (
                    <View style={styles.khataWitnessCard}>
                      <View style={styles.reminderHeader}>
                        <Ionicons name="cube-outline" size={19} color="#B45309" />
                        <Text style={styles.reminderTitle}>{ui.crateCardTitle}</Text>
                      </View>
                      <View style={styles.financeMetaRow}>
                        <Text style={[styles.financeAmountText, { color: '#B45309' }, largeText && { fontSize: 22 }]}>
                          {msg.suggestedCrateEntry.netPendingDelta > 0
                            ? `${msg.suggestedCrateEntry.netPendingDelta} ${localizeContainerWord(msg.suggestedCrateEntry.containerType, selectedLang, msg.suggestedCrateEntry.netPendingDelta)}`
                            : `${msg.suggestedCrateEntry.qtyReturned} ${localizeContainerWord(msg.suggestedCrateEntry.containerType, selectedLang, msg.suggestedCrateEntry.qtyReturned)}`}
                        </Text>
                        <View style={styles.financeCatPill}>
                          <Text style={styles.financeCatText}>
                            {msg.suggestedCrateEntry.partyName}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reminderDetail}>
                        {ui.crateSentLabel}: {msg.suggestedCrateEntry.qtyOut} • {ui.crateReturnedLabel}: {msg.suggestedCrateEntry.qtyReturned}
                        {msg.suggestedCrateEntry.depositAtRisk > 0
                          ? ` • ${ui.cratePendingLabel}: ${formatINR(msg.suggestedCrateEntry.depositAtRisk)}`
                          : ''}
                      </Text>
                      <View style={styles.khataActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            { flex: 1 },
                            crateSaved && styles.reminderActionBtnDone,
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            void handleConfirmCrateEntry(msg.id, msg.suggestedCrateEntry!);
                          }}
                          disabled={crateSaved || crateSaving}
                          accessibilityRole="button"
                          accessibilityLabel={ui.crateConfirmBtn}
                        >
                          {crateSaving ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons
                              name={crateSaved ? 'checkmark-circle' : 'save-outline'}
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={[styles.reminderActionText, largeText && { fontSize: 14 }]}>
                            {crateSaved ? ui.crateSavedBtn : ui.crateConfirmBtn}
                          </Text>
                        </TouchableOpacity>

                        {msg.suggestedCrateEntry.depositAtRisk > 0 && (
                          <TouchableOpacity
                            style={styles.khataWhatsappBtn}
                            onPress={() =>
                              void handleShareRawText(
                                ui.crateReminderBtn,
                                msg.suggestedCrateEntry!.reminderSlipText
                              )
                            }
                            accessibilityRole="button"
                            accessibilityLabel={ui.crateReminderBtn}
                          >
                            <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                            <Text style={styles.khataWhatsappBtnText}>{ui.crateReminderBtn}</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Voice-Locked Safe-Harvest PHI Warning / Verified Talking QR Passport Card */}
                  {msg.suggestedSafeHarvest && (() => {
                    const sh = msg.suggestedSafeHarvest;
                    const isWarn = sh.status === 'warning';
                    return (
                      <View
                        style={[
                          styles.safeHarvestCard,
                          isWarn ? styles.safeHarvestCardWarn : styles.safeHarvestCardSafe,
                        ]}
                      >
                        <View style={styles.reminderHeader}>
                          <Ionicons
                            name={isWarn ? 'warning' : 'shield-checkmark'}
                            size={19}
                            color={isWarn ? '#C62828' : PRIMARY_GREEN}
                          />
                          <Text
                            style={[
                              styles.reminderTitle,
                              { color: isWarn ? '#B71C1C' : PRIMARY_GREEN },
                            ]}
                          >
                            {sh.title}
                          </Text>
                        </View>
                        <Text style={styles.reminderDetail}>{sh.detail}</Text>

                        {/* 1-Tap Open QR Safe-Harvest Passport Modal */}
                        <TouchableOpacity
                          style={[
                            styles.reminderActionBtn,
                            isWarn && { backgroundColor: '#B45309' },
                          ]}
                          onPress={() => {
                            unlockWebAudio();
                            setPassportInitialCrop(sh.cropName);
                            setShowPassportModal(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={ui.safeHarvestOpenQrBtn}
                        >
                          <Ionicons name="qr-code-outline" size={16} color="#FFFFFF" />
                          <Text style={styles.reminderActionText}>
                            {ui.safeHarvestOpenQrBtn}
                          </Text>
                        </TouchableOpacity>

                        {/* Speak Buyer Passport in ANY of the 7 Languages */}
                        <View style={styles.buyerPassportWrap}>
                          <Text style={styles.buyerPassportLabel}>
                            {ui.speakBuyerPassportLabel}
                          </Text>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.buyerPassportPills}
                          >
                            {LANGUAGE_PILLS.map((pill) => (
                              <TouchableOpacity
                                key={`${msg.id}-bp-${pill.lang}`}
                                style={styles.buyerPassportPill}
                                onPress={() => {
                                  unlockWebAudio();
                                  const spoken =
                                    sh.buyerPassportTexts[pill.lang] ||
                                    sh.buyerPassportTexts['en-IN'];
                                  voice.speakMessage(
                                    `${msg.id}-bp-${pill.lang}-${Date.now()}`,
                                    spoken,
                                    pill.lang,
                                    speechRate
                                  );
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={`${ui.speakBuyerPassportLabel} ${pill.label}`}
                              >
                                <Ionicons name="volume-high-outline" size={13} color={PRIMARY_GREEN} />
                                <Text style={styles.buyerPassportPillText}>{pill.label}</Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>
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
                              buildKhataSlipWithUpi(
                                msg.suggestedKhataEntry!,
                                selectedLang,
                                effectiveUpiSettings
                              )
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={ui.khataSlipBtn}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color={PRIMARY_GREEN} />
                          <Text style={styles.khataWhatsappBtnText}>{ui.khataSlipBtn}</Text>
                        </TouchableOpacity>
                      </View>

                      {/* Dynamic UPI QR Settlement Preview / 1-Tap Inline UPI Setup */}
                      {effectiveUpiSettings.upiId && msg.suggestedKhataEntry.amount > 0 ? (
                        <View style={styles.khataUpiWrap}>
                          <TouchableOpacity
                            style={styles.khataUpiToggleBtn}
                            onPress={() =>
                              setExpandedKhataQrIds((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel={
                              expandedKhataQrIds[msg.id] ? upiUi.hideUpiQrBtn : upiUi.showUpiQrBtn
                            }
                          >
                            <Ionicons name="qr-code-outline" size={15} color={PRIMARY_GREEN} />
                            <Text style={styles.khataUpiToggleText}>
                              {expandedKhataQrIds[msg.id] ? upiUi.hideUpiQrBtn : upiUi.showUpiQrBtn}
                            </Text>
                            <View style={styles.khataZeroFeePill}>
                              <Text style={styles.khataZeroFeePillText}>{upiUi.zeroFeeBadge}</Text>
                            </View>
                          </TouchableOpacity>

                          {expandedKhataQrIds[msg.id] && (() => {
                            const rawCashText = khataSplitCashByMsg[msg.id] ?? '';
                            const parsedCash = Number(rawCashText) > 0 ? Number(rawCashText) : 0;
                            const khataSplitCalc = computeSplitUpiAmounts(
                              msg.suggestedKhataEntry.amount,
                              parsedCash
                            );
                            const khataSplitUpiUri =
                              khataSplitCalc.remainingUpiAmount > 0
                                ? buildUpiPayUri({
                                    upiId: effectiveUpiSettings.upiId,
                                    payeeName: effectiveUpiSettings.payeeName,
                                    amount: khataSplitCalc.remainingUpiAmount,
                                    note: [
                                      effectiveUpiSettings.defaultNote,
                                      `Khata ${msg.suggestedKhataEntry.customerName}`,
                                    ]
                                      .filter(Boolean)
                                      .join(' - '),
                                  })
                                : '';
                            const speakKey = `khata-split-${msg.id}`;
                            const isSpeakingSplit =
                              voice.isSpeaking && voice.speakingMessageId === speakKey;
                            return (
                              <View style={styles.khataUpiQrBox}>
                                <View style={styles.khataSplitHeader}>
                                  <Text style={styles.khataSplitLabel}>
                                    {upiUi.splitCashReceivedLabel}
                                  </Text>
                                  <TouchableOpacity
                                    onPress={() => {
                                      unlockWebAudio();
                                      if (isSpeakingSplit) {
                                        voice.stopAudio();
                                        return;
                                      }
                                      voice.speakMessage(
                                        speakKey,
                                        formatTextForSpeech(
                                          buildSplitPaymentSpeech(khataSplitCalc, selectedLang),
                                          selectedLang
                                        ),
                                        selectedLang,
                                        speechRate
                                      );
                                    }}
                                    style={[
                                      styles.khataSplitSpeakBtn,
                                      isSpeakingSplit && styles.khataSplitSpeakBtnActive,
                                    ]}
                                  >
                                    <Ionicons
                                      name={
                                        isSpeakingSplit
                                          ? 'stop-circle-outline'
                                          : 'volume-high-outline'
                                      }
                                      size={13}
                                      color={isSpeakingSplit ? '#FFFFFF' : '#1D4ED8'}
                                    />
                                    <Text
                                      style={[
                                        styles.khataSplitSpeakText,
                                        isSpeakingSplit && { color: '#FFFFFF' },
                                      ]}
                                    >
                                      {isSpeakingSplit
                                        ? upiUi.splitStopSpeakBtn
                                        : upiUi.splitSpeakBtn}
                                    </Text>
                                  </TouchableOpacity>
                                </View>

                                <View style={styles.khataSplitInputRow}>
                                  <Text style={styles.khataSplitPrefix}>₹</Text>
                                  <TextInput
                                    value={rawCashText}
                                    onChangeText={(v) =>
                                      setKhataSplitCashByMsg((prev) => ({
                                        ...prev,
                                        [msg.id]: sanitizeTypedPrice(v),
                                      }))
                                    }
                                    placeholder={upiUi.splitCashPlaceholder}
                                    placeholderTextColor="#94A3B8"
                                    keyboardType="decimal-pad"
                                    maxLength={10}
                                    style={styles.khataSplitInput}
                                  />
                                  {rawCashText.length > 0 && (
                                    <TouchableOpacity
                                      onPress={() =>
                                        setKhataSplitCashByMsg((prev) => ({
                                          ...prev,
                                          [msg.id]: '',
                                        }))
                                      }
                                      hitSlop={6}
                                    >
                                      <Ionicons name="close-circle" size={16} color={MUTED} />
                                    </TouchableOpacity>
                                  )}
                                </View>

                                <PortableHorizontalBar contentContainerStyle={styles.khataSplitPresetRow}>
                                  {SPLIT_CASH_PRESETS.map((amt) => {
                                    const active = parsedCash === amt;
                                    return (
                                      <TouchableOpacity
                                        key={amt}
                                        onPress={() =>
                                          setKhataSplitCashByMsg((prev) => ({
                                            ...prev,
                                            [msg.id]: String(amt),
                                          }))
                                        }
                                        style={[
                                          styles.khataSplitPresetChip,
                                          active && styles.khataSplitPresetChipActive,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.khataSplitPresetText,
                                            active && styles.khataSplitPresetTextActive,
                                          ]}
                                        >
                                          ₹{amt}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </PortableHorizontalBar>

                                {parsedCash > 0 && (
                                  <View style={styles.khataSplitSummaryRow}>
                                    <Text style={styles.khataSplitSummaryText}>
                                      {upiUi.splitBillTotalLabel}: {formatINR(khataSplitCalc.billTotal)} ·{' '}
                                      {upiUi.splitCashPaidLabel}: {formatINR(khataSplitCalc.cashReceived)} ·{' '}
                                      {khataSplitCalc.isFullyCoveredByCash
                                        ? `${upiUi.splitReturnChangeLabel}: ${formatINR(khataSplitCalc.returnChange)}`
                                        : `${upiUi.splitUpiShortLabel}: ${formatINR(khataSplitCalc.remainingUpiAmount)}`}
                                    </Text>
                                  </View>
                                )}

                                {khataSplitCalc.isFullyCoveredByCash ? (
                                  <View style={styles.khataCashDoneBox}>
                                    <Ionicons name="checkmark-circle" size={24} color="#15803D" />
                                    <Text style={styles.khataCashDoneText}>
                                      {khataSplitCalc.returnChange > 0
                                        ? `${upiUi.splitReturnChangeLabel}: ${formatINR(khataSplitCalc.returnChange)}`
                                        : upiUi.splitExactCashSettled}
                                    </Text>
                                  </View>
                                ) : khataSplitUpiUri ? (
                                  <QRCode
                                    value={khataSplitUpiUri}
                                    size={156}
                                    backgroundColor="#FFFFFF"
                                    color="#111827"
                                    ecl="M"
                                  />
                                ) : null}
                                <Text style={styles.khataUpiIdText}>
                                  {effectiveUpiSettings.upiId} ·{' '}
                                  {formatINR(khataSplitCalc.remainingUpiAmount)}
                                </Text>
                                <Text style={styles.khataUpiHintText}>{upiUi.khataSettleHint}</Text>
                              </View>
                            );
                          })()}
                        </View>
                      ) : (
                        <View style={styles.khataUpiWrap}>
                          <ShopUpiSetupCard
                            variant="inline"
                            langOverride={selectedLang}
                            defaultPayeeName={effectiveUpiSettings.payeeName}
                            onSaved={() =>
                              setExpandedKhataQrIds((prev) => ({ ...prev, [msg.id]: true }))
                            }
                          />
                        </View>
                      )}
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

        {audioDiagBanner && (
          <View
            style={[
              styles.banner,
              audioDiagBanner.kind === 'blocked'
                ? styles.bannerError
                : audioDiagBanner.kind === 'ok'
                  ? styles.bannerSuccess
                  : styles.bannerInfo,
              { marginHorizontal: sidePad },
            ]}
          >
            <Ionicons
              name={
                audioDiagBanner.kind === 'blocked'
                  ? 'volume-mute'
                  : audioDiagBanner.kind === 'ok'
                    ? 'volume-high'
                    : 'sync-outline'
              }
              size={17}
              color={audioDiagBanner.kind === 'blocked' ? DANGER : PRIMARY_GREEN}
            />
            <Text
              style={[
                styles.bannerText,
                audioDiagBanner.kind === 'blocked' && { color: DANGER, fontWeight: '800' },
              ]}
            >
              {audioDiagBanner.text}
            </Text>
            {audioDiagBanner.kind === 'blocked' && (
              <TouchableOpacity
                style={styles.enableSoundReplayBtn}
                onPress={handleEnableSoundAndReplay}
                accessibilityRole="button"
                accessibilityLabel={headerAudioUi.enableAndReplayBtn}
              >
                <Ionicons name="volume-high" size={13} color="#FFFFFF" />
                <Text style={styles.enableSoundReplayBtnText}>
                  {headerAudioUi.enableAndReplayBtn}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setAudioDiagBanner(null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={pulseUi.dismissBtn}
            >
              <Ionicons
                name="close"
                size={17}
                color={audioDiagBanner.kind === 'blocked' ? DANGER : MUTED}
              />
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

        {/* Compact Always-Ready Interactive Status Bar directly above Composer (Idle / Listening / Thinking / Speaking / Waiting for Confirmation) */}
        {(voice.isSpeaking || voice.isListening || isThinking || liveTalkActive) && (
          <View
            style={[
              styles.liveStatusBar,
              voice.isSpeaking
                ? styles.liveStatusBarSpeaking
                : isThinking
                  ? styles.liveStatusBarSpeaking
                  : awaitingConfirmation
                    ? styles.liveStatusBarConfirm
                    : styles.liveStatusBarListening,
              { marginHorizontal: sidePad },
            ]}
          >
            {voice.isSpeaking ? (
              <Ionicons name="volume-high" size={17} color="#0D47A1" />
            ) : isThinking ? (
              <ActivityIndicator size="small" color={PRIMARY_GREEN} />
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
                  : isThinking
                    ? ui.thinkingLabel
                    : awaitingConfirmation
                      ? ui.statusWaitingConfirm
                      : ui.statusListeningIn.replace(
                          '{lang}',
                          getVaaniLangNativeBadge(selectedLang)
                        )}
              </Text>
              {!!voice.interimTranscript && !voice.isSpeaking && !isThinking && (
                <Text style={[styles.listeningTranscript, largeText && { fontSize: 16 }]}>
                  “{voice.interimTranscript}”
                </Text>
              )}
            </View>

            {voice.isSpeaking ? (
              <TouchableOpacity
                style={styles.statusActionPill}
                onPress={() => {
                  unlockWebAudio();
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
                onPress={() => {
                  unlockWebAudio();
                  handlePauseInteractive();
                }}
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

      <NegotiationBridgeModal
        visible={showTradeBridge}
        uiLang={selectedLang}
        initialBuyerLang={bridgeInitialBuyerLang}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        userLocation={userLocation}
        onDealSaved={() => {
          onFinanceSaved?.();
          void refreshSavedStrip();
        }}
        onClose={() => setShowTradeBridge(false)}
      />

      <SafeHarvestPassportModal
        visible={showPassportModal}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops}
        initialCropName={passportInitialCrop}
        t={copy[appLanguage]}
        language={appLanguage}
        onClose={() => setShowPassportModal(false)}
        onError={(msg) => showBanner('error', msg)}
      />

      <DairyShieldModal
        visible={showDairyShield}
        isMobile={isMobile}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        farmProfile={farmProfile}
        userLocation={userLocation}
        initialTab={dairyShieldInitialTab}
        onClose={() => {
          setShowDairyShield(false);
          setDairyShieldInitialTab(undefined);
        }}
        onDataChanged={() => {
          onFinanceSaved?.();
          void refreshSavedStrip();
        }}
      />

      <WholesaleProcurementModal
        visible={showWholesaleHub}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        initialTab={wholesaleInitialTab}
        initialPoVoiceText={wholesaleInitialPoText}
        initialOpenFarmerBroadcast={wholesaleInitialFarmerOffer}
        onOpenInQuickBill={(prefill) => {
          setShowWholesaleHub(false);
          onOpenQuickBillWithPrefill?.(prefill);
        }}
        onClose={() => {
          setShowWholesaleHub(false);
          setWholesaleInitialPoText(undefined);
          setWholesaleInitialFarmerOffer(false);
        }}
      />

      <SmartAlarmsModal
        visible={showSmartAlarms}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        activeVaaniRole={selectedRole}
        onClose={() => setShowSmartAlarms(false)}
      />

      {/* Authenticated B2B Wholesale-to-Retailer Rate Bridge (strictly isolated from Customer role) */}
      {(selectedRole === 'retail' || selectedRole === 'wholesaler') && (
        <GallaSummaryModal
          visible={showB2bRateBridge}
          isMobile={isMobile}
          db={db}
          ownerId={ownerId}
          workspaceId={workspaceId}
          workspaceName={workspaceName || farmProfile?.shopName || farmProfile?.farmName || 'Shop'}
          farmProfile={farmProfile}
          t={copy[appLanguage] || langCtx.t}
          language={appLanguage}
          initialSection="wholesale_bridge"
          initialBridgeRole={selectedRole === 'wholesaler' ? 'wholesaler' : 'retailer'}
          onClose={() => setShowB2bRateBridge(false)}
          onError={(msg) => onShowAlert?.(wholesaleBridgeUi.gallaTabB2bRates, msg)}
        />
      )}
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
  tradeBridgePill: {
    backgroundColor: '#0D47A1',
    borderColor: '#0D47A1',
  },
  b2bRatesPill: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  dairyShieldPill: {
    backgroundColor: '#0E7490',
    borderColor: '#0E7490',
  },
  dairyWarnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
  },
  dairyWarnBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: '#991B1B',
  },
  safeHarvestCard: {
    marginTop: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  safeHarvestCardWarn: {
    backgroundColor: '#FFF5F5',
    borderColor: '#EF9A9A',
  },
  safeHarvestCardSafe: {
    backgroundColor: '#EDF8EE',
    borderColor: '#81C784',
  },
  buyerPassportWrap: {
    marginTop: 2,
    gap: 6,
  },
  buyerPassportLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: INK,
  },
  buyerPassportPills: {
    flexDirection: 'row',
    gap: 6,
  },
  buyerPassportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#B9D8BE',
  },
  buyerPassportPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRIMARY_GREEN,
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
  phase2Card: {
    backgroundColor: '#F6FBF7',
    borderWidth: 1.2,
    borderColor: '#A9D6B0',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  kpiBox: {
    flex: 1,
    minWidth: 86,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E8D9',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 2,
  },
  kpiBoxGood: {
    backgroundColor: '#EDF8EE',
    borderColor: '#81C784',
  },
  kpiBoxWarn: {
    backgroundColor: '#FFF8E1',
    borderColor: '#FFCC80',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  kpiValue: {
    fontSize: 14,
    fontWeight: '900',
    color: INK,
  },
  glutRiskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  glutRiskPillText: {
    fontSize: 11,
    fontWeight: '900',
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
  khataUpiWrap: {
    marginTop: 8,
    gap: 8,
  },
  khataUpiToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  khataUpiToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  khataZeroFeePill: {
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  khataZeroFeePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803D',
  },
  khataUpiQrBox: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  khataUpiIdText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  khataUpiHintText: {
    fontSize: 11,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 15,
  },
  vetCall1962Btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#B91C1C',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  vetClinicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2ECE4',
    borderRadius: 10,
    padding: 9,
  },
  vetClinicName: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  vetClinicMeta: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
  },
  vetMiniCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  vetMiniCallText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  vetMiniDirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  vetMiniDirText: {
    color: PRIMARY_GREEN,
    fontSize: 11,
    fontWeight: '800',
  },
  irrVerdictPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  irrVerdictText: {
    fontSize: 13,
    fontWeight: '900',
    flex: 1,
  },
  irrMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  irrMetricChip: {
    flex: 1,
    minWidth: 68,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 9,
    paddingVertical: 6,
    paddingHorizontal: 7,
    alignItems: 'center',
  },
  irrMetricLbl: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  irrMetricVal: {
    fontSize: 13,
    fontWeight: '900',
    color: INK,
    marginTop: 1,
  },
  vaaniThiPill: {
    width: 54,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  liveAlarmBanner: {
    marginTop: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
  },
  liveAlarmTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveAlarmHeading: {
    fontSize: 12,
    fontWeight: '900',
    color: '#92400E',
    flex: 1,
  },
  liveAlarmBody: {
    fontSize: 12,
    color: INK,
    lineHeight: 17,
  },
  liveAlarmActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  liveAlarmSpeakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  liveAlarmSpeakText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  liveAlarmDismissBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  liveAlarmDismissText: {
    color: INK,
    fontSize: 11,
    fontWeight: '700',
  },
  pulseDrawerWrap: {
    marginTop: 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DEC8',
    borderRadius: 12,
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 9,
    gap: 7,
  },
  pulseDrawerWrapCollapsed: {
    backgroundColor: '#F3FAF4',
    borderColor: '#B8D9BC',
    paddingBottom: 6,
    gap: 0,
  },
  pulseDrawerGripArea: {
    gap: 3,
  },
  pulseDrawerGripBar: {
    alignSelf: 'center',
    width: 34,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#B5D3B9',
    marginBottom: 1,
  },
  pulseDrawerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pulseDrawerHeaderHit: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 2,
  },
  pulseHeaderTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: PRIMARY_GREEN,
  },
  pulseStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C4DFC8',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: '100%',
  },
  pulseStatusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  pulseChevronToggleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E3F3E6',
    borderWidth: 1,
    borderColor: '#A9D3B0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pulseChevronToggleBtnOpen: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  pulseDrawerBody: {
    borderTopWidth: 1,
    borderTopColor: '#E4EFE5',
    paddingTop: 7,
    gap: 7,
  },
  pulseDrawerSection: {
    gap: 6,
  },
  pulseHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  pulseBriefBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pulseBriefBtnActive: {
    backgroundColor: DANGER,
  },
  pulseBriefBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pulseAlarmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pulseAlarmBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  pulseAlarmBadge: {
    backgroundColor: PRIMARY_GREEN,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  pulseAlarmBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  pulseTilesRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  pulseTileCard: {
    width: 132,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 2,
  },
  pulseTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pulseTileLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: INK,
    flex: 1,
  },
  pulseTileValue: {
    fontSize: 13,
    fontWeight: '900',
    marginTop: 1,
  },
  pulseTileMeta: {
    fontSize: 10,
    fontWeight: '600',
    color: MUTED,
  },
  row1Wrap: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 6,
  },
  row1Identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  row1MetaBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  quickLangToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  quickLangToggleBtnActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  quickLangToggleText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  row1RightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  moreControlsBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F2F9F3',
    borderWidth: 1,
    borderColor: '#CFE3D2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreControlsBtnActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  secondaryTrayInner: {
    gap: 6,
    paddingVertical: 2,
  },
  langRowInner: {
    gap: 6,
    paddingVertical: 1,
  },
  enableSoundReplayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  enableSoundReplayBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  khataSplitHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  khataSplitLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  khataSplitSpeakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  khataSplitSpeakBtnActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  khataSplitSpeakText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  khataSplitInputRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 9,
    paddingHorizontal: 9,
    minHeight: 36,
  },
  khataSplitPrefix: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  khataSplitInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
    paddingVertical: 5,
  },
  khataSplitPresetRow: {
    gap: 5,
    paddingVertical: 1,
  },
  khataSplitPresetChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  khataSplitPresetChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  khataSplitPresetText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  khataSplitPresetTextActive: {
    color: '#FFFFFF',
  },
  khataSplitSummaryRow: {
    width: '100%',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  khataSplitSummaryText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E3A8A',
    textAlign: 'center',
  },
  khataCashDoneBox: {
    width: '100%',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  khataCashDoneText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#14532D',
    textAlign: 'center',
  },
});
