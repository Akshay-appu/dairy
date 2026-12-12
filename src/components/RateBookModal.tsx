import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
import {
  deleteRateBookItem,
  listRateBookItems,
  RATE_BOOK_UNITS,
  upsertRateBookItem,
  type RateBookItem,
  type RateBookUnit,
} from '../db/rateBookRepo';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import {
  useActiveLanguage,
  type VoiceSpeechLocale,
} from '../i18n/LanguageContext';
import type { VaaniLang } from '../vaani/types';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  stopAllVoiceActivity,
  unlockWebAudio,
} from '../vaani/voiceService';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR, parseAmount } from '../utils/format';
import { FormField, VoiceTextInput } from './FormField';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';

export function getRateBookUnitLabel(unit: RateBookUnit, t: Copy): string {
  switch (unit) {
    case 'box':
      return t.rateBookUnitBox;
    case 'crate':
      return t.rateBookUnitCrate;
    case 'bundle':
      return t.rateBookUnitBundle;
    case 'pcs':
      return t.rateBookUnitPcs;
    case 'kg':
    default:
      return t.rateBookUnitKg;
  }
}

export function RateBookModal({
  visible,
  isMobile,
  db,
  workspaceId,
  t,
  language,
  onClose,
  onChanged,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  t: Copy;
  language: Language;
  onClose: () => void;
  onChanged?: (items: RateBookItem[]) => void;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const { vaaniLang, setVoiceLocale } = useActiveLanguage();
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  useStopVoiceOnHide(visible);

  const handleSelectVoiceLang = (next: VaaniLang) => {
    unlockWebAudio();
    setVoiceLang(next);
    setVoiceLocale(resolveSttLocale(next) as VoiceSpeechLocale);
  };

  const [items, setItems] = useState<RateBookItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<RateBookUnit>('kg');
  const [retailText, setRetailText] = useState('');
  const [wholesaleText, setWholesaleText] = useState('');
  const [costText, setCostText] = useState('');
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('rate_book');
      return;
    }
    const unreg = registerVoiceOwnerYield('rate_book', () => {
      setVoiceStatus({ isListening: false, listeningLabel: '', errorMessage: null });
    });
    return () => {
      unreg();
      stopAllVoiceActivity('rate_book');
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    (async () => {
      try {
        const list = await listRateBookItems(db, workspaceId);
        if (alive) {
          setItems(list);
          onChanged?.(list);
        }
      } catch (err) {
        if (alive) {
          onError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId, onChanged, onError]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUnit('kg');
    setRetailText('');
    setWholesaleText('');
    setCostText('');
    setFormError('');
  };

  const handleEdit = (item: RateBookItem) => {
    setEditingId(item.id);
    setName(item.name);
    setUnit(item.unit);
    setRetailText(item.retailPrice > 0 ? String(item.retailPrice) : '');
    setWholesaleText(item.wholesalePrice > 0 ? String(item.wholesalePrice) : '');
    setCostText(item.costPrice != null && item.costPrice > 0 ? String(item.costPrice) : '');
    setFormError('');
    setToastMsg('');
    setConfirmDeleteId(null);
  };

  const handleSave = async () => {
    setFormError('');
    setToastMsg('');
    if (!db) {
      setFormError(t.rateBookNoDb);
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError(t.rateBookNameRequired);
      return;
    }
    const retailPrice = parseAmount(retailText) ?? 0;
    const wholesalePrice = parseAmount(wholesaleText) ?? 0;
    const parsedCost = parseAmount(costText) ?? 0;
    if (retailPrice <= 0 && wholesalePrice <= 0) {
      setFormError(t.rateBookRateRequired);
      return;
    }

    Keyboard.dismiss();
    setSaving(true);
    try {
      await upsertRateBookItem(
        db,
        {
          id: editingId,
          name: cleanName,
          unit,
          retailPrice,
          wholesalePrice,
          costPrice: parsedCost > 0 ? parsedCost : null,
        },
        workspaceId
      );
      resetForm();
      setToastMsg(t.rateBookSavedToast);
      const nextList = await listRateBookItems(db, workspaceId);
      setItems(nextList);
      onChanged?.(nextList);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!db) return;
    setSaving(true);
    try {
      await deleteRateBookItem(db, id, workspaceId);
      if (editingId === id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      setToastMsg(t.rateBookDeletedToast);
      const nextList = await listRateBookItems(db, workspaceId);
      setItems(nextList);
      onChanged?.(nextList);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    Keyboard.dismiss();
    resetForm();
    setToastMsg('');
    setConfirmDeleteId(null);
    onClose();
  };

  const activeUnitLabel = getRateBookUnitLabel(unit, t);
  const draftCostVal = parseAmount(costText) ?? 0;
  const draftRetailVal = parseAmount(retailText) ?? 0;
  const draftWholesaleVal = parseAmount(wholesaleText) ?? 0;
  const marginPreviews: {
    key: string;
    tierLabel: string | null;
    marginAmt: number;
    marginPct: number;
  }[] = [];
  if (draftCostVal > 0) {
    const showTierPrefix = draftRetailVal > 0 && draftWholesaleVal > 0;
    if (draftRetailVal > 0) {
      const diff = Math.round((draftRetailVal - draftCostVal) * 100) / 100;
      const pct = Math.round((diff / draftRetailVal) * 100);
      marginPreviews.push({
        key: 'retail',
        tierLabel: showTierPrefix ? t.pricingTierRetail : null,
        marginAmt: diff,
        marginPct: pct,
      });
    }
    if (draftWholesaleVal > 0) {
      const diff = Math.round((draftWholesaleVal - draftCostVal) * 100) / 100;
      const pct = Math.round((diff / draftWholesaleVal) * 100);
      marginPreviews.push({
        key: 'wholesale',
        tierLabel: showTierPrefix ? t.pricingTierWholesale : null,
        marginAmt: diff,
        marginPct: pct,
      });
    }
  }

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[shared.modalBackdrop, !isMobile && shared.modalBackdropCentered]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.sheet,
            !isMobile && styles.sheetDesktop,
            isMobile && {
              flex: 1,
              width: '100%',
              marginTop: Math.max(topInset, 10),
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.headerBadge}>
                  <Ionicons name="pricetags-outline" size={16} color={GREEN} />
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.rateBookTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={2}>
                {t.rateBookSubtitle}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              hitSlop={8}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t.cancel}
            >
              <Ionicons name="close" size={22} color={MUTED} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(24, insets.bottom + 16) },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!!toastMsg && (
              <View style={styles.toastBox}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.toastText}>{toastMsg}</Text>
              </View>
            )}

            {voiceStatus.isListening && (
              <View style={styles.listeningBanner}>
                <View style={styles.listeningDot} />
                <Text style={styles.listeningText}>{voiceStatus.listeningLabel}</Text>
              </View>
            )}
            {!voiceStatus.isListening && !!voiceStatus.errorMessage && (
              <View style={styles.voiceErrorBanner}>
                <Ionicons name="information-circle-outline" size={15} color="#B45309" />
                <Text style={styles.voiceErrorText}>{voiceStatus.errorMessage}</Text>
              </View>
            )}

            {/* Add / Edit Item Form Card */}
            <View style={styles.card}>
              <VoiceLanguageBar
                selectedLang={voiceLang}
                onSelectLang={handleSelectVoiceLang}
                style={{ marginBottom: 8 }}
                accessibilityLabel="Select voice language for rate book"
              />

              {editingId && (
                <View style={styles.editingBanner}>
                  <Ionicons name="create-outline" size={15} color={GREEN} />
                  <Text style={styles.editingBannerText}>{t.rateBookEditingLabel}</Text>
                  <TouchableOpacity onPress={resetForm} style={styles.cancelEditPill}>
                    <Text style={styles.cancelEditText}>{t.rateBookCancelEditBtn}</Text>
                  </TouchableOpacity>
                </View>
              )}

              <FormField
                label={t.rateBookItemNameLabel}
                value={name}
                onChangeText={v => {
                  setName(v);
                  if (formError) setFormError('');
                  if (toastMsg) setToastMsg('');
                }}
                placeholder={t.rateBookItemNamePlaceholder}
                language={language}
                maxLength={60}
                required
              />

              {/* Unit Selector */}
              <Text style={styles.fieldLabel}>{t.rateBookUnitLabel}</Text>
              <View style={styles.unitRow}>
                {RATE_BOOK_UNITS.map(u => {
                  const active = unit === u;
                  return (
                    <TouchableOpacity
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[styles.unitChip, active && styles.unitChipActive]}
                    >
                      <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                        {getRateBookUnitLabel(u, t)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Retail & Wholesale Rate Inputs */}
              <View style={styles.ratesRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.rateBookRetailRateLabel}</Text>
                  <VoiceTextInput
                    value={retailText}
                    onChangeText={v => {
                      setRetailText(v);
                      if (formError) setFormError('');
                    }}
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                    numericMode="decimal"
                    language={language}
                    maxLength={10}
                    compact
                    onStatusChange={setVoiceStatus}
                    leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                    containerStyle={styles.rateInputWrap}
                    inputStyle={styles.rateInput}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.rateBookWholesaleRateLabel}</Text>
                  <VoiceTextInput
                    value={wholesaleText}
                    onChangeText={v => {
                      setWholesaleText(v);
                      if (formError) setFormError('');
                    }}
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                    numericMode="decimal"
                    language={language}
                    maxLength={10}
                    compact
                    onStatusChange={setVoiceStatus}
                    leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                    containerStyle={styles.rateInputWrap}
                    inputStyle={styles.rateInput}
                  />
                </View>
              </View>

              {/* Optional Owner-Only Buy / Cost Price Input + Live Margin Preview */}
              <View style={styles.costBox}>
                <View style={styles.costHeaderRow}>
                  <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>
                    {t.rateBookCostPriceLabel}
                  </Text>
                  <View style={styles.ownerOnlyPill}>
                    <Ionicons name="lock-closed-outline" size={11} color="#92400E" />
                    <Text style={styles.ownerOnlyPillText}>{t.rateBookOwnerOnlyBadge}</Text>
                  </View>
                </View>

                <VoiceTextInput
                  value={costText}
                  onChangeText={v => {
                    setCostText(v);
                    if (formError) setFormError('');
                  }}
                  placeholder={t.rateBookCostPricePlaceholder}
                  placeholderTextColor="#94A3B8"
                  numericMode="decimal"
                  language={language}
                  maxLength={10}
                  compact
                  onStatusChange={setVoiceStatus}
                  leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                  containerStyle={styles.rateInputWrap}
                  inputStyle={styles.rateInput}
                />

                {marginPreviews.length > 0 && (
                  <View style={styles.marginPreviewStack}>
                    {marginPreviews.map(mp => {
                      const isLoss = mp.marginAmt < 0;
                      const formattedLine = t.rateBookMarginPreview
                        .replace('{amount}', formatINR(mp.marginAmt))
                        .replace('{unit}', activeUnitLabel)
                        .replace('{pct}', String(mp.marginPct));
                      return (
                        <View
                          key={mp.key}
                          style={[
                            styles.marginPreviewChip,
                            isLoss && styles.marginPreviewChipLoss,
                          ]}
                        >
                          <Ionicons
                            name={isLoss ? 'warning-outline' : 'trending-up-outline'}
                            size={13}
                            color={isLoss ? '#B45309' : GREEN}
                          />
                          <Text
                            style={[
                              styles.marginPreviewText,
                              isLoss && styles.marginPreviewTextLoss,
                            ]}
                          >
                            {mp.tierLabel ? `${mp.tierLabel} · ${formattedLine}` : formattedLine}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {!!formError && (
                <Text style={[shared.fieldError, { marginTop: 8 }]}>{formError}</Text>
              )}

              <TouchableOpacity
                onPress={() => void handleSave()}
                disabled={saving}
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name={editingId ? 'checkmark-circle-outline' : 'add-circle-outline'}
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.saveBtnText}>
                      {editingId ? t.rateBookUpdateBtn : t.rateBookAddBtn}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Saved Items List */}
            <View style={styles.card}>
              <View style={styles.listHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="list-outline" size={16} color={GREEN} />
                  <Text style={styles.sectionHeading}>
                    {t.rateBookSavedItemsHeading} ({items.length})
                  </Text>
                </View>
                {loading && <ActivityIndicator size="small" color={GREEN} />}
              </View>

              {items.length === 0 && !loading ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="pricetags-outline" size={26} color={MUTED} />
                  <Text style={styles.emptyText}>{t.rateBookEmpty}</Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {items.map(item => {
                    const unitLbl = getRateBookUnitLabel(item.unit, t);
                    const isConfirming = confirmDeleteId === item.id;
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.itemRow,
                          editingId === item.id && styles.itemRowEditing,
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.itemTitleRow}>
                            <Text style={styles.itemName} numberOfLines={1}>
                              {item.name}
                            </Text>
                            <View style={styles.unitTag}>
                              <Text style={styles.unitTagText}>{unitLbl}</Text>
                            </View>
                          </View>
                          <View style={styles.rateBadgesRow}>
                            <View style={styles.retailBadge}>
                              <Text style={styles.retailBadgeText}>
                                {t.pricingTierRetail}: {formatINR(item.retailPrice)}
                              </Text>
                            </View>
                            <View style={styles.wholesaleBadge}>
                              <Text style={styles.wholesaleBadgeText}>
                                {t.pricingTierWholesale}: {formatINR(item.wholesalePrice)}
                              </Text>
                            </View>
                            {item.costPrice != null && item.costPrice > 0 && (
                              <View style={styles.costBadge}>
                                <Ionicons name="lock-closed-outline" size={10} color="#92400E" />
                                <Text style={styles.costBadgeText}>
                                  {t.rateBookCostShort}: {formatINR(item.costPrice)}
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>

                        <View style={styles.itemActions}>
                          <TouchableOpacity
                            onPress={() => handleEdit(item)}
                            style={styles.iconActionBtn}
                            accessibilityRole="button"
                            accessibilityLabel={t.rateBookUpdateBtn}
                          >
                            <Ionicons name="create-outline" size={17} color={GREEN} />
                          </TouchableOpacity>
                          {isConfirming ? (
                            <TouchableOpacity
                              onPress={() => void handleDelete(item.id)}
                              disabled={saving}
                              style={styles.confirmDeleteBtn}
                              accessibilityRole="button"
                              accessibilityLabel={t.delete}
                            >
                              <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                              <Text style={styles.confirmDeleteText}>{t.delete}</Text>
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity
                              onPress={() => setConfirmDeleteId(item.id)}
                              style={[styles.iconActionBtn, styles.deleteActionBtn]}
                              accessibilityRole="button"
                              accessibilityLabel={t.delete}
                            >
                              <Ionicons name="trash-outline" size={17} color={DANGER} />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#F5F9F5',
    overflow: 'hidden',
  },
  sheetDesktop: {
    borderRadius: 22,
    width: '100%',
    maxWidth: 620,
    maxHeight: '90%',
    height: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
  },
  headerBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  headerSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 3,
    lineHeight: 16,
  },
  closeBtn: {
    padding: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 12,
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: GREEN,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  listeningDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  voiceErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  voiceErrorText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  editingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  editingBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  cancelEditPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  cancelEditText: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    marginBottom: 6,
    marginTop: 4,
  },
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  unitChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#F4FAF5',
  },
  unitChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  unitChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  ratesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rateInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 10,
    paddingLeft: 9,
    paddingRight: 2,
    minHeight: 42,
  },
  rupeePrefix: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
    marginRight: 4,
  },
  rateInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    paddingVertical: 7,
  },
  saveBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 12,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 10,
  },
  itemRowEditing: {
    borderColor: GREEN,
    backgroundColor: '#EDF7EE',
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  unitTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: LIGHT_GREEN,
  },
  unitTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  rateBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  retailBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  retailBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  wholesaleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  wholesaleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E40AF',
  },
  costBox: {
    marginTop: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  costHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  ownerOnlyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  ownerOnlyPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  marginPreviewStack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  marginPreviewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  marginPreviewChipLoss: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  marginPreviewText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  marginPreviewTextLoss: {
    color: '#B45309',
  },
  costBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  costBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActionBtn: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  confirmDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    height: 34,
    borderRadius: 9,
    backgroundColor: DANGER,
  },
  confirmDeleteText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
