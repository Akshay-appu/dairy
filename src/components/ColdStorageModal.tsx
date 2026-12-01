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
  computeColdStorageMetrics,
  createColdStorageLot,
  deleteColdStorageLot,
  listColdStorageLots,
  withdrawColdStorageBags,
  type ColdStorageLot,
} from '../db/farmUtilityRepo';
import type { Crop } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import {
  formatINR,
  formatShortDate,
  isValidDateString,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton } from './FormField';

const STORAGE_CROP_PRESETS = ['Onion', 'Potato', 'Dry Chilli', 'Garlic', 'Turmeric', 'Tamarind'] as const;

export function ColdStorageModal({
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
  const today = todayDateString();

  const [lots, setLots] = useState<ColdStorageLot[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Form fields
  const [godownName, setGodownName] = useState('');
  const [cropName, setCropName] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [totalBagsText, setTotalBagsText] = useState('');
  const [bagWeightText, setBagWeightText] = useState('50');
  const [entryDate, setEntryDate] = useState(today);
  const [monthlyRentText, setMonthlyRentText] = useState('');
  const [costPerKgText, setCostPerKgText] = useState('');
  const [note, setNote] = useState('');

  // Inline withdraw drawer state
  const [withdrawLotId, setWithdrawLotId] = useState<string | null>(null);
  const [withdrawQtyText, setWithdrawQtyText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setEntryDate(todayDateString());
      setFormError('');
      setToastMsg('');
      setWithdrawLotId(null);
      setConfirmDeleteId(null);
      if (db) setLoading(true);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const refreshLots = useCallback(async () => {
    if (!db) return;
    try {
      const rows = await listColdStorageLots(db, workspaceId);
      setLots(rows);
      if (rows.length === 0) {
        setShowAddForm(true);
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
    listColdStorageLots(db, workspaceId)
      .then(rows => {
        if (cancelled) return;
        setLots(rows);
        if (rows.length === 0) {
          setShowAddForm(true);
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

  const cropChips = useMemo(() => {
    const set = new Set<string>();
    const list: string[] = [];
    for (const c of crops ?? []) {
      const name = c.cropName.trim();
      if (name && !set.has(name.toLowerCase())) {
        set.add(name.toLowerCase());
        list.push(name);
      }
    }
    for (const preset of STORAGE_CROP_PRESETS) {
      if (!set.has(preset.toLowerCase())) {
        set.add(preset.toLowerCase());
        list.push(preset);
      }
    }
    return list.slice(0, 10);
  }, [crops]);

  const totals = useMemo(() => {
    let remainingBags = 0;
    let totalRent = 0;
    for (const lot of lots) {
      if (lot.status !== 'cleared' && lot.remainingBags > 0) {
        remainingBags += lot.remainingBags;
        totalRent += computeColdStorageMetrics(lot, today).accumulatedRentTotal;
      }
    }
    return {
      remainingBags,
      totalRent: Math.round(totalRent * 100) / 100,
    };
  }, [lots, today]);

  async function handleSaveLot() {
    if (!db) return;
    setFormError('');
    if (!godownName.trim()) {
      setFormError(t.storageErrGodown);
      return;
    }
    if (!cropName.trim()) {
      setFormError(t.cropOpErrCropName);
      return;
    }
    const bags = Number.parseInt(totalBagsText.trim(), 10);
    if (!Number.isFinite(bags) || bags <= 0) {
      setFormError(t.storageErrBags);
      return;
    }
    const cleanDate = entryDate.trim() || todayDateString();
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }
    const rent = parseAmount(monthlyRentText);
    if (rent === null || rent < 0) {
      setFormError(t.storageErrRent);
      return;
    }
    const bagWt = bagWeightText.trim() ? parseAmount(bagWeightText) : null;
    const costKg = costPerKgText.trim() ? parseAmount(costPerKgText) : null;

    setSaving(true);
    try {
      await createColdStorageLot(
        db,
        {
          godownName: godownName.trim(),
          cropName: cropName.trim(),
          lotNumber: lotNumber.trim() || null,
          totalBags: bags,
          bagWeightKg: bagWt && bagWt > 0 ? bagWt : null,
          entryDate: cleanDate,
          monthlyRentPerBag: rent,
          purchaseOrCostPerKg: costKg && costKg > 0 ? costKg : null,
          note: note.trim() || null,
        },
        workspaceId
      );
      setGodownName('');
      setCropName('');
      setLotNumber('');
      setTotalBagsText('');
      setMonthlyRentText('');
      setCostPerKgText('');
      setNote('');
      setShowAddForm(false);
      showToast(t.storageSavedToast);
      await refreshLots();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleWithdraw(lot: ColdStorageLot, count: number) {
    if (!db || count <= 0) return;
    try {
      await withdrawColdStorageBags(db, lot.id, count);
      setWithdrawLotId(null);
      setWithdrawQtyText('');
      showToast(t.storageWithdrawnToast);
      await refreshLots();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleDeleteLot(lotId: string) {
    if (!db) return;
    if (confirmDeleteId !== lotId) {
      setConfirmDeleteId(lotId);
      return;
    }
    try {
      await deleteColdStorageLot(db, lotId, workspaceId);
      setConfirmDeleteId(null);
      await refreshLots();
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
            onPress={onClose}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t.storageTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.storageSubtitle}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setShowAddForm(prev => !prev);
              setFormError('');
            }}
            style={styles.headerAddBtn}
            activeOpacity={0.85}
          >
            <Ionicons name={showAddForm ? 'chevron-up' : 'add'} size={18} color="#fff" />
            <Text style={styles.headerAddBtnText}>{t.storageNewLotBtn}</Text>
          </TouchableOpacity>
        </View>

        {toastMsg ? (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={16} color={GREEN} />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        ) : null}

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
              {voiceStatus.errorMessage || `${t.voiceListening}: ${voiceStatus.listeningLabel}`}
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
          {/* Summary Strip */}
          <View style={styles.summaryRow}>
            <View style={[styles.summaryBox, styles.summaryBoxGood]}>
              <Text style={styles.summaryLabel}>{t.storageRemainingBags}</Text>
              <Text style={[styles.summaryVal, { color: GREEN }]}>
                {totals.remainingBags} {t.pattiUnitBags}
              </Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBoxWarn]}>
              <Text style={styles.summaryLabel}>{t.storageAccumulatedRent}</Text>
              <Text style={[styles.summaryVal, { color: '#92400e' }]}>
                {formatINR(totals.totalRent)}
              </Text>
            </View>
          </View>

          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="cube-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.storageFormTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.storageGodownNameLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={godownName}
                  onChangeText={setGodownName}
                  placeholder={t.storageGodownPlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={godownName}
                  language={language}
                  onChangeText={spoken => setGodownName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>

              <Text style={styles.fieldLabel}>{t.cropOpCropNameLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={cropName}
                  onChangeText={setCropName}
                  placeholder={t.storageCropPlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={cropName}
                  language={language}
                  onChangeText={spoken => setCropName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>
              <View style={styles.chipWrap}>
                {cropChips.map(name => (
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

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageLotNumberOptional}</Text>
                  <TextInput
                    style={styles.input}
                    value={lotNumber}
                    onChangeText={setLotNumber}
                    placeholder="LOT-104"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageEntryDateLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={entryDate}
                    onChangeText={setEntryDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageTotalBagsLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={totalBagsText}
                    onChangeText={txt => setTotalBagsText(txt.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    placeholder="100"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageBagWeightOptional}</Text>
                  <TextInput
                    style={styles.input}
                    value={bagWeightText}
                    onChangeText={txt => setBagWeightText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="50"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageMonthlyRentLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={monthlyRentText}
                    onChangeText={txt => setMonthlyRentText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="35"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.storageCostPerKgOptional}</Text>
                  <TextInput
                    style={styles.input}
                    value={costPerKgText}
                    onChangeText={txt => setCostPerKgText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="18"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder={t.storageNotePlaceholder}
                placeholderTextColor="#94a3b8"
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.storageSaveBtn}
                  onPress={() => {
                    if (!saving) void handleSaveLot();
                  }}
                />
                {lots.length > 0 ? (
                  <SecondaryButton
                    label={t.cancel}
                    onPress={() => {
                      setShowAddForm(false);
                      setFormError('');
                    }}
                  />
                ) : null}
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={GREEN} />
            </View>
          ) : null}

          {lots.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="cube-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.storageEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.storageEmptySub}</Text>
            </View>
          ) : (
            lots.map(lot => {
              const metrics = computeColdStorageMetrics(lot, today);
              const isCleared = lot.status === 'cleared' || lot.remainingBags <= 0;
              return (
                <View key={lot.id} style={styles.lotCard}>
                  <View style={styles.lotTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lotTitle}>
                        {lot.cropName} · {lot.godownName}
                      </Text>
                      <Text style={styles.lotSub}>
                        {[
                          lot.lotNumber ? `#${lot.lotNumber}` : '',
                          `${t.storageEnteredOn}: ${formatShortDate(lot.entryDate, locale)}`,
                          `${formatINR(lot.monthlyRentPerBag)}/${t.pattiUnitBags}/${t.storageMonthShort}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        isCleared
                          ? styles.statusCleared
                          : lot.status === 'partial'
                            ? styles.statusPartial
                            : styles.statusStored,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          isCleared
                            ? { color: MUTED }
                            : lot.status === 'partial'
                              ? { color: '#1d4ed8' }
                              : { color: GREEN },
                        ]}
                      >
                        {isCleared
                          ? t.storageStatusCleared
                          : lot.status === 'partial'
                            ? t.storageStatusPartial
                            : t.storageStatusStored}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metricsGrid}>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>{t.storageRemainingBags}</Text>
                      <Text style={[styles.metricVal, { color: GREEN }]}>
                        {lot.remainingBags} / {lot.totalBags}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>{t.storageDaysStored}</Text>
                      <Text style={styles.metricVal}>
                        {metrics.daysStored} {t.sprayDaysUnit}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>{t.storageAccumulatedRent}</Text>
                      <Text style={[styles.metricVal, { color: '#92400e' }]}>
                        {formatINR(metrics.accumulatedRentTotal)}
                      </Text>
                    </View>
                  </View>

                  {metrics.breakEvenPerKg != null ? (
                    <View style={styles.breakEvenBar}>
                      <Ionicons name="trending-up-outline" size={15} color="#92400e" />
                      <Text style={styles.breakEvenText}>
                        {t.storageBreakEvenLabel}: {formatINR(metrics.breakEvenPerKg)}/kg
                        {metrics.breakEvenPerBag != null
                          ? ` (${formatINR(metrics.breakEvenPerBag)}/${t.pattiUnitBags})`
                          : ''}
                      </Text>
                    </View>
                  ) : null}

                  {lot.note ? <Text style={styles.noteText}>{lot.note}</Text> : null}

                  {withdrawLotId === lot.id && !isCleared ? (
                    <View style={styles.withdrawDrawer}>
                      <TextInput
                        style={[styles.input, { flex: 1, paddingVertical: 7 }]}
                        value={withdrawQtyText}
                        onChangeText={txt => setWithdrawQtyText(txt.replace(/[^0-9]/g, ''))}
                        keyboardType="number-pad"
                        placeholder={String(lot.remainingBags)}
                        placeholderTextColor="#94a3b8"
                      />
                      <TouchableOpacity
                        onPress={() => setWithdrawQtyText(String(lot.remainingBags))}
                        style={styles.allBagsPill}
                      >
                        <Text style={styles.allBagsText}>{t.storageAllBags}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          const qty = Number.parseInt(withdrawQtyText.trim(), 10);
                          if (Number.isFinite(qty) && qty > 0) {
                            void handleWithdraw(lot, qty);
                          }
                        }}
                        style={styles.withdrawConfirmBtn}
                      >
                        <Text style={styles.withdrawConfirmText}>{t.storageConfirmWithdraw}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <View style={styles.footerRow}>
                    {!isCleared ? (
                      <TouchableOpacity
                        onPress={() => {
                          if (withdrawLotId === lot.id) {
                            setWithdrawLotId(null);
                          } else {
                            setWithdrawLotId(lot.id);
                            setWithdrawQtyText(String(Math.min(10, lot.remainingBags)));
                          }
                        }}
                        style={styles.withdrawBtn}
                      >
                        <Ionicons name="exit-outline" size={15} color={GREEN} />
                        <Text style={styles.withdrawBtnText}>{t.storageWithdrawBtn}</Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      onPress={() => void handleDeleteLot(lot.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      {confirmDeleteId === lot.id ? (
                        <Text style={styles.deleteConfirmText}>{t.confirmDelete}</Text>
                      ) : null}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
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
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: GREEN, fontSize: 13, fontWeight: '700', flex: 1 },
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
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryBox: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
  },
  summaryBoxGood: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  summaryBoxWarn: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: MUTED },
  summaryVal: { fontSize: 19, fontWeight: '900', marginTop: 2 },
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
  errorText: { color: '#dc2626', fontSize: 12, fontWeight: '600', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  loadingWrap: { paddingVertical: 20, alignItems: 'center' },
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
  lotCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 9,
  },
  lotTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lotTitle: { fontSize: 15, fontWeight: '800', color: INK },
  lotSub: { fontSize: 12, color: MUTED, marginTop: 2 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusStored: { backgroundColor: LIGHT_GREEN },
  statusPartial: { backgroundColor: '#dbeafe' },
  statusCleared: { backgroundColor: '#f1f5f9' },
  statusText: { fontSize: 11, fontWeight: '800' },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
  },
  metricCell: { flex: 1 },
  metricLabel: { fontSize: 10, fontWeight: '700', color: MUTED },
  metricVal: { fontSize: 13, fontWeight: '900', color: INK, marginTop: 2 },
  breakEvenBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  breakEvenText: { fontSize: 12, fontWeight: '800', color: '#92400e', flex: 1 },
  noteText: { fontSize: 12, color: MUTED, fontStyle: 'italic' },
  withdrawDrawer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  allBagsPill: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
  },
  allBagsText: { fontSize: 12, fontWeight: '700', color: INK },
  withdrawConfirmBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  withdrawConfirmText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },
  withdrawBtnText: { fontSize: 12, fontWeight: '800', color: GREEN },
  deleteInlineBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
});
