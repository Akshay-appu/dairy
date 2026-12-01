import React, { useEffect, useMemo, useState } from 'react';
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
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import {
  listRateBookItems,
  RATE_BOOK_UNITS,
  rateForTier,
  type RateBookItem,
  type RateBookUnit,
} from '../db/rateBookRepo';
import type { FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { shareFreshClearancePdf } from '../services/billPdf';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  extractSpokenPrice,
  resolveShopIdentity,
  sanitizeTypedPrice,
} from '../utils/billing';
import { formatINR, formatShortDate, parseAmount, todayDateString } from '../utils/format';
import { copyToClipboard, shareTextMessage } from '../utils/share';
import { uuidv4 } from '../utils/uuid';
import { FormField, VoiceMicButton } from './FormField';
import { getRateBookUnitLabel } from './RateBookModal';

type DiscountPresetMode = '10' | '20' | '30' | 'custom_pct' | 'direct';
type ValidUntilPreset = '9pm' | '8pm' | 'stock' | 'custom';

type ClearanceRowDraft = {
  key: string;
  rateBookItemId: string | null;
  name: string;
  unit: RateBookUnit;
  availableQtyText: string;
  originalRateText: string;
  clearanceRateText: string;
  /** Owner-only cost price from Rate Book for below-cost guardrail; NEVER shared. */
  costPrice: number | null;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function calcDiscountedRate(originalRate: number, pct: number): number {
  if (originalRate <= 0) return 0;
  const clampedPct = Math.min(95, Math.max(0, pct));
  return round2(originalRate * (1 - clampedPct / 100));
}

function makeEmptyClearanceRow(name: string = ''): ClearanceRowDraft {
  return {
    key: uuidv4(),
    rateBookItemId: null,
    name,
    unit: 'kg',
    availableQtyText: '',
    originalRateText: '',
    clearanceRateText: '',
    costPrice: null,
  };
}

export function FreshClearanceModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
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

  const [rateBookItems, setRateBookItems] = useState<RateBookItem[]>([]);
  const [rows, setRows] = useState<ClearanceRowDraft[]>(() => [makeEmptyClearanceRow()]);
  const [discountMode, setDiscountMode] = useState<DiscountPresetMode>('20');
  const [customPctText, setCustomPctText] = useState('25');
  const [validPreset, setValidPreset] = useState<ValidUntilPreset>('9pm');
  const [customValidText, setCustomValidText] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [sharingPdf, setSharingPdf] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    void listRateBookItems(db, workspaceId)
      .then(list => {
        if (alive) setRateBookItems(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId]);

  const activePresetPct = useMemo<number | null>(() => {
    if (discountMode === '10') return 10;
    if (discountMode === '20') return 20;
    if (discountMode === '30') return 30;
    if (discountMode === 'custom_pct') {
      const parsed = parseAmount(customPctText);
      return parsed !== null && parsed >= 0 ? Math.min(95, parsed) : 0;
    }
    return null;
  }, [discountMode, customPctText]);

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  const locationLabel = useMemo(() => {
    return [farmProfile?.village, farmProfile?.taluk, farmProfile?.district]
      .map(s => s?.trim())
      .filter(Boolean)
      .join(', ');
  }, [farmProfile?.village, farmProfile?.taluk, farmProfile?.district]);

  const resolvedValidUntil = useMemo(() => {
    if (validPreset === '8pm') return t.clearanceValid8Pm;
    if (validPreset === 'stock') return t.clearanceValidWhileStockLasts;
    if (validPreset === 'custom') {
      return customValidText.trim() || t.clearanceValid9Pm;
    }
    return t.clearanceValid9Pm;
  }, [
    customValidText,
    t.clearanceValid8Pm,
    t.clearanceValid9Pm,
    t.clearanceValidWhileStockLasts,
    validPreset,
  ]);

  const applyPercentageToRows = (pct: number) => {
    setRows(prev =>
      prev.map(r => {
        const orig = parseAmount(r.originalRateText) ?? 0;
        if (orig <= 0) return r;
        const deal = calcDiscountedRate(orig, pct);
        return { ...r, clearanceRateText: deal > 0 ? String(deal) : '' };
      })
    );
  };

  const handleSelectDiscountMode = (nextMode: DiscountPresetMode) => {
    setDiscountMode(nextMode);
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
    if (nextMode === '10') applyPercentageToRows(10);
    else if (nextMode === '20') applyPercentageToRows(20);
    else if (nextMode === '30') applyPercentageToRows(30);
    else if (nextMode === 'custom_pct') {
      const pct = Math.min(95, Math.max(0, parseAmount(customPctText) ?? 0));
      applyPercentageToRows(pct);
    }
  };

  const handleCustomPctChange = (raw: string) => {
    const clean = sanitizeTypedPrice(raw);
    setCustomPctText(clean);
    setDiscountMode('custom_pct');
    const pct = Math.min(95, Math.max(0, parseAmount(clean) ?? 0));
    applyPercentageToRows(pct);
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const updateRow = (key: string, patch: Partial<ClearanceRowDraft>) => {
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)));
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleOriginalRateChange = (key: string, raw: string) => {
    const clean = sanitizeTypedPrice(raw);
    const orig = parseAmount(clean) ?? 0;
    setRows(prev =>
      prev.map(r => {
        if (r.key !== key) return r;
        if (activePresetPct !== null && orig > 0) {
          const deal = calcDiscountedRate(orig, activePresetPct);
          return {
            ...r,
            originalRateText: clean,
            clearanceRateText: deal > 0 ? String(deal) : '',
          };
        }
        return { ...r, originalRateText: clean };
      })
    );
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleDirectClearanceRateChange = (key: string, raw: string) => {
    const clean = sanitizeTypedPrice(raw);
    setDiscountMode('direct');
    updateRow(key, { clearanceRateText: clean });
  };

  const handlePickRateBookItem = (item: RateBookItem) => {
    const retailRate = rateForTier(item, 'retail');
    const dealRate =
      activePresetPct !== null && retailRate > 0
        ? calcDiscountedRate(retailRate, activePresetPct)
        : retailRate;

    const draft: ClearanceRowDraft = {
      key: uuidv4(),
      rateBookItemId: item.id,
      name: item.name,
      unit: item.unit,
      availableQtyText: '',
      originalRateText: retailRate > 0 ? String(retailRate) : '',
      clearanceRateText: dealRate > 0 ? String(dealRate) : '',
      costPrice: item.costPrice ?? null,
    };

    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.originalRateText.trim() && !last.clearanceRateText.trim()) {
        return prev.map((r, idx) => (idx === prev.length - 1 ? { ...draft, key: r.key } : r));
      }
      return [...prev, draft];
    });
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleQuickVegChip = (vegName: string) => {
    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.originalRateText.trim()) {
        return prev.map((r, idx) => (idx === prev.length - 1 ? { ...r, name: vegName } : r));
      }
      return [...prev, makeEmptyClearanceRow(vegName)];
    });
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleRemoveRow = (key: string) => {
    setRows(prev => (prev.length <= 1 ? [makeEmptyClearanceRow()] : prev.filter(r => r.key !== key)));
  };

  const preparedItems = useMemo(() => {
    return rows
      .filter(r => r.name.trim().length > 0)
      .map(r => {
        const orig = parseAmount(r.originalRateText) ?? 0;
        const rawDeal = parseAmount(r.clearanceRateText) ?? 0;
        const deal = rawDeal > 0 ? rawDeal : orig;
        const discountPct =
          orig > 0 && deal > 0 && deal < orig
            ? Math.round(((orig - deal) / orig) * 100)
            : 0;
        return {
          name: r.name.trim(),
          originalRate: orig,
          clearanceRate: deal,
          discountPct,
          unitLabel: getRateBookUnitLabel(r.unit, t),
          availableQty: r.availableQtyText.trim() || undefined,
        };
      })
      .filter(item => item.clearanceRate > 0);
  }, [rows, t]);

  const formattedStatusText = useMemo(() => {
    const todayFormatted = formatShortDate(todayDateString(), locale);
    const lines: string[] = [
      `${t.clearanceBannerBadge} (${todayFormatted})`,
      shopIdentity.shopName,
    ];
    if (shopIdentity.ownerName) {
      lines.push(`${t.billOwnerLabel}: ${shopIdentity.ownerName}`);
    }
    if (shopIdentity.shopPhone) {
      lines.push(`${t.billPhoneLabel}: ${shopIdentity.shopPhone}`);
    }
    if (locationLabel) {
      lines.push(`${t.freshStockMsgLocation}: ${locationLabel}`);
    }
    lines.push('');

    preparedItems.forEach((item, idx) => {
      const dealPart = `${formatINR(item.clearanceRate)}${item.unitLabel}`;
      const discountPart =
        item.discountPct > 0 && item.originalRate > item.clearanceRate
          ? ` (${t.clearanceWasLabel} ${formatINR(item.originalRate)}, ${item.discountPct}% ${t.clearanceOffWord})`
          : '';
      const qtyPart = item.availableQty
        ? ` | ${t.clearanceQtyShort}: ${item.availableQty}`
        : '';
      lines.push(`${idx + 1}. ${item.name} - ${dealPart}${discountPart}${qtyPart}`);
    });

    lines.push('');
    lines.push(`${t.clearanceValidPrefix} ${resolvedValidUntil}`);
    if (pickupNote.trim()) {
      lines.push(pickupNote.trim());
    }
    lines.push('');
    lines.push(t.webReceiptPoweredBy);
    return lines.join('\n');
  }, [locale, locationLabel, pickupNote, preparedItems, resolvedValidUntil, shopIdentity, t]);

  const handleShareDealPdf = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (preparedItems.length === 0) {
      setErrorMsg(t.clearanceEmptyError);
      return;
    }
    Keyboard.dismiss();
    setSharingPdf(true);
    try {
      const dateFormatted = formatShortDate(todayDateString(), locale);
      await shareFreshClearancePdf({
        shopIdentity,
        locationLabel: locationLabel || undefined,
        dateFormatted,
        validUntil: resolvedValidUntil,
        items: preparedItems,
        pickupNote: pickupNote.trim() || undefined,
        t,
        language,
      });
      setFeedbackMsg(t.clearancePdfReadyToast);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t.exportErrorGeneric;
      setErrorMsg(msg);
      onError(msg);
    } finally {
      setSharingPdf(false);
    }
  };

  const handleCopyStatusText = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (preparedItems.length === 0) {
      setErrorMsg(t.clearanceEmptyError);
      return;
    }
    try {
      const ok = await copyToClipboard(formattedStatusText);
      if (ok) {
        setFeedbackMsg(t.clearanceCopiedToast);
      } else {
        const outcome = await shareTextMessage(t.clearanceTitle, formattedStatusText);
        if (outcome === 'copied') {
          setFeedbackMsg(t.clearanceCopiedToast);
        }
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t.exportErrorGeneric;
      setErrorMsg(msg);
      onError(msg);
    }
  };

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <View style={styles.headerBadge}>
                  <Ionicons name="flash-outline" size={16} color="#B45309" />
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.clearanceTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={2}>
                {t.clearanceSubtitle}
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
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* 1-Click Discount Presets Card */}
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="pricetag-outline" size={15} color={GREEN} />
                <Text style={styles.sectionTitle}>{t.clearanceDiscountPresetLabel}</Text>
              </View>

              <View style={styles.presetRow}>
                {(
                  [
                    { key: '10' as const, label: t.clearancePreset10 },
                    { key: '20' as const, label: t.clearancePreset20 },
                    { key: '30' as const, label: t.clearancePreset30 },
                    { key: 'custom_pct' as const, label: t.clearancePresetCustomPct },
                    { key: 'direct' as const, label: t.clearancePresetDirectPrice },
                  ]
                ).map(p => {
                  const active = discountMode === p.key;
                  return (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => handleSelectDiscountMode(p.key)}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {discountMode === 'custom_pct' && (
                <View style={styles.customPctRow}>
                  <Text style={styles.customPctLabel}>{t.clearanceCustomPctInputLabel}</Text>
                  <View style={[styles.customPctBox, { minWidth: 155 }]}>
                    <TextInput
                      value={customPctText}
                      onChangeText={handleCustomPctChange}
                      placeholder="25"
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                      style={styles.customPctInput}
                      maxLength={4}
                    />
                    <Text style={styles.pctSuffix}>%</Text>
                    <VoiceMicButton
                      value=""
                      onChangeText={spoken => {
                        const extracted = extractSpokenPrice(spoken);
                        if (extracted) handleCustomPctChange(extracted);
                      }}
                      language={language}
                      compact
                      onStatusChange={setVoiceStatus}
                    />
                  </View>
                </View>
              )}
            </View>

            {/* Rate Book Quick Pick + Clearance Items */}
            <View style={styles.card}>
              {rateBookItems.length > 0 && (
                <>
                  <View style={styles.sectionHeaderRow}>
                    <Ionicons name="pricetags-outline" size={15} color={GREEN} />
                    <Text style={styles.sectionTitle}>{t.clearanceFromRateBook}</Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsScrollRow}
                  >
                    {rateBookItems.map(item => {
                      const retail = rateForTier(item, 'retail');
                      const unitLbl = getRateBookUnitLabel(item.unit, t);
                      return (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => handlePickRateBookItem(item)}
                          style={styles.rateBookChip}
                        >
                          <Ionicons name="add" size={13} color={GREEN} />
                          <Text style={styles.rateBookChipName}>{item.name}</Text>
                          {retail > 0 && (
                            <Text style={styles.rateBookChipPrice}>
                              {formatINR(retail)}
                              {unitLbl}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              )}

              {/* Quick Produce Chips fallback */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsScrollRow}
              >
                {quickVegetableNames[language].map(veg => (
                  <TouchableOpacity
                    key={veg}
                    onPress={() => handleQuickVegChip(veg)}
                    style={styles.quickChip}
                  >
                    <Ionicons name="add" size={13} color={GREEN} />
                    <Text style={styles.quickChipText}>{veg}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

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

              {/* Clearance Item Rows */}
              <View style={{ gap: 10 }}>
                {rows.map((row, idx) => {
                  const origNum = parseAmount(row.originalRateText) ?? 0;
                  const dealNum = parseAmount(row.clearanceRateText) ?? 0;
                  const effectiveDiscount =
                    origNum > 0 && dealNum > 0 && dealNum < origNum
                      ? Math.round(((origNum - dealNum) / origNum) * 100)
                      : 0;
                  const isBelowCost =
                    row.costPrice != null &&
                    row.costPrice > 0 &&
                    dealNum > 0 &&
                    dealNum < row.costPrice - 0.005;

                  return (
                    <View key={row.key} style={styles.rowCard}>
                      {/* Row Top: # + Name + Trash */}
                      <View style={styles.rowTop}>
                        <View style={styles.indexPill}>
                          <Text style={styles.indexPillText}>{idx + 1}</Text>
                        </View>
                        <View style={styles.nameBox}>
                          <TextInput
                            value={row.name}
                            onChangeText={v => updateRow(row.key, { name: v })}
                            placeholder={t.freshStockItemPlaceholder}
                            placeholderTextColor="#94A3B8"
                            style={styles.rowInput}
                            maxLength={80}
                          />
                          <VoiceMicButton
                            value={row.name}
                            onChangeText={v => updateRow(row.key, { name: v })}
                            language={language}
                            compact
                            onStatusChange={setVoiceStatus}
                          />
                        </View>
                        <TouchableOpacity
                          onPress={() => handleRemoveRow(row.key)}
                          style={styles.removeBtn}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={t.delete}
                        >
                          <Ionicons name="trash-outline" size={17} color={DANGER} />
                        </TouchableOpacity>
                      </View>

                      {/* Regular Price + Clearance Price */}
                      <View style={styles.pricePairRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.miniLabel}>{t.clearanceRegularPriceLabel}</Text>
                          <View style={styles.rateBox}>
                            <Text style={styles.rupeePrefixMuted}>₹</Text>
                            <TextInput
                              value={row.originalRateText}
                              onChangeText={v => handleOriginalRateChange(row.key, v)}
                              placeholder="0"
                              placeholderTextColor="#94A3B8"
                              keyboardType="decimal-pad"
                              style={styles.rateInput}
                              maxLength={8}
                            />
                            <VoiceMicButton
                              value=""
                              onChangeText={spoken => {
                                const extracted = extractSpokenPrice(spoken);
                                if (extracted) handleOriginalRateChange(row.key, extracted);
                              }}
                              language={language}
                              compact
                              onStatusChange={setVoiceStatus}
                            />
                          </View>
                        </View>

                        <View style={{ flex: 1 }}>
                          <View style={styles.dealLabelRow}>
                            <Text style={[styles.miniLabel, { color: GREEN }]}>
                              {t.clearanceDealPriceLabel}
                            </Text>
                            {effectiveDiscount > 0 && (
                              <View style={styles.discountTag}>
                                <Text style={styles.discountTagText}>-{effectiveDiscount}%</Text>
                              </View>
                            )}
                          </View>
                          <View style={[styles.rateBox, styles.dealRateBox]}>
                            <Text style={styles.rupeePrefix}>₹</Text>
                            <TextInput
                              value={row.clearanceRateText}
                              onChangeText={v => handleDirectClearanceRateChange(row.key, v)}
                              placeholder="0"
                              placeholderTextColor="#94A3B8"
                              keyboardType="decimal-pad"
                              style={[styles.rateInput, { color: GREEN }]}
                              maxLength={8}
                            />
                            <VoiceMicButton
                              value=""
                              onChangeText={spoken => {
                                const extracted = extractSpokenPrice(spoken);
                                if (extracted) handleDirectClearanceRateChange(row.key, extracted);
                              }}
                              language={language}
                              compact
                              onStatusChange={setVoiceStatus}
                            />
                          </View>
                        </View>
                      </View>

                      {/* Available Qty + Unit Selector */}
                      <View style={styles.qtyUnitRow}>
                        <View style={styles.availQtyBox}>
                          <Ionicons name="cube-outline" size={14} color={MUTED} />
                          <TextInput
                            value={row.availableQtyText}
                            onChangeText={v => updateRow(row.key, { availableQtyText: v })}
                            placeholder={t.clearanceAvailQtyPlaceholder}
                            placeholderTextColor="#94A3B8"
                            style={styles.availQtyInput}
                            maxLength={24}
                          />
                          <VoiceMicButton
                            value=""
                            onChangeText={spoken => {
                              const extracted = extractSpokenPrice(spoken);
                              updateRow(row.key, { availableQtyText: extracted || spoken });
                            }}
                            language={language}
                            compact
                            onStatusChange={setVoiceStatus}
                          />
                        </View>

                        <View style={styles.unitChipsRow}>
                          {RATE_BOOK_UNITS.map(u => {
                            const active = row.unit === u;
                            return (
                              <TouchableOpacity
                                key={u}
                                onPress={() => updateRow(row.key, { unit: u })}
                                style={[styles.unitChip, active && styles.unitChipActive]}
                              >
                                <Text
                                  style={[
                                    styles.unitChipText,
                                    active && styles.unitChipTextActive,
                                  ]}
                                >
                                  {getRateBookUnitLabel(u, t)}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      {/* Owner-Safe Margin Guardrail (Editor-Only) */}
                      {isBelowCost && (
                        <View style={styles.belowCostWarnRow}>
                          <Ionicons name="warning-outline" size={13} color="#B45309" />
                          <Text style={styles.belowCostWarnText}>{t.billBelowCostWarning}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {!!errorMsg && (
                <Text style={[shared.fieldError, { marginTop: 8 }]}>{errorMsg}</Text>
              )}

              <TouchableOpacity
                onPress={() => setRows(prev => [...prev, makeEmptyClearanceRow()])}
                style={styles.addRowBtn}
              >
                <Ionicons name="add-circle-outline" size={18} color={GREEN} />
                <Text style={styles.addRowBtnText}>{t.clearanceAddCustomItemBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* Valid-Until Picker & Optional Shop Note */}
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="time-outline" size={15} color={GREEN} />
                <Text style={styles.sectionTitle}>{t.clearanceValidUntilLabel}</Text>
              </View>

              <View style={styles.presetRow}>
                {(
                  [
                    { key: '9pm' as const, label: t.clearanceValid9Pm },
                    { key: '8pm' as const, label: t.clearanceValid8Pm },
                    { key: 'stock' as const, label: t.clearanceValidWhileStockLasts },
                    { key: 'custom' as const, label: t.clearanceValidCustom },
                  ]
                ).map(vp => {
                  const active = validPreset === vp.key;
                  return (
                    <TouchableOpacity
                      key={vp.key}
                      onPress={() => setValidPreset(vp.key)}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                        {vp.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {validPreset === 'custom' && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                  <TextInput
                    value={customValidText}
                    onChangeText={setCustomValidText}
                    placeholder={t.clearanceValidCustomPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={[styles.customValidInput, { flex: 1, marginTop: 0 }]}
                    maxLength={60}
                  />
                  <VoiceMicButton
                    value={customValidText}
                    onChangeText={setCustomValidText}
                    language={language}
                    compact
                    onStatusChange={setVoiceStatus}
                  />
                </View>
              )}

              <View style={{ marginTop: 10 }}>
                <FormField
                  label={t.clearanceNoteLabel}
                  value={pickupNote}
                  onChangeText={setPickupNote}
                  placeholder={t.clearanceNotePlaceholder}
                  language={language}
                  maxLength={160}
                />
              </View>
            </View>

            {/* Live Clean WhatsApp Status Preview */}
            {preparedItems.length > 0 && (
              <View style={styles.previewCard}>
                <View style={styles.previewHeaderRow}>
                  <Ionicons name="logo-whatsapp" size={14} color={GREEN} />
                  <Text style={styles.previewHeading}>{t.clearancePreviewHeading}</Text>
                </View>
                <Text style={styles.previewText}>{formattedStatusText}</Text>
              </View>
            )}

            {!!feedbackMsg && (
              <View style={styles.feedbackToast}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.feedbackText}>{feedbackMsg}</Text>
              </View>
            )}
          </ScrollView>

          {/* Sticky Footer: 1-Tap Share Deal Card (PDF) & Copy WhatsApp Status Text */}
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}
          >
            <TouchableOpacity
              onPress={() => void handleShareDealPdf()}
              disabled={sharingPdf}
              style={[styles.primaryShareBtn, sharingPdf && { opacity: 0.7 }]}
            >
              {sharingPdf ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryShareBtnText}>{t.clearanceSharePdfBtn}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleCopyStatusText()}
              style={styles.secondaryCopyBtn}
            >
              <Ionicons name="copy-outline" size={16} color={GREEN} />
              <Text style={styles.secondaryCopyBtnText}>{t.clearanceCopyStatusBtn}</Text>
            </TouchableOpacity>
          </View>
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
    maxWidth: 640,
    maxHeight: '92%',
    height: '92%',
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
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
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
    paddingBottom: 20,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#F4FAF5',
  },
  presetChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  customPctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  customPctLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  customPctBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 10,
    minWidth: 88,
  },
  customPctInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
    paddingVertical: 6,
    textAlign: 'right',
  },
  pctSuffix: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
    marginLeft: 4,
  },
  chipsScrollRow: {
    flexDirection: 'row',
    gap: 7,
    paddingBottom: 10,
  },
  rateBookChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  rateBookChipName: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  rateBookChipPrice: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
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
    marginBottom: 8,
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
    marginBottom: 8,
  },
  voiceErrorText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
  },
  rowCard: {
    backgroundColor: '#F9FCF9',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 10,
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  indexPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  nameBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 10,
    paddingLeft: 9,
    paddingRight: 2,
    minHeight: 40,
  },
  rowInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    paddingVertical: 7,
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pricePairRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    marginBottom: 4,
  },
  dealLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 4,
  },
  discountTag: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  discountTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  rateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 10,
    paddingLeft: 8,
    paddingRight: 2,
    minHeight: 40,
  },
  dealRateBox: {
    borderColor: '#81C784',
    backgroundColor: '#F4FAF5',
  },
  rupeePrefix: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
    marginRight: 3,
  },
  rupeePrefixMuted: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
    marginRight: 3,
  },
  rateInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: INK,
    paddingVertical: 6,
  },
  qtyUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  availQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingHorizontal: 8,
    minWidth: 120,
    flex: 1,
    minHeight: 36,
  },
  availQtyInput: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    paddingVertical: 5,
  },
  unitChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  unitChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D5E2D8',
    backgroundColor: '#FFFFFF',
  },
  unitChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  unitChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  belowCostWarnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  belowCostWarnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  addRowBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#A5D6A7',
    backgroundColor: '#F4FAF5',
  },
  addRowBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
  customValidInput: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '600',
    color: INK,
  },
  previewCard: {
    backgroundColor: '#F0F8F1',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    padding: 12,
    gap: 6,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  previewText: {
    fontSize: 12,
    color: INK,
    lineHeight: 18,
    fontWeight: '600',
  },
  feedbackToast: {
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
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DCE8DE',
    gap: 8,
  },
  primaryShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 13,
    paddingVertical: 13,
  },
  primaryShareBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#A5D6A7',
    borderRadius: 13,
    paddingVertical: 11,
  },
  secondaryCopyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
});
