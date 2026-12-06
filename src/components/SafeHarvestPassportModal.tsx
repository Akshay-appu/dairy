import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import QRCode from 'react-native-qrcode-svg';
import { listSprayLogs, type SprayLog } from '../db/farmOpsRepo';
import {
  buildPassportQrPayload,
  createSafeHarvestPassport,
  deleteSafeHarvestPassport,
  evaluateCropPhiFromLogs,
  listSafeHarvestPassports,
  type PassportGrade,
  type PassportUnit,
  type SafeHarvestPassport,
} from '../db/passportRepo';
import type { Crop, FarmProfile } from '../db/schema';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import { stopAllVoiceActivity } from '../vaani/voiceService';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import {
  buildSafeHarvestPassportWhatsAppText,
  buildSafeHarvestPassportWhatsAppUrl,
  shareSafeHarvestPassportPdf,
} from '../services/billPdf';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  formatShortDate,
  isValidDateString,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { copyToClipboard } from '../utils/share';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceTextInput } from './FormField';

const GRADES: PassportGrade[] = ['A', 'B', 'Natural'];
const UNITS: PassportUnit[] = ['kg', 'crates', 'bags'];

function defaultFarmerFromProfile(profile?: FarmProfile | null): string {
  return profile?.farmerName?.trim() || profile?.ownerName?.trim() || '';
}

function defaultLocationFromProfile(profile?: FarmProfile | null): string {
  return [profile?.village, profile?.taluk, profile?.district]
    .map(v => v?.trim())
    .filter(Boolean)
    .join(', ');
}

