import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { addEntry } from '../db/activitiesRepo';
import {
  createFarmWorker,
  createSprayLog,
  daysRemainingUntilSafeHarvest,
  listFarmWorkers,
  setSprayReminderScheduled,
  upsertWorkerAttendanceForDate,
} from '../db/farmOpsRepo';
import { addFinanceEntry } from '../db/financeRepo';
import type { Crop } from '../db/schema';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import {
  useActiveLanguage,
  type VoiceSpeechLocale,
} from '../i18n/LanguageContext';
import { scheduleSprayPhiNotification } from '../services/notifications';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { parseAmount, todayDateString } from '../utils/format';
import {
  parseMuddyHandsSentence,
  type SplitActionKind,
  type SplitDraftAction,
  type SplitLabourMode,
} from '../utils/voiceSplitter';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLang } from '../vaani/types';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  speakText,
  startVoiceListening,
  stopAllVoiceActivity,
  stopVoiceListening,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';
import { VoiceTextInput } from './FormField';
import {
  getVoiceLangLabel,
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from './VoiceLanguageBar';

const ACTION_KINDS: SplitActionKind[] = ['labour', 'spray', 'finance', 'diary'];
const LABOUR_MODES: SplitLabourMode[] = ['full', 'half', 'advance'];

function kindColor(kind: SplitActionKind): {
  bg: string;
  border: string;
  accent: string;
  icon: keyof typeof Ionicons.glyphMap;
} {
  switch (kind) {
    case 'labour':
      return {
        bg: '#fffbeb',
        border: '#fcd34d',
        accent: '#b45309',
        icon: 'people-outline',
      };
    case 'spray':
      return {
        bg: '#fef2f2',
        border: '#fca5a5',
        accent: '#dc2626',
        icon: 'shield-checkmark-outline',
      };
    case 'finance':
      return {
        bg: '#eff6ff',
        border: '#93c5fd',
        accent: '#1d4ed8',
        icon: 'wallet-outline',
      };
    default:
      return {
        bg: '#f0fdf4',
        border: '#86efac',
        accent: GREEN,
        icon: 'journal-outline',
      };
  }
}

export function MuddyHandsVoiceModal({
  visible,
  isMobile,
  db,
  ownerId,
  workspaceId,
  crops,
  autoStartListening = false,
  t,
  language,
  onSaved,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  crops?: Crop[];
  autoStartListening?: boolean;
  t: Copy;
  language: Language;
  onSaved?: () => void | Promise<void>;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const { vaaniLang, setVoiceLocale } = useActiveLanguage();
  useStopVoiceOnHide(visible);

  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const [transcript, setTranscript] = useState('');
  const [drafts, setDrafts] = useState<SplitDraftAction[]>([]);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [isListeningMain, setIsListeningMain] = useState(false);
  const [mainVoiceError, setMainVoiceError] = useState<string | null>(null);
  const [fieldVoiceStatus, setFieldVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const scrollRef = useRef<ScrollView>(null);
  const [pulse] = useState(() => new Animated.Value(1));
  const baseTranscriptRef = useRef('');
  const transcriptRef = useRef(transcript);
  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  const farmCropNames = useMemo(
    () => (crops ?? []).map(c => c.cropName).filter(Boolean),
    [crops]
  );

  const runParse = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) {
        setDrafts([]);
        return;
      }
      const parsed = parseMuddyHandsSentence(clean, {
        farmCropNames,
        date: todayDateString(),
        defaultChemicalLabel: t.muddyDefaultSprayChem,
      });
      setDrafts(parsed);
    },
    [farmCropNames, t.muddyDefaultSprayChem]
  );

  const handleTranscriptChange = useCallback(
    (next: string) => {
      setTranscript(next);
      setModalError('');
      setMainVoiceError(null);
      runParse(next);
    },
    [runParse]
  );

  const handleTranscriptChangeRef = useRef(handleTranscriptChange);
  useEffect(() => {
    handleTranscriptChangeRef.current = handleTranscriptChange;
  }, [handleTranscriptChange]);

  const stopMainListening = useCallback(() => {
    stopVoiceListening('muddy_hands_voice');
    setIsListeningMain(false);
  }, []);

  const startMainListening = useCallback(async () => {
    unlockWebAudio();
    setMainVoiceError(null);
    setModalError('');
    baseTranscriptRef.current = transcriptRef.current;
    setIsListeningMain(true);
    await startVoiceListening(
      voiceLangRef.current,
      (spoken, isFinal) => {
        const merged = mergeDictatedText(baseTranscriptRef.current, spoken, 'space');
        handleTranscriptChangeRef.current(merged);
        if (isFinal) {
          setIsListeningMain(false);
        }
      },
      () => {
        setIsListeningMain(false);
      },
      (err) => {
        setIsListeningMain(false);
        if (err) setMainVoiceError(err);
      },
      { ownerId: 'muddy_hands_voice' }
    );
  }, []);

  const toggleMainListening = useCallback(async () => {
    unlockWebAudio();
    if (isListeningMain) {
      stopMainListening();
    } else {
      await startMainListening();
    }
  }, [isListeningMain, startMainListening, stopMainListening]);

  const handleSelectVoiceLang = useCallback(
    (next: VaaniLang) => {
      unlockWebAudio();
      if (isListeningMain) {
        stopMainListening();
      }
      setVoiceLang(next);
      setVoiceLocale(resolveSttLocale(next) as VoiceSpeechLocale);
    },
    [isListeningMain, setVoiceLang, setVoiceLocale, stopMainListening]
  );

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('muddy_hands_voice');
      return;
    }
    const unreg = registerVoiceOwnerYield('muddy_hands_voice', () => {
      setIsListeningMain(false);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('muddy_hands_voice');
    };
  }, [visible]);

  const startListeningRef = useRef(startMainListening);
  useEffect(() => {
    startListeningRef.current = startMainListening;
  }, [startMainListening]);

  const autoStartFiredRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      autoStartFiredRef.current = false;
      return;
    }
    if (!autoStartListening || autoStartFiredRef.current) {
      return;
    }
    autoStartFiredRef.current = true;
    const timer = setTimeout(() => {
      void startListeningRef.current();
    }, 350);
    return () => clearTimeout(timer);
  }, [visible, autoStartListening]);

  useEffect(() => {
    if (!isListeningMain) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    anim.start();
    return () => {
      anim.stop();
      pulse.setValue(1);
    };
  }, [isListeningMain, pulse]);

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setModalError('');
      setMainVoiceError(null);
      setToastMsg('');
    }
  }

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3800);
  }, []);

  const exampleSentence = useMemo(() => {
    if (voiceLang === 'kn-IN') return t.muddyExampleKn;
    if (voiceLang === 'kn-en') {
      return 'Ramesh ge 500 rs coolie kotte, tomato ge neem spray maadide, fertilizer 1200 rs';
    }
    if (voiceLang === 'hi-IN') return t.muddyExampleHi;
    if (voiceLang === 'te-IN') {
      return 'రమేష్ కు 500 రూపాయలు కూలి ఇచ్చాను మరియు టమాటా కు స్ప్రే చేశాను మరియు ఎరువులు 1200 రూపాయలు';
    }
    if (voiceLang === 'ta-IN') {
      return 'ரமேஷுக்கு 500 ரூபாய் கூலி கொடுத்தேன் மற்றும் தக்காளிக்கு மருந்து தெளித்தேன் மற்றும் உரம் 1200 ரூபாய்';
    }
    if (voiceLang === 'ml-IN') {
      return 'രമേശിന് 500 രൂപ കൂലി കൊടുത്തു കൂടാതെ തക്കാളിക്ക് മരുന്ന് തളിച്ചു കൂടാതെ വളം 1200 രൂപ';
    }
    return t.muddyExampleEn;
  }, [voiceLang, t.muddyExampleEn, t.muddyExampleHi, t.muddyExampleKn]);

  function kindLabel(kind: SplitActionKind): string {
    if (kind === 'labour') return t.muddyKindLabour;
    if (kind === 'spray') return t.muddyKindSpray;
    if (kind === 'finance') return t.muddyKindFinance;
    return t.muddyKindDiary;
  }

  function labourModeLabel(mode: SplitLabourMode): string {
    if (mode === 'half') return t.labourHalfDay;
    if (mode === 'advance') return t.muddyModeAdvance;
    return t.labourFullDay;
  }

  function updateDraft(id: string, updater: (item: SplitDraftAction) => SplitDraftAction) {
    setDrafts(prev => prev.map(item => (item.id === id ? updater(item) : item)));
  }

  function switchDraftKind(item: SplitDraftAction, nextKind: SplitActionKind) {
    if (item.kind === nextKind) return;
    const today = todayDateString();
    const raw = item.rawClause || item.note || '';
    const existingAmount =
      item.kind === 'labour' || item.kind === 'finance' ? item.amount : '';

    let converted: SplitDraftAction;
    if (nextKind === 'labour') {
      converted = {
        id: item.id,
        kind: 'labour',
        rawClause: raw,
        workerName: '',
        amount: existingAmount,
        mode: 'full',
        date: today,
        note: item.note,
      };
    } else if (nextKind === 'spray') {
      converted = {
        id: item.id,
        kind: 'spray',
        rawClause: raw,
        cropName: '',
        chemicalName: t.muddyDefaultSprayChem,
        phiDays: '7',
        date: today,
        note: item.note,
      };
    } else if (nextKind === 'finance') {
      converted = {
        id: item.id,
        kind: 'finance',
        rawClause: raw,
        financeType: 'expense',
        category: 'Other',
        amount: existingAmount,
        date: today,
        note: item.note,
      };
    } else {
      converted = {
        id: item.id,
        kind: 'diary',
        rawClause: raw,
        title: raw.slice(0, 64),
        category: 'General',
        note: item.note,
      };
    }
    updateDraft(item.id, () => converted);
  }

  function removeDraft(id: string) {
    setDrafts(prev => prev.filter(item => item.id !== id));
  }

  async function handleSaveAll() {
    setModalError('');
    if (!db) {
      setModalError(t.farmOpsLoadError);
      return;
    }
    if (drafts.length === 0) {
      setModalError(t.muddyErrEmpty);
      return;
    }

    // Validate every card before saving
    for (let i = 0; i < drafts.length; i += 1) {
      const card = drafts[i];
      if (card.kind === 'labour') {
        if (!card.workerName.trim()) {
          setModalError(t.muddyErrWorkerName.replace('{num}', String(i + 1)));
          return;
        }
        const amt = parseAmount(card.amount.replace(/,/g, ''));
        if (amt === null || amt < 0) {
          setModalError(t.muddyErrAmount.replace('{num}', String(i + 1)));
          return;
        }
      } else if (card.kind === 'spray') {
        if (!card.cropName.trim()) {
          setModalError(t.muddyErrCropName.replace('{num}', String(i + 1)));
          return;
        }
      } else if (card.kind === 'finance') {
        const amt = parseAmount(card.amount.replace(/,/g, ''));
        if (!amt || amt <= 0) {
          setModalError(t.muddyErrAmount.replace('{num}', String(i + 1)));
          return;
        }
      } else if (card.kind === 'diary') {
        if (!card.title.trim()) {
          setModalError(t.muddyErrTitle.replace('{num}', String(i + 1)));
          return;
        }
      }
    }

    setSaving(true);
    try {
      const safeWs = workspaceId?.trim() || 'default';
      let existingWorkers = await listFarmWorkers(db, safeWs).catch(() => []);
      let savedCount = 0;

      for (const card of drafts) {
        if (card.kind === 'labour') {
          const cleanName = card.workerName.trim();
          const amt = parseAmount(card.amount.replace(/,/g, '')) ?? 0;
          let worker = existingWorkers.find(
            w => w.name.trim().toLowerCase() === cleanName.toLowerCase()
          );
          if (!worker) {
            const inferredDailyWage =
              card.mode === 'half' && amt > 0 ? amt * 2 : amt > 0 ? amt : 500;
            worker = await createFarmWorker(
              db,
              { name: cleanName, dailyWage: inferredDailyWage },
              safeWs
            );
            existingWorkers = [worker, ...existingWorkers];
          }
          await upsertWorkerAttendanceForDate(db, {
            workerId: worker.id,
            date: card.date || todayDateString(),
            status: card.mode === 'half' ? 'half' : 'full',
            advancePaid: card.mode === 'advance' ? amt : 0,
            note: card.note.trim() || null,
          });
          savedCount += 1;
        } else if (card.kind === 'spray') {
          const parsedPhi = Number.parseInt(card.phiDays.trim(), 10);
          const phiDays =
            Number.isFinite(parsedPhi) && parsedPhi >= 0 && parsedPhi <= 180 ? parsedPhi : 7;
          const createdSpray = await createSprayLog(
            db,
            {
              cropName: card.cropName.trim(),
              chemicalName: card.chemicalName.trim() || t.muddyDefaultSprayChem,
              sprayDate: card.date || todayDateString(),
              phiDays,
              reminderScheduled: false,
              note: card.note.trim() || null,
            },
            safeWs
          );
          if (phiDays > 0 && daysRemainingUntilSafeHarvest(createdSpray.safeHarvestDate) > 0) {
            const scheduled = await scheduleSprayPhiNotification(createdSpray, language, t).catch(
              () => false
            );
            if (scheduled) {
              await setSprayReminderScheduled(db, createdSpray.id, true).catch(() => {});
            }
          }
          savedCount += 1;
        } else if (card.kind === 'finance') {
          const amt = parseAmount(card.amount.replace(/,/g, '')) ?? 0;
          await addFinanceEntry(
            db,
            {
              type: card.financeType,
              amount: amt,
              category: card.category.trim() || 'Other',
              date: card.date || todayDateString(),
              notes: card.note.trim(),
            },
            ownerId,
            safeWs
          );
          savedCount += 1;
        } else {
          await addEntry(
            db,
            {
              title: card.title.trim(),
              category: card.category.trim() || 'General',
              note: card.note.trim(),
              plotId: null,
              cropId: null,
            },
            ownerId,
            safeWs
          );
          savedCount += 1;
        }
      }

      if (onSaved) {
        await Promise.resolve(onSaved()).catch(() => {});
      }

      setTranscript('');
      setDrafts([]);
      const savedMsg = t.muddySavedAllToast.replace('{count}', String(savedCount));
      showToast(savedMsg);
      const targetLang = voiceLangRef.current;
      speakText(
        formatTextForSpeech(savedMsg, targetLang),
        targetLang,
        undefined,
        VAANI_RATE_NORMAL,
        'muddy_hands_voice'
      );
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t.farmOpsSaveError;
      setModalError(msg);
      onError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        stopAllVoiceActivity('muddy_hands_voice');
        setIsListeningMain(false);
        onClose();
      }}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: topInset + 10 }]}>
          <TouchableOpacity
            onPress={() => {
              stopAllVoiceActivity('muddy_hands_voice');
              setIsListeningMain(false);
              onClose();
            }}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t.muddyTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.muddySubtitle}
            </Text>
          </View>
          <View style={styles.headerBadge}>
            <Ionicons name="mic" size={14} color="#fff" />
            <Text style={styles.headerBadgeText}>{getVoiceLangLabel(voiceLang)}</Text>
          </View>
        </View>

        {toastMsg ? (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={18} color={GREEN} />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        ) : null}

        {modalError || mainVoiceError || fieldVoiceStatus.errorMessage ? (
          <View style={styles.errorBar}>
            <Ionicons name="alert-circle" size={17} color="#991b1b" />
            <Text style={styles.errorBarText}>
              {modalError || mainVoiceError || fieldVoiceStatus.errorMessage}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setModalError('');
                setMainVoiceError(null);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={16} color="#991b1b" />
            </TouchableOpacity>
          </View>
        ) : null}

        {fieldVoiceStatus.isListening ? (
          <View style={styles.fieldListeningBar}>
            <Ionicons name="mic" size={15} color={GREEN} />
            <Text style={styles.fieldListeningText}>{fieldVoiceStatus.listeningLabel}</Text>
          </View>
        ) : null}

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Voice Hero Card: 7-Language PortableHorizontalBar + Big Muddy-Hands Mic Button */}
          <View style={styles.heroCard}>
            <Text style={styles.langBarLabel}>{t.muddySelectVoiceLang}</Text>
            <VoiceLanguageBar
              selectedLang={voiceLang}
              onSelectLang={handleSelectVoiceLang}
              accessibilityLabel={t.muddySelectVoiceLang}
            />

            <TouchableOpacity
              onPress={() => void toggleMainListening()}
              activeOpacity={0.85}
              style={[
                styles.bigMicBtn,
                isListeningMain && styles.bigMicBtnListening,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                isListeningMain ? t.muddyListeningStop : t.muddyTapToSpeak
              }
            >
              <Animated.View
                style={[
                  styles.bigMicCircle,
                  isListeningMain && styles.bigMicCircleListening,
                  { opacity: isListeningMain ? pulse : 1 },
                ]}
              >
                <Ionicons
                  name={isListeningMain ? 'mic' : 'mic-outline'}
                  size={34}
                  color="#fff"
                />
              </Animated.View>
              <Text
                style={[
                  styles.bigMicTitle,
                  isListeningMain && { color: '#991b1b' },
                ]}
              >
                {isListeningMain ? t.muddyListeningStop : t.muddyTapToSpeak}
              </Text>
              <Text style={styles.bigMicHint}>
                {isListeningMain
                  ? `${t.voiceListening} (${activeSttLocale})`
                  : t.muddySpeakOneSentenceHint}
              </Text>
            </TouchableOpacity>

            {/* Editable Full Sentence Box with VoiceTextInput */}
            <Text style={styles.fieldLabel}>{t.muddySpokenSentenceLabel}</Text>
            <VoiceTextInput
              value={transcript}
              onChangeText={handleTranscriptChange}
              placeholder={exampleSentence}
              multiline
              language={language}
              onStatusChange={setFieldVoiceStatus}
              inputStyle={{ minHeight: 54, textAlignVertical: 'top' }}
            />

            <View style={styles.exampleRow}>
              <TouchableOpacity
                onPress={() => handleTranscriptChange(exampleSentence)}
                style={styles.exampleChip}
                activeOpacity={0.8}
              >
                <Ionicons name="sparkles-outline" size={14} color={GREEN} />
                <Text style={styles.exampleChipText} numberOfLines={2}>
                  {t.muddyTryExampleBtn}: {exampleSentence}
                </Text>
              </TouchableOpacity>
              {transcript.trim().length > 0 ? (
                <TouchableOpacity
                  onPress={() => handleTranscriptChange('')}
                  style={styles.clearChip}
                >
                  <Ionicons name="trash-outline" size={14} color="#dc2626" />
                  <Text style={styles.clearChipText}>{t.muddyClearBtn}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Detected Multi-Action Draft Preview Cards */}
          {drafts.length > 0 ? (
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="layers-outline" size={18} color={GREEN} />
              <Text style={styles.sectionHeaderTitle}>
                {t.muddyDetectedCount.replace('{count}', String(drafts.length))}
              </Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="mic-circle-outline" size={38} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.muddyEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.muddyEmptySub}</Text>
            </View>
          )}

          {drafts.map((item, idx) => {
            const theme = kindColor(item.kind);
            return (
              <View
                key={item.id}
                style={[styles.draftCard, { borderColor: theme.border }]}
              >
                <View style={styles.draftTopRow}>
                  <View style={[styles.kindBadge, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                    <Ionicons name={theme.icon} size={15} color={theme.accent} />
                    <Text style={[styles.kindBadgeText, { color: theme.accent }]}>
                      #{idx + 1} · {kindLabel(item.kind)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => removeDraft(item.id)}
                    style={styles.removeBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Ionicons name="close-circle-outline" size={20} color="#dc2626" />
                  </TouchableOpacity>
                </View>

                {/* Reclassify Action Type Pills */}
                <View style={styles.reclassifyRow}>
                  {ACTION_KINDS.map(k => {
                    const active = item.kind === k;
                    return (
                      <TouchableOpacity
                        key={k}
                        onPress={() => switchDraftKind(item, k)}
                        style={[
                          styles.reclassifyPill,
                          active && styles.reclassifyPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.reclassifyText,
                            active && styles.reclassifyTextActive,
                          ]}
                        >
                          {kindLabel(k)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {item.kind === 'labour' ? (
                  <>
                    <View style={[styles.twoCol, isMobile && styles.twoColStack]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.labourWorkerNameLabel}</Text>
                        <VoiceTextInput
                          value={item.workerName}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'labour' ? { ...prev, workerName: val } : prev
                            )
                          }
                          placeholder={t.labourWorkerNamePlaceholder}
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.muddyAmountInrLabel}</Text>
                        <VoiceTextInput
                          value={item.amount}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'labour' ? { ...prev, amount: val } : prev
                            )
                          }
                          numericMode="decimal"
                          placeholder="500"
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>{t.muddyWageTypeLabel}</Text>
                    <View style={styles.segRow}>
                      {LABOUR_MODES.map(m => {
                        const active = item.mode === m;
                        return (
                          <TouchableOpacity
                            key={m}
                            onPress={() =>
                              updateDraft(item.id, prev =>
                                prev.kind === 'labour' ? { ...prev, mode: m } : prev
                              )
                            }
                            style={[styles.segBtn, active && styles.segBtnActive]}
                          >
                            <Text
                              style={[styles.segBtnText, active && styles.segBtnTextActive]}
                            >
                              {labourModeLabel(m)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
                    <VoiceTextInput
                      value={item.note}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'labour' ? { ...prev, note: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />
                  </>
                ) : item.kind === 'spray' ? (
                  <>
                    <View style={[styles.twoCol, isMobile && styles.twoColStack]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.cropOpCropNameLabel}</Text>
                        <VoiceTextInput
                          value={item.cropName}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'spray' ? { ...prev, cropName: val } : prev
                            )
                          }
                          placeholder={t.cropOpCropNamePlaceholder}
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.sprayPhiDaysLabel}</Text>
                        <VoiceTextInput
                          value={item.phiDays}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'spray' ? { ...prev, phiDays: val } : prev
                            )
                          }
                          numericMode="integer"
                          placeholder="7"
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>{t.sprayChemicalLabel}</Text>
                    <VoiceTextInput
                      value={item.chemicalName}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'spray' ? { ...prev, chemicalName: val } : prev
                        )
                      }
                      placeholder={t.sprayChemicalPlaceholder}
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />

                    <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
                    <VoiceTextInput
                      value={item.note}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'spray' ? { ...prev, note: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />
                  </>
                ) : item.kind === 'finance' ? (
                  <>
                    <View style={styles.segRow}>
                      {(['expense', 'income'] as const).map(ft => {
                        const active = item.financeType === ft;
                        return (
                          <TouchableOpacity
                            key={ft}
                            onPress={() =>
                              updateDraft(item.id, prev =>
                                prev.kind === 'finance' ? { ...prev, financeType: ft } : prev
                              )
                            }
                            style={[styles.segBtn, active && styles.segBtnActive]}
                          >
                            <Text
                              style={[styles.segBtnText, active && styles.segBtnTextActive]}
                            >
                              {ft === 'income' ? t.income : t.expenses}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View style={[styles.twoCol, isMobile && styles.twoColStack]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.category}</Text>
                        <VoiceTextInput
                          value={item.category}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'finance' ? { ...prev, category: val } : prev
                            )
                          }
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{t.muddyAmountInrLabel}</Text>
                        <VoiceTextInput
                          value={item.amount}
                          onChangeText={val =>
                            updateDraft(item.id, prev =>
                              prev.kind === 'finance' ? { ...prev, amount: val } : prev
                            )
                          }
                          numericMode="decimal"
                          placeholder="1200"
                          language={language}
                          onStatusChange={setFieldVoiceStatus}
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
                    <VoiceTextInput
                      value={item.note}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'finance' ? { ...prev, note: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>{t.muddyDiaryTitleLabel}</Text>
                    <VoiceTextInput
                      value={item.title}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'diary' ? { ...prev, title: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />

                    <Text style={styles.fieldLabel}>{t.category}</Text>
                    <VoiceTextInput
                      value={item.category}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'diary' ? { ...prev, category: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />

                    <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
                    <VoiceTextInput
                      value={item.note}
                      onChangeText={val =>
                        updateDraft(item.id, prev =>
                          prev.kind === 'diary' ? { ...prev, note: val } : prev
                        )
                      }
                      language={language}
                      onStatusChange={setFieldVoiceStatus}
                    />
                  </>
                )}
              </View>
            );
          })}

          {drafts.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                if (!saving) void handleSaveAll();
              }}
              style={[styles.saveAllBtn, saving && { opacity: 0.7 }]}
              activeOpacity={0.85}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="checkmark-done-outline" size={21} color="#fff" />
              )}
              <Text style={styles.saveAllBtnText}>
                {saving
                  ? t.saving
                  : t.muddySaveAllBtn.replace('{count}', String(drafts.length))}
              </Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1 },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: '#dcfce7', fontSize: 12, marginTop: 2 },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderBottomWidth: 1,
    borderBottomColor: '#bbf7d0',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  toastText: { color: GREEN, fontSize: 13, fontWeight: '800', flex: 1 },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fee2e2',
    borderBottomWidth: 1,
    borderBottomColor: '#fecaca',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorBarText: { color: '#991b1b', fontSize: 13, fontWeight: '700', flex: 1 },
  fieldListeningBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  fieldListeningText: { color: GREEN, fontSize: 12, fontWeight: '700', flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#d5e7d8',
    gap: 10,
  },
  langBarLabel: { fontSize: 12, fontWeight: '800', color: '#334155', textAlign: 'center' },
  langPillBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langPillBtn: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: '#f0f8f1',
    borderWidth: 1.5,
    borderColor: '#c8e6c9',
  },
  langPillBtnActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  langPillText: { fontSize: 14, fontWeight: '800', color: GREEN },
  langPillTextActive: { color: '#fff' },
  bigMicBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 2,
    borderColor: '#86efac',
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 8,
  },
  bigMicBtnListening: {
    backgroundColor: '#fef2f2',
    borderColor: '#f87171',
  },
  bigMicCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigMicCircleListening: {
    backgroundColor: '#dc2626',
  },
  bigMicTitle: { fontSize: 17, fontWeight: '900', color: GREEN, textAlign: 'center' },
  bigMicHint: { fontSize: 12, color: MUTED, textAlign: 'center', lineHeight: 17 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 2 },
  exampleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  exampleChip: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  exampleChipText: { fontSize: 11, fontWeight: '600', color: '#334155', flex: 1 },
  clearChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  clearChipText: { fontSize: 11, fontWeight: '800', color: '#dc2626' },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  sectionHeaderTitle: { fontSize: 14, fontWeight: '800', color: INK },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: INK, textAlign: 'center' },
  emptySub: { fontSize: 12, color: MUTED, textAlign: 'center', lineHeight: 18 },
  draftCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    gap: 8,
  },
  draftTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  kindBadgeText: { fontSize: 12, fontWeight: '800' },
  removeBtn: { padding: 2 },
  reclassifyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reclassifyPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  reclassifyPillActive: {
    backgroundColor: LIGHT_GREEN,
    borderColor: GREEN,
  },
  reclassifyText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  reclassifyTextActive: { color: GREEN, fontWeight: '800' },
  twoCol: { flexDirection: 'row', gap: 10 },
  twoColStack: { flexDirection: 'column' },
  segRow: { flexDirection: 'row', gap: 6 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  segBtnActive: { backgroundColor: GREEN, borderColor: GREEN },
  segBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  segBtnTextActive: { color: '#fff' },
  saveAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  saveAllBtnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
});
