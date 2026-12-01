import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import { shiftDateYmd } from '../db/customerBillsRepo';
import {
  createHarvestPrebook,
  deleteHarvestPrebook,
  listHarvestPrebooks,
  type HarvestGrade,
  type HarvestPrebook,
  type MandiUnit,
} from '../db/mandiPrebookRepo';
import type { Crop, FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import {
  buildHarvestPrebookWhatsAppText,
  shareHarvestPrebookCardPdf,
} from '../services/billPdf';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import {
  formatINR,
  formatShortDate,
  isValidDateString,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { copyToClipboard } from '../utils/share';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton } from './FormField';

const GRADES: HarvestGrade[] = ['A', 'B', 'Mix'];
const UNITS: MandiUnit[] = ['crates', 'bags', 'kg'];
const PICKUP_WINDOWS = ['6:00 AM - 9:00 AM', '9:00 AM - 12:00 PM', '4:00 PM - 7:00 PM'] as const;

export function HarvestPrebookModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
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
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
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
  const tomorrow = shiftDateYmd(today, 1);
  const dayAfter = shiftDateYmd(today, 2);

  const defaultLocation = useMemo(() => {
    const parts = [farmProfile?.village, farmProfile?.taluk, farmProfile?.district]
      .map(s => s?.trim())
      .filter(Boolean);
    return parts.join(', ');
  }, [farmProfile]);

  const resolvedFarmName = useMemo(() => {
    return (
      farmProfile?.farmName?.trim() ||
      farmProfile?.shopName?.trim() ||
      workspaceName?.trim() ||
      'BhoomiShakti Farm'
    );
  }, [farmProfile, workspaceName]);

  const [cards, setCards] = useState<HarvestPrebook[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharingPdfId, setSharingPdfId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [cropName, setCropName] = useState('');
  const [grade, setGrade] = useState<HarvestGrade>('A');
  const [qtyText, setQtyText] = useState('');
  const [unit, setUnit] = useState<MandiUnit>('crates');
  const [rateText, setRateText] = useState('');
  const [harvestDate, setHarvestDate] = useState(tomorrow);
  const [pickupWindow, setPickupWindow] = useState<string>(PICKUP_WINDOWS[0]);
  const [farmLocation, setFarmLocation] = useState(defaultLocation);
  const [contactPhone, setContactPhone] = useState(farmProfile?.shopPhone?.trim() || '');
  const [note, setNote] = useState('');

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setHarvestDate(shiftDateYmd(todayDateString(), 1));
      setFarmLocation(prev => prev || defaultLocation);
      setContactPhone(prev => prev || farmProfile?.shopPhone?.trim() || '');
      setFormError('');
      setToastMsg('');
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

  const refreshCards = useCallback(async () => {
    if (!db) return;
    try {
      const rows = await listHarvestPrebooks(db, workspaceId);
      setCards(rows);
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
    listHarvestPrebooks(db, workspaceId)
      .then(rows => {
        if (cancelled) return;
        setCards(rows);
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

  const unitLabel = useCallback(
    (u: MandiUnit) => {
      if (u === 'crates') return t.pattiUnitCrates;
      if (u === 'bags') return t.pattiUnitBags;
      return t.pattiUnitKg;
    },
    [t.pattiUnitBags, t.pattiUnitCrates, t.pattiUnitKg]
  );

  const gradeLabel = useCallback(
    (g: HarvestGrade) => {
      if (g === 'B') return t.prebookGradeB;
      if (g === 'Mix') return t.prebookGradeMix;
      return t.prebookGradeA;
    },
    [t.prebookGradeA, t.prebookGradeB, t.prebookGradeMix]
  );

  async function handleCreatePrebook() {
    if (!db) return;
    setFormError('');
    if (!cropName.trim()) {
      setFormError(t.cropOpErrCropName);
      return;
    }
    const qty = parseAmount(qtyText);
    const rate = parseAmount(rateText);
    if (qty === null || qty <= 0 || rate === null || rate <= 0) {
      setFormError(t.pattiErrQtyRate);
      return;
    }
    const cleanDate = harvestDate.trim() || tomorrow;
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }

    setSaving(true);
    try {
      await createHarvestPrebook(
        db,
        {
          cropName: cropName.trim(),
          grade,
          quantity: qty,
          unit,
          farmGateRate: rate,
          harvestDate: cleanDate,
          pickupWindow: pickupWindow.trim() || PICKUP_WINDOWS[0],
          farmLocation: farmLocation.trim() || null,
          contactPhone: contactPhone.trim() || null,
          note: note.trim() || null,
        },
        workspaceId
      );
      setCropName('');
      setQtyText('');
      setRateText('');
      setNote('');
      setShowAddForm(false);
      showToast(t.prebookSavedToast);
      await refreshCards();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleSharePdf(card: HarvestPrebook) {
    setSharingPdfId(card.id);
    try {
      await shareHarvestPrebookCardPdf({
        prebook: card,
        farmName: resolvedFarmName,
        farmerName: farmProfile?.farmerName?.trim() || farmProfile?.ownerName?.trim() || undefined,
        locale,
        t,
        language,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : t.exportErrorGeneric);
    } finally {
      setSharingPdfId(null);
    }
  }

  async function handleCopyWhatsAppText(card: HarvestPrebook) {
    const text = buildHarvestPrebookWhatsAppText({
      prebook: card,
      farmName: resolvedFarmName,
      locale,
      t,
    });
    const copied = await copyToClipboard(text);
    if (copied) {
      showToast(t.prebookCopiedToast);
    } else {
      onError(t.farmOpsSaveError);
    }
  }

  async function handleOpenWhatsAppShare(card: HarvestPrebook) {
    const text = buildHarvestPrebookWhatsAppText({
      prebook: card,
      farmName: resolvedFarmName,
      locale,
      t,
    });
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      await Linking.openURL(url);
    } catch {
      const copied = await copyToClipboard(text);
      if (copied) showToast(t.prebookCopiedToast);
    }
  }

  async function handleDeleteCard(cardId: string) {
    if (!db) return;
    if (confirmDeleteId !== cardId) {
      setConfirmDeleteId(cardId);
      return;
    }
    try {
      await deleteHarvestPrebook(db, cardId, workspaceId);
      setConfirmDeleteId(null);
      await refreshCards();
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
              {t.prebookTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.prebookSubtitle}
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
            <Text style={styles.headerAddBtnText}>{t.prebookNewBtn}</Text>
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
          {/* Create Harvest Pre-Book Form */}
          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="megaphone-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.prebookFormTitle}</Text>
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

              <Text style={styles.fieldLabel}>{t.prebookGradeLabel}</Text>
              <View style={styles.segmentRow}>
                {GRADES.map(g => (
                  <TouchableOpacity
                    key={g}
                    onPress={() => setGrade(g)}
                    style={[styles.segmentBtn, grade === g && styles.segmentBtnActive]}
                  >
                    <Text
                      style={[styles.segmentBtnText, grade === g && styles.segmentBtnTextActive]}
                    >
                      {gradeLabel(g)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>{t.pattiUnitLabel}</Text>
              <View style={styles.segmentRow}>
                {UNITS.map(u => (
                  <TouchableOpacity
                    key={u}
                    onPress={() => setUnit(u)}
                    style={[styles.segmentBtn, unit === u && styles.segmentBtnActive]}
                  >
                    <Text
                      style={[styles.segmentBtnText, unit === u && styles.segmentBtnTextActive]}
                    >
                      {unitLabel(u)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>
                    {t.prebookAvailQtyLabel} ({unitLabel(unit)})
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={qtyText}
                    onChangeText={txt => setQtyText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="25"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>
                    {t.prebookFarmGateRateLabel} (₹/{unitLabel(unit)})
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={rateText}
                    onChangeText={txt => setRateText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="550"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.prebookHarvestDateLabel}</Text>
              <TextInput
                style={styles.input}
                value={harvestDate}
                onChangeText={setHarvestDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
              />
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  onPress={() => setHarvestDate(tomorrow)}
                  style={[styles.quickChip, harvestDate === tomorrow && styles.quickChipActive]}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      harvestDate === tomorrow && styles.quickChipTextActive,
                    ]}
                  >
                    {t.prebookTomorrow}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setHarvestDate(dayAfter)}
                  style={[styles.quickChip, harvestDate === dayAfter && styles.quickChipActive]}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      harvestDate === dayAfter && styles.quickChipTextActive,
                    ]}
                  >
                    {t.prebookDayAfter}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setHarvestDate(today)}
                  style={[styles.quickChip, harvestDate === today && styles.quickChipActive]}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      harvestDate === today && styles.quickChipTextActive,
                    ]}
                  >
                    {t.labourToday}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>{t.prebookPickupWindowLabel}</Text>
              <TextInput
                style={styles.input}
                value={pickupWindow}
                onChangeText={setPickupWindow}
                placeholder={PICKUP_WINDOWS[0]}
                placeholderTextColor="#94a3b8"
              />
              <View style={styles.chipWrap}>
                {PICKUP_WINDOWS.map(win => (
                  <TouchableOpacity
                    key={win}
                    onPress={() => setPickupWindow(win)}
                    style={[styles.quickChip, pickupWindow === win && styles.quickChipActive]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        pickupWindow === win && styles.quickChipTextActive,
                      ]}
                    >
                      {win}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.prebookLocationLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={farmLocation}
                    onChangeText={setFarmLocation}
                    placeholder={t.prebookLocationPlaceholder}
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.prebookContactLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
                    placeholder="9876543210"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder={t.prebookNotePlaceholder}
                placeholderTextColor="#94a3b8"
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.prebookSaveBtn}
                  onPress={() => {
                    if (!saving) void handleCreatePrebook();
                  }}
                />
                {cards.length > 0 ? (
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

          {cards.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="megaphone-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.prebookEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.prebookEmptySub}</Text>
            </View>
          ) : (
            cards.map(card => {
              const uLabel = unitLabel(card.unit);
              const isBusyPdf = sharingPdfId === card.id;
              return (
                <View key={card.id} style={styles.dealCard}>
                  <View style={styles.dealHeader}>
                    <View style={styles.dealBadgePill}>
                      <Ionicons name="leaf-outline" size={13} color="#92400e" />
                      <Text style={styles.dealBadgeText}>{t.prebookCardBadge}</Text>
                    </View>
                    <View style={styles.gradeBadge}>
                      <Text style={styles.gradeBadgeText}>{gradeLabel(card.grade)}</Text>
                    </View>
                  </View>

                  <Text style={styles.dealCropName}>{card.cropName}</Text>

                  <View style={styles.dealStatsRow}>
                    <View style={styles.dealStatBox}>
                      <Text style={styles.dealStatLabel}>{t.prebookAvailQtyLabel}</Text>
                      <Text style={styles.dealStatVal}>
                        {card.quantity} {uLabel}
                      </Text>
                    </View>
                    <View style={[styles.dealStatBox, styles.dealStatRate]}>
                      <Text style={styles.dealStatLabel}>{t.prebookFarmGateRateLabel}</Text>
                      <Text style={[styles.dealStatVal, { color: '#92400e' }]}>
                        {formatINR(card.farmGateRate)}/{uLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.dealInfoList}>
                    <View style={styles.dealInfoRow}>
                      <Ionicons name="calendar-outline" size={14} color={GREEN} />
                      <Text style={styles.dealInfoText}>
                        {formatShortDate(card.harvestDate, locale)} · {card.pickupWindow}
                      </Text>
                    </View>
                    {card.farmLocation ? (
                      <View style={styles.dealInfoRow}>
                        <Ionicons name="location-outline" size={14} color={GREEN} />
                        <Text style={styles.dealInfoText}>{card.farmLocation}</Text>
                      </View>
                    ) : null}
                    {card.contactPhone ? (
                      <View style={styles.dealInfoRow}>
                        <Ionicons name="call-outline" size={14} color={GREEN} />
                        <Text style={styles.dealInfoText}>{card.contactPhone}</Text>
                      </View>
                    ) : null}
                    {card.note ? <Text style={styles.dealNote}>{card.note}</Text> : null}
                  </View>

                  <View style={styles.shareActionsRow}>
                    <TouchableOpacity
                      onPress={() => {
                        if (!isBusyPdf) void handleSharePdf(card);
                      }}
                      style={styles.sharePdfBtn}
                    >
                      {isBusyPdf ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Ionicons name="document-outline" size={15} color="#fff" />
                      )}
                      <Text style={styles.sharePdfText}>{t.prebookSharePdfBtn}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleCopyWhatsAppText(card)}
                      style={styles.copyWaBtn}
                    >
                      <Ionicons name="copy-outline" size={15} color={GREEN} />
                      <Text style={styles.copyWaText}>{t.prebookCopyWaBtn}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleOpenWhatsAppShare(card)}
                      style={styles.waIconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t.prebookShareWaLabel}
                    >
                      <Ionicons name="logo-whatsapp" size={18} color={GREEN} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleDeleteCard(card.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      {confirmDeleteId === card.id ? (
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
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  segmentBtnActive: { backgroundColor: GREEN, borderColor: GREEN },
  segmentBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  segmentBtnTextActive: { color: '#fff' },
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
  dealCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    gap: 10,
  },
  dealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dealBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dealBadgeText: { fontSize: 11, fontWeight: '800', color: '#92400e' },
  gradeBadge: {
    backgroundColor: GREEN,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  gradeBadgeText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  dealCropName: { fontSize: 18, fontWeight: '900', color: INK },
  dealStatsRow: { flexDirection: 'row', gap: 8 },
  dealStatBox: {
    flex: 1,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 10,
  },
  dealStatRate: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  dealStatLabel: { fontSize: 11, fontWeight: '700', color: MUTED },
  dealStatVal: { fontSize: 16, fontWeight: '900', color: GREEN, marginTop: 2 },
  dealInfoList: { gap: 5 },
  dealInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dealInfoText: { fontSize: 13, fontWeight: '600', color: '#334155', flex: 1 },
  dealNote: { fontSize: 12, color: MUTED, fontStyle: 'italic', marginTop: 2 },
  shareActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  sharePdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  sharePdfText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  copyWaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  copyWaText: { fontSize: 12, fontWeight: '800', color: GREEN },
  waIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteInlineBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
});
