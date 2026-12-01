import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import {
  addCropBatchEntry,
  computeCropBatchSummary,
  createCropBatch,
  deleteCropBatch,
  deleteCropBatchEntry,
  listAllWorkspaceBatchEntries,
  listCropBatches,
  updateCropBatchStatus,
  type CropBatch,
  type CropBatchAreaUnit,
  type CropBatchEntry,
  type CropBatchEntryType,
} from '../db/farmOpsRepo';
import type { Crop } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { extractSpokenPrice, sanitizeTypedPrice } from '../utils/billing';
import {
  formatINR,
  formatShortDate,
  isValidDateString,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton, VoiceTextInput } from './FormField';

type ExpenseCategoryKey = 'seeds' | 'fertilizer' | 'labour' | 'diesel' | 'transport' | 'other';

const EXPENSE_CATEGORIES: ExpenseCategoryKey[] = [
  'seeds',
  'fertilizer',
  'labour',
  'diesel',
  'transport',
  'other',
];

export function CropBreakEvenModal({
  visible,
  isMobile,
  db,
  workspaceId,
  crops,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  crops?: Crop[];
  t: Copy;
  language: Language;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';

  const [batches, setBatches] = useState<CropBatch[]>([]);
  const [entriesByBatch, setEntriesByBatch] = useState<Record<string, CropBatchEntry[]>>({});
  const [loading, setLoading] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [confirmDeleteBatchId, setConfirmDeleteBatchId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Create batch form state
  const [cropName, setCropName] = useState('');
  const [season, setSeason] = useState('');
  const [areaValueText, setAreaValueText] = useState('');
  const [areaUnit, setAreaUnit] = useState<CropBatchAreaUnit>('acre');
  const [expectedYieldText, setExpectedYieldText] = useState('');

  // Add entry form state
  const [entryType, setEntryType] = useState<CropBatchEntryType>('expense');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategoryKey>('seeds');
  const [entryAmountText, setEntryAmountText] = useState('');
  const [entryQtyKgText, setEntryQtyKgText] = useState('');
  const [entryDate, setEntryDate] = useState(todayDateString());
  const [entryNote, setEntryNote] = useState('');

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setSelectedBatchId(null);
      setConfirmDeleteBatchId(null);
      setFormError('');
      setEntryDate(todayDateString());
      if (db) setLoading(true);
    }
  }

  const refreshData = useCallback(async () => {
    if (!db) return;
    try {
      const [loadedBatches, loadedEntries] = await Promise.all([
        listCropBatches(db, workspaceId),
        listAllWorkspaceBatchEntries(db, workspaceId),
      ]);
      const grouped: Record<string, CropBatchEntry[]> = {};
      for (const entry of loadedEntries) {
        if (!grouped[entry.batchId]) grouped[entry.batchId] = [];
        grouped[entry.batchId].push(entry);
      }
      setBatches(loadedBatches);
      setEntriesByBatch(grouped);
      if (loadedBatches.length === 0) {
        setShowCreateForm(true);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsLoadError);
    } finally {
      setLoading(false);
    }
  }, [db, workspaceId, onError, t.farmOpsLoadError]);

  useEffect(() => {
    if (!visible || !db) return;
    let cancelled = false;
    Promise.all([
      listCropBatches(db, workspaceId),
      listAllWorkspaceBatchEntries(db, workspaceId),
    ])
      .then(([loadedBatches, loadedEntries]) => {
        if (cancelled) return;
        const grouped: Record<string, CropBatchEntry[]> = {};
        for (const entry of loadedEntries) {
          if (!grouped[entry.batchId]) grouped[entry.batchId] = [];
          grouped[entry.batchId].push(entry);
        }
        setBatches(loadedBatches);
        setEntriesByBatch(grouped);
        if (loadedBatches.length === 0) {
          setShowCreateForm(true);
        }
      })
      .catch(err => {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : t.farmOpsLoadError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, db, workspaceId, onError, t.farmOpsLoadError]);

  const cropQuickChips = useMemo(() => {
    const set = new Set<string>();
    const list: string[] = [];
    for (const c of crops ?? []) {
      const name = c.cropName.trim();
      if (name && !set.has(name.toLowerCase())) {
        set.add(name.toLowerCase());
        list.push(name);
      }
    }
    for (const veg of quickVegetableNames[language].slice(0, 8)) {
      if (!set.has(veg.toLowerCase())) {
        set.add(veg.toLowerCase());
        list.push(veg);
      }
    }
    return list.slice(0, 10);
  }, [crops, language]);

  const selectedBatch = useMemo(
    () => batches.find(b => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId]
  );

  const selectedEntries = useMemo(
    () => (selectedBatch ? entriesByBatch[selectedBatch.id] ?? [] : []),
    [selectedBatch, entriesByBatch]
  );

  const selectedSummary = useMemo(
    () => (selectedBatch ? computeCropBatchSummary(selectedBatch, selectedEntries) : null),
    [selectedBatch, selectedEntries]
  );

  const categoryLabel = useCallback(
    (key: string): string => {
      switch (key) {
        case 'seeds':
          return t.cropOpCatSeeds;
        case 'fertilizer':
          return t.cropOpCatFertilizer;
        case 'labour':
          return t.cropOpCatLabour;
        case 'diesel':
          return t.cropOpCatDiesel;
        case 'transport':
          return t.cropOpCatTransport;
        case 'other':
          return t.cropOpCatOther;
        case 'harvest_sale':
          return t.cropOpHarvestSale;
        default:
          return key || t.cropOpCatOther;
      }
    },
    [t]
  );

  const areaUnitLabel = useCallback(
    (unit: CropBatchAreaUnit) => (unit === 'gunta' ? t.cropOpUnitGunta : t.cropOpUnitAcre),
    [t.cropOpUnitAcre, t.cropOpUnitGunta]
  );

  const seasonPresets = useMemo(() => {
    const year = new Date().getFullYear();
    return [
      `${t.cropOpSeasonKharif} ${year}`,
      `${t.cropOpSeasonRabi} ${year}`,
      `${t.cropOpSeasonSummer} ${year}`,
    ];
  }, [t.cropOpSeasonKharif, t.cropOpSeasonRabi, t.cropOpSeasonSummer]);

  async function handleCreateBatch() {
    if (!db) return;
    setFormError('');
    const trimmedName = cropName.trim();
    if (!trimmedName) {
      setFormError(t.cropOpErrCropName);
      return;
    }
    const parsedArea = areaValueText.trim() ? parseAmount(areaValueText) : 0;
    if (areaValueText.trim() && (parsedArea === null || parsedArea < 0)) {
      setFormError(t.cropOpErrValidNumber);
      return;
    }
    const parsedYield = expectedYieldText.trim() ? parseAmount(expectedYieldText) : 0;
    if (expectedYieldText.trim() && (parsedYield === null || parsedYield < 0)) {
      setFormError(t.cropOpErrValidNumber);
      return;
    }

    setSaving(true);
    try {
      const created = await createCropBatch(
        db,
        {
          cropName: trimmedName,
          season: season.trim() || seasonPresets[0],
          areaValue: parsedArea ?? 0,
          areaUnit,
          expectedYieldKg: parsedYield ?? 0,
          status: 'active',
        },
        workspaceId
      );
      setCropName('');
      setSeason('');
      setAreaValueText('');
      setExpectedYieldText('');
      setShowCreateForm(false);
      await refreshData();
      setSelectedBatchId(created.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleBatchStatus(batch: CropBatch) {
    if (!db) return;
    const nextStatus = batch.status === 'active' ? 'harvested' : 'active';
    try {
      await updateCropBatchStatus(db, batch.id, nextStatus);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleDeleteBatch(batchId: string) {
    if (!db) return;
    if (confirmDeleteBatchId !== batchId) {
      setConfirmDeleteBatchId(batchId);
      return;
    }
    try {
      await deleteCropBatch(db, batchId, workspaceId);
      setConfirmDeleteBatchId(null);
      if (selectedBatchId === batchId) setSelectedBatchId(null);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleAddEntry() {
    if (!db || !selectedBatch) return;
    setFormError('');
    const amount = parseAmount(entryAmountText);
    if (amount === null || amount <= 0) {
      setFormError(t.cropOpErrAmount);
      return;
    }
    let qtyKg: number | null = null;
    if (entryType === 'harvest_sale') {
      const parsedQty = parseAmount(entryQtyKgText);
      if (parsedQty === null || parsedQty <= 0) {
        setFormError(t.cropOpErrHarvestQty);
        return;
      }
      qtyKg = parsedQty;
    }
    const cleanDate = entryDate.trim() || todayDateString();
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }

    setSaving(true);
    try {
      await addCropBatchEntry(db, {
        batchId: selectedBatch.id,
        type: entryType,
        category: entryType === 'harvest_sale' ? 'harvest_sale' : expenseCategory,
        amount,
        quantityKg: qtyKg,
        date: cleanDate,
        note: entryNote.trim() || null,
      });
      setEntryAmountText('');
      setEntryQtyKgText('');
      setEntryNote('');
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    if (!db) return;
    try {
      await deleteCropBatchEntry(db, entryId);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: topInset + 10 }]}>
          <TouchableOpacity
            onPress={() => {
              if (selectedBatch) {
                setSelectedBatchId(null);
                setFormError('');
              } else {
                onClose();
              }
            }}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name={selectedBatch ? 'arrow-back' : 'close'} size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {selectedBatch ? selectedBatch.cropName : t.cropOpTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {selectedBatch
                ? [
                    selectedBatch.season,
                    selectedBatch.areaValue > 0
                      ? `${selectedBatch.areaValue} ${areaUnitLabel(selectedBatch.areaUnit)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : t.cropOpSubtitle}
            </Text>
          </View>
          {selectedBatch ? (
            <TouchableOpacity
              onPress={() => void handleToggleBatchStatus(selectedBatch)}
              style={[
                styles.statusHeaderPill,
                selectedBatch.status === 'harvested' && styles.statusHeaderPillHarvested,
              ]}
              activeOpacity={0.85}
            >
              <Ionicons
                name={selectedBatch.status === 'harvested' ? 'checkmark-circle' : 'leaf-outline'}
                size={14}
                color="#fff"
              />
              <Text style={styles.statusHeaderText}>
                {selectedBatch.status === 'harvested'
                  ? t.cropOpStatusHarvested
                  : t.cropOpStatusActive}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setShowCreateForm(prev => !prev);
                setFormError('');
              }}
              style={styles.headerAddBtn}
              activeOpacity={0.85}
            >
              <Ionicons name={showCreateForm ? 'chevron-up' : 'add'} size={18} color="#fff" />
              <Text style={styles.headerAddBtnText}>{t.cropOpNewBatch}</Text>
            </TouchableOpacity>
          )}
        </View>

        {voiceStatus.isListening || voiceStatus.errorMessage ? (
          <View
            style={[
              styles.voiceBanner,
              voiceStatus.errorMessage ? styles.voiceBannerErr : styles.voiceBannerActive,
            ]}
          >
            <Ionicons
              name={voiceStatus.errorMessage ? 'alert-circle-outline' : 'mic'}
              size={16}
              color={voiceStatus.errorMessage ? '#991b1b' : GREEN}
            />
            <Text
              style={[
                styles.voiceBannerText,
                voiceStatus.errorMessage ? { color: '#991b1b' } : { color: GREEN },
              ]}
            >
              {voiceStatus.errorMessage ||
                `${t.voiceListening}: ${voiceStatus.listeningLabel}`}
            </Text>
          </View>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={GREEN} />
            </View>
          ) : null}

          {!selectedBatch ? (
            <>
              {showCreateForm ? (
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons name="add-circle-outline" size={20} color={GREEN} />
                    <Text style={styles.cardTitle}>{t.cropOpCreateBatchTitle}</Text>
                  </View>

                  <Text style={styles.fieldLabel}>{t.cropOpCropNameLabel}</Text>
                  <View style={styles.inputWithMic}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={cropName}
                      onChangeText={setCropName}
                      placeholder={t.cropOpCropNamePlaceholder}
                      placeholderTextColor="#94a3b8"
                    />
                    <VoiceMicButton
                      value={cropName}
                      language={language}
                      onChangeText={spoken => setCropName(spoken)}
                      onStatusChange={setVoiceStatus}
                    />
                  </View>

                  {cropQuickChips.length > 0 ? (
                    <View style={styles.chipWrap}>
                      {cropQuickChips.map(name => (
                        <TouchableOpacity
                          key={name}
                          onPress={() => setCropName(name)}
                          style={[
                            styles.quickChip,
                            cropName.trim().toLowerCase() === name.toLowerCase() &&
                              styles.quickChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              cropName.trim().toLowerCase() === name.toLowerCase() &&
                                styles.quickChipTextActive,
                            ]}
                          >
                            {name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null}

                  <Text style={styles.fieldLabel}>{t.cropOpSeasonLabel}</Text>
                  <VoiceTextInput
                    value={season}
                    onChangeText={setSeason}
                    placeholder={seasonPresets[0]}
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                  <View style={styles.chipWrap}>
                    {seasonPresets.map(preset => (
                      <TouchableOpacity
                        key={preset}
                        onPress={() => setSeason(preset)}
                        style={[
                          styles.quickChip,
                          season === preset && styles.quickChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            season === preset && styles.quickChipTextActive,
                          ]}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{t.cropOpAreaLabel}</Text>
                      <View style={[styles.areaInputRow, isMobile && styles.twoColRowStack]}>
                        <VoiceTextInput
                          value={areaValueText}
                          onChangeText={setAreaValueText}
                          numericMode="decimal"
                          placeholder="2"
                          language={language}
                          onStatusChange={setVoiceStatus}
                          containerStyle={{ flex: 1 }}
                        />
                        <View style={styles.unitToggle}>
                          <TouchableOpacity
                            onPress={() => setAreaUnit('acre')}
                            style={[
                              styles.unitBtn,
                              areaUnit === 'acre' && styles.unitBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.unitBtnText,
                                areaUnit === 'acre' && styles.unitBtnTextActive,
                              ]}
                            >
                              {t.cropOpUnitAcre}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => setAreaUnit('gunta')}
                            style={[
                              styles.unitBtn,
                              areaUnit === 'gunta' && styles.unitBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.unitBtnText,
                                areaUnit === 'gunta' && styles.unitBtnTextActive,
                              ]}
                            >
                              {t.cropOpUnitGunta}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{t.cropOpExpectedYieldLabel}</Text>
                      <VoiceTextInput
                        value={expectedYieldText}
                        onChangeText={setExpectedYieldText}
                        numericMode="decimal"
                        placeholder="5000"
                        language={language}
                        onStatusChange={setVoiceStatus}
                      />
                    </View>
                  </View>

                  {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                  <View style={styles.actionRow}>
                    <PrimaryButton
                      label={saving ? t.saving : t.cropOpSaveBatch}
                      onPress={() => {
                        if (!saving) void handleCreateBatch();
                      }}
                    />
                    {batches.length > 0 ? (
                      <SecondaryButton
                        label={t.cancel}
                        onPress={() => {
                          setShowCreateForm(false);
                          setFormError('');
                        }}
                      />
                    ) : null}
                  </View>
                </View>
              ) : null}

              {batches.length === 0 && !loading ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="calculator-outline" size={32} color={MUTED} />
                  <Text style={styles.emptyTitle}>{t.cropOpEmptyTitle}</Text>
                  <Text style={styles.emptySub}>{t.cropOpEmptySub}</Text>
                </View>
              ) : (
                batches.map(batch => {
                  const batchEntries = entriesByBatch[batch.id] ?? [];
                  const summary = computeCropBatchSummary(batch, batchEntries);
                  const isProfit = summary.netProfit >= 0;
                  return (
                    <TouchableOpacity
                      key={batch.id}
                      style={styles.batchCard}
                      activeOpacity={0.85}
                      onPress={() => {
                        setSelectedBatchId(batch.id);
                        setConfirmDeleteBatchId(null);
                        setFormError('');
                      }}
                    >
                      <View style={styles.batchTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.batchName}>{batch.cropName}</Text>
                          <Text style={styles.batchMeta}>
                            {[
                              batch.season,
                              batch.areaValue > 0
                                ? `${batch.areaValue} ${areaUnitLabel(batch.areaUnit)}`
                                : '',
                              batch.expectedYieldKg > 0
                                ? `${t.cropOpExpectedShort}: ${batch.expectedYieldKg} kg`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusBadge,
                            batch.status === 'harvested'
                              ? styles.statusBadgeHarvested
                              : styles.statusBadgeActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              batch.status === 'harvested'
                                ? { color: '#1d4ed8' }
                                : { color: GREEN },
                            ]}
                          >
                            {batch.status === 'harvested'
                              ? t.cropOpStatusHarvested
                              : t.cropOpStatusActive}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.batchMetricsRow}>
                        <View style={styles.batchMetricBox}>
                          <Text style={styles.metricLabel}>{t.cropOpTotalInvestment}</Text>
                          <Text style={styles.metricValue}>
                            {formatINR(summary.totalInvestment)}
                          </Text>
                        </View>
                        <View style={styles.batchMetricBox}>
                          <Text style={styles.metricLabel}>{t.cropOpTotalRevenue}</Text>
                          <Text style={styles.metricValue}>
                            {formatINR(summary.totalRevenue)}
                          </Text>
                        </View>
                        <View style={styles.batchMetricBox}>
                          <Text style={styles.metricLabel}>{t.cropOpNetProfitLoss}</Text>
                          <Text
                            style={[
                              styles.metricValue,
                              { color: isProfit ? GREEN : '#dc2626' },
                            ]}
                          >
                            {isProfit ? '+' : ''}
                            {formatINR(summary.netProfit)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.batchFooterRow}>
                        <View style={styles.breakEvenChip}>
                          <Ionicons name="analytics-outline" size={14} color={GREEN} />
                          <Text style={styles.breakEvenChipText}>
                            {t.cropOpBreakEvenRate}:{' '}
                            {summary.basisYieldKg > 0
                              ? `${formatINR(summary.breakEvenRatePerKg)}/kg`
                              : '—'}
                          </Text>
                        </View>
                        <View style={styles.batchCardActions}>
                          <TouchableOpacity
                            onPress={() => void handleDeleteBatch(batch.id)}
                            style={styles.deleteInlineBtn}
                          >
                            <Ionicons name="trash-outline" size={15} color="#dc2626" />
                            {confirmDeleteBatchId === batch.id ? (
                              <Text style={styles.deleteConfirmText}>{t.confirmDelete}</Text>
                            ) : null}
                          </TouchableOpacity>
                          <Ionicons name="chevron-forward" size={18} color={MUTED} />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </>
          ) : selectedSummary ? (
            <>
              {/* Hero Profit & Break-Even Summary Card */}
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <Text style={styles.heroLabel}>{t.cropOpNetProfitLoss}</Text>
                  <Text
                    style={[
                      styles.heroBigAmount,
                      { color: selectedSummary.netProfit >= 0 ? GREEN : '#dc2626' },
                    ]}
                  >
                    {selectedSummary.netProfit >= 0 ? '+' : ''}
                    {formatINR(selectedSummary.netProfit)}
                  </Text>
                </View>

                <View style={styles.heroGrid}>
                  <View style={styles.heroStatBox}>
                    <Text style={styles.heroStatLabel}>{t.cropOpTotalInvestment}</Text>
                    <Text style={styles.heroStatValue}>
                      {formatINR(selectedSummary.totalInvestment)}
                    </Text>
                  </View>
                  <View style={styles.heroStatBox}>
                    <Text style={styles.heroStatLabel}>{t.cropOpTotalRevenue}</Text>
                    <Text style={[styles.heroStatValue, { color: GREEN }]}>
                      {formatINR(selectedSummary.totalRevenue)}
                    </Text>
                  </View>
                  <View style={[styles.heroStatBox, styles.heroStatHighlight]}>
                    <Text style={styles.heroStatLabel}>{t.cropOpCostPerKg}</Text>
                    <Text style={styles.heroStatValue}>
                      {selectedSummary.basisYieldKg > 0
                        ? `${formatINR(selectedSummary.costPerKg)}/kg`
                        : '—'}
                    </Text>
                  </View>
                  <View style={[styles.heroStatBox, styles.heroStatHighlight]}>
                    <Text style={styles.heroStatLabel}>{t.cropOpBreakEvenRate}</Text>
                    <Text style={[styles.heroStatValue, { color: '#92400e' }]}>
                      {selectedSummary.basisYieldKg > 0
                        ? `${formatINR(selectedSummary.breakEvenRatePerKg)}/kg`
                        : '—'}
                    </Text>
                  </View>
                </View>

                <View style={styles.heroFootRow}>
                  <Ionicons name="information-circle-outline" size={15} color={MUTED} />
                  <Text style={styles.heroFootText}>
                    {selectedSummary.harvestedKg > 0
                      ? `${t.cropOpHarvestedBasis}: ${selectedSummary.harvestedKg} kg · ${t.cropOpAvgSellRate}: ${formatINR(selectedSummary.avgSellingRatePerKg)}/kg`
                      : selectedSummary.usingExpectedYield
                        ? `${t.cropOpExpectedBasis}: ${selectedSummary.basisYieldKg} kg`
                        : t.cropOpNoYieldBasis}
                  </Text>
                </View>
              </View>

              {/* Add Entry Card */}
              <View style={styles.card}>
                <View style={styles.segmentRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setEntryType('expense');
                      setFormError('');
                    }}
                    style={[
                      styles.segmentBtn,
                      entryType === 'expense' && styles.segmentBtnExpenseActive,
                    ]}
                  >
                    <Ionicons
                      name="arrow-up-circle-outline"
                      size={16}
                      color={entryType === 'expense' ? '#fff' : '#b45309'}
                    />
                    <Text
                      style={[
                        styles.segmentBtnText,
                        entryType === 'expense' && styles.segmentBtnTextActive,
                      ]}
                    >
                      {t.cropOpAddExpense}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setEntryType('harvest_sale');
                      setFormError('');
                    }}
                    style={[
                      styles.segmentBtn,
                      entryType === 'harvest_sale' && styles.segmentBtnSaleActive,
                    ]}
                  >
                    <Ionicons
                      name="arrow-down-circle-outline"
                      size={16}
                      color={entryType === 'harvest_sale' ? '#fff' : GREEN}
                    />
                    <Text
                      style={[
                        styles.segmentBtnText,
                        entryType === 'harvest_sale' && styles.segmentBtnTextActive,
                      ]}
                    >
                      {t.cropOpAddHarvestSale}
                    </Text>
                  </TouchableOpacity>
                </View>

                {entryType === 'expense' ? (
                  <>
                    <Text style={styles.fieldLabel}>{t.cropOpCategoryLabel}</Text>
                    <View style={styles.chipWrap}>
                      {EXPENSE_CATEGORIES.map(cat => (
                        <TouchableOpacity
                          key={cat}
                          onPress={() => setExpenseCategory(cat)}
                          style={[
                            styles.quickChip,
                            expenseCategory === cat && styles.quickChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              expenseCategory === cat && styles.quickChipTextActive,
                            ]}
                          >
                            {categoryLabel(cat)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>{t.cropOpHarvestQtyLabel}</Text>
                    <View style={styles.inputWithMic}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={entryQtyKgText}
                        onChangeText={txt => setEntryQtyKgText(sanitizeTypedPrice(txt))}
                        keyboardType="decimal-pad"
                        placeholder="500"
                        placeholderTextColor="#94a3b8"
                      />
                      <VoiceMicButton
                        value=""
                        language={language}
                        onChangeText={spoken => {
                          const num = extractSpokenPrice(spoken);
                          if (num) setEntryQtyKgText(num);
                        }}
                        onStatusChange={setVoiceStatus}
                      />
                    </View>
                  </>
                )}

                <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>
                      {entryType === 'harvest_sale'
                        ? t.cropOpSaleAmountLabel
                        : t.cropOpExpenseAmountLabel}
                    </Text>
                    <View style={styles.inputWithMic}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={entryAmountText}
                        onChangeText={txt => setEntryAmountText(sanitizeTypedPrice(txt))}
                        keyboardType="decimal-pad"
                        placeholder="1500"
                        placeholderTextColor="#94a3b8"
                      />
                      <VoiceMicButton
                        value=""
                        language={language}
                        onChangeText={spoken => {
                          const num = extractSpokenPrice(spoken);
                          if (num) setEntryAmountText(num);
                        }}
                        onStatusChange={setVoiceStatus}
                      />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.date}</Text>
                    <TextInput
                      style={styles.input}
                      value={entryDate}
                      onChangeText={setEntryDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
                <VoiceTextInput
                  value={entryNote}
                  onChangeText={setEntryNote}
                  placeholder={t.cropOpNotePlaceholder}
                  language={language}
                  onStatusChange={setVoiceStatus}
                />

                {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                <View style={{ marginTop: 10 }}>
                  <PrimaryButton
                    label={
                      saving
                        ? t.saving
                        : entryType === 'harvest_sale'
                          ? t.cropOpSaveHarvestSale
                          : t.cropOpSaveExpense
                    }
                    onPress={() => {
                      if (!saving) void handleAddEntry();
                    }}
                  />
                </View>
              </View>

              {/* Entries List */}
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>{t.cropOpLedgerHistory}</Text>
                <Text style={styles.sectionCount}>({selectedEntries.length})</Text>
              </View>

              {selectedEntries.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="receipt-outline" size={26} color={MUTED} />
                  <Text style={styles.emptySub}>{t.cropOpNoEntriesYet}</Text>
                </View>
              ) : (
                selectedEntries.map(entry => {
                  const isSale = entry.type === 'harvest_sale';
                  const ratePerKg =
                    isSale && entry.quantityKg && entry.quantityKg > 0
                      ? entry.amount / entry.quantityKg
                      : null;
                  return (
                    <View key={entry.id} style={styles.entryRow}>
                      <View
                        style={[
                          styles.entryIconWrap,
                          { backgroundColor: isSale ? LIGHT_GREEN : '#fef3c7' },
                        ]}
                      >
                        <Ionicons
                          name={isSale ? 'trending-up-outline' : 'cart-outline'}
                          size={18}
                          color={isSale ? GREEN : '#b45309'}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.entryTitle}>
                          {categoryLabel(entry.category)}
                          {isSale && entry.quantityKg ? ` · ${entry.quantityKg} kg` : ''}
                        </Text>
                        <Text style={styles.entrySub}>
                          {formatShortDate(entry.date, locale)}
                          {ratePerKg != null
                            ? ` · ${formatINR(ratePerKg)}/kg`
                            : ''}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.entryAmount,
                          { color: isSale ? GREEN : '#b45309' },
                        ]}
                      >
                        {isSale ? '+' : '-'}
                        {formatINR(entry.amount)}
                      </Text>
                      <TouchableOpacity
                        onPress={() => void handleDeleteEntry(entry.id)}
                        style={styles.entryDeleteBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color="#dc2626" />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </>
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
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  headerAddBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  statusHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusHeaderPillHarvested: {
    backgroundColor: '#1d4ed8',
  },
  statusHeaderText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  voiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  voiceBannerActive: { backgroundColor: LIGHT_GREEN },
  voiceBannerErr: { backgroundColor: '#fee2e2' },
  voiceBannerText: { fontSize: 12, fontWeight: '600', flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  loadingWrap: { paddingVertical: 20, alignItems: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: INK },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: INK,
  },
  inputWithMic: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  quickChipActive: { backgroundColor: LIGHT_GREEN, borderColor: GREEN },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  quickChipTextActive: { color: GREEN, fontWeight: '700' },
  twoColRow: { flexDirection: 'row', gap: 10 },
  twoColRowStack: { flexDirection: 'column', gap: 8 },
  areaInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unitToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    overflow: 'hidden',
  },
  unitBtn: { paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#f8fafc' },
  unitBtnActive: { backgroundColor: GREEN },
  unitBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  unitBtnTextActive: { color: '#fff' },
  errorText: { color: '#dc2626', fontSize: 12, fontWeight: '600', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: INK, textAlign: 'center' },
  emptySub: { fontSize: 13, color: MUTED, textAlign: 'center' },
  batchCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  batchTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  batchName: { fontSize: 16, fontWeight: '800', color: INK },
  batchMeta: { fontSize: 12, color: MUTED, marginTop: 2 },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusBadgeActive: { backgroundColor: LIGHT_GREEN },
  statusBadgeHarvested: { backgroundColor: '#dbeafe' },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  batchMetricsRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
  },
  batchMetricBox: { flex: 1 },
  metricLabel: { fontSize: 11, color: MUTED, fontWeight: '600' },
  metricValue: { fontSize: 14, fontWeight: '800', color: INK, marginTop: 2 },
  batchFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  breakEvenChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  breakEvenChipText: { fontSize: 12, fontWeight: '700', color: GREEN },
  batchCardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deleteInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    gap: 12,
  },
  heroTop: { alignItems: 'center', gap: 2 },
  heroLabel: { fontSize: 12, fontWeight: '700', color: MUTED, textTransform: 'uppercase' },
  heroBigAmount: { fontSize: 28, fontWeight: '900' },
  heroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heroStatBox: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  heroStatHighlight: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  heroStatLabel: { fontSize: 11, fontWeight: '600', color: MUTED },
  heroStatValue: { fontSize: 16, fontWeight: '800', color: INK, marginTop: 2 },
  heroFootRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroFootText: { fontSize: 12, color: MUTED, flex: 1 },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  segmentBtnExpenseActive: { backgroundColor: '#b45309', borderColor: '#b45309' },
  segmentBtnSaleActive: { backgroundColor: GREEN, borderColor: GREEN },
  segmentBtnText: { fontSize: 13, fontWeight: '700', color: INK },
  segmentBtnTextActive: { color: '#fff' },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: INK },
  sectionCount: { fontSize: 13, fontWeight: '700', color: MUTED },
  entryRow: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  entryIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryTitle: { fontSize: 14, fontWeight: '700', color: INK },
  entrySub: { fontSize: 12, color: MUTED, marginTop: 2 },
  entryAmount: { fontSize: 14, fontWeight: '800' },
  entryDeleteBtn: { padding: 6 },
});
