import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { BsVaaniLogo } from './BsVaaniLogo';
import { VoiceLanguageBar } from './VoiceLanguageBar';
import { addFinanceEntry } from '../db/financeRepo';
import {
  getLocalizedBrandTitle,
  useActiveLanguage,
} from '../i18n/LanguageContext';
import { GREEN, INK, LIGHT_GREEN } from '../theme';
import { formatINR } from '../utils/format';
import {
  detectExplicitLanguageSwitch,
  detectUserLanguage,
  isStopListeningCommand,
} from '../vaani/languageDetector';
import {
  DEFAULT_VAANI_LOCATION,
  getUserLocation,
  getVaaniLangNativeBadge,
  loadCachedVaaniLocation,
  localizePlaceLabel,
} from '../vaani/locationService';
import { saveConfirmedKhataEntry } from '../vaani/khataWitness';
import { saveConfirmedMuddyHandsBundle } from '../vaani/muddyHandsBridge';
import {
  SuggestedFarmLogBundle,
  SuggestedFinanceEntry,
  SuggestedKhataEntry,
  VaaniLang,
  VaaniLocation,
} from '../vaani/types';
import {
  processVaaniQuery,
  processVaaniQueryInExactLanguage,
} from '../vaani/vaaniController';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import {
  stopAllVoiceActivity,
  unlockWebAudio,
  useVaaniVoice,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#1B5E20';

interface HomeVaaniCopy {
  tapToSpeak: string;
  stopBtn: string;
  listenBtn: string;
  savePrefix: string;
  listening: string;
  speaking: string;
  thinking: string;
  openFullChat: string;
  chipLogWork: string;
  chipLogWorkQuery: string;
  chipWeather: string;
  chipWeatherQuery: string;
  chipApmc: string;
  chipApmcQuery: string;
  saveDiaryFinance: string;
  savedDone: string;
  subtitle: string;
}

const HOME_VAANI_COPY: Record<VaaniLang, HomeVaaniCopy> = {
  'en-IN': {
    tapToSpeak: 'Tap to Speak',
    stopBtn: 'Stop',
    listenBtn: 'Listen',
    savePrefix: 'Save',
    listening: 'Listening… Speak your farm work or question',
    speaking: 'Speaking… Tap mic to interrupt',
    thinking: 'Checking…',
    openFullChat: 'Open Full Vaani Chat',
    chipLogWork: 'Log Farm Work',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'Live Weather',
    chipWeatherQuery: 'What is today’s live weather and spray window?',
    chipApmc: 'Nearby APMC',
    chipApmcQuery: 'Nearby APMC veg and fruit rates today',
    saveDiaryFinance: 'Save to Farm Diary & Finance',
    savedDone: 'Saved',
    subtitle: 'Smart Ear — Log farm work, weather, APMC & Khata by voice',
  },
  'kn-IN': {
    tapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿ',
    stopBtn: 'ನಿಲ್ಲಿಸಿ',
    listenBtn: 'ಕೇಳಿ',
    savePrefix: 'ಉಳಿಸಿ',
    listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ಕೃಷಿ ಕೆಲಸ ಅಥವಾ ಪ್ರಶ್ನೆ ಹೇಳಿ',
    speaking: 'ಮಾತನಾಡುತ್ತಿದೆ… ತಡೆಯಲು ಮೈಕ್ ಒತ್ತಿ',
    thinking: 'ಪರಿಶೀಲಿಸುತ್ತಿದೆ…',
    openFullChat: 'ಪೂರ್ಣ ವಾಣಿ ಚಾಟ್ ತೆರೆಯಿರಿ',
    chipLogWork: 'ಕೃಷಿ ಕೆಲಸ ದಾಖಲಿಸಿ',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'ಲೈವ್ ಹವಾಮಾನ',
    chipWeatherQuery: 'ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು ಔಷಧಿ ಸಿಂಪಡಣೆ ಸಮಯ ಹೇಗಿದೆ?',
    chipApmc: 'ಹತ್ತಿರದ ಎಪಿಎಂಸಿ',
    chipApmcQuery: 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ದರಗಳು',
    saveDiaryFinance: 'ಕೃಷಿ ಡೈರಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಿ',
    savedDone: 'ಉಳಿಸಲಾಗಿದೆ',
    subtitle: 'ಸ್ಮಾರ್ಟ್ ಇಯರ್ — ಧ್ವನಿಯಲ್ಲೇ ಕೃಷಿ ದಾಖಲೆ, ಹವಾಮಾನ, ಮಂಡಿ ದರ & ಖಾತಾ',
  },
  'kn-en': {
    tapToSpeak: 'Tap to Speak',
    stopBtn: 'Stop',
    listenBtn: 'Listen',
    savePrefix: 'Save',
    listening: 'Listening… Nimma krishi kelasa athava prashne heli',
    speaking: 'Speaking… Interrupt maadakke mic otti',
    thinking: 'Checking…',
    openFullChat: 'Open Full Vaani Chat',
    chipLogWork: 'Log Farm Work',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'Live Havamana',
    chipWeatherQuery: 'Indina havamana mattu spray window hege ide?',
    chipApmc: 'Hattirada APMC',
    chipApmcQuery: 'Nearby APMC veg and fruit rates today',
    saveDiaryFinance: 'Save to Farm Diary & Finance',
    savedDone: 'Saved!',
    subtitle: 'Smart Ear — Voice nalle Farm Log, Havamana, APMC & Khata',
  },
  'te-IN': {
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    stopBtn: 'ఆపు',
    listenBtn: 'వినండి',
    savePrefix: 'సేవ్',
    listening: 'వింటోంది… మీ వ్యవసాయ పని లేదా ప్రశ్న చెప్పండి',
    speaking: 'మాట్లాడుతోంది… ఆపడానికి మైక్ నొక్కండి',
    thinking: 'పరిశీలిస్తోంది…',
    openFullChat: 'పూర్తి వాణి చాట్ తెరవండి',
    chipLogWork: 'వ్యవసాయ పని నమోదు',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'లైవ్ వాతావరణం',
    chipWeatherQuery: 'ఈరోజు వాతావరణం మరియు పిచికారీ సమయం ఎలా ఉంది?',
    chipApmc: 'సమీప ఏపీఎంసీ',
    chipApmcQuery: 'సమీప మార్కెట్ ధరలు',
    saveDiaryFinance: 'డైరీ & ఫైనాన్స్‌లో సేవ్ చేయండి',
    savedDone: 'సేవ్ అయింది',
    subtitle: 'స్మార్ట్ ఇయర్ — వాయిస్‌తో డైరీ, వాతావరణం, మండీ ధరలు & ఖాతా',
  },
  'ta-IN': {
    tapToSpeak: 'பேச அழுத்தவும்',
    stopBtn: 'நிறுத்து',
    listenBtn: 'கேள்',
    savePrefix: 'சேமி',
    listening: 'கேட்கிறது… விவசாயப் பணி அல்லது கேள்வியைப் பேசுங்கள்',
    speaking: 'பேசுகிறது… நிறுத்த மைக்கை அழுத்தவும்',
    thinking: 'சரிபார்க்கிறது…',
    openFullChat: 'முழு வாணி உரையாடல் திற',
    chipLogWork: 'விவசாயப் பணி பதிவு',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'நேரடி வானிலை',
    chipWeatherQuery: 'இன்றைய வானிலை மற்றும் மருந்து தெளிப்பு நேரம் எப்படி உள்ளது?',
    chipApmc: 'அருகிலுள்ள சந்தை',
    chipApmcQuery: 'அருகிலுள்ள சந்தை விலைகள்',
    saveDiaryFinance: 'நாட்குறிப்பு & நிதியில் சேமி',
    savedDone: 'சேமிக்கப்பட்டது',
    subtitle: 'ஸ்மார்ட் இயர் — குரலில் பதிவு, வானிலை, சந்தை விலை & கணக்கு',
  },
  'ml-IN': {
    tapToSpeak: 'സംസാരിക്കാൻ ടാപ്പ്',
    stopBtn: 'നിർത്തുക',
    listenBtn: 'കേൾക്കുക',
    savePrefix: 'സേവ്',
    listening: 'കേൾക്കുന്നു… കൃഷി ജോലിയോ ചോദ്യമോ പറയൂ',
    speaking: 'സംസാരിക്കുന്നു… നിർത്താൻ മൈക്ക് ടാപ്പ് ചെയ്യുക',
    thinking: 'പരിശോധിക്കുന്നു…',
    openFullChat: 'പൂർണ്ണ വാണി ചാറ്റ് തുറക്കുക',
    chipLogWork: 'കൃഷി ജോലി രേഖപ്പെടുത്തൂ',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'തത്സമയ കാലാവസ്ഥ',
    chipWeatherQuery: 'ഇന്നത്തെ കാലാവസ്ഥയും സ്പ്രേ സമയവും എങ്ങനെയാണ്?',
    chipApmc: 'സമീപ മാർക്കറ്റ്',
    chipApmcQuery: 'സമീപ മാർക്കറ്റ് നിരക്കുകൾ',
    saveDiaryFinance: 'ഡയറി & ഫിനാൻസിൽ സേവ് ചെയ്യുക',
    savedDone: 'സേവ് ചെയ്തു',
    subtitle: 'സ്മാർട്ട് ഇയർ — ശബ്ദത്തിലൂടെ ഡയറി, കാലാവസ്ഥ, മാർക്കറ്റ് & ഖാത',
  },
  'hi-IN': {
    tapToSpeak: 'बोलने के लिए दबाएं',
    stopBtn: 'रोकें',
    listenBtn: 'सुनें',
    savePrefix: 'सेव',
    listening: 'सुन रही हूँ… खेत का काम या सवाल बोलें',
    speaking: 'बोल रही है… रोकने के लिए माइक दबाएं',
    thinking: 'जांच रही है…',
    openFullChat: 'पूरा वाणी चैट खोलें',
    chipLogWork: 'खेत काम दर्ज करें',
    chipLogWorkQuery: 'Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour',
    chipWeather: 'लाइव मौसम',
    chipWeatherQuery: 'आज का मौसम और छिड़काव का समय कैसा है?',
    chipApmc: 'नजदीकी मंडी',
    chipApmcQuery: 'नजदीकी मंडी भाव दिखाएं',
    saveDiaryFinance: 'डायरी व फाइनेंस में सेव करें',
    savedDone: 'सेव हो गया',
    subtitle: 'स्मार्ट ईयर — बोलकर डायरी, मौसम, मंडी भाव और खाता दर्ज करें',
  },
};

export interface HomeVaaniCardProps {
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  onOpenFullVaani: () => void;
  onOpenMuddyHandsModal?: () => void;
  onDataSaved?: () => void;
}

export function HomeVaaniCard({
  db,
  ownerId,
  workspaceId,
  onOpenFullVaani,
  onOpenMuddyHandsModal,
  onDataSaved,
}: HomeVaaniCardProps) {
  const langCtx = useActiveLanguage();
  const activeLang = langCtx.vaaniLang;
  const copyUi = HOME_VAANI_COPY[activeLang] || HOME_VAANI_COPY['en-IN'];
  const brandTitle = getLocalizedBrandTitle(langCtx.language, activeLang);

  const [location, setLocation] = useState<VaaniLocation>(DEFAULT_VAANI_LOCATION);
  const [isThinking, setIsThinking] = useState(false);
  const [lastAnswer, setLastAnswer] = useState<string>('');
  const [lastSourceQuery, setLastSourceQuery] = useState<string>('');
  const [lastAnswerLang, setLastAnswerLang] = useState<VaaniLang>(activeLang);
  const [pendingFarmLog, setPendingFarmLog] = useState<SuggestedFarmLogBundle | null>(null);
  const [pendingFinance, setPendingFinance] = useState<SuggestedFinanceEntry | null>(null);
  const [pendingKhata, setPendingKhata] = useState<SuggestedKhataEntry | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const [actionSaved, setActionSaved] = useState(false);

  const activeLangRef = useRef(activeLang);
  const locationRef = useRef(location);
  const prevHomeLangRef = useRef<VaaniLang>(activeLang);
  const runQueryRef = useRef<(text: string, opts?: { preserveSelectedLang?: boolean }) => Promise<void>>(
    async () => {}
  );

  useEffect(() => {
    activeLangRef.current = activeLang;
  }, [activeLang]);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const cached = await loadCachedVaaniLocation();
      if (alive && cached) setLocation(cached);
      const live = await getUserLocation();
      if (alive) setLocation(live);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const voice = useVaaniVoice({
    ownerId: 'home_vaani',
    lang: activeLang,
    speechRate: VAANI_RATE_NORMAL,
    liveTalkActive: false,
    onFinalTranscript: (transcript) => {
      void runQueryRef.current(transcript);
    },
  });

  const runQuery = useCallback(
    async (rawQuery: string, options?: { preserveSelectedLang?: boolean }) => {
      const clean = rawQuery.trim();
      if (!clean) return;
      if (isStopListeningCommand(clean)) {
        voice.stopAudio();
        voice.stopListening();
        return;
      }

      const preserveSelectedLang = Boolean(options?.preserveSelectedLang);
      const detected = preserveSelectedLang
        ? activeLangRef.current
        : detectExplicitLanguageSwitch(clean) ?? detectUserLanguage(clean, activeLangRef.current);
      if (!preserveSelectedLang && detected !== activeLangRef.current) {
        activeLangRef.current = detected;
        langCtx.setVaaniLang(detected);
      }

      setIsThinking(true);
      setActionSaved(false);
      setPendingFarmLog(null);
      setPendingFinance(null);
      setPendingKhata(null);

      try {
        const reply = preserveSelectedLang
          ? await processVaaniQueryInExactLanguage(
              clean,
              detected,
              { db, ownerId, workspaceId },
              locationRef.current
            )
          : await processVaaniQuery(
              clean,
              detected,
              { db, ownerId, workspaceId },
              locationRef.current
            );
        const replyLang = reply.replyLang ?? detected;
        setLastSourceQuery(clean);
        setLastAnswer(reply.text);
        setLastAnswerLang(replyLang);
        setPendingFarmLog(reply.suggestedFarmLog ?? null);
        setPendingFinance(reply.suggestedFinanceEntry ?? null);
        setPendingKhata(reply.suggestedKhataEntry ?? null);

        voice.speakMessage(
          `home-vaani-${Date.now()}`,
          formatTextForSpeech(reply.spokenText || reply.text, replyLang),
          replyLang,
          VAANI_RATE_NORMAL
        );
      } finally {
        setIsThinking(false);
      }
    },
    [db, langCtx, ownerId, voice, workspaceId]
  );

  // Re-localize lastAnswer preview immediately when the user switches language (without re-speaking)
  useEffect(() => {
    if (prevHomeLangRef.current === activeLang) return;
    prevHomeLangRef.current = activeLang;
    if (!lastSourceQuery) return;
    let alive = true;
    void processVaaniQueryInExactLanguage(
      lastSourceQuery,
      activeLang,
      { db, ownerId, workspaceId },
      locationRef.current,
      { skipSlotMutation: true }
    )
      .then((reply) => {
        if (!alive) return;
        setLastAnswer(reply.text);
        setLastAnswerLang(activeLang);
        setPendingFarmLog(reply.suggestedFarmLog ?? null);
        setPendingFinance(reply.suggestedFinanceEntry ?? null);
        setPendingKhata(reply.suggestedKhataEntry ?? null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeLang, db, lastSourceQuery, ownerId, workspaceId]);

  useEffect(() => {
    runQueryRef.current = runQuery;
  }, [runQuery]);

  const handleSavePendingAction = useCallback(async () => {
    unlockWebAudio();
    if (!db || savingAction || actionSaved) return;
    setSavingAction(true);
    try {
      if (pendingFarmLog) {
        await saveConfirmedMuddyHandsBundle(db, pendingFarmLog, ownerId, workspaceId);
      } else if (pendingFinance) {
        await addFinanceEntry(db, pendingFinance, ownerId, workspaceId);
      } else if (pendingKhata) {
        await saveConfirmedKhataEntry(db, pendingKhata, ownerId, workspaceId);
      }
      setActionSaved(true);
      onDataSaved?.();
      voice.speakMessage(
        `home-saved-${Date.now()}`,
        formatTextForSpeech(copyUi.savedDone, lastAnswerLang),
        lastAnswerLang,
        VAANI_RATE_NORMAL
      );
    } finally {
      setSavingAction(false);
    }
  }, [
    actionSaved,
    copyUi.savedDone,
    db,
    lastAnswerLang,
    onDataSaved,
    ownerId,
    pendingFarmLog,
    pendingFinance,
    pendingKhata,
    savingAction,
    voice,
    workspaceId,
  ]);

  const hasPendingSave = Boolean(pendingFarmLog || pendingFinance || pendingKhata);
  const localizedLocationLabel = localizePlaceLabel(
    location.placeName,
    location.district,
    location.state,
    activeLang
  );

  return (
    <View style={styles.card}>
      {/* Top Row: Brand Logo + Area/Language + Prominent Mic Button */}
      <View style={styles.topRow}>
        <BsVaaniLogo size={42} accessibilityLabel={brandTitle} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.brandTitle} numberOfLines={1}>
            {brandTitle}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons name="location-sharp" size={11} color="#C8F7C5" />
            <Text style={styles.metaText} numberOfLines={1}>
              {localizedLocationLabel} · {getVaaniLangNativeBadge(activeLang)}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.micBtn, voice.isListening && styles.micBtnListening]}
          onPress={() => {
            unlockWebAudio();
            void voice.toggleListening();
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={copyUi.tapToSpeak}
        >
          <Ionicons
            name={voice.isListening ? 'stop' : 'mic'}
            size={22}
            color={voice.isListening ? '#FFFFFF' : PRIMARY_GREEN}
          />
          <Text style={[styles.micBtnText, voice.isListening && { color: '#FFFFFF' }]}>
            {voice.isListening ? copyUi.stopBtn : copyUi.tapToSpeak}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.subtitle}>{copyUi.subtitle}</Text>

      <VoiceLanguageBar
        variant="dark"
        selectedLang={activeLang}
        onSelectLang={(next) => {
          unlockWebAudio();
          if (voice.isListening) {
            voice.stopListening();
          }
          if (voice.isSpeaking) {
            voice.stopAudio();
          }
          activeLangRef.current = next;
          langCtx.setVaaniLang(next);
        }}
        accessibilityLabel="Select BS Vaani voice language"
      />

      {/* Live Listening / Thinking / Speaking Preview */}
      {(voice.isListening || isThinking || voice.isSpeaking) && (
        <View style={styles.liveStrip}>
          {isThinking ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons
              name={voice.isSpeaking ? 'volume-high' : 'radio'}
              size={15}
              color="#FFE082"
            />
          )}
          <Text style={styles.liveStripText} numberOfLines={2}>
            {isThinking
              ? copyUi.thinking
              : voice.isSpeaking
                ? copyUi.speaking
                : voice.interimTranscript
                  ? `“${voice.interimTranscript}”`
                  : copyUi.listening}
          </Text>
          {voice.isSpeaking && (
            <TouchableOpacity
              style={styles.miniStopBtn}
              onPress={() => {
                unlockWebAudio();
                voice.stopAudio();
              }}
            >
              <Ionicons name="stop-circle" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Last Spoken Answer Preview + 1-Tap Save if Actionable */}
      {!!lastAnswer && (
        <View style={styles.answerBox}>
          <Text style={styles.answerText} numberOfLines={4}>
            {lastAnswer}
          </Text>
          <View style={styles.answerActions}>
            <TouchableOpacity
              style={styles.replayBtn}
              onPress={() => {
                unlockWebAudio();
                if (voice.isSpeaking) {
                  voice.stopAudio();
                } else {
                  voice.speakMessage(
                    `home-replay-${Date.now()}`,
                    formatTextForSpeech(lastAnswer, lastAnswerLang),
                    lastAnswerLang,
                    VAANI_RATE_NORMAL
                  );
                }
              }}
            >
              <Ionicons
                name={voice.isSpeaking ? 'stop-circle' : 'volume-high'}
                size={14}
                color={PRIMARY_GREEN}
              />
              <Text style={styles.replayBtnText}>
                {voice.isSpeaking ? copyUi.stopBtn : copyUi.listenBtn}
              </Text>
            </TouchableOpacity>

            {hasPendingSave && (
              <TouchableOpacity
                style={[styles.saveActionBtn, actionSaved && styles.saveActionBtnDone]}
                disabled={savingAction || actionSaved}
                onPress={() => void handleSavePendingAction()}
              >
                {savingAction ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={actionSaved ? 'checkmark-circle' : 'save-outline'}
                    size={14}
                    color="#FFFFFF"
                  />
                )}
                <Text style={styles.saveActionBtnText}>
                  {actionSaved
                    ? copyUi.savedDone
                    : pendingFinance
                      ? `${copyUi.savePrefix} ${formatINR(pendingFinance.amount)}`
                      : pendingKhata
                        ? `${copyUi.savePrefix} ${formatINR(pendingKhata.amount)}`
                        : copyUi.saveDiaryFinance}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* 3 Quick-Action Pills */}
      <View style={styles.chipsRow}>
        <TouchableOpacity
          style={styles.quickPill}
          onPress={() => {
            unlockWebAudio();
            void runQuery(copyUi.chipLogWorkQuery, { preserveSelectedLang: true });
          }}
        >
          <Ionicons name="create-outline" size={14} color="#FFFFFF" />
          <Text style={styles.quickPillText}>{copyUi.chipLogWork}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickPill}
          onPress={() => {
            unlockWebAudio();
            void runQuery(copyUi.chipWeatherQuery, { preserveSelectedLang: true });
          }}
        >
          <Ionicons name="partly-sunny-outline" size={14} color="#FFFFFF" />
          <Text style={styles.quickPillText}>{copyUi.chipWeather}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickPill}
          onPress={() => {
            unlockWebAudio();
            void runQuery(copyUi.chipApmcQuery, { preserveSelectedLang: true });
          }}
        >
          <Ionicons name="pricetag-outline" size={14} color="#FFFFFF" />
          <Text style={styles.quickPillText}>{copyUi.chipApmc}</Text>
        </TouchableOpacity>
      </View>

      {/* Footer: Open Full Vaani Chat + Optional Classic Muddy-Hands Modal */}
      <View style={styles.footerRow}>
        <TouchableOpacity
          style={styles.openFullBtn}
          onPress={() => {
            unlockWebAudio();
            stopAllVoiceActivity('home_vaani');
            onOpenFullVaani();
          }}
          accessibilityRole="button"
          accessibilityLabel={copyUi.openFullChat}
        >
          <Ionicons name="chatbubbles-outline" size={15} color={PRIMARY_GREEN} />
          <Text style={styles.openFullBtnText}>{copyUi.openFullChat}</Text>
          <Ionicons name="chevron-forward" size={15} color={PRIMARY_GREEN} />
        </TouchableOpacity>

        {onOpenMuddyHandsModal && (
          <TouchableOpacity
            style={styles.muddyShortcutBtn}
            onPress={() => {
              unlockWebAudio();
              onOpenMuddyHandsModal();
            }}
            accessibilityRole="button"
            accessibilityLabel="Muddy-Hands Voice Modal"
          >
            <Ionicons name="mic-outline" size={15} color="#DCFCE7" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#2E7D32',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  metaText: {
    color: '#C8F7C5',
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  micBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 22,
    flexShrink: 0,
  },
  micBtnListening: {
    backgroundColor: '#C62828',
  },
  micBtnText: {
    color: PRIMARY_GREEN,
    fontSize: 12,
    fontWeight: '900',
  },
  subtitle: {
    color: '#E2F5E4',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  liveStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  liveStripText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  miniStopBtn: {
    padding: 4,
  },
  answerBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 11,
    gap: 8,
  },
  answerText: {
    color: INK,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  answerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  replayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C2DEC6',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  replayBtnText: {
    color: PRIMARY_GREEN,
    fontSize: 11,
    fontWeight: '800',
  },
  saveActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  saveActionBtnDone: {
    backgroundColor: '#2E7D32',
  },
  saveActionBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  openFullBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  openFullBtnText: {
    color: PRIMARY_GREEN,
    fontSize: 12,
    fontWeight: '900',
  },
  muddyShortcutBtn: {
    width: 38,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
