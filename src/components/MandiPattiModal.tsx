import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as SQLite from 'expo-sqlite';
import {
  calculateMandiPattiTotals,
  createMandiPatti,
  deleteMandiPatti,
  getMandiPattiMetrics,
  listMandiPattis,
  recordMandiPattiPayment,
  summarizeMandiPattisByAgent,
  updateMandiPattiDriveFile,
  type MandiPatti,
  type MandiUnit,
} from '../db/mandiPrebookRepo';
import type { Crop } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { normalizeWhatsAppPhone } from '../services/billPdf';
import type { GoogleDriveController } from '../services/googleDriveAuth';
import {
  formatDriveErrorMessage,
  uploadFileToBsDiaryDriveFolder,
} from '../services/googleDriveSync';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import {
  formatINR,
  formatShortDate,
  isValidDateString,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton } from './FormField';

const COMMISSION_PRESETS = [4, 6, 8, 10] as const;
const MANDI_UNITS: MandiUnit[] = ['kg', 'crates', 'bags'];

async function copyPattiImageToVault(sourceUri: string): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  try {
    const baseDir = FileSystem.documentDirectory;
    if (baseDir) {
      const vaultDir = `${baseDir}vault/`;
      const dirInfo = await FileSystem.getInfoAsync(vaultDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(vaultDir, { intermediates: true });
      }
      const ext = sourceUri.split('.').pop()?.split('?')[0] || 'jpg';
      const destUri = `${vaultDir}mandi_patti_${Date.now()}_${uuidv4().slice(0, 8)}.${ext}`;
      await FileSystem.copyAsync({ from: sourceUri, to: destUri });
      return destUri;
    }
  } catch (err) {
    console.warn('Could not copy patti photo to vault, using source URI:', err);
  }
  return sourceUri;
}

async function readImageUriAsBase64(uri: string): Promise<{ base64: string; mimeType: string }> {
  const lower = uri.toLowerCase();
  const mimeType = lower.endsWith('.png')
    ? 'image/png'
    : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

  if (Platform.OS !== 'web') {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return { base64, mimeType };
  }

  // Web: convert data URL or blob URL to base64
  if (uri.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(uri);
    if (match) {
      return { mimeType: match[1], base64: match[2] };
    }
  }
  const resp = await fetch(uri);
  const blob = await resp.blob();
  const resolvedMime = blob.type || mimeType;
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType: resolvedMime };
}

