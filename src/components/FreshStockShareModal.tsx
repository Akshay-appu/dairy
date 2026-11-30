import React, { useMemo, useState } from 'react';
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
import type { FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { shareFreshStockPdf } from '../services/billPdf';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  extractSpokenPrice,
  resolveShopIdentity,
  sanitizeTypedPrice,
} from '../utils/billing';
import { formatShortDate, parseAmount, todayDateString } from '../utils/format';
import { copyToClipboard, shareTextMessage } from '../utils/share';
import { uuidv4 } from '../utils/uuid';
import { FormField, VoiceMicButton } from './FormField';

type StockUnit = 'kg' | 'box' | 'crate' | 'bundle';

type StockRowDraft = {
  key: string;
  name: string;
  rateText: string;
  unit: StockUnit;
};

const STOCK_UNITS: StockUnit[] = ['kg', 'box', 'crate', 'bundle'];

function makeEmptyStockRow(name: string = ''): StockRowDraft {
  return {
    key: uuidv4(),
    name,
    rateText: '',
    unit: 'kg',
  };
}

function getStockUnitLabel(unit: StockUnit, t: Copy): string {
  switch (unit) {
    case 'box':
      return t.freshStockUnitBox;
    case 'crate':
      return t.freshStockUnitCrate;
    case 'bundle':
      return t.freshStockUnitBundle;
    case 'kg':
    default:
      return t.freshStockUnitKg;
  }
}

