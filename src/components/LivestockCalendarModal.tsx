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
  addDaysToYmd,
  computeExpectedCalvingDate,
  createLivestockAnimal,
  daysUntilYmd,
  deleteLivestockAnimal,
  getGestationDays,
  listLivestockAnimals,
  updateLivestockVaccination,
  type LivestockAnimal,
  type LivestockSpecies,
} from '../db/farmUtilityRepo';
import type { Copy, Language } from '../i18n/copy';
import {
  cancelLivestockNotifications,
  scheduleLivestockNotifications,
} from '../services/notifications';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  formatShortDate,
  isValidDateString,
  todayDateString,
} from '../utils/format';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton, VoiceTextInput } from './FormField';

const SPECIES_LIST: LivestockSpecies[] = ['cow', 'buffalo', 'goat', 'sheep', 'other'];
const VACCINE_PRESETS = ['FMD', 'HS', 'BQ', 'Deworming'] as const;

export function LivestockCalendarModal({
  visible,
  isMobile,
  db,
  workspaceId,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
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

  const [animals, setAnimals] = useState<LivestockAnimal[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Form fields
  const [nameOrTag, setNameOrTag] = useState('');
  const [species, setSpecies] = useState<LivestockSpecies>('cow');
  const [breed, setBreed] = useState('');
  const [aiDate, setAiDate] = useState('');
  const [lastVacName, setLastVacName] = useState('');
  const [lastVacDate, setLastVacDate] = useState('');
  const [nextVacDate, setNextVacDate] = useState('');
  const [note, setNote] = useState('');

  // Inline vaccination update drawer state
  const [editingVacId, setEditingVacId] = useState<string | null>(null);
  const [vacDraftName, setVacDraftName] = useState('');
  const [vacDraftDate, setVacDraftDate] = useState(today);
  const [vacDraftNextDate, setVacDraftNextDate] = useState('');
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
      setFormError('');
      setToastMsg('');
      setEditingVacId(null);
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

  const refreshAnimals = useCallback(async () => {
    if (!db) return;
    try {
      const rows = await listLivestockAnimals(db, workspaceId);
      setAnimals(rows);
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
    listLivestockAnimals(db, workspaceId)
      .then(rows => {
        if (cancelled) return;
        setAnimals(rows);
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

  const speciesLabel = useCallback(
    (s: LivestockSpecies) => {
      switch (s) {
        case 'buffalo':
          return t.livestockSpeciesBuffalo;
        case 'goat':
          return t.livestockSpeciesGoat;
        case 'sheep':
          return t.livestockSpeciesSheep;
        case 'other':
          return t.livestockSpeciesOther;
        case 'cow':
        default:
          return t.livestockSpeciesCow;
      }
    },
    [t]
  );

  const previewCalvingDate = useMemo(() => {
    if (!aiDate.trim() || !isValidDateString(aiDate.trim())) return null;
    return computeExpectedCalvingDate(aiDate.trim(), species);
  }, [aiDate, species]);

  const upcomingAlertsCount = useMemo(() => {
    let count = 0;
    for (const a of animals) {
      if (a.expectedCalvingDate) {
        const d = daysUntilYmd(a.expectedCalvingDate, today);
        if (d >= 0 && d <= 30) count += 1;
      }
      if (a.nextVaccinationDate) {
        const d = daysUntilYmd(a.nextVaccinationDate, today);
        if (d <= 14) count += 1;
      }
    }
    return count;
  }, [animals, today]);

  async function handleAddAnimal() {
    if (!db) return;
    setFormError('');
    if (!nameOrTag.trim()) {
      setFormError(t.livestockErrName);
      return;
    }
    if (aiDate.trim() && !isValidDateString(aiDate.trim())) {
      setFormError(t.cropOpErrDate);
      return;
    }
    if (lastVacDate.trim() && !isValidDateString(lastVacDate.trim())) {
      setFormError(t.cropOpErrDate);
      return;
    }
    if (nextVacDate.trim() && !isValidDateString(nextVacDate.trim())) {
      setFormError(t.cropOpErrDate);
      return;
    }

    setSaving(true);
    try {
      const created = await createLivestockAnimal(
        db,
        {
          nameOrTag: nameOrTag.trim(),
          species,
          breed: breed.trim() || null,
          aiDate: aiDate.trim() || null,
          expectedCalvingDate: previewCalvingDate,
          lastVaccinationName: lastVacName.trim() || null,
          lastVaccinationDate: lastVacDate.trim() || null,
          nextVaccinationDate: nextVacDate.trim() || null,
          note: note.trim() || null,
        },
        workspaceId
      );

      const scheduledCount = await scheduleLivestockNotifications(created, language, t);
      setNameOrTag('');
      setBreed('');
      setAiDate('');
      setLastVacName('');
      setLastVacDate('');
      setNextVacDate('');
      setNote('');
      setShowAddForm(false);
      showToast(scheduledCount > 0 ? t.livestockSavedWithReminder : t.livestockSavedToast);
      await refreshAnimals();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveVaccinationUpdate(animal: LivestockAnimal) {
    if (!db) return;
    if (!vacDraftName.trim()) {
      showToast(t.livestockErrVaccineName);
      return;
    }
    if (vacDraftDate.trim() && !isValidDateString(vacDraftDate.trim())) {
      showToast(t.cropOpErrDate);
      return;
    }
    if (vacDraftNextDate.trim() && !isValidDateString(vacDraftNextDate.trim())) {
      showToast(t.cropOpErrDate);
      return;
    }
    try {
      const updated = await updateLivestockVaccination(db, animal.id, {
        lastVaccinationName: vacDraftName.trim(),
        lastVaccinationDate: vacDraftDate.trim() || todayDateString(),
        nextVaccinationDate: vacDraftNextDate.trim() || null,
      });
      if (updated) {
        await scheduleLivestockNotifications(updated, language, t);
      }
      setEditingVacId(null);
      showToast(t.livestockVacUpdatedToast);
      await refreshAnimals();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleDeleteAnimal(animalId: string) {
    if (!db) return;
    if (confirmDeleteId !== animalId) {
      setConfirmDeleteId(animalId);
      return;
    }
    try {
      await cancelLivestockNotifications(animalId);
      await deleteLivestockAnimal(db, animalId, workspaceId);
      setConfirmDeleteId(null);
      await refreshAnimals();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  function renderCountdownBadge(targetYmd: string, labelPrefix: string) {
    const days = daysUntilYmd(targetYmd, today);
    const isUrgent = days <= 7;
    const text =
      days > 0
        ? t.livestockDueInDays.replace('{days}', String(days))
        : days === 0
          ? t.livestockDueToday
          : t.livestockOverdueDays.replace('{days}', String(Math.abs(days)));
    return (
      <View
        style={[
          styles.countdownPill,
          days < 0
            ? styles.countdownOverdue
            : isUrgent
              ? styles.countdownUrgent
              : styles.countdownOk,
        ]}
      >
        <Text
          style={[
            styles.countdownText,
            days < 0
              ? { color: '#991b1b' }
              : isUrgent
                ? { color: '#92400e' }
                : { color: GREEN },
          ]}
        >
          {labelPrefix}: {text}
        </Text>
      </View>
    );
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
              {t.livestockTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.livestockSubtitle}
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
            <Text style={styles.headerAddBtnText}>{t.livestockAddBtn}</Text>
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
          {upcomingAlertsCount > 0 ? (
            <View style={styles.alertBanner}>
              <Ionicons name="notifications-outline" size={18} color="#92400e" />
              <Text style={styles.alertBannerText}>
                {t.livestockUpcomingBanner.replace('{count}', String(upcomingAlertsCount))}
              </Text>
            </View>
          ) : null}

          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="paw-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.livestockFormTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.livestockNameTagLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={nameOrTag}
                  onChangeText={setNameOrTag}
                  placeholder={t.livestockNameTagPlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={nameOrTag}
                  language={language}
                  onChangeText={spoken => setNameOrTag(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>

              <Text style={styles.fieldLabel}>{t.livestockSpeciesLabel}</Text>
              <View style={styles.chipWrap}>
                {SPECIES_LIST.map(sp => (
                  <TouchableOpacity
                    key={sp}
                    onPress={() => setSpecies(sp)}
                    style={[styles.quickChip, species === sp && styles.quickChipActive]}
                  >
                    <Text
                      style={[styles.quickChipText, species === sp && styles.quickChipTextActive]}
                    >
                      {speciesLabel(sp)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.livestockBreedOptional}</Text>
                  <VoiceTextInput
                    value={breed}
                    onChangeText={setBreed}
                    placeholder={t.livestockBreedPlaceholder}
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.livestockAiDateOptional}</Text>
                  <TextInput
                    style={styles.input}
                    value={aiDate}
                    onChangeText={setAiDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              {previewCalvingDate ? (
                <View style={styles.calvingPreview}>
                  <Ionicons name="calendar-outline" size={16} color={GREEN} />
                  <Text style={styles.calvingPreviewText}>
                    {t.livestockExpectedCalving}: {formatShortDate(previewCalvingDate, locale)} (
                    +{getGestationDays(species)} {t.sprayDaysUnit})
                  </Text>
                </View>
              ) : null}

              <View style={styles.vacSection}>
                <Text style={styles.vacSectionTitle}>{t.livestockVaccinationLabel}</Text>
                <VoiceTextInput
                  value={lastVacName}
                  onChangeText={setLastVacName}
                  placeholder={t.livestockVaccinePlaceholder}
                  language={language}
                  onStatusChange={setVoiceStatus}
                />
                <View style={styles.chipWrap}>
                  {VACCINE_PRESETS.map(v => (
                    <TouchableOpacity
                      key={v}
                      onPress={() => setLastVacName(v)}
                      style={[
                        styles.quickChip,
                        lastVacName.trim().toLowerCase() === v.toLowerCase() &&
                          styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          lastVacName.trim().toLowerCase() === v.toLowerCase() &&
                            styles.quickChipTextActive,
                        ]}
                      >
                        {v}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.livestockLastVacDateLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={lastVacDate}
                      onChangeText={setLastVacDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.livestockNextVacDateLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={nextVacDate}
                      onChangeText={setNextVacDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <View style={styles.chipWrap}>
                  {[90, 180, 365].map(days => {
                    const base = isValidDateString(lastVacDate.trim())
                      ? lastVacDate.trim()
                      : today;
                    const computed = addDaysToYmd(base, days);
                    return (
                      <TouchableOpacity
                        key={days}
                        onPress={() => setNextVacDate(computed)}
                        style={[
                          styles.quickChip,
                          nextVacDate === computed && styles.quickChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            nextVacDate === computed && styles.quickChipTextActive,
                          ]}
                        >
                          +{days} {t.sprayDaysUnit}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <VoiceTextInput
                value={note}
                onChangeText={setNote}
                placeholder={t.livestockNotePlaceholder}
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.livestockSaveBtn}
                  onPress={() => {
                    if (!saving) void handleAddAnimal();
                  }}
                />
                {animals.length > 0 ? (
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

          {animals.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="paw-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.livestockEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.livestockEmptySub}</Text>
            </View>
          ) : (
            animals.map(animal => (
              <View key={animal.id} style={styles.animalCard}>
                <View style={styles.animalTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.animalName}>{animal.nameOrTag}</Text>
                    <Text style={styles.animalMeta}>
                      {[speciesLabel(animal.species), animal.breed].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <View style={styles.speciesPill}>
                    <Ionicons name="paw-outline" size={13} color={GREEN} />
                    <Text style={styles.speciesPillText}>{speciesLabel(animal.species)}</Text>
                  </View>
                </View>

                <View style={styles.badgesWrap}>
                  {animal.expectedCalvingDate
                    ? renderCountdownBadge(animal.expectedCalvingDate, t.livestockCalvingShort)
                    : null}
                  {animal.nextVaccinationDate
                    ? renderCountdownBadge(animal.nextVaccinationDate, t.livestockVaccineShort)
                    : null}
                </View>

                {animal.expectedCalvingDate ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="calendar-outline" size={14} color={GREEN} />
                    <Text style={styles.detailText}>
                      {t.livestockExpectedCalving}:{' '}
                      {formatShortDate(animal.expectedCalvingDate, locale)}
                      {animal.aiDate
                        ? ` (${t.livestockAiShort}: ${formatShortDate(animal.aiDate, locale)})`
                        : ''}
                    </Text>
                  </View>
                ) : null}

                {animal.lastVaccinationName || animal.nextVaccinationDate ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="medkit-outline" size={14} color="#b45309" />
                    <Text style={styles.detailText}>
                      {[
                        animal.lastVaccinationName,
                        animal.lastVaccinationDate
                          ? `${t.livestockDoneShort}: ${formatShortDate(
                              animal.lastVaccinationDate,
                              locale
                            )}`
                          : '',
                        animal.nextVaccinationDate
                          ? `${t.livestockNextShort}: ${formatShortDate(
                              animal.nextVaccinationDate,
                              locale
                            )}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                ) : null}

                {animal.note ? <Text style={styles.noteText}>{animal.note}</Text> : null}

                {editingVacId === animal.id ? (
                  <View style={styles.vacEditDrawer}>
                    <VoiceTextInput
                      value={vacDraftName}
                      onChangeText={setVacDraftName}
                      placeholder={t.livestockVaccinePlaceholder}
                      language={language}
                      onStatusChange={setVoiceStatus}
                    />
                    <View style={styles.twoColRow}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={vacDraftDate}
                        onChangeText={setVacDraftDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#94a3b8"
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={vacDraftNextDate}
                        onChangeText={setVacDraftNextDate}
                        placeholder={t.livestockNextVacDateLabel}
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        onPress={() => void handleSaveVaccinationUpdate(animal)}
                        style={styles.drawerSaveBtn}
                      >
                        <Text style={styles.drawerSaveText}>{t.save}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setEditingVacId(null)}
                        style={styles.drawerCancelBtn}
                      >
                        <Text style={styles.drawerCancelText}>{t.cancel}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                <View style={styles.footerRow}>
                  <TouchableOpacity
                    onPress={() => {
                      if (editingVacId === animal.id) {
                        setEditingVacId(null);
                      } else {
                        setEditingVacId(animal.id);
                        setVacDraftName(animal.lastVaccinationName || 'FMD');
                        setVacDraftDate(today);
                        setVacDraftNextDate(addDaysToYmd(today, 180));
                      }
                    }}
                    style={styles.logVacBtn}
                  >
                    <Ionicons name="medkit-outline" size={14} color={GREEN} />
                    <Text style={styles.logVacText}>{t.livestockLogVacBtn}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => void handleDeleteAnimal(animal.id)}
                    style={styles.deleteInlineBtn}
                  >
                    <Ionicons name="trash-outline" size={15} color="#dc2626" />
                    {confirmDeleteId === animal.id ? (
                      <Text style={styles.deleteConfirmText}>{t.confirmDelete}</Text>
                    ) : null}
                  </TouchableOpacity>
                </View>
              </View>
            ))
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
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fde68a',
    borderRadius: 14,
    padding: 12,
  },
  alertBannerText: { fontSize: 13, fontWeight: '800', color: '#92400e', flex: 1 },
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
  calvingPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 10,
  },
  calvingPreviewText: { fontSize: 12, fontWeight: '800', color: GREEN, flex: 1 },
  vacSection: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
    marginTop: 4,
  },
  vacSectionTitle: { fontSize: 13, fontWeight: '800', color: INK },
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
  animalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  animalTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  animalName: { fontSize: 16, fontWeight: '800', color: INK },
  animalMeta: { fontSize: 12, color: MUTED, marginTop: 2 },
  speciesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  speciesPillText: { fontSize: 11, fontWeight: '800', color: GREEN },
  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  countdownPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  countdownOk: { backgroundColor: LIGHT_GREEN },
  countdownUrgent: { backgroundColor: '#fef3c7' },
  countdownOverdue: { backgroundColor: '#fee2e2' },
  countdownText: { fontSize: 11, fontWeight: '800' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailText: { fontSize: 12, fontWeight: '600', color: '#334155', flex: 1 },
  noteText: { fontSize: 12, color: MUTED, fontStyle: 'italic' },
  vacEditDrawer: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 8,
  },
  drawerSaveBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  drawerSaveText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  drawerCancelBtn: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  drawerCancelText: { color: INK, fontSize: 12, fontWeight: '700' },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  logVacBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  logVacText: { fontSize: 12, fontWeight: '700', color: GREEN },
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