export function SafeHarvestPassportModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
  crops,
  initialCropName,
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
  initialCropName?: string;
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
  useStopVoiceOnHide(visible);
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const resolvedFarmName =
    farmProfile?.farmName?.trim() ||
    farmProfile?.shopName?.trim() ||
    workspaceName?.trim() ||
    '';

  const [passports, setPassports] = useState<SafeHarvestPassport[]>([]);
  const [sprayLogs, setSprayLogs] = useState<SprayLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [expandedQrId, setExpandedQrId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [modalError, setModalError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [qrRenderErrorId, setQrRenderErrorId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  // Form fields
  const [cropName, setCropName] = useState('');
  const [grade, setGrade] = useState<PassportGrade>('A');
  const [quantityText, setQuantityText] = useState('');
  const [unit, setUnit] = useState<PassportUnit>('crates');
  const [harvestDate, setHarvestDate] = useState(todayDateString());
  const [farmerName, setFarmerName] = useState(defaultFarmerFromProfile(farmProfile));
  const [villageLocation, setVillageLocation] = useState(defaultLocationFromProfile(farmProfile));
  const [contactPhone, setContactPhone] = useState(farmProfile?.shopPhone?.trim() || '');
  const [note, setNote] = useState('');

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('safe_harvest_passport');
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      stopAllVoiceActivity('safe_harvest_passport');
    };
  }, []);

  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const currentOpenKey = visible ? `open::${initialCropName?.trim() || ''}` : null;
  if (currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    if (visible) {
      setHarvestDate(todayDateString());
      setFarmerName(defaultFarmerFromProfile(farmProfile));
      setVillageLocation(defaultLocationFromProfile(farmProfile));
      setContactPhone(farmProfile?.shopPhone?.trim() || '');
      setConfirmDeleteId(null);
      setFormError('');
      setModalError('');
      setToastMsg('');
      setQrRenderErrorId(null);
      if (initialCropName?.trim()) {
        setCropName(initialCropName.trim());
        setShowAddForm(true);
      }
      if (db) setLoading(true);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const refreshData = useCallback(async () => {
    if (!db) return;
    try {
      const [loadedPassports, loadedSprays] = await Promise.all([
        listSafeHarvestPassports(db, workspaceId),
        listSprayLogs(db, workspaceId).catch(() => [] as SprayLog[]),
      ]);
      setPassports(loadedPassports);
      setSprayLogs(loadedSprays);
      if (loadedPassports.length === 0) {
        setShowAddForm(true);
      } else {
        setExpandedQrId(prev => prev ?? loadedPassports[0].id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.farmOpsLoadError;
      setModalError(msg);
      onError(msg);
    } finally {
      setLoading(false);
    }
  }, [db, workspaceId, onError, t.farmOpsLoadError]);

  useEffect(() => {
    if (!visible || !db) return;
    let cancelled = false;
    Promise.all([
      listSafeHarvestPassports(db, workspaceId),
      listSprayLogs(db, workspaceId).catch(() => [] as SprayLog[]),
    ])
      .then(([loadedPassports, loadedSprays]) => {
        if (cancelled) return;
        setPassports(loadedPassports);
        setSprayLogs(loadedSprays);
        if (loadedPassports.length === 0) {
          setShowAddForm(true);
        } else if (!initialCropName?.trim()) {
          setExpandedQrId(prev => prev ?? loadedPassports[0].id);
        }
      })
      .catch(err => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : t.farmOpsLoadError;
          setModalError(msg);
          onError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, db, workspaceId, initialCropName, onError, t.farmOpsLoadError]);

  const cropQuickChips = useMemo(() => {
    const set = new Set<string>();
    const list: string[] = [];
    for (const s of sprayLogs) {
      const name = s.cropName.trim();
      if (name && !set.has(name.toLowerCase())) {
        set.add(name.toLowerCase());
        list.push(name);
      }
    }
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
  }, [sprayLogs, crops, language]);

  const effectiveCheckDate = useMemo(() => {
    const trimmed = harvestDate.trim();
    return isValidDateString(trimmed) ? trimmed : todayDateString();
  }, [harvestDate]);

  const livePhiCheck = useMemo(
    () => evaluateCropPhiFromLogs(cropName, sprayLogs, effectiveCheckDate),
    [cropName, sprayLogs, effectiveCheckDate]
  );

  function unitLabel(u: PassportUnit): string {
    if (u === 'crates') return t.pattiUnitCrates;
    if (u === 'bags') return t.pattiUnitBags;
    return t.pattiUnitKg;
  }

  function gradeLabel(g: PassportGrade): string {
    if (g === 'B') return t.prebookGradeB;
    if (g === 'Natural') return t.passportGradeNatural;
    return t.prebookGradeA;
  }

  async function handleCreatePassport() {
    setFormError('');
    setModalError('');
    if (!db) {
      setFormError(t.farmOpsLoadError);
      return;
    }
    const cleanCrop = cropName.trim();
    const cleanedQty = quantityText.replace(/,/g, '').trim();
    const qty = parseAmount(cleanedQty);
    const cleanDate = harvestDate.trim() || todayDateString();
    const cleanFarmer = farmerName.trim();
    const cleanVillage = villageLocation.trim();

    if (!cleanCrop) {
      setFormError(t.passportErrCrop);
      return;
    }
    if (!qty || qty <= 0) {
      setFormError(t.passportErrQty);
      return;
    }
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }
    if (!cleanFarmer) {
      setFormError(t.passportErrFarmer);
      return;
    }
    if (!cleanVillage) {
      setFormError(t.passportErrVillage);
      return;
    }

    setSaving(true);
    try {
      const created = await createSafeHarvestPassport(
        db,
        {
          cropName: cleanCrop,
          grade,
          quantity: qty,
          unit,
          harvestDate: cleanDate,
          farmerName: cleanFarmer,
          villageLocation: cleanVillage,
          contactPhone: contactPhone.trim() || null,
          lastSprayChemical: livePhiCheck.lastSprayChemical ?? null,
          lastSprayDate: livePhiCheck.lastSprayDate ?? null,
          phiDays: livePhiCheck.phiDays ?? null,
          phiStatus: livePhiCheck.phiStatus,
          note: note.trim() || null,
        },
        workspaceId
      );
      setPassports(prev => [created, ...prev.filter(p => p.id !== created.id)]);
      setCropName('');
      setQuantityText('');
      setNote('');
      setShowAddForm(false);
      setExpandedQrId(created.id);
      setQrRenderErrorId(null);
      showToast(t.passportSavedToast);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      }, 60);
      void listSafeHarvestPassports(db, workspaceId)
        .then(loaded => {
          if (loaded.length > 0) {
            setPassports(loaded);
          }
        })
        .catch(() => {});
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t.farmOpsSaveError;
      setFormError(msg);
      setModalError(msg);
      onError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleSharePdf(passport: SafeHarvestPassport) {
    setSharingId(passport.id);
    try {
      await shareSafeHarvestPassportPdf({
        passport,
        farmName: resolvedFarmName || undefined,
        locale,
        t,
        language,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : t.exportErrorGeneric);
    } finally {
      setSharingId(null);
    }
  }

  async function handleCopyWhatsAppText(passport: SafeHarvestPassport) {
    try {
      const text = buildSafeHarvestPassportWhatsAppText({
        passport,
        farmName: resolvedFarmName || undefined,
        locale,
        t,
      });
      await copyToClipboard(text);
      showToast(t.passportCopiedToast);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.exportErrorGeneric);
    }
  }

  async function handleOpenWhatsApp(passport: SafeHarvestPassport) {
    try {
      const url = buildSafeHarvestPassportWhatsAppUrl({
        passport,
        farmName: resolvedFarmName || undefined,
        locale,
        t,
      });
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(url);
      }
    } catch {
      onError(t.billWhatsappOpenFailed);
    }
  }

  async function handleDeletePassport(id: string) {
    if (!db) return;
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    try {
      await deleteSafeHarvestPassport(db, id, workspaceId);
      setConfirmDeleteId(null);
      if (expandedQrId === id) setExpandedQrId(null);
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
            onPress={onClose}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t.passportTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.passportSubtitle}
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
            <Ionicons name={showAddForm ? 'chevron-up' : 'qr-code-outline'} size={17} color="#fff" />
            <Text style={styles.headerAddBtnText}>{t.passportNewBtn}</Text>
          </TouchableOpacity>
        </View>

        {toastMsg ? (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={16} color={GREEN} />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        ) : null}

        {modalError ? (
          <View style={styles.modalErrorBar}>
            <Ionicons name="alert-circle" size={16} color="#991b1b" />
            <Text style={styles.modalErrorText}>{modalError}</Text>
            <TouchableOpacity onPress={() => setModalError('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={16} color="#991b1b" />
            </TouchableOpacity>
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
              {voiceStatus.errorMessage ||
                `${t.voiceListening}: ${voiceStatus.listeningLabel}`}
            </Text>
          </View>
        ) : null}

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Create Safe-Harvest Passport Form */}
          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="shield-checkmark-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.passportCreateTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.cropOpCropNameLabel}</Text>
              <VoiceTextInput
                value={cropName}
                onChangeText={setCropName}
                placeholder={t.cropOpCropNamePlaceholder}
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {cropQuickChips.length > 0 ? (
                <View style={styles.chipWrap}>
                  {cropQuickChips.map(name => {
                    const active = cropName.trim().toLowerCase() === name.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={name}
                        onPress={() => setCropName(name)}
                        style={[styles.quickChip, active && styles.quickChipActive]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            active && styles.quickChipTextActive,
                          ]}
                        >
                          {name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* Live PHI Verification Banner */}
              {cropName.trim().length > 0 ? (
                <View
                  style={[
                    styles.phiLiveBanner,
                    livePhiCheck.phiStatus === 'passed'
                      ? styles.phiLivePassed
                      : livePhiCheck.phiStatus === 'active_wait'
                        ? styles.phiLiveWarn
                        : styles.phiLiveNoSpray,
                  ]}
                >
                  <Ionicons
                    name={
                      livePhiCheck.phiStatus === 'passed'
                        ? 'checkmark-circle'
                        : livePhiCheck.phiStatus === 'active_wait'
                          ? 'warning'
                          : 'leaf-outline'
                    }
                    size={20}
                    color={
                      livePhiCheck.phiStatus === 'passed'
                        ? '#15803d'
                        : livePhiCheck.phiStatus === 'active_wait'
                          ? '#b91c1c'
                          : '#0f766e'
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.phiLiveTitle,
                        livePhiCheck.phiStatus === 'passed'
                          ? { color: '#14532d' }
                          : livePhiCheck.phiStatus === 'active_wait'
                            ? { color: '#991b1b' }
                            : { color: '#115e59' },
                      ]}
                    >
                      {livePhiCheck.phiStatus === 'passed'
                        ? t.passportPhiPassedTitle
                        : livePhiCheck.phiStatus === 'active_wait'
                          ? t.passportPhiActiveBanner.replace(
                              '{days}',
                              String(livePhiCheck.daysRemaining)
                            )
                          : t.passportPhiNoSprayTitle}
                    </Text>
                    <Text
                      style={[
                        styles.phiLiveSub,
                        livePhiCheck.phiStatus === 'passed'
                          ? { color: '#166534' }
                          : livePhiCheck.phiStatus === 'active_wait'
                            ? { color: '#7f1d1d' }
                            : { color: '#134e4a' },
                      ]}
                    >
                      {livePhiCheck.phiStatus === 'passed' &&
                      livePhiCheck.lastSprayChemical &&
                      livePhiCheck.lastSprayDate
                        ? t.passportPhiPassedSub
                            .replace('{chemical}', livePhiCheck.lastSprayChemical)
                            .replace('{date}', formatShortDate(livePhiCheck.lastSprayDate, locale))
                            .replace('{days}', String(livePhiCheck.daysElapsedSinceSpray ?? 0))
                        : livePhiCheck.phiStatus === 'active_wait' &&
                            livePhiCheck.lastSprayChemical &&
                            livePhiCheck.safeHarvestDate
                          ? t.passportPhiActiveSub
                              .replace('{chemical}', livePhiCheck.lastSprayChemical)
                              .replace(
                                '{date}',
                                formatShortDate(livePhiCheck.safeHarvestDate, locale)
                              )
                          : t.passportPhiNoSpraySub}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Grade Selector */}
              <Text style={styles.fieldLabel}>{t.prebookGradeLabel}</Text>
              <View style={styles.segRow}>
                {GRADES.map(g => {
                  const active = grade === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setGrade(g)}
                      style={[styles.segBtn, active && styles.segBtnActive]}
                    >
                      <Text style={[styles.segBtnText, active && styles.segBtnTextActive]}>
                        {gradeLabel(g)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Quantity & Unit */}
              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.passportQtyLabel}</Text>
                  <VoiceTextInput
                    value={quantityText}
                    onChangeText={setQuantityText}
                    numericMode="decimal"
                    placeholder="25"
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.unit}</Text>
                  <View style={styles.segRow}>
                    {UNITS.map(u => {
                      const active = unit === u;
                      return (
                        <TouchableOpacity
                          key={u}
                          onPress={() => setUnit(u)}
                          style={[styles.segBtn, active && styles.segBtnActive]}
                        >
                          <Text style={[styles.segBtnText, active && styles.segBtnTextActive]}>
                            {unitLabel(u)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Harvest Date */}
              <Text style={styles.fieldLabel}>{t.passportHarvestDateLabel}</Text>
              <VoiceTextInput
                value={harvestDate}
                onChangeText={setHarvestDate}
                placeholder="YYYY-MM-DD"
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {/* Farmer Name & Village */}
              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.passportFarmerLabel}</Text>
                  <VoiceTextInput
                    value={farmerName}
                    onChangeText={setFarmerName}
                    placeholder={t.farmerNamePlaceholder}
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.passportVillageLabel}</Text>
                  <VoiceTextInput
                    value={villageLocation}
                    onChangeText={setVillageLocation}
                    placeholder={t.villagePlaceholder}
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
              </View>

              {/* Contact Phone */}
              <Text style={styles.fieldLabel}>{t.passportPhoneOptionalLabel}</Text>
              <VoiceTextInput
                value={contactPhone}
                onChangeText={setContactPhone}
                numericMode="phone"
                placeholder="9876543210"
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {/* Notes */}
              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <VoiceTextInput
                value={note}
                onChangeText={setNote}
                placeholder={t.passportNotePlaceholder}
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  icon={<Ionicons name="qr-code-outline" size={17} color="#fff" />}
                  label={saving ? t.saving : t.passportGenerateBtn}
                  onPress={() => {
                    if (!saving) void handleCreatePassport();
                  }}
                />
                {passports.length > 0 ? (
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

          {passports.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="qr-code-outline" size={34} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.passportEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.passportEmptySub}</Text>
            </View>
          ) : (
            passports.map(passport => {
              const isExpanded = expandedQrId === passport.id;
              const isSharing = sharingId === passport.id;
              const qrPayload = buildPassportQrPayload(passport);
              const phiBadgeStyle =
                passport.phiStatus === 'passed'
                  ? styles.phiBadgePassed
                  : passport.phiStatus === 'active_wait'
                    ? styles.phiBadgeWarn
                    : styles.phiBadgeNoSpray;
              const phiTextColor =
                passport.phiStatus === 'passed'
                  ? '#15803d'
                  : passport.phiStatus === 'active_wait'
                    ? '#b91c1c'
                    : '#0f766e';
              const phiIconName =
                passport.phiStatus === 'passed'
                  ? 'checkmark-circle'
                  : passport.phiStatus === 'active_wait'
                    ? 'warning'
                    : 'leaf-outline';
              const phiTitleText =
                passport.phiStatus === 'passed'
                  ? t.passportPhiPassedShort
                  : passport.phiStatus === 'active_wait'
                    ? t.passportPhiActiveShort
                    : t.passportPhiNoSprayShort;

              return (
                <View key={passport.id} style={styles.passportCard}>
                  {/* Top Row: Crop + Code + PHI Badge */}
                  <View style={styles.passportTopRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.codeRow}>
                        <Ionicons name="shield-checkmark" size={14} color={GREEN} />
                        <Text style={styles.passportCodeText}>{passport.passportCode}</Text>
                      </View>
                      <Text style={styles.passportCropTitle}>
                        {passport.cropName} · {gradeLabel(passport.grade)}
                      </Text>
                      <Text style={styles.passportSubLine}>
                        {passport.quantity} {unitLabel(passport.unit)} ·{' '}
                        {formatShortDate(passport.harvestDate, locale)}
                      </Text>
                    </View>

                    <View style={[styles.phiStatusBadge, phiBadgeStyle]}>
                      <Ionicons name={phiIconName} size={14} color={phiTextColor} />
                      <Text style={[styles.phiStatusText, { color: phiTextColor }]}>
                        {phiTitleText}
                      </Text>
                    </View>
                  </View>

                  {/* Farmer & Spray Meta */}
                  <View style={styles.metaBox}>
                    <View style={styles.metaLine}>
                      <Ionicons name="person-outline" size={14} color={MUTED} />
                      <Text style={styles.metaText}>
                        {passport.farmerName} · {passport.villageLocation}
                      </Text>
                    </View>
                    {passport.contactPhone ? (
                      <View style={styles.metaLine}>
                        <Ionicons name="call-outline" size={14} color={MUTED} />
                        <Text style={styles.metaText}>{passport.contactPhone}</Text>
                      </View>
                    ) : null}
                    {passport.lastSprayChemical && passport.lastSprayDate ? (
                      <View style={styles.metaLine}>
                        <Ionicons name="flask-outline" size={14} color={phiTextColor} />
                        <Text style={[styles.metaText, { color: phiTextColor, fontWeight: '700' }]}>
                          {t.passportLastSprayLabel}: {passport.lastSprayChemical} (
                          {formatShortDate(passport.lastSprayDate, locale)}
                          {passport.phiDays != null
                            ? ` · PHI ${passport.phiDays} ${t.sprayDaysUnit}`
                            : ''}
                          )
                        </Text>
                      </View>
                    ) : null}
                    {passport.note ? (
                      <View style={styles.metaLine}>
                        <Ionicons name="document-text-outline" size={14} color={MUTED} />
                        <Text style={styles.metaText}>{passport.note}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Toggle / Scannable QR Display */}
                  <TouchableOpacity
                    onPress={() => setExpandedQrId(isExpanded ? null : passport.id)}
                    style={styles.qrToggleBtn}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={isExpanded ? 'chevron-up-outline' : 'qr-code-outline'}
                      size={16}
                      color={GREEN}
                    />
                    <Text style={styles.qrToggleText}>
                      {isExpanded ? t.passportHideQrBtn : t.passportShowQrBtn}
                    </Text>
                  </TouchableOpacity>

                  {isExpanded ? (
                    <View style={styles.qrPreviewFrame}>
                      {qrRenderErrorId === passport.id ? (
                        <View style={styles.qrFallbackBox}>
                          <Ionicons name="qr-code-outline" size={28} color={GREEN} />
                          <Text style={styles.qrCodeSub}>{passport.passportCode}</Text>
                        </View>
                      ) : (
                        <QRCode
                          value={qrPayload || passport.passportCode}
                          size={184}
                          backgroundColor="#FFFFFF"
                          color="#111827"
                          ecl="L"
                          onError={() => setQrRenderErrorId(passport.id)}
                        />
                      )}
                      <Text style={styles.qrScanHint}>{t.passportScanToVerify}</Text>
                      <Text style={styles.qrCodeSub}>{passport.passportCode}</Text>
                    </View>
                  ) : null}

                  {/* Share & Delete Actions */}
                  <View style={styles.cardActionsRow}>
                    <TouchableOpacity
                      onPress={() => {
                        if (!isSharing) void handleSharePdf(passport);
                      }}
                      style={styles.sharePdfBtn}
                      activeOpacity={0.85}
                    >
                      {isSharing ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Ionicons name="print-outline" size={16} color="#fff" />
                      )}
                      <Text style={styles.sharePdfBtnText}>
                        {isSharing ? t.billGeneratingPdf : t.passportSharePdfBtn}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleCopyWhatsAppText(passport)}
                      style={styles.copyBtn}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="copy-outline" size={16} color={GREEN} />
                      <Text style={styles.copyBtnText}>{t.passportCopyWaBtn}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleOpenWhatsApp(passport)}
                      style={styles.waIconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t.billSendWhatsappDirectBtn}
                    >
                      <Ionicons name="logo-whatsapp" size={18} color="#15803d" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleDeletePassport(passport.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color="#dc2626" />
                      {confirmDeleteId === passport.id ? (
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
    gap: 5,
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
  modalErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fee2e2',
    borderBottomWidth: 1,
    borderBottomColor: '#fecaca',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalErrorText: { color: '#991b1b', fontSize: 13, fontWeight: '700', flex: 1 },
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
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: INK },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: INK,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  quickChipActive: { backgroundColor: LIGHT_GREEN, borderColor: GREEN },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  quickChipTextActive: { color: GREEN, fontWeight: '800' },
  phiLiveBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    marginTop: 4,
  },
  phiLivePassed: { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7' },
  phiLiveNoSpray: { backgroundColor: '#f0fdfa', borderColor: '#5eead4' },
  phiLiveWarn: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  phiLiveTitle: { fontSize: 13, fontWeight: '800' },
  phiLiveSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  segRow: { flexDirection: 'row', gap: 6 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  segBtnActive: { backgroundColor: GREEN, borderColor: GREEN },
  segBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  segBtnTextActive: { color: '#fff' },
  twoColRow: { flexDirection: 'row', gap: 10 },
  twoColRowStack: { flexDirection: 'column' },
  errorText: { color: '#dc2626', fontSize: 12, fontWeight: '700', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 6, flexWrap: 'wrap' },
  loadingWrap: { padding: 24, alignItems: 'center' },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: INK, textAlign: 'center' },
  emptySub: { fontSize: 13, color: MUTED, textAlign: 'center', lineHeight: 19 },
  passportCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#cce3d0',
    gap: 10,
  },
  passportTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  passportCodeText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  passportCropTitle: { fontSize: 16, fontWeight: '800', color: INK, marginTop: 2 },
  passportSubLine: { fontSize: 13, fontWeight: '600', color: MUTED, marginTop: 1 },
  phiStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  phiBadgePassed: { backgroundColor: '#ecfdf5', borderColor: '#86efac' },
  phiBadgeNoSpray: { backgroundColor: '#f0fdfa', borderColor: '#99f6e4' },
  phiBadgeWarn: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  phiStatusText: { fontSize: 11, fontWeight: '800' },
  metaBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 5,
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 12, color: '#334155', flex: 1 },
  qrToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  qrToggleText: { fontSize: 12, fontWeight: '800', color: GREEN },
  qrPreviewFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#86efac',
    gap: 6,
  },
  qrFallbackBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
    gap: 6,
  },
  qrScanHint: { fontSize: 12, fontWeight: '800', color: GREEN, marginTop: 4 },
  qrCodeSub: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  sharePdfBtn: {
    flex: 1,
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  sharePdfBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  copyBtn: {
    flex: 1,
    minWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  copyBtnText: { color: GREEN, fontSize: 12, fontWeight: '800' },
  waIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '800', color: '#dc2626' },
});