export function FreshStockShareModal({
  visible,
  isMobile,
  workspaceName,
  farmProfile,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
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

  const [rows, setRows] = useState<StockRowDraft[]>(() => [makeEmptyStockRow()]);
  const [pickupNote, setPickupNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [sharingPdf, setSharingPdf] = useState(false);
  const [rowVoiceStatus, setRowVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  const locationLabel = useMemo(() => {
    return [
      farmProfile?.village,
      farmProfile?.taluk,
      farmProfile?.district,
    ]
      .map(s => s?.trim())
      .filter(Boolean)
      .join(', ');
  }, [farmProfile?.village, farmProfile?.taluk, farmProfile?.district]);

  const validItems = useMemo(() => {
    return rows.filter(r => r.name.trim().length > 0);
  }, [rows]);

  const formattedMessage = useMemo(() => {
    const todayFormatted = formatShortDate(todayDateString(), locale);
    const lines: string[] = [
      `${t.freshStockMsgHeader} (${todayFormatted})`,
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

    validItems.forEach((item, idx) => {
      const rate = parseAmount(item.rateText);
      const unitLabel = getStockUnitLabel(item.unit, t);
      if (rate !== null && rate > 0) {
        lines.push(`${idx + 1}. ${item.name.trim()} - ₹${rate}/${unitLabel}`);
      } else {
        lines.push(`${idx + 1}. ${item.name.trim()}`);
      }
    });

    if (pickupNote.trim()) {
      lines.push('');
      lines.push(pickupNote.trim());
    }

    lines.push('');
    lines.push(t.freshStockMsgFooter);
    return lines.join('\n');
  }, [locationLabel, locale, pickupNote, shopIdentity, t, validItems]);

  const updateRow = (key: string, patch: Partial<StockRowDraft>) => {
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)));
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleQuickChip = (vegName: string) => {
    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.rateText.trim()) {
        return prev.map((r, idx) => (idx === prev.length - 1 ? { ...r, name: vegName } : r));
      }
      return [...prev, makeEmptyStockRow(vegName)];
    });
    if (errorMsg) setErrorMsg('');
    if (feedbackMsg) setFeedbackMsg('');
  };

  const handleRemoveRow = (key: string) => {
    setRows(prev => (prev.length <= 1 ? [makeEmptyStockRow()] : prev.filter(r => r.key !== key)));
  };

  const handleSharePdf = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (validItems.length === 0) {
      setErrorMsg(t.freshStockEmptyError);
      return;
    }
    Keyboard.dismiss();
    setSharingPdf(true);
    try {
      const dateFormatted = formatShortDate(todayDateString(), locale);
      await shareFreshStockPdf({
        shopIdentity,
        locationLabel: locationLabel || undefined,
        dateFormatted,
        items: validItems.map(item => ({
          name: item.name.trim(),
          rate: parseAmount(item.rateText),
          unitLabel: getStockUnitLabel(item.unit, t),
        })),
        pickupNote: pickupNote.trim() || undefined,
        t,
        language,
      });
      setFeedbackMsg(t.freshStockPdfReadyToast);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t.exportErrorGeneric;
      setErrorMsg(msg);
      onError(msg);
    } finally {
      setSharingPdf(false);
    }
  };

  const handleCopy = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (validItems.length === 0) {
      setErrorMsg(t.freshStockEmptyError);
      return;
    }
    try {
      const ok = await copyToClipboard(formattedMessage);
      if (ok) {
        setFeedbackMsg(t.freshStockCopiedToast);
      } else {
        const outcome = await shareTextMessage(t.freshStockTitle, formattedMessage);
        if (outcome === 'copied') {
          setFeedbackMsg(t.freshStockCopiedToast);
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
                  <Ionicons name="leaf-outline" size={16} color={GREEN} />
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.freshStockTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={2}>
                {t.freshStockSubtitle}
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={MUTED} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Quick Produce Chips */}
            <View style={styles.card}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickChipsRow}
              >
                {quickVegetableNames[language].map(veg => (
                  <TouchableOpacity
                    key={veg}
                    onPress={() => handleQuickChip(veg)}
                    style={styles.quickChip}
                  >
                    <Ionicons name="add" size={13} color={GREEN} />
                    <Text style={styles.quickChipText}>{veg}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {rowVoiceStatus.isListening && (
                <View style={styles.listeningBanner}>
                  <View style={styles.listeningDot} />
                  <Text style={styles.listeningText}>{rowVoiceStatus.listeningLabel}</Text>
                </View>
              )}
              {!rowVoiceStatus.isListening && !!rowVoiceStatus.errorMessage && (
                <View style={styles.voiceErrorBanner}>
                  <Ionicons name="information-circle-outline" size={15} color="#B45309" />
                  <Text style={styles.voiceErrorText}>{rowVoiceStatus.errorMessage}</Text>
                </View>
              )}

              {/* Stock Item Rows */}
              <View style={{ gap: 10 }}>
                {rows.map((row, idx) => (
                  <View key={row.key} style={styles.rowCard}>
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
                          onStatusChange={setRowVoiceStatus}
                        />
                      </View>
                      <TouchableOpacity
                        onPress={() => handleRemoveRow(row.key)}
                        style={styles.removeBtn}
                        hitSlop={6}
                      >
                        <Ionicons name="trash-outline" size={17} color={DANGER} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.rowBottom}>
                      <View style={styles.rateBox}>
                        <Text style={styles.rupeePrefix}>₹</Text>
                        <TextInput
                          value={row.rateText}
                          onChangeText={v =>
                            updateRow(row.key, { rateText: sanitizeTypedPrice(v) })
                          }
                          placeholder={t.freshStockRatePlaceholder}
                          placeholderTextColor="#94A3B8"
                          keyboardType="decimal-pad"
                          style={styles.rateInput}
                          maxLength={8}
                        />
                        <VoiceMicButton
                          value=""
                          onChangeText={spoken => {
                            const extracted = extractSpokenPrice(spoken);
                            if (extracted) {
                              updateRow(row.key, { rateText: extracted });
                            }
                          }}
                          language={language}
                          compact
                          onStatusChange={setRowVoiceStatus}
                        />
                      </View>

                      <View style={styles.unitChipsRow}>
                        {STOCK_UNITS.map(u => {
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
                                /{getStockUnitLabel(u, t)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              {!!errorMsg && (
                <Text style={[shared.fieldError, { marginTop: 8 }]}>{errorMsg}</Text>
              )}

              <TouchableOpacity
                onPress={() => setRows(prev => [...prev, makeEmptyStockRow()])}
                style={styles.addRowBtn}
              >
                <Ionicons name="add-circle-outline" size={18} color={GREEN} />
                <Text style={styles.addRowBtnText}>{t.freshStockAddRowBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* Optional Pickup / Delivery Note */}
            <View style={styles.card}>
              <FormField
                label={t.freshStockNoteLabel}
                value={pickupNote}
                onChangeText={setPickupNote}
                placeholder={t.freshStockNotePlaceholder}
                language={language}
                maxLength={160}
              />
            </View>

            {/* Live Clean Message Preview */}
            {validItems.length > 0 && (
              <View style={styles.previewCard}>
                <Text style={styles.previewText}>{formattedMessage}</Text>
              </View>
            )}

            {!!feedbackMsg && (
              <View style={styles.toastBox}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.toastText}>{feedbackMsg}</Text>
              </View>
            )}
          </ScrollView>

          {/* Footer Share Actions */}
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}
          >
            <TouchableOpacity
              onPress={() => void handleSharePdf()}
              disabled={sharingPdf}
              style={[styles.shareBtn, sharingPdf && { opacity: 0.7 }]}
            >
              {sharingPdf ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.shareBtnText}>{t.freshStockGeneratingPdf}</Text>
                </>
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={17} color="#FFFFFF" />
                  <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                  <Text style={styles.shareBtnText}>{t.freshStockSharePdfBtn}</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleCopy()}
              disabled={sharingPdf}
              style={[styles.copyBtn, sharingPdf && { opacity: 0.7 }]}
            >
              <Ionicons name="copy-outline" size={16} color={GREEN} />
              <Text style={styles.copyBtnText}>{t.freshStockCopyBtn}</Text>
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
    maxWidth: 600,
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
    paddingBottom: 24,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  quickChipsRow: {
    gap: 6,
    paddingBottom: 10,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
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
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 8,
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  indexPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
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
    borderRadius: 9,
    paddingLeft: 8,
    paddingRight: 2,
    minHeight: 38,
  },
  rowInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
    paddingVertical: 6,
    minWidth: 0,
  },
  removeBtn: {
    width: 30,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  rateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingLeft: 8,
    paddingRight: 2,
    minHeight: 36,
    width: 122,
  },
  rupeePrefix: {
    fontSize: 13,
    fontWeight: '700',
    color: GREEN,
    marginRight: 3,
  },
  rateInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: INK,
    paddingVertical: 5,
    minWidth: 0,
  },
  unitChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
  },
  unitChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  unitChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  unitChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  addRowBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 11,
    paddingVertical: 10,
  },
  addRowBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  previewCard: {
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 14,
    padding: 12,
  },
  previewText: {
    fontSize: 12,
    lineHeight: 18,
    color: INK,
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
    paddingVertical: 9,
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D3E6D6',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  shareBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  shareBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  copyBtn: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  copyBtnText: {
    color: GREEN,
    fontSize: 13,
    fontWeight: '800',
  },
});