export function MandiPattiModal({
  visible,
  isMobile,
  db,
  workspaceId,
  crops,
  drive,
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
  drive?: GoogleDriveController;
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

  const [pattis, setPattis] = useState<MandiPatti[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'pattis' | 'agents'>('pattis');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Form fields
  const [agentName, setAgentName] = useState('');
  const [agentPhone, setAgentPhone] = useState('');
  const [mandiName, setMandiName] = useState('');
  const [cropName, setCropName] = useState('');
  const [date, setDate] = useState(todayDateString());
  const [qtyText, setQtyText] = useState('');
  const [unit, setUnit] = useState<MandiUnit>('crates');
  const [rateText, setRateText] = useState('');
  const [commissionPctText, setCommissionPctText] = useState('6');
  const [hamaliText, setHamaliText] = useState('');
  const [weighingText, setWeighingText] = useState('');
  const [transportText, setTransportText] = useState('');
  const [otherDedText, setOtherDedText] = useState('');
  const [receivedText, setReceivedText] = useState('');
  const [pattiImageUri, setPattiImageUri] = useState<string | null>(null);
  const [note, setNote] = useState('');

  // Per-patti interactive states
  const [payOpenId, setPayOpenId] = useState<string | null>(null);
  const [payDraftText, setPayDraftText] = useState('');
  const [uploadingDriveId, setUploadingDriveId] = useState<string | null>(null);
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
      setDate(todayDateString());
      setFormError('');
      setToastMsg('');
      setPayOpenId(null);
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

  const refreshPattis = useCallback(async () => {
    if (!db) return;
    try {
      const rows = await listMandiPattis(db, workspaceId);
      setPattis(rows);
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
    listMandiPattis(db, workspaceId)
      .then(rows => {
        if (cancelled) return;
        setPattis(rows);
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

  const liveCalc = useMemo(() => {
    return calculateMandiPattiTotals({
      quantity: parseAmount(qtyText) ?? 0,
      ratePerUnit: parseAmount(rateText) ?? 0,
      commissionPct: parseAmount(commissionPctText) ?? 0,
      hamali: parseAmount(hamaliText) ?? 0,
      weighing: parseAmount(weighingText) ?? 0,
      transport: parseAmount(transportText) ?? 0,
      otherDeductions: parseAmount(otherDedText) ?? 0,
      amountReceived: parseAmount(receivedText) ?? 0,
    });
  }, [
    qtyText,
    rateText,
    commissionPctText,
    hamaliText,
    weighingText,
    transportText,
    otherDedText,
    receivedText,
  ]);

  const agentSummaries = useMemo(() => summarizeMandiPattisByAgent(pattis), [pattis]);

  const totals = useMemo(() => {
    let totalPending = 0;
    let totalReceived = 0;
    for (const p of pattis) {
      totalReceived += p.amountReceived;
      totalPending += Math.max(0, p.netReceivable - p.amountReceived);
    }
    return {
      totalPending: Math.round(totalPending * 100) / 100,
      totalReceived: Math.round(totalReceived * 100) / 100,
    };
  }, [pattis]);

  async function handlePickPhoto(source: 'camera' | 'gallery') {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showToast(t.vaultCameraPermMsg);
          return;
        }
        const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
        if (!res.canceled && res.assets?.[0]?.uri) {
          const saved = await copyPattiImageToVault(res.assets[0].uri);
          setPattiImageUri(saved);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          showToast(t.vaultGalleryPermMsg);
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          const saved = await copyPattiImageToVault(res.assets[0].uri);
          setPattiImageUri(saved);
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.vaultGalleryErrorMsg);
    }
  }

  async function handleSavePatti() {
    if (!db) return;
    setFormError('');
    if (!agentName.trim()) {
      setFormError(t.pattiErrAgent);
      return;
    }
    if (!cropName.trim()) {
      setFormError(t.cropOpErrCropName);
      return;
    }
    const cleanDate = date.trim() || todayDateString();
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }
    const qty = parseAmount(qtyText);
    const rate = parseAmount(rateText);
    if (qty === null || qty <= 0 || rate === null || rate <= 0) {
      setFormError(t.pattiErrQtyRate);
      return;
    }

    setSaving(true);
    try {
      await createMandiPatti(
        db,
        {
          agentName: agentName.trim(),
          agentPhone: agentPhone.trim() || null,
          mandiName: mandiName.trim() || null,
          cropName: cropName.trim(),
          date: cleanDate,
          quantity: qty,
          unit,
          ratePerUnit: rate,
          commissionPct: parseAmount(commissionPctText) ?? 0,
          hamali: parseAmount(hamaliText) ?? 0,
          weighing: parseAmount(weighingText) ?? 0,
          transport: parseAmount(transportText) ?? 0,
          otherDeductions: parseAmount(otherDedText) ?? 0,
          amountReceived: parseAmount(receivedText) ?? 0,
          pattiImageUri,
          note: note.trim() || null,
        },
        workspaceId
      );
      setAgentName('');
      setAgentPhone('');
      setMandiName('');
      setCropName('');
      setQtyText('');
      setRateText('');
      setHamaliText('');
      setWeighingText('');
      setTransportText('');
      setOtherDedText('');
      setReceivedText('');
      setPattiImageUri(null);
      setNote('');
      setShowAddForm(false);
      showToast(t.pattiSavedToast);
      await refreshPattis();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordPayment(patti: MandiPatti, amount: number) {
    if (!db || amount <= 0) return;
    try {
      await recordMandiPattiPayment(db, patti.id, amount);
      setPayOpenId(null);
      setPayDraftText('');
      showToast(t.pattiPaymentRecordedToast);
      await refreshPattis();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleArchivePhotoToDrive(patti: MandiPatti) {
    if (!db || !drive || !patti.pattiImageUri) return;
    setUploadingDriveId(patti.id);
    try {
      const token = drive.getValidAccessToken() ?? (await drive.connect());
      const { base64, mimeType } = await readImageUriAsBase64(patti.pattiImageUri);
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      const safeAgent = patti.agentName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24) || 'agent';
      const safeCrop = patti.cropName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 20) || 'crop';
      const fileName = `Patti_${patti.date}_${safeAgent}_${safeCrop}.${ext}`;
      const res = await uploadFileToBsDiaryDriveFolder(token, {
        fileName,
        mimeType,
        contentBase64: base64,
      });
      if (res.fileId) {
        await updateMandiPattiDriveFile(db, patti.id, res.fileId);
      }
      showToast(t.pattiDriveArchivedToast);
      await refreshPattis();
    } catch (err) {
      onError(formatDriveErrorMessage(err, t));
    } finally {
      setUploadingDriveId(null);
    }
  }

  async function handleDeletePatti(pattiId: string) {
    if (!db) return;
    if (confirmDeleteId !== pattiId) {
      setConfirmDeleteId(pattiId);
      return;
    }
    try {
      await deleteMandiPatti(db, pattiId, workspaceId);
      setConfirmDeleteId(null);
      await refreshPattis();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleWhatsAppAgentFollowUp(agentNameStr: string, phone: string | null, pendingAmt: number) {
    const msg = t.pattiWaReminderText
      .replace('{agent}', agentNameStr)
      .replace('{amount}', formatINR(pendingAmt));
    const waPhone = normalizeWhatsAppPhone(phone ?? '');
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    try {
      await Linking.openURL(url);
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
              {t.pattiTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.pattiSubtitle}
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
            <Text style={styles.headerAddBtnText}>{t.pattiNewBtn}</Text>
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
            <View style={[styles.summaryBox, styles.summaryBoxWarn]}>
              <Text style={styles.summaryLabel}>{t.pattiTotalPending}</Text>
              <Text style={[styles.summaryAmount, { color: '#92400e' }]}>
                {formatINR(totals.totalPending)}
              </Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBoxGood]}>
              <Text style={styles.summaryLabel}>{t.pattiTotalReceived}</Text>
              <Text style={[styles.summaryAmount, { color: GREEN }]}>
                {formatINR(totals.totalReceived)}
              </Text>
            </View>
          </View>

          {/* Add New Patti Form */}
          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="document-text-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.pattiFormTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.pattiAgentNameLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={agentName}
                  onChangeText={setAgentName}
                  placeholder={t.pattiAgentNamePlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={agentName}
                  language={language}
                  onChangeText={spoken => setAgentName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.pattiMandiNameLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={mandiName}
                    onChangeText={setMandiName}
                    placeholder={t.pattiMandiPlaceholder}
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.pattiAgentPhoneLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={agentPhone}
                    onChangeText={setAgentPhone}
                    keyboardType="phone-pad"
                    placeholder="9876543210"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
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

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.date}</Text>
                  <TextInput
                    style={styles.input}
                    value={date}
                    onChangeText={setDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.pattiUnitLabel}</Text>
                  <View style={styles.unitRow}>
                    {MANDI_UNITS.map(u => (
                      <TouchableOpacity
                        key={u}
                        onPress={() => setUnit(u)}
                        style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
                      >
                        <Text style={[styles.unitBtnText, unit === u && styles.unitBtnTextActive]}>
                          {unitLabel(u)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>
                    {t.pattiQtyLabel} ({unitLabel(unit)})
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={qtyText}
                    onChangeText={txt => setQtyText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="20"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>
                    {t.pattiRateLabel} (₹/{unitLabel(unit)})
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={rateText}
                    onChangeText={txt => setRateText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="650"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              {/* Deductions Section */}
              <View style={styles.deductionsBox}>
                <Text style={styles.deductionsHeading}>{t.pattiDeductionsHeading}</Text>

                <Text style={styles.fieldLabel}>{t.pattiCommissionPctLabel}</Text>
                <View style={styles.commRow}>
                  <TextInput
                    style={[styles.input, { width: 82 }]}
                    value={commissionPctText}
                    onChangeText={txt => setCommissionPctText(sanitizeTypedPrice(txt))}
                    keyboardType="decimal-pad"
                    placeholder="6"
                    placeholderTextColor="#94a3b8"
                  />
                  <View style={styles.chipWrap}>
                    {COMMISSION_PRESETS.map(pct => (
                      <TouchableOpacity
                        key={pct}
                        onPress={() => setCommissionPctText(String(pct))}
                        style={[
                          styles.quickChip,
                          Number(commissionPctText) === pct && styles.quickChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            Number(commissionPctText) === pct && styles.quickChipTextActive,
                          ]}
                        >
                          {pct}%
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.pattiHamaliLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={hamaliText}
                      onChangeText={txt => setHamaliText(sanitizeTypedPrice(txt))}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.pattiWeighingLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={weighingText}
                      onChangeText={txt => setWeighingText(sanitizeTypedPrice(txt))}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.pattiTransportLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={transportText}
                      onChangeText={txt => setTransportText(sanitizeTypedPrice(txt))}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.pattiOtherDedLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={otherDedText}
                      onChangeText={txt => setOtherDedText(sanitizeTypedPrice(txt))}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
              </View>

              {/* Live Preview Calculation */}
              <View style={styles.calcCard}>
                <View style={styles.calcRow}>
                  <Text style={styles.calcLabel}>{t.pattiGrossAmount}</Text>
                  <Text style={styles.calcVal}>{formatINR(liveCalc.grossAmount)}</Text>
                </View>
                <View style={styles.calcRow}>
                  <Text style={styles.calcLabel}>
                    {t.pattiTotalDeductions} ({liveCalc.deductionPct}%)
                  </Text>
                  <Text style={[styles.calcVal, { color: '#b45309' }]}>
                    −{formatINR(liveCalc.totalDeductions)}
                  </Text>
                </View>
                {liveCalc.isHighDeduction ? (
                  <View style={styles.highDedAlert}>
                    <Ionicons name="warning-outline" size={16} color="#92400e" />
                    <Text style={styles.highDedText}>
                      {t.pattiHighDeductionAlert.replace('{pct}', String(liveCalc.deductionPct))}
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.calcRow, styles.calcNetRow]}>
                  <Text style={styles.calcNetLabel}>{t.pattiNetReceivable}</Text>
                  <Text style={styles.calcNetVal}>{formatINR(liveCalc.netReceivable)}</Text>
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.pattiInitialReceivedLabel}</Text>
              <TextInput
                style={styles.input}
                value={receivedText}
                onChangeText={txt => setReceivedText(sanitizeTypedPrice(txt))}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor="#94a3b8"
              />

              {/* Optional Patti Photo */}
              <Text style={styles.fieldLabel}>{t.pattiPhotoOptional}</Text>
              <View style={styles.photoBtnRow}>
                {Platform.OS !== 'web' ? (
                  <TouchableOpacity
                    onPress={() => void handlePickPhoto('camera')}
                    style={styles.photoPickBtn}
                  >
                    <Ionicons name="camera-outline" size={16} color={GREEN} />
                    <Text style={styles.photoPickText}>{t.pattiTakePhoto}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => void handlePickPhoto('gallery')}
                  style={styles.photoPickBtn}
                >
                  <Ionicons name="images-outline" size={16} color={GREEN} />
                  <Text style={styles.photoPickText}>{t.pattiChoosePhoto}</Text>
                </TouchableOpacity>
              </View>
              {pattiImageUri ? (
                <View style={styles.photoPreviewRow}>
                  <Image
                    source={{ uri: pattiImageUri }}
                    style={styles.photoThumb}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={() => setPattiImageUri(null)}
                    style={styles.removePhotoBtn}
                  >
                    <Ionicons name="trash-outline" size={15} color="#dc2626" />
                    <Text style={styles.removePhotoText}>{t.delete}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder={t.pattiNotePlaceholder}
                placeholderTextColor="#94a3b8"
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.pattiSaveBtn}
                  onPress={() => {
                    if (!saving) void handleSavePatti();
                  }}
                />
                {pattis.length > 0 ? (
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

          {/* View Switcher: All Pattis vs By Agent */}
          {pattis.length > 0 ? (
            <View style={styles.viewSwitchRow}>
              <TouchableOpacity
                onPress={() => setViewMode('pattis')}
                style={[styles.viewSwitchBtn, viewMode === 'pattis' && styles.viewSwitchBtnActive]}
              >
                <Ionicons
                  name="receipt-outline"
                  size={15}
                  color={viewMode === 'pattis' ? '#fff' : GREEN}
                />
                <Text
                  style={[
                    styles.viewSwitchText,
                    viewMode === 'pattis' && styles.viewSwitchTextActive,
                  ]}
                >
                  {t.pattiTabList} ({pattis.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setViewMode('agents')}
                style={[styles.viewSwitchBtn, viewMode === 'agents' && styles.viewSwitchBtnActive]}
              >
                <Ionicons
                  name="people-outline"
                  size={15}
                  color={viewMode === 'agents' ? '#fff' : GREEN}
                />
                <Text
                  style={[
                    styles.viewSwitchText,
                    viewMode === 'agents' && styles.viewSwitchTextActive,
                  ]}
                >
                  {t.pattiTabByAgent} ({agentSummaries.length})
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={GREEN} />
            </View>
          ) : null}

          {pattis.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="document-text-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.pattiEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.pattiEmptySub}</Text>
            </View>
          ) : viewMode === 'agents' ? (
            agentSummaries.map(agent => (
              <View key={agent.key} style={styles.pattiCard}>
                <View style={styles.pattiTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pattiMainTitle}>{agent.agentName}</Text>
                    <Text style={styles.pattiSub}>
                      {[
                        agent.mandiName,
                        agent.agentPhone,
                        `${agent.totalPattis} ${t.pattiTabList}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      agent.totalPending > 0 ? styles.statusPillPending : styles.statusPillSettled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        agent.totalPending > 0 ? { color: '#92400e' } : { color: GREEN },
                      ]}
                    >
                      {agent.totalPending > 0
                        ? `${t.pattiPendingShort}: ${formatINR(agent.totalPending)}`
                        : t.pattiStatusSettled}
                    </Text>
                  </View>
                </View>

                <View style={styles.metricsGrid}>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>{t.pattiNetReceivable}</Text>
                    <Text style={styles.metricValue}>{formatINR(agent.totalNetReceivable)}</Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>{t.pattiReceivedLabel}</Text>
                    <Text style={[styles.metricValue, { color: GREEN }]}>
                      {formatINR(agent.totalReceived)}
                    </Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>{t.pattiPendingBalance}</Text>
                    <Text
                      style={[
                        styles.metricValue,
                        { color: agent.totalPending > 0 ? '#b45309' : GREEN },
                      ]}
                    >
                      {formatINR(agent.totalPending)}
                    </Text>
                  </View>
                </View>

                {agent.totalPending > 0 ? (
                  <TouchableOpacity
                    onPress={() =>
                      void handleWhatsAppAgentFollowUp(
                        agent.agentName,
                        agent.agentPhone,
                        agent.totalPending
                      )
                    }
                    style={styles.waFollowBtn}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
                    <Text style={styles.waFollowText}>{t.pattiWaFollowUpBtn}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          ) : (
            pattis.map(patti => {
              const metrics = getMandiPattiMetrics(patti);
              const isSettled = patti.status === 'settled' || metrics.pendingBalance <= 0;
              const isUploading = uploadingDriveId === patti.id;
              return (
                <View key={patti.id} style={styles.pattiCard}>
                  <View style={styles.pattiTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pattiMainTitle}>
                        {patti.cropName} · {patti.agentName}
                      </Text>
                      <Text style={styles.pattiSub}>
                        {[
                          formatShortDate(patti.date, locale),
                          patti.mandiName,
                          `${patti.quantity} ${unitLabel(patti.unit)} × ${formatINR(patti.ratePerUnit)}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        isSettled
                          ? styles.statusPillSettled
                          : patti.status === 'partial'
                            ? styles.statusPillPartial
                            : styles.statusPillPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          isSettled
                            ? { color: GREEN }
                            : patti.status === 'partial'
                              ? { color: '#1d4ed8' }
                              : { color: '#92400e' },
                        ]}
                      >
                        {isSettled
                          ? t.pattiStatusSettled
                          : patti.status === 'partial'
                            ? t.pattiStatusPartial
                            : t.pattiStatusPending}
                      </Text>
                    </View>
                  </View>

                  {metrics.isHighDeduction ? (
                    <View style={styles.highDedAlert}>
                      <Ionicons name="warning-outline" size={15} color="#92400e" />
                      <Text style={styles.highDedText}>
                        {t.pattiHighDeductionBadge.replace('{pct}', String(metrics.deductionPct))}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.metricsGrid}>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>{t.pattiGrossAmount}</Text>
                      <Text style={styles.metricValue}>{formatINR(patti.grossAmount)}</Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>
                        {t.pattiDeductionsShort} ({metrics.deductionPct}%)
                      </Text>
                      <Text style={[styles.metricValue, { color: '#b45309' }]}>
                        −{formatINR(metrics.totalDeductions)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>{t.pattiNetReceivable}</Text>
                      <Text style={[styles.metricValue, { color: GREEN }]}>
                        {formatINR(patti.netReceivable)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.balanceStrip}>
                    <Text style={styles.balanceStripText}>
                      {t.pattiReceivedLabel}: {formatINR(patti.amountReceived)}
                    </Text>
                    <Text
                      style={[
                        styles.balanceStripPending,
                        { color: isSettled ? GREEN : '#b45309' },
                      ]}
                    >
                      {t.pattiPendingBalance}: {formatINR(metrics.pendingBalance)}
                    </Text>
                  </View>

                  {patti.note ? <Text style={styles.noteText}>{patti.note}</Text> : null}

                  {patti.pattiImageUri ? (
                    <View style={styles.attachedPhotoRow}>
                      <Image
                        source={{ uri: patti.pattiImageUri }}
                        style={styles.cardPhotoThumb}
                        resizeMode="cover"
                      />
                      <View style={{ flex: 1, gap: 6 }}>
                        {patti.driveFileId ? (
                          <View style={styles.driveDonePill}>
                            <Ionicons name="cloud-done-outline" size={14} color={GREEN} />
                            <Text style={styles.driveDoneText}>{t.pattiDriveArchivedBadge}</Text>
                          </View>
                        ) : drive ? (
                          <TouchableOpacity
                            onPress={() => {
                              if (!isUploading) void handleArchivePhotoToDrive(patti);
                            }}
                            style={styles.driveUploadBtn}
                          >
                            {isUploading ? (
                              <ActivityIndicator size="small" color={GREEN} />
                            ) : (
                              <Ionicons name="cloud-upload-outline" size={15} color={GREEN} />
                            )}
                            <Text style={styles.driveUploadText}>
                              {isUploading ? t.saving : t.pattiArchiveToDriveBtn}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  {payOpenId === patti.id && !isSettled ? (
                    <View style={styles.payDrawer}>
                      <TextInput
                        style={[styles.input, { flex: 1, paddingVertical: 7 }]}
                        value={payDraftText}
                        onChangeText={txt => setPayDraftText(sanitizeTypedPrice(txt))}
                        keyboardType="decimal-pad"
                        placeholder={String(metrics.pendingBalance)}
                        placeholderTextColor="#94a3b8"
                      />
                      <TouchableOpacity
                        onPress={() => {
                          const amt = parseAmount(payDraftText);
                          if (amt && amt > 0) {
                            void handleRecordPayment(patti, amt);
                          }
                        }}
                        style={styles.paySaveBtn}
                      >
                        <Text style={styles.paySaveText}>{t.save}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <View style={styles.cardFooterRow}>
                    {!isSettled ? (
                      <>
                        <TouchableOpacity
                          onPress={() => {
                            if (payOpenId === patti.id) {
                              setPayOpenId(null);
                            } else {
                              setPayOpenId(patti.id);
                              setPayDraftText(String(metrics.pendingBalance));
                            }
                          }}
                          style={styles.partPayBtn}
                        >
                          <Ionicons name="cash-outline" size={14} color={GREEN} />
                          <Text style={styles.partPayText}>{t.pattiRecordPaymentBtn}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleRecordPayment(patti, metrics.pendingBalance)}
                          style={styles.fullPayBtn}
                        >
                          <Ionicons name="checkmark-done-outline" size={14} color="#fff" />
                          <Text style={styles.fullPayText}>{t.pattiMarkFullPaid}</Text>
                        </TouchableOpacity>
                      </>
                    ) : null}

                    <TouchableOpacity
                      onPress={() => void handleDeletePatti(patti.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      {confirmDeleteId === patti.id ? (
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
    backgroundColor: '#fff',
  },
  summaryBoxWarn: { borderColor: '#fde68a', backgroundColor: '#fffbeb' },
  summaryBoxGood: { borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: MUTED },
  summaryAmount: { fontSize: 19, fontWeight: '900', marginTop: 2 },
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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2, flex: 1 },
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
  unitRow: { flexDirection: 'row', gap: 6 },
  unitBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  unitBtnActive: { backgroundColor: GREEN, borderColor: GREEN },
  unitBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  unitBtnTextActive: { color: '#fff' },
  deductionsBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
    marginTop: 4,
  },
  deductionsHeading: { fontSize: 13, fontWeight: '800', color: INK },
  commRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  calcCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    gap: 6,
    marginTop: 4,
  },
  calcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calcLabel: { fontSize: 12, fontWeight: '600', color: '#334155' },
  calcVal: { fontSize: 14, fontWeight: '800', color: INK },
  calcNetRow: {
    borderTopWidth: 1,
    borderTopColor: '#bbf7d0',
    paddingTop: 6,
    marginTop: 2,
  },
  calcNetLabel: { fontSize: 14, fontWeight: '800', color: GREEN },
  calcNetVal: { fontSize: 18, fontWeight: '900', color: GREEN },
  highDedAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  highDedText: { fontSize: 12, fontWeight: '800', color: '#92400e', flex: 1 },
  photoBtnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  photoPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoPickText: { fontSize: 12, fontWeight: '700', color: GREEN },
  photoPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  photoThumb: { width: 64, height: 64, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1' },
  removePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  removePhotoText: { fontSize: 12, fontWeight: '700', color: '#dc2626' },
  errorText: { color: '#dc2626', fontSize: 12, fontWeight: '600', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  viewSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#edf5ee',
    borderWidth: 1,
    borderColor: '#d5e7d8',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  viewSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  viewSwitchBtnActive: { backgroundColor: GREEN },
  viewSwitchText: { fontSize: 12, fontWeight: '700', color: GREEN },
  viewSwitchTextActive: { color: '#fff' },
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
  pattiCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 9,
  },
  pattiTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  pattiMainTitle: { fontSize: 15, fontWeight: '800', color: INK },
  pattiSub: { fontSize: 12, color: MUTED, marginTop: 2 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusPillPending: { backgroundColor: '#fef3c7' },
  statusPillPartial: { backgroundColor: '#dbeafe' },
  statusPillSettled: { backgroundColor: LIGHT_GREEN },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
  },
  metricCell: { flex: 1 },
  metricLabel: { fontSize: 10, fontWeight: '700', color: MUTED },
  metricValue: { fontSize: 13, fontWeight: '800', color: INK, marginTop: 2 },
  balanceStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  balanceStripText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  balanceStripPending: { fontSize: 13, fontWeight: '900' },
  noteText: { fontSize: 12, color: '#475569', fontStyle: 'italic' },
  attachedPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardPhotoThumb: { width: 52, height: 52, borderRadius: 8 },
  driveDonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  driveDoneText: { fontSize: 11, fontWeight: '800', color: GREEN },
  driveUploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    alignSelf: 'flex-start',
  },
  driveUploadText: { fontSize: 12, fontWeight: '700', color: GREEN },
  payDrawer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paySaveBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  paySaveText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  partPayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  partPayText: { fontSize: 12, fontWeight: '700', color: GREEN },
  fullPayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  fullPayText: { fontSize: 12, fontWeight: '700', color: '#fff' },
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
  waFollowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 9,
    borderRadius: 10,
  },
  waFollowText: { fontSize: 12, fontWeight: '800', color: GREEN },
});
