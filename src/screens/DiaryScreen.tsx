import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  DimensionValue,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { EmptyState } from '../components/EmptyState';
import { FarmMusterModal } from '../components/FarmMusterModal';
import { GridList } from '../components/GridList';
import { ListCard } from '../components/ListCard';
import { PortableHorizontalBar } from '../components/PortableHorizontalBar';
import { SpraySafetyModal } from '../components/SpraySafetyModal';
import { TankMixGuardModal } from '../components/TankMixGuardModal';
import { subscribeDataChanged } from '../db/dataChangeBus';
import {
  computeCropBreakEvenSummary,
  detectBorewellDropoff,
  getActivePumpSession,
  getMusterSummaryByPerson,
  listMusterEntries,
  listRecentPumpLogs,
  startPumpSession,
  stopPumpSession,
  upsertBreakEvenTarget,
  type BorewellPumpLog,
  type FarmMusterEntry,
} from '../db/farmDiaryProRepo';
import { Crop, Entry, FarmProfile, Plot } from '../db/schema';
import { Copy, Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { saveAndScheduleSmartAlarm } from '../services/smartAlarmsService';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR, formatShortDate, todayDateString } from '../utils/format';
import {
  buildPowerSlotAlarmPayload,
  compareBreakEvenWithMandi,
  evaluateLiveSprayWindow,
  formatPumpElapsedHhmmss,
  type BreakEvenMandiComparison,
  type LiveSprayWindowVerdict,
} from '../vaani/farmDiaryProEngine';
import { getFarmDiaryProStrings } from '../vaani/farmDiaryProI18n';
import {
  DEFAULT_VAANI_LOCATION,
  getUserLocation,
  loadCachedVaaniLocation,
} from '../vaani/locationService';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import {
  registerVoiceOwnerYield,
  speakText,
  stopAllVoiceActivity,
  stopSpeaking,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#14532D';

export function DiaryScreen({
  t,
  language,
  lg,
  isMobile = true,
  gridColumns,
  cardWidth,
  db = null,
  ownerId = null,
  workspaceId = 'default',
  workspaceName,
  farmProfile,
  crops,
  plots,
  entries,
  onAddPress,
  onOpenVoiceLog,
  onEditEntry,
  onDeleteEntry,
  onError,
}: {
  t: Copy;
  language?: Language;
  lg: boolean;
  isMobile?: boolean;
  gridColumns: number;
  cardWidth: DimensionValue;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  workspaceId?: string;
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
  crops?: Crop[];
  plots?: Plot[];
  entries: Entry[];
  onAddPress: () => void;
  onOpenVoiceLog?: () => void;
  onEditEntry?: (entry: Entry) => void;
  onDeleteEntry: (id: number) => void;
  onError?: (message: string) => void;
}) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const { language: activeLanguage, vaaniLang } = useActiveLanguage();
  const effectiveLanguage = language ?? activeLanguage;
  const ui = getFarmDiaryProStrings(vaaniLang);
  const locale =
    effectiveLanguage === 'kn' ? 'kn-IN' : effectiveLanguage === 'hi' ? 'hi-IN' : 'en-IN';

  const [deckExpanded, setDeckExpanded] = useState(true);
  const [showSpraySafety, setShowSpraySafety] = useState(false);
  const [showTankMixModal, setShowTankMixModal] = useState(false);
  const [showMusterModal, setShowMusterModal] = useState(false);
  const [toast, setToast] = useState('');
  const [speakingCardKey, setSpeakingCardKey] = useState<string | null>(null);

  // Module 1: Break-Even state
  const [breakEvenList, setBreakEvenList] = useState<BreakEvenMandiComparison[]>([]);
  const [showTargetEditor, setShowTargetEditor] = useState(false);
  const [beCropName, setBeCropName] = useState(() => crops?.[0]?.cropName || '');
  const [bePlotName, setBePlotName] = useState(() => plots?.[0]?.name || '');
  const [beAreaAcres, setBeAreaAcres] = useState('1');
  const [beExpectedKg, setBeExpectedKg] = useState('4000');
  const [beExtraCost, setBeExtraCost] = useState('0');
  const [savingTarget, setSavingTarget] = useState(false);

  // Module 2: Live Spray-Wind Traffic Light state
  const [sprayWindow, setSprayWindow] = useState<LiveSprayWindowVerdict | null>(null);

  // Module 3: Muster summary state
  const [musterEntries, setMusterEntries] = useState<FarmMusterEntry[]>([]);

  // Module 4: Borewell & 3-Phase Pump state
  const [activePump, setActivePump] = useState<BorewellPumpLog | null>(null);
  const [pumpLogs, setPumpLogs] = useState<BorewellPumpLog[]>([]);
  const [selectedPlotName, setSelectedPlotName] = useState(() => plots?.[0]?.name || 'Plot 1');
  const [selectedPowerSlot, setSelectedPowerSlot] = useState('02:00 - 05:00');
  const [dryCutChecked, setDryCutChecked] = useState(false);
  const [pumpBusy, setPumpBusy] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const vaaniLangRef = useRef(vaaniLang);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    vaaniLangRef.current = vaaniLang;
  }, [vaaniLang]);

  const showToastMsg = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  // Voice Coordinator yield & cleanup on unmount
  useEffect(() => {
    const unreg = registerVoiceOwnerYield('farm_diary_pro', () => {
      setSpeakingCardKey(null);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('farm_diary_pro');
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Live 1-second timer tick while borewell pump is running
  useEffect(() => {
    if (!activePump) return;
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [activePump]);

  const loadCommandDeckData = useCallback(async () => {
    const loc =
      (await loadCachedVaaniLocation().catch(() => null)) ??
      (await getUserLocation().catch(() => DEFAULT_VAANI_LOCATION)) ??
      DEFAULT_VAANI_LOCATION;

    const [winVerdict, summaries, musters, curPump, logs] = await Promise.all([
      evaluateLiveSprayWindow(loc, vaaniLangRef.current).catch(() => null),
      db ? computeCropBreakEvenSummary(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
      db ? listMusterEntries(db, ownerId, workspaceId, 200).catch(() => []) : Promise.resolve([]),
      db ? getActivePumpSession(db, ownerId, workspaceId).catch(() => null) : Promise.resolve(null),
      db ? listRecentPumpLogs(db, ownerId, workspaceId, 25).catch(() => []) : Promise.resolve([]),
    ]);

    const comparisons = await Promise.all(
      summaries.slice(0, 4).map((s) => compareBreakEvenWithMandi(s, loc, vaaniLangRef.current))
    );

    return { winVerdict, comparisons, musters, curPump, logs };
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    let alive = true;
    const run = () => {
      void loadCommandDeckData().then((res) => {
        if (!alive) return;
        setSprayWindow(res.winVerdict);
        setBreakEvenList(res.comparisons);
        setMusterEntries(res.musters);
        setActivePump(res.curPump);
        setPumpLogs(res.logs);
      });
    };
    run();
    const unsub = subscribeDataChanged((scope) => {
      if (scope === 'activities' || scope === 'finance' || scope === 'backup' || scope === 'all') {
        run();
      }
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [loadCommandDeckData, vaaniLang]);

  const speakCard = useCallback(
    (cardKey: string, text: string) => {
      unlockWebAudio();
      if (speakingCardKey === cardKey) {
        stopSpeaking('farm_diary_pro');
        setSpeakingCardKey(null);
        return;
      }
      setSpeakingCardKey(cardKey);
      speakText(
        formatTextForSpeech(text, vaaniLang),
        vaaniLang,
        () => setSpeakingCardKey((cur) => (cur === cardKey ? null : cur)),
        VAANI_RATE_NORMAL,
        'farm_diary_pro'
      );
    },
    [speakingCardKey, vaaniLang]
  );

  const handleSaveBreakEvenTarget = async () => {
    if (!db) return;
    const cleanCrop = beCropName.trim();
    const yieldKg = Number(beExpectedKg);
    if (!cleanCrop || !Number.isFinite(yieldKg) || yieldKg <= 0) {
      onError?.(ui.cropNameLabel);
      return;
    }
    setSavingTarget(true);
    try {
      await upsertBreakEvenTarget(
        db,
        {
          cropName: cleanCrop,
          plotName: bePlotName.trim() || null,
          areaAcres: Math.max(0.1, Number(beAreaAcres) || 1),
          expectedYieldKg: yieldKg,
          manualExtraCost: Math.max(0, Number(beExtraCost) || 0),
        },
        ownerId,
        workspaceId
      );
      setShowTargetEditor(false);
      showToastMsg(ui.targetSavedToast);
    } finally {
      setSavingTarget(false);
    }
  };

  const handleTogglePump = async () => {
    if (!db || pumpBusy) return;
    unlockWebAudio();
    setPumpBusy(true);
    try {
      if (activePump) {
        const stopped = await stopPumpSession(
          db,
          activePump.id,
          { stoppedDueToDryRun: dryCutChecked },
          ownerId,
          workspaceId
        );
        setDryCutChecked(false);
        setActivePump(null);
        if (stopped) {
          showToastMsg(`${ui.pumpIdleBadge} · ${stopped.durationMinutes} ${ui.minutesShort}`);
        }
      } else {
        const started = await startPumpSession(
          db,
          {
            plotName: selectedPlotName,
            cropName: crops?.[0]?.cropName || null,
            powerSlotLabel: selectedPowerSlot,
          },
          ownerId,
          workspaceId
        );
        setActivePump(started);
        setNowTick(Date.now());
        showToastMsg(`${ui.pumpRunningBadge} · ${started.plotName}`);
      }
    } finally {
      setPumpBusy(false);
    }
  };

  const handleSetPowerSlotAlarm = async () => {
    if (!db) return;
    unlockWebAudio();
    const payload = buildPowerSlotAlarmPayload(selectedPowerSlot, selectedPlotName, vaaniLang);
    await saveAndScheduleSmartAlarm(db, payload, ownerId, workspaceId);
    showToastMsg(`${ui.powerAlarmSavedToast} (${payload.triggerTimeHhmm})`);
  };

  const musterSummaries = useMemo(() => getMusterSummaryByPerson(musterEntries), [musterEntries]);
  const unpaidMusterPeople = useMemo(
    () => musterSummaries.filter((p) => p.netPayable > 0),
    [musterSummaries]
  );
  const unpaidMusterTotal = useMemo(
    () => unpaidMusterPeople.reduce((s, p) => s + p.netPayable, 0),
    [unpaidMusterPeople]
  );
  const borewellDropoff = useMemo(
    () => detectBorewellDropoff(pumpLogs, selectedPlotName),
    [pumpLogs, selectedPlotName]
  );
  const todayIrrigationMinutes = useMemo(() => {
    const today = todayDateString();
    return pumpLogs
      .filter((l) => (l.startedAt || '').startsWith(today))
      .reduce((sum, l) => sum + (l.durationMinutes || 0), 0);
  }, [pumpLogs]);

  const plotOptions = useMemo(() => {
    const names = (plots ?? []).map((p) => p.name.trim()).filter(Boolean);
    return names.length > 0 ? names : ['Plot 1', 'Plot 2'];
  }, [plots]);

  const primaryBreakEven = breakEvenList[0] ?? null;

  return (
    <View style={[styles.rootWrap, isWide && styles.rootWrapWide]}>
      <Text style={[shared.pageTitle, lg && shared.pageTitleLg]}>{t.diary}</Text>
      <Text style={[shared.pageSubtitle, lg && shared.pageSubtitleLg]}>{t.diarySubtitle}</Text>

      {/* Fixed Muddy-Hands 1-Tap Quick-Log Bar (Zero Clipped Overlap on 360px & Desktop) */}
      <View style={styles.quickLogBarWrap}>
        <PortableHorizontalBar wrapOnDesktop>
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnPrimary]}
            onPress={onAddPress}
            accessibilityRole="button"
            accessibilityLabel={t.addActivity}
          >
            <Ionicons name="add-circle" size={16} color="#FFFFFF" />
            <Text style={styles.quickBtnPrimaryText}>{t.addActivity}</Text>
          </TouchableOpacity>

          {onOpenVoiceLog && (
            <TouchableOpacity
              style={styles.quickBtn}
              onPress={() => {
                unlockWebAudio();
                onOpenVoiceLog();
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.quickVoiceLog}
            >
              <Ionicons name="mic-outline" size={16} color={PRIMARY_GREEN} />
              <Text style={styles.quickBtnText}>{ui.quickVoiceLog}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => {
              unlockWebAudio();
              setShowTankMixModal(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={ui.quickSprayGuard}
          >
            <Ionicons name="flask-outline" size={16} color={PRIMARY_GREEN} />
            <Text style={styles.quickBtnText}>{ui.quickSprayGuard}</Text>
          </TouchableOpacity>

          {db && (
            <TouchableOpacity
              style={styles.quickBtn}
              onPress={() => {
                unlockWebAudio();
                setShowMusterModal(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={ui.quickMuster}
            >
              <Ionicons name="people-outline" size={16} color={PRIMARY_GREEN} />
              <Text style={styles.quickBtnText}>{ui.quickMuster}</Text>
            </TouchableOpacity>
          )}

          {db && (
            <TouchableOpacity
              style={[styles.quickBtn, activePump && styles.quickBtnAlert]}
              onPress={() => void handleTogglePump()}
              accessibilityRole="button"
              accessibilityLabel={ui.quickPumpTimer}
            >
              <Ionicons
                name={activePump ? 'stop-circle-outline' : 'water-outline'}
                size={16}
                color={activePump ? '#FFFFFF' : PRIMARY_GREEN}
              />
              <Text style={[styles.quickBtnText, activePump && { color: '#FFFFFF' }]}>
                {activePump ? ui.pumpStopBtn : ui.quickPumpTimer}
              </Text>
            </TouchableOpacity>
          )}

          {db && (
            <TouchableOpacity
              style={styles.quickBtnDanger}
              onPress={() => setShowSpraySafety(true)}
              accessibilityRole="button"
              accessibilityLabel={t.sprayBtnTitle}
            >
              <Ionicons name="shield-checkmark-outline" size={16} color="#DC2626" />
              <Text style={styles.quickBtnDangerText}>{t.sprayBtnTitle}</Text>
            </TouchableOpacity>
          )}
        </PortableHorizontalBar>
      </View>

      {!!toast && (
        <View style={styles.toastBox}>
          <Ionicons name="checkmark-circle" size={16} color={PRIMARY_GREEN} />
          <Text style={styles.toastText}>{toast}</Text>
          <TouchableOpacity onPress={() => setToast('')} hitSlop={8}>
            <Ionicons name="close" size={16} color={PRIMARY_GREEN} />
          </TouchableOpacity>
        </View>
      )}

      {/* Always-Useful Day-1 Farm Command Deck (4 Responsive Modules) */}
      <View style={styles.deckSection}>
        <TouchableOpacity
          style={styles.deckHeader}
          onPress={() => setDeckExpanded((prev) => !prev)}
          accessibilityRole="button"
        >
          <View style={styles.deckHeaderLeft}>
            <Ionicons name="grid-outline" size={17} color={PRIMARY_GREEN} />
            <Text style={styles.deckTitle}>{ui.commandDeckTitle}</Text>
          </View>
          <View style={styles.deckTogglePill}>
            <Text style={styles.deckToggleText}>
              {deckExpanded ? ui.collapseDeck : ui.expandDeck}
            </Text>
            <Ionicons
              name={deckExpanded ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={PRIMARY_GREEN}
            />
          </View>
        </TouchableOpacity>

        {deckExpanded && (
          <View style={[styles.deckGrid, isWide && styles.deckGridWide]}>
            {/* CARD 1: LIVE BREAK-EVEN METER */}
            <View style={[styles.deckCard, isWide && styles.deckCardHalf]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardTitleWrap}>
                  <Ionicons name="trending-up-outline" size={18} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{ui.breakEvenTitle}</Text>
                </View>
                <View style={styles.cardTopBtns}>
                  {primaryBreakEven && (
                    <TouchableOpacity
                      style={[
                        styles.iconPillBtn,
                        speakingCardKey === 'breakeven' && styles.iconPillBtnActive,
                      ]}
                      onPress={() => speakCard('breakeven', primaryBreakEven.spokenVerdict)}
                    >
                      <Ionicons
                        name={speakingCardKey === 'breakeven' ? 'stop-circle' : 'volume-high'}
                        size={14}
                        color={speakingCardKey === 'breakeven' ? '#FFFFFF' : PRIMARY_GREEN}
                      />
                      <Text
                        style={[
                          styles.iconPillText,
                          speakingCardKey === 'breakeven' && { color: '#FFFFFF' },
                        ]}
                      >
                        {speakingCardKey === 'breakeven' ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.iconPillBtn}
                    onPress={() => {
                      if (primaryBreakEven) {
                        setBeCropName(primaryBreakEven.summary.target.cropName);
                        setBePlotName(primaryBreakEven.summary.target.plotName || '');
                        setBeAreaAcres(String(primaryBreakEven.summary.target.areaAcres));
                        setBeExpectedKg(String(primaryBreakEven.summary.target.expectedYieldKg));
                        setBeExtraCost(String(primaryBreakEven.summary.target.manualExtraCost));
                      } else if (crops?.[0]?.cropName && !beCropName) {
                        setBeCropName(crops[0].cropName);
                      }
                      setShowTargetEditor((prev) => !prev);
                    }}
                  >
                    <Ionicons name="create-outline" size={14} color={PRIMARY_GREEN} />
                    <Text style={styles.iconPillText}>
                      {primaryBreakEven ? ui.editTargetBtn : ui.setTargetBtn}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {!primaryBreakEven ? (
                <Text style={styles.cardHint}>{ui.breakEvenEmptyHint}</Text>
              ) : (
                <View style={{ gap: 8 }}>
                  <View style={styles.metricRow}>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.costPerKgLabel}</Text>
                      <Text style={styles.metricVal}>{formatINR(primaryBreakEven.costPerKg)}</Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.mandiRateLabel}</Text>
                      <Text style={[styles.metricVal, { color: PRIMARY_GREEN }]}>
                        {primaryBreakEven.mandiRatePerKg != null
                          ? formatINR(primaryBreakEven.mandiRatePerKg)
                          : '—'}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.marginLabel}</Text>
                      <Text
                        style={[
                          styles.metricVal,
                          {
                            color:
                              primaryBreakEven.status === 'loss'
                                ? DANGER
                                : primaryBreakEven.status === 'tight'
                                  ? '#B45309'
                                  : PRIMARY_GREEN,
                          },
                        ]}
                      >
                        {primaryBreakEven.marginPerKg != null
                          ? `${primaryBreakEven.marginPerKg >= 0 ? '+' : ''}${formatINR(primaryBreakEven.marginPerKg)}`
                          : '—'}
                      </Text>
                    </View>
                  </View>

                  {/* Visual Margin Progress Bar */}
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(
                            100,
                            Math.max(
                              12,
                              primaryBreakEven.mandiRatePerKg && primaryBreakEven.mandiRatePerKg > 0
                                ? Math.round(
                                    (primaryBreakEven.costPerKg / primaryBreakEven.mandiRatePerKg) *
                                      100
                                  )
                                : 45
                            )
                          )}%`,
                          backgroundColor:
                            primaryBreakEven.status === 'loss'
                              ? DANGER
                              : primaryBreakEven.status === 'tight'
                                ? '#D97706'
                                : PRIMARY_GREEN,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.cardFooterRow}>
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {primaryBreakEven.cropDisplayName} · {ui.totalSpentLabel}{' '}
                      {formatINR(primaryBreakEven.summary.totalCost)} /{' '}
                      {primaryBreakEven.summary.expectedYieldKg} kg
                    </Text>
                    {primaryBreakEven.status !== 'no_rate' && (
                      <View
                        style={[
                          styles.statusBadge,
                          primaryBreakEven.status === 'loss'
                            ? styles.badgeRed
                            : primaryBreakEven.status === 'tight'
                              ? styles.badgeAmber
                              : styles.badgeGreen,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            {
                              color:
                                primaryBreakEven.status === 'loss'
                                  ? DANGER
                                  : primaryBreakEven.status === 'tight'
                                    ? '#92400E'
                                    : PRIMARY_GREEN,
                            },
                          ]}
                        >
                          {primaryBreakEven.status === 'loss'
                            ? ui.statusLoss
                            : primaryBreakEven.status === 'tight'
                              ? ui.statusTight
                              : ui.statusProfit}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              )}

              {/* Inline Target Drawer */}
              {showTargetEditor && (
                <View style={styles.inlineDrawer}>
                  <TextInput
                    style={styles.drawerInput}
                    value={beCropName}
                    onChangeText={setBeCropName}
                    placeholder={ui.cropNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                  />
                  <View style={styles.drawerRow}>
                    <TextInput
                      style={[styles.drawerInput, { flex: 1 }]}
                      value={beExpectedKg}
                      onChangeText={setBeExpectedKg}
                      placeholder={ui.expectedYieldKgLabel}
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                    />
                    <TextInput
                      style={[styles.drawerInput, { flex: 1 }]}
                      value={beExtraCost}
                      onChangeText={setBeExtraCost}
                      placeholder={ui.extraCostLabel}
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={styles.drawerRow}>
                    <TouchableOpacity
                      style={styles.drawerSaveBtn}
                      onPress={() => void handleSaveBreakEvenTarget()}
                      disabled={savingTarget}
                    >
                      {savingTarget ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.drawerSaveText}>{ui.saveBtn}</Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.drawerCancelBtn}
                      onPress={() => setShowTargetEditor(false)}
                    >
                      <Text style={styles.drawerCancelText}>{ui.cancelBtn}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* CARD 2: LIVE SPRAY-WIND TRAFFIC LIGHT & TANK-MIX GUARD */}
            <View style={[styles.deckCard, isWide && styles.deckCardHalf]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardTitleWrap}>
                  <Ionicons name="flask-outline" size={18} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{ui.sprayGuardTitle}</Text>
                </View>
                {sprayWindow && (
                  <TouchableOpacity
                    style={[
                      styles.iconPillBtn,
                      speakingCardKey === 'spray' && styles.iconPillBtnActive,
                    ]}
                    onPress={() => speakCard('spray', sprayWindow.spokenVerdict)}
                  >
                    <Ionicons
                      name={speakingCardKey === 'spray' ? 'stop-circle' : 'volume-high'}
                      size={14}
                      color={speakingCardKey === 'spray' ? '#FFFFFF' : PRIMARY_GREEN}
                    />
                    <Text
                      style={[
                        styles.iconPillText,
                        speakingCardKey === 'spray' && { color: '#FFFFFF' },
                      ]}
                    >
                      {speakingCardKey === 'spray' ? ui.stopAudioBtn : ui.listenAloudBtn}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {sprayWindow ? (
                <>
                  <View
                    style={[
                      styles.trafficPill,
                      sprayWindow.level === 'RED'
                        ? styles.badgeRed
                        : sprayWindow.level === 'AMBER'
                          ? styles.badgeAmber
                          : styles.badgeGreen,
                    ]}
                  >
                    <Ionicons
                      name={
                        sprayWindow.level === 'RED'
                          ? 'close-circle'
                          : sprayWindow.level === 'AMBER'
                            ? 'warning'
                            : 'checkmark-circle'
                      }
                      size={17}
                      color={
                        sprayWindow.level === 'RED'
                          ? DANGER
                          : sprayWindow.level === 'AMBER'
                            ? '#B45309'
                            : PRIMARY_GREEN
                      }
                    />
                    <Text
                      style={[
                        styles.trafficLabel,
                        {
                          color:
                            sprayWindow.level === 'RED'
                              ? DANGER
                              : sprayWindow.level === 'AMBER'
                                ? '#92400E'
                                : PRIMARY_GREEN,
                        },
                      ]}
                    >
                      {sprayWindow.label} · {sprayWindow.locationLabel}
                    </Text>
                  </View>

                  <View style={styles.metricRow}>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.windLabel}</Text>
                      <Text style={styles.metricVal}>{sprayWindow.windKmh} km/h</Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.tempLabel}</Text>
                      <Text style={styles.metricVal}>{sprayWindow.tempC}°C</Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.metricLbl}>{ui.rain6hLabel}</Text>
                      <Text style={styles.metricVal}>{sprayWindow.rainProbNext6h}%</Text>
                    </View>
                  </View>

                  <Text style={styles.cardMeta}>{sprayWindow.advice}</Text>
                </>
              ) : (
                <ActivityIndicator size="small" color={PRIMARY_GREEN} />
              )}

              <TouchableOpacity
                style={styles.cardActionBtn}
                onPress={() => {
                  unlockWebAudio();
                  setShowTankMixModal(true);
                }}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color="#FFFFFF" />
                <Text style={styles.cardActionBtnText}>{ui.checkTankMixBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* CARD 3: CREW (COOLIE) & TRACTOR MUSTER */}
            <View style={[styles.deckCard, isWide && styles.deckCardHalf]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardTitleWrap}>
                  <Ionicons name="people-outline" size={18} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{ui.musterTitle}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>
                    {unpaidMusterPeople.length} {ui.musterWorkersLabel}
                  </Text>
                </View>
              </View>

              <View style={styles.musterHeroRow}>
                <View>
                  <Text style={styles.metricLbl}>{ui.musterUnpaidLabel}</Text>
                  <Text
                    style={[
                      styles.musterAmount,
                      unpaidMusterTotal === 0 && { color: PRIMARY_GREEN },
                    ]}
                  >
                    {formatINR(unpaidMusterTotal)}
                  </Text>
                </View>
                {unpaidMusterPeople[0] && (
                  <View style={styles.topDueChip}>
                    <Text style={styles.topDueName} numberOfLines={1}>
                      {unpaidMusterPeople[0].workerOrOwnerName}
                    </Text>
                    <Text style={styles.topDueAmt}>
                      {formatINR(unpaidMusterPeople[0].netPayable)}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.cardMeta}>
                {musterEntries.length > 0
                  ? `${musterEntries.length} · ${ui.musterModalSubtitle}`
                  : ui.noMusterYet}
              </Text>

              <TouchableOpacity
                style={styles.cardActionBtn}
                onPress={() => {
                  unlockWebAudio();
                  setShowMusterModal(true);
                }}
                disabled={!db}
              >
                <Ionicons name="clipboard-outline" size={16} color="#FFFFFF" />
                <Text style={styles.cardActionBtnText}>{ui.openMusterBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* CARD 4: BOREWELL & 3-PHASE PUMP TIMER */}
            <View style={[styles.deckCard, isWide && styles.deckCardHalf]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardTitleWrap}>
                  <Ionicons name="water-outline" size={18} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{ui.pumpTitle}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    activePump ? styles.badgeGreen : styles.badgeNeutral,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: activePump ? PRIMARY_GREEN : MUTED },
                    ]}
                  >
                    {activePump ? ui.pumpRunningBadge : ui.pumpIdleBadge}
                  </Text>
                </View>
              </View>

              {/* Plot Selector & Live Timer */}
              <PortableHorizontalBar>
                {plotOptions.map((pName) => {
                  const sel = selectedPlotName === pName;
                  return (
                    <TouchableOpacity
                      key={pName}
                      onPress={() => setSelectedPlotName(pName)}
                      style={[styles.miniChip, sel && styles.miniChipActive]}
                    >
                      <Text style={[styles.miniChipText, sel && styles.miniChipTextActive]}>
                        {pName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </PortableHorizontalBar>

              <View style={styles.pumpTimerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pumpClock}>
                    {activePump
                      ? formatPumpElapsedHhmmss(activePump.startedAt, nowTick)
                      : `${todayIrrigationMinutes} ${ui.minutesShort}`}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {activePump
                      ? `${activePump.plotName} · ${activePump.powerSlotLabel || selectedPowerSlot}`
                      : `${ui.todayIrrigationLabel}: ${todayIrrigationMinutes} ${ui.minutesShort}`}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.pumpToggleBtn, activePump && styles.pumpToggleBtnStop]}
                  onPress={() => void handleTogglePump()}
                  disabled={!db || pumpBusy}
                >
                  <Ionicons
                    name={activePump ? 'stop-circle' : 'play-circle'}
                    size={17}
                    color="#FFFFFF"
                  />
                  <Text style={styles.pumpToggleText}>
                    {activePump ? ui.pumpStopBtn : ui.pumpStartBtn}
                  </Text>
                </TouchableOpacity>
              </View>

              {activePump && (
                <TouchableOpacity
                  style={styles.dryCutRow}
                  onPress={() => setDryCutChecked((prev) => !prev)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: dryCutChecked }}
                >
                  <Ionicons
                    name={dryCutChecked ? 'checkbox' : 'square-outline'}
                    size={17}
                    color={dryCutChecked ? DANGER : MUTED}
                  />
                  <Text style={styles.dryCutText}>{ui.dryCutCheckboxLabel}</Text>
                </TouchableOpacity>
              )}

              {/* Borewell Drop-Off Health Indicator */}
              {borewellDropoff.hasDropoff ? (
                <View style={[styles.trafficPill, styles.badgeRed]}>
                  <Ionicons name="warning" size={15} color={DANGER} />
                  <Text style={[styles.cardMeta, { color: DANGER, flex: 1, fontWeight: '800' }]}>
                    {ui.borewellDropoffAlert.replace('{pct}', String(borewellDropoff.dropPct))}
                  </Text>
                </View>
              ) : (
                pumpLogs.length > 0 && (
                  <Text style={[styles.cardMeta, { color: PRIMARY_GREEN }]}>
                    {ui.borewellHealthyLabel} · {pumpLogs[0].plotName}: {pumpLogs[0].durationMinutes}{' '}
                    {ui.minutesShort}
                    {pumpLogs[0].stoppedDueToDryRun ? ` (${ui.dryCutBadge})` : ''}
                  </Text>
                )
              )}

              {/* 3-Phase Power Slot Presets + 1-Tap Alarm */}
              <View style={styles.powerSlotRow}>
                <PortableHorizontalBar>
                  {ui.powerSlotPresets.map((slot) => {
                    const sel = selectedPowerSlot === slot;
                    return (
                      <TouchableOpacity
                        key={slot}
                        onPress={() => setSelectedPowerSlot(slot)}
                        style={[styles.miniChip, sel && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, sel && styles.miniChipTextActive]}>
                          {slot}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </PortableHorizontalBar>
                <TouchableOpacity
                  style={styles.powerAlarmBtn}
                  onPress={() => void handleSetPowerSlotAlarm()}
                  disabled={!db}
                >
                  <Ionicons name="alarm-outline" size={14} color={PRIMARY_GREEN} />
                  <Text style={styles.powerAlarmBtnText}>{ui.setPowerAlarmBtn}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>

      {/* Existing Farm Activities Timeline */}
      {entries.length ? (
        <GridList
          items={entries}
          gridColumns={gridColumns}
          cardWidth={cardWidth}
          renderItem={(entry) => (
            <ListCard
              icon={<Ionicons name="journal-outline" size={20} color={GREEN} />}
              title={entry.title}
              meta={`${entry.category} · ${formatShortDate(entry.createdAt, locale)}`}
              note={entry.note}
              onPress={onEditEntry ? () => onEditEntry(entry) : undefined}
              onDelete={() => onDeleteEntry(entry.id)}
              lg={lg}
            />
          )}
        />
      ) : (
        <EmptyState title={t.noActivities} detail={t.startDiary} lg={lg} />
      )}

      {/* Modals */}
      <TankMixGuardModal
        visible={showTankMixModal}
        sprayWindow={sprayWindow}
        onClose={() => setShowTankMixModal(false)}
      />

      {db && (
        <FarmMusterModal
          visible={showMusterModal}
          db={db}
          ownerId={ownerId}
          workspaceId={workspaceId}
          farmName={farmProfile?.farmName || workspaceName || 'BS Diary'}
          onClose={() => setShowMusterModal(false)}
        />
      )}

      {db ? (
        <SpraySafetyModal
          visible={showSpraySafety}
          isMobile={isMobile}
          db={db}
          workspaceId={workspaceId}
          workspaceName={workspaceName}
          farmProfile={farmProfile}
          crops={crops}
          plots={plots}
          t={t}
          language={effectiveLanguage}
          onClose={() => setShowSpraySafety(false)}
          onError={(msg) => onError?.(msg)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rootWrap: {
    width: '100%',
    alignSelf: 'center',
  },
  rootWrapWide: {
    maxWidth: 1040,
  },
  quickLogBarWrap: {
    marginTop: 6,
    marginBottom: 14,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  quickBtnPrimary: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  quickBtnAlert: {
    backgroundColor: DANGER,
    borderColor: DANGER,
  },
  quickBtnDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  quickBtnPrimaryText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  quickBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  quickBtnDangerText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  toastText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  deckSection: {
    marginBottom: 16,
    gap: 10,
  },
  deckHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  deckHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deckTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: INK,
  },
  deckTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  deckToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  deckGrid: {
    gap: 12,
  },
  deckGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  deckCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#D8E8DB',
    padding: 14,
    gap: 10,
  },
  deckCardHalf: {
    width: '49%',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  cardTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: INK,
  },
  cardTopBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  iconPillBtnActive: {
    backgroundColor: DANGER,
    borderColor: DANGER,
  },
  iconPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  cardHint: {
    fontSize: 12.5,
    color: MUTED,
    lineHeight: 18,
  },
  cardMeta: {
    fontSize: 11.5,
    color: MUTED,
    lineHeight: 16,
    fontWeight: '600',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 7,
  },
  metricTile: {
    flex: 1,
    backgroundColor: '#F8FBF8',
    borderWidth: 1,
    borderColor: '#E3EFE5',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  metricLbl: {
    fontSize: 10.5,
    fontWeight: '700',
    color: MUTED,
  },
  metricVal: {
    fontSize: 14.5,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E6EFE8',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
  },
  statusBadge: {
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeGreen: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  badgeAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  badgeRed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  badgeNeutral: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  inlineDrawer: {
    backgroundColor: '#F8FBF8',
    borderWidth: 1,
    borderColor: '#D6E7D9',
    borderRadius: 11,
    padding: 10,
    gap: 8,
  },
  drawerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  drawerInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD9CE',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: INK,
  },
  drawerSaveBtn: {
    flex: 1,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: 'center',
  },
  drawerSaveText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  drawerCancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  drawerCancelText: {
    color: MUTED,
    fontSize: 12.5,
    fontWeight: '700',
  },
  trafficPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  trafficLabel: {
    fontSize: 12.5,
    fontWeight: '900',
    flex: 1,
  },
  cardActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 10,
    paddingVertical: 10,
  },
  cardActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
  },
  musterHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  musterAmount: {
    fontSize: 22,
    fontWeight: '900',
    color: '#B45309',
  },
  topDueChip: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 150,
  },
  topDueName: {
    fontSize: 11.5,
    fontWeight: '800',
    color: INK,
  },
  topDueAmt: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#B45309',
  },
  miniChip: {
    backgroundColor: '#F4FBF5',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  miniChipActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  miniChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  miniChipTextActive: {
    color: '#FFFFFF',
  },
  pumpTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pumpClock: {
    fontSize: 21,
    fontWeight: '900',
    color: PRIMARY_GREEN,
  },
  pumpToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pumpToggleBtnStop: {
    backgroundColor: DANGER,
  },
  pumpToggleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  dryCutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dryCutText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    flex: 1,
  },
  powerSlotRow: {
    gap: 7,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  powerAlarmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingVertical: 8,
  },
  powerAlarmBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
});
