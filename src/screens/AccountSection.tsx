import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  authErrorKey,
  isAuthRateLimitError,
  useAuth,
  verificationErrorKey,
} from '../hooks/useAuth';
import { useSync } from '../hooks/useSync';
import { useFarmProfile } from '../hooks/useFarmProfile';
import { FormField } from '../components/FormField';
import { OwnerLockModal, type OwnerLockModalMode } from '../components/OwnerLockModal';
import { Copy, Language } from '../i18n/copy';
import {
  getOwnerLockConfig,
  isBiometricHardwareAvailable,
  isOwnerSessionUnlocked,
  lockOwnerSessionNow,
  setBiometricEnabled,
  setOwnerLockEnabled,
  type OwnerLockConfig,
} from '../services/ownerLock';
import { formatDisplayTime12h, formatLongDate, isValidTimeHHMM } from '../utils/format';
import { GREEN, LIGHT_GREEN, DANGER, INK, MUTED } from '../theme';
import {
  getMandiAlarmTime,
  isDailyReminderEnabled,
  isMandiAlarmEnabled,
  isMorningWeatherAlertEnabled,
  notifyBhoomiEmailService,
  openNotificationAlarmSettings,
  previewFarmAlarmTone,
  setDailyReminderEnabled,
  setMandiAlarm,
  setMorningWeatherAlertEnabled,
} from '../services/notifications';

type AuthMode = 'signUp' | 'signIn';

const MANDI_ALARM_PRESETS = [
  { hour: 2, minute: 30, hhmm: '02:30' },
  { hour: 3, minute: 0, hhmm: '03:00' },
  { hour: 3, minute: 30, hhmm: '03:30' },
  { hour: 4, minute: 0, hhmm: '04:00' },
  { hour: 5, minute: 0, hhmm: '05:00' },
];

async function convertWebUriToDataUrl(uri: string, fallbackMime: string = 'image/jpeg'): Promise<string> {
  if (!uri || uri.startsWith('data:')) {
    return uri;
  }
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
          resolve(reader.result);
        } else {
          reject(new Error('Could not encode image as data URL'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl.startsWith('data:application/octet-stream') && fallbackMime) {
      return dataUrl.replace('data:application/octet-stream', `data:${fallbackMime}`);
    }
    return dataUrl;
  } catch (err) {
    console.warn('Could not convert web scanner image to data URL:', err);
    return uri;
  }
}

async function persistPaymentScannerUri(
  slot: 1 | 2 | 3,
  asset: ImagePicker.ImagePickerAsset
): Promise<string> {
  if (Platform.OS === 'web') {
    const mime = asset.mimeType || 'image/jpeg';
    if (asset.base64) {
      const cleanBase64 = asset.base64.startsWith('data:')
        ? asset.base64
        : `data:${mime};base64,${asset.base64}`;
      return cleanBase64;
    }
    if (asset.uri.startsWith('data:')) {
      return asset.uri;
    }
    return convertWebUriToDataUrl(asset.uri, mime);
  }
  try {
    const docDir = FileSystem?.documentDirectory;
    if (
      docDir &&
      typeof FileSystem.getInfoAsync === 'function' &&
      typeof FileSystem.makeDirectoryAsync === 'function' &&
      typeof FileSystem.copyAsync === 'function'
    ) {
      const dir = `${docDir}payment_scanners/`;
      const info = await FileSystem.getInfoAsync(dir);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      }
      const ext = asset.uri.split('.').pop()?.split('?')[0] || 'jpg';
      const destUri = `${dir}scanner_${slot}_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: destUri });
      return destUri;
    }
  } catch (copyErr) {
    console.warn('Could not copy payment scanner image locally:', copyErr);
  }
  return asset.uri;
}

export function AccountSection({
  t,
  language,
  auth,
  sync,
  onSignIn: _onSignIn,
  onSignOutConfirm,
  onDeleteAccount,
  db: _db,
  profile,
}: {
  t: Copy;
  language: Language;
  auth: ReturnType<typeof useAuth>;
  sync: ReturnType<typeof useSync>;
  onSignIn: () => void;
  onSignOutConfirm: () => void;
  onDeleteAccount: () => void;
  db?: SQLite.SQLiteDatabase | null;
  profile?: ReturnType<typeof useFarmProfile>;
}) {
  const [mode, setMode] = useState<AuthMode>('signUp');
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  // Notification & verification states
  const [dailyReminder, setDailyReminder] = useState(false);
  const [morningWeatherAlert, setMorningWeatherAlert] = useState(false);
  const [mandiAlarmEnabled, setMandiAlarmEnabled] = useState(false);
  const [mandiAlarmHour, setMandiAlarmHour] = useState(3);
  const [mandiAlarmMinute, setMandiAlarmMinute] = useState(0);
  const [mandiCustomTime, setMandiCustomTime] = useState('03:00');
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [notifStatusError, setNotifStatusError] = useState(false);
  const [previewingTone, setPreviewingTone] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState('');
  const [verificationNoticeIsError, setVerificationNoticeIsError] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [refreshingVerification, setRefreshingVerification] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  // Owner Payment, Shop Identity & 3 Scanner Setup state
  const [shopNameDraft, setShopNameDraft] = useState('');
  const [ownerNameDraft, setOwnerNameDraft] = useState('');
  const [shopPhoneDraft, setShopPhoneDraft] = useState('');
  const [upiIdDraft, setUpiIdDraft] = useState('');
  const [scanner1Uri, setScanner1Uri] = useState<string | null>(null);
  const [scanner2Uri, setScanner2Uri] = useState<string | null>(null);
  const [scanner3Uri, setScanner3Uri] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentSavedMsg, setPaymentSavedMsg] = useState('');
  const [syncedPaymentProfile, setSyncedPaymentProfile] = useState<typeof profile extends undefined ? null : (NonNullable<typeof profile>['profile'] | undefined)>(undefined);

  // Owner Security & Lock state
  const [ownerLockConfig, setOwnerLockConfig] = useState<OwnerLockConfig>({
    enabled: false,
    biometricEnabled: true,
    hasPin: false,
  });
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [ownerLockModal, setOwnerLockModal] = useState<{
    mode: OwnerLockModalMode;
    purpose: 'enable_setup' | 'disable_verify' | 'change_pin_verify' | 'change_pin_setup';
    subtitle?: string;
    isChangingPin?: boolean;
  } | null>(null);
  const [ownerLockStatusMsg, setOwnerLockStatusMsg] = useState('');

  const loadedProfile = profile?.profile ?? null;
  if (loadedProfile !== syncedPaymentProfile) {
    setSyncedPaymentProfile(loadedProfile);
    setShopNameDraft(loadedProfile?.shopName ?? '');
    setOwnerNameDraft(loadedProfile?.ownerName ?? '');
    setShopPhoneDraft(loadedProfile?.shopPhone ?? '');
    setUpiIdDraft(loadedProfile?.upiId ?? '');
    setScanner1Uri(loadedProfile?.paymentScanner1Uri ?? null);
    setScanner2Uri(loadedProfile?.paymentScanner2Uri ?? null);
    setScanner3Uri(loadedProfile?.paymentScanner3Uri ?? null);
  }

  const commitPaymentSettings = async (next: {
    upiId: string | null;
    paymentScanner1Uri: string | null;
    paymentScanner2Uri: string | null;
    paymentScanner3Uri: string | null;
    shopName: string | null;
    ownerName: string | null;
    shopPhone: string | null;
  }) => {
    if (!profile) return;
    setSavingPayment(true);
    setPaymentSavedMsg('');
    try {
      await profile.savePaymentSettings(next);
      setPaymentSavedMsg(t.paymentSetupSavedMsg);
    } catch (saveErr) {
      Alert.alert(t.vaultSaveErrorTitle, saveErr instanceof Error ? saveErr.message : t.vaultSaveErrorMsg);
    } finally {
      setSavingPayment(false);
    }
  };

  const handlePickScanner = async (slot: 1 | 2 | 3) => {
    try {
      const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!granted) {
        Alert.alert(t.vaultPermRequiredTitle, t.vaultGalleryPermMsg);
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.75,
        base64: Platform.OS === 'web',
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const savedUri = await persistPaymentScannerUri(slot, result.assets[0]);
      const next1 = slot === 1 ? savedUri : scanner1Uri;
      const next2 = slot === 2 ? savedUri : scanner2Uri;
      const next3 = slot === 3 ? savedUri : scanner3Uri;
      setScanner1Uri(next1);
      setScanner2Uri(next2);
      setScanner3Uri(next3);
      await commitPaymentSettings({
        upiId: upiIdDraft.trim() || null,
        paymentScanner1Uri: next1,
        paymentScanner2Uri: next2,
        paymentScanner3Uri: next3,
        shopName: shopNameDraft.trim() || null,
        ownerName: ownerNameDraft.trim() || null,
        shopPhone: shopPhoneDraft.trim() || null,
      });
    } catch (pickErr) {
      Alert.alert(
        t.vaultGalleryErrorTitle,
        pickErr instanceof Error ? pickErr.message : t.vaultGalleryErrorMsg
      );
    }
  };

  const handleRemoveScanner = async (slot: 1 | 2 | 3) => {
    const next1 = slot === 1 ? null : scanner1Uri;
    const next2 = slot === 2 ? null : scanner2Uri;
    const next3 = slot === 3 ? null : scanner3Uri;
    setScanner1Uri(next1);
    setScanner2Uri(next2);
    setScanner3Uri(next3);
    await commitPaymentSettings({
      upiId: upiIdDraft.trim() || null,
      paymentScanner1Uri: next1,
      paymentScanner2Uri: next2,
      paymentScanner3Uri: next3,
      shopName: shopNameDraft.trim() || null,
      ownerName: ownerNameDraft.trim() || null,
      shopPhone: shopPhoneDraft.trim() || null,
    });
  };

  const handleSavePaymentSetup = async () => {
    await commitPaymentSettings({
      upiId: upiIdDraft.trim() || null,
      paymentScanner1Uri: scanner1Uri,
      paymentScanner2Uri: scanner2Uri,
      paymentScanner3Uri: scanner3Uri,
      shopName: shopNameDraft.trim() || null,
      ownerName: ownerNameDraft.trim() || null,
      shopPhone: shopPhoneDraft.trim() || null,
    });
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const [dailyEnabled, morningEnabled, mandiEnabled, mandiTime, lockCfg, bioHw] =
        await Promise.all([
          isDailyReminderEnabled(),
          isMorningWeatherAlertEnabled(),
          isMandiAlarmEnabled(),
          getMandiAlarmTime(),
          getOwnerLockConfig(),
          isBiometricHardwareAvailable(),
        ]);
      if (alive) {
        setDailyReminder(dailyEnabled);
        setMorningWeatherAlert(morningEnabled);
        setMandiAlarmEnabled(mandiEnabled);
        setMandiAlarmHour(mandiTime.hour);
        setMandiAlarmMinute(mandiTime.minute);
        const hhmm = `${String(mandiTime.hour).padStart(2, '0')}:${String(mandiTime.minute).padStart(2, '0')}`;
        setMandiCustomTime(hhmm);
        setOwnerLockConfig(lockCfg);
        setBiometricAvailable(bioHw);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleToggleOwnerLock = async (nextEnabled: boolean) => {
    setOwnerLockStatusMsg('');
    if (nextEnabled) {
      if (!ownerLockConfig.hasPin) {
        setOwnerLockModal({
          mode: 'setup',
          purpose: 'enable_setup',
          isChangingPin: false,
        });
        return;
      }
      const updated = await setOwnerLockEnabled(true);
      setOwnerLockConfig(updated);
      setOwnerLockStatusMsg(t.ownerLockEnabledMsg);
      return;
    }
    // Turning OFF requires PIN or Fingerprint verification first
    setOwnerLockModal({
      mode: 'unlock',
      purpose: 'disable_verify',
      subtitle: t.ownerLockDisablePrompt,
    });
  };

  const handleToggleOwnerBiometric = async (nextEnabled: boolean) => {
    setOwnerLockStatusMsg('');
    const updated = await setBiometricEnabled(nextEnabled);
    setOwnerLockConfig(updated);
  };

  const handleRequestChangePin = () => {
    setOwnerLockStatusMsg('');
    if (ownerLockConfig.enabled && ownerLockConfig.hasPin && !isOwnerSessionUnlocked()) {
      setOwnerLockModal({
        mode: 'unlock',
        purpose: 'change_pin_verify',
        subtitle: t.ownerLockVerifyChangePinPrompt,
      });
      return;
    }
    setOwnerLockModal({
      mode: 'setup',
      purpose: 'change_pin_setup',
      isChangingPin: ownerLockConfig.hasPin,
    });
  };

  const handleLockSessionNow = () => {
    lockOwnerSessionNow();
    setOwnerLockStatusMsg(t.ownerLockLockedNowMsg);
  };

  const handleOwnerLockModalSuccess = async () => {
    const purpose = ownerLockModal?.purpose;
    setOwnerLockModal(null);
    if (purpose === 'enable_setup') {
      const updated = await setOwnerLockEnabled(true);
      setOwnerLockConfig(updated);
      setOwnerLockStatusMsg(t.ownerLockEnabledMsg);
      return;
    }
    if (purpose === 'disable_verify') {
      const updated = await setOwnerLockEnabled(false);
      setOwnerLockConfig(updated);
      setOwnerLockStatusMsg(t.ownerLockDisabledMsg);
      return;
    }
    if (purpose === 'change_pin_verify') {
      setOwnerLockModal({
        mode: 'setup',
        purpose: 'change_pin_setup',
        isChangingPin: true,
      });
      return;
    }
    if (purpose === 'change_pin_setup') {
      const updated = await getOwnerLockConfig();
      setOwnerLockConfig(updated);
      setOwnerLockStatusMsg(t.ownerLockPinUpdatedMsg);
    }
  };

  const handleToggleDailyReminder = async (value: boolean) => {
    setDailyReminder(value);
    setNotifStatus(null);
    setNotifStatusError(false);
    const success = await setDailyReminderEnabled(
      value,
      t.dailyReminderNotifTitle,
      t.dailyReminderNotifBody
    );
    if (!success && value) {
      setDailyReminder(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    }
  };

  const handleToggleMorningWeatherAlert = async (value: boolean) => {
    setMorningWeatherAlert(value);
    setNotifStatus(null);
    setNotifStatusError(false);
    const success = await setMorningWeatherAlertEnabled(
      value,
      t.morningWeatherAlertNotifTitle,
      t.morningWeatherAlertNotifBody
    );
    if (!success && value) {
      setMorningWeatherAlert(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    }
  };

  const applyMandiAlarm = async (nextEnabled: boolean, nextHour: number, nextMinute: number) => {
    const hhmm = `${String(nextHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`;
    setMandiAlarmEnabled(nextEnabled);
    setMandiAlarmHour(nextHour);
    setMandiAlarmMinute(nextMinute);
    setMandiCustomTime(hhmm);
    setNotifStatus(null);
    setNotifStatusError(false);

    const success = await setMandiAlarm(
      nextEnabled,
      nextHour,
      nextMinute,
      t.mandiAlarmNotifTitle,
      t.mandiAlarmNotifBody
    );
    if (!success && nextEnabled) {
      setMandiAlarmEnabled(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    } else if (nextEnabled) {
      setNotifStatus(
        t.mandiAlarmScheduledNote.replace('{time}', formatDisplayTime12h(hhmm))
      );
      setNotifStatusError(false);
    }
  };

  const handleToggleMandiAlarm = (value: boolean) => {
    void applyMandiAlarm(value, mandiAlarmHour, mandiAlarmMinute);
  };

  const handleSelectMandiPreset = (hour: number, minute: number) => {
    void applyMandiAlarm(mandiAlarmEnabled, hour, minute);
  };

  const handleApplyCustomMandiTime = () => {
    const clean = mandiCustomTime.trim();
    if (!isValidTimeHHMM(clean)) {
      setNotifStatus(t.invalidTime);
      setNotifStatusError(true);
      return;
    }
    const [hStr, mStr] = clean.split(':');
    void applyMandiAlarm(mandiAlarmEnabled, Number(hStr), Number(mStr));
  };

  const handleChooseAlarmTone = async () => {
    setNotifStatus(null);
    setNotifStatusError(false);
    await openNotificationAlarmSettings();
  };

  const handlePreviewAlarmTone = async () => {
    setPreviewingTone(true);
    setNotifStatus(null);
    setNotifStatusError(false);
    try {
      const ok = await previewFarmAlarmTone(
        t.alarmTonePreviewTitle,
        t.alarmTonePreviewBody
      );
      if (ok) {
        setNotifStatus(t.alarmTonePreviewing);
        setNotifStatusError(false);
      } else {
        setNotifStatus(t.notificationPermissionDenied);
        setNotifStatusError(true);
      }
    } finally {
      setPreviewingTone(false);
    }
  };

  const isResendCooldownActive = resendCooldownSec > 0;
  useEffect(() => {
    if (!isResendCooldownActive) return;
    const timer = setInterval(() => {
      setResendCooldownSec(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isResendCooldownActive]);

  const handleResendVerification = async () => {
    if (resendingVerification || resendCooldownSec > 0) return;
    setResendingVerification(true);
    setVerificationNotice('');
    setVerificationNoticeIsError(false);
    try {
      const sent = await auth.resendEmailVerification();
      if (sent) {
        setVerificationNotice(t.verificationEmailSent);
        setVerificationNoticeIsError(false);
        setResendCooldownSec(60);
      }
    } catch (err) {
      if (isAuthRateLimitError(err)) {
        setVerificationNotice(t.verificationEmailRateLimited);
        setVerificationNoticeIsError(true);
        setResendCooldownSec(60);
      } else {
        setVerificationNotice(t[verificationErrorKey(err)]);
        setVerificationNoticeIsError(true);
      }
    } finally {
      setResendingVerification(false);
    }
  };

  const handleRefreshVerificationStatus = async () => {
    setRefreshingVerification(true);
    setVerificationNotice('');
    setVerificationNoticeIsError(false);
    try {
      const verified = await auth.reloadUser();
      if (verified) {
        setResendCooldownSec(0);
      }
      setVerificationNotice(
        verified ? t.emailVerifiedRefreshedMsg : t.emailStillNotVerifiedMsg
      );
      setVerificationNoticeIsError(false);
    } catch {
      setVerificationNotice(t.authErrorNetwork);
      setVerificationNoticeIsError(true);
    } finally {
      setRefreshingVerification(false);
    }
  };

  const handleSubmitAuth = useCallback(async () => {
    setError('');
    setInfo('');
    setVerificationNotice('');
    setVerificationNoticeIsError(false);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError(t.authErrorInvalidEmail);
      return;
    }
    setBusy(true);
    try {
      const cleanName = name.trim();
      const cleanVillage = village.trim();

      if (mode === 'signUp') {
        await auth.signUp(cleanEmail, password, cleanName);
        if (profile && (cleanName || cleanVillage)) {
          await profile.save({
            farmName: profile.profile?.farmName || (cleanVillage ? `${cleanVillage} Farm` : 'My Farm'),
            farmerName: cleanName || profile.profile?.farmerName || '',
            village: cleanVillage || profile.profile?.village || '',
            taluk: profile.profile?.taluk || '',
            district: profile.profile?.district || '',
            state: profile.profile?.state || '',
            totalArea: profile.profile?.totalArea ?? null,
            areaUnit: profile.profile?.areaUnit || 'acres',
          }).catch(() => {});
        }
        void notifyBhoomiEmailService({
          event: 'account_created',
          email: cleanEmail,
          farmerName: cleanName || undefined,
          village: cleanVillage || undefined,
          language,
        });
        setVerificationNotice(t.verificationEmailSent);
      } else {
        await auth.signIn(cleanEmail, password);
      }
      setEmail('');
      setPassword('');
      setName('');
      setVillage('');
    } catch (err) {
      setError(t[authErrorKey(err)]);
    } finally {
      setBusy(false);
    }
  }, [auth, email, language, mode, name, password, profile, t, village]);

  const handleForgotPassword = async () => {
    setError('');
    setInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError(t.authErrorInvalidEmail);
      return;
    }
    setBusy(true);
    try {
      await auth.resetPassword(cleanEmail);
      setInfo(t.resetPasswordSent);
    } catch (err) {
      setError(t[authErrorKey(err)]);
    } finally {
      setBusy(false);
    }
  };

  const farmerDisplayName =
    auth.user?.displayName ||
    profile?.profile?.farmerName ||
    (auth.user?.email ? auth.user.email.split('@')[0] : 'Farmer');

  const isEmailVerified = auth.emailVerified || Boolean(auth.user?.emailVerified);
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';

  return (
    <View style={styles.container}>
      {/* 1. Account & Realtime Cloud Sync Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.headerIconContainer}>
            <Ionicons name="cloud-done-outline" size={22} color={GREEN} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.cardTitle}>{t.farmerAccount}</Text>
            <Text style={styles.cardSubtitle}>{t.farmerAccountSubtitle}</Text>
          </View>
        </View>

        {auth.loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={GREEN} />
          </View>
        ) : auth.user ? (
          /* SIGNED IN VIEW */
          <View style={styles.signedInContent}>
            {/* Farmer Profile Badge */}
            <View style={styles.farmerProfileBox}>
              <View style={styles.farmerAvatarCircle}>
                <Ionicons name="person" size={24} color={GREEN} />
              </View>
              <View style={styles.farmerDetails}>
                <Text style={styles.farmerNameText} numberOfLines={1}>
                  {farmerDisplayName}
                </Text>
                <View style={styles.emailRow}>
                  <Ionicons name="mail-outline" size={13} color={MUTED} style={{ marginRight: 4 }} />
                  <Text style={styles.farmerEmailText} numberOfLines={1}>
                    {auth.user.email}
                  </Text>
                </View>
                {auth.user.email ? (
                  <View style={styles.verificationRow}>
                    <View
                      style={[
                        styles.verificationBadge,
                        isEmailVerified ? styles.verificationBadgeOk : styles.verificationBadgePending,
                      ]}
                    >
                      <Ionicons
                        name={isEmailVerified ? 'checkmark-circle' : 'mail-unread-outline'}
                        size={12}
                        color={isEmailVerified ? '#15803D' : '#B45309'}
                      />
                      <Text
                        style={[
                          styles.verificationBadgeText,
                          isEmailVerified ? styles.verificationBadgeTextOk : styles.verificationBadgeTextPending,
                        ]}
                      >
                        {isEmailVerified ? t.emailVerified : t.emailNotVerified}
                      </Text>
                    </View>
                    {!isEmailVerified && (
                      <>
                        <TouchableOpacity
                          onPress={() => void handleResendVerification()}
                          disabled={
                            resendingVerification ||
                            refreshingVerification ||
                            resendCooldownSec > 0
                          }
                          style={
                            (resendingVerification || resendCooldownSec > 0) &&
                            styles.btnDisabled
                          }
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text
                            style={[
                              styles.resendLinkText,
                              resendCooldownSec > 0 && styles.resendLinkTextDisabled,
                            ]}
                          >
                            {resendCooldownSec > 0
                              ? t.resendVerificationCountdown.replace(
                                  '{sec}',
                                  String(resendCooldownSec)
                                )
                              : t.resendVerificationEmail}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleRefreshVerificationStatus()}
                          disabled={refreshingVerification || resendingVerification}
                          style={[
                            styles.refreshStatusPill,
                            refreshingVerification && styles.btnDisabled,
                          ]}
                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                        >
                          {refreshingVerification ? (
                            <ActivityIndicator size="small" color={GREEN} />
                          ) : (
                            <Ionicons name="refresh-outline" size={12} color={GREEN} />
                          )}
                          <Text style={styles.refreshStatusPillText}>
                            {t.refreshVerificationStatusBtn}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                ) : null}
              </View>
            </View>

            {!!verificationNotice && (
              <View
                style={[
                  verificationNoticeIsError ? styles.errorBox : styles.infoBox,
                  { marginTop: 10 },
                ]}
              >
                <Ionicons
                  name={verificationNoticeIsError ? 'alert-circle' : 'mail-outline'}
                  size={16}
                  color={verificationNoticeIsError ? DANGER : GREEN}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={
                    verificationNoticeIsError ? styles.errorBoxText : styles.infoBoxText
                  }
                >
                  {verificationNotice}
                </Text>
              </View>
            )}

            {/* Sync Status Banner */}
            <View style={styles.syncStatusBox}>
              <View style={styles.syncStatusHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, flexShrink: 1 }}>
                  {sync.status === 'syncing' ? (
                    <ActivityIndicator size="small" color={GREEN} />
                  ) : sync.status === 'error' ? (
                    <Ionicons name="alert-circle" size={18} color={DANGER} />
                  ) : (
                    <Ionicons name="checkmark-circle" size={18} color={GREEN} />
                  )}
                  <Text style={styles.syncStatusTitle} numberOfLines={1}>
                    {sync.status === 'syncing'
                      ? t.syncingWithCloud
                      : sync.status === 'error'
                      ? t.syncError
                      : t.syncSuccess}
                  </Text>
                </View>
                <View style={[styles.badgePill, sync.status === 'error' && styles.badgePillError]}>
                  <Text style={[styles.badgePillText, sync.status === 'error' && styles.badgePillTextError]}>
                    {sync.status === 'syncing' ? t.syncing : sync.status === 'error' ? t.syncStatusFailed : t.syncStatusActive}
                  </Text>
                </View>
              </View>

              <Text style={styles.syncTimestampText}>
                {sync.lastSyncedAt
                  ? `${t.lastSynced}: ${formatLongDate(sync.lastSyncedAt, locale)}`
                  : t.neverSynced}
              </Text>
              {sync.status === 'error' && sync.errorMessage ? (
                <Text style={styles.syncErrorMessage}>{sync.errorMessage}</Text>
              ) : null}
            </View>

            {/* Sync & Sign Out Buttons */}
            <View style={styles.buttonActionRow}>
              <TouchableOpacity
                style={[styles.primaryActionBtn, sync.status === 'syncing' && styles.btnDisabled]}
                onPress={() => sync.syncNow()}
                disabled={sync.status === 'syncing'}
              >
                <Ionicons name="sync-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryActionBtnText}>
                  {sync.status === 'syncing' ? t.syncing : t.syncNow}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.secondaryActionBtn} onPress={onSignOutConfirm}>
                <Ionicons name="log-out-outline" size={18} color={INK} style={{ marginRight: 6 }} />
                <Text style={styles.secondaryActionBtnText}>{t.signOut}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={onDeleteAccount} style={styles.deleteAccountLink}>
              <Text style={styles.deleteAccountText}>{t.deleteAccount}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* SIGNED OUT VIEW */
          <View style={styles.signedOutContent}>
            {/* Mode Switcher */}
            <View style={styles.modeTabs}>
              <TouchableOpacity
                style={[styles.modeTab, mode === 'signUp' && styles.modeTabActive]}
                onPress={() => {
                  setMode('signUp');
                  setError('');
                  setInfo('');
                }}
              >
                <Text style={[styles.modeTabText, mode === 'signUp' && styles.modeTabTextActive]}>
                  {t.createFarmerAccount}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeTab, mode === 'signIn' && styles.modeTabActive]}
                onPress={() => {
                  setMode('signIn');
                  setError('');
                  setInfo('');
                }}
              >
                <Text style={[styles.modeTabText, mode === 'signIn' && styles.modeTabTextActive]}>
                  {t.signIn}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Sign Up Fields: Name & Village */}
            {mode === 'signUp' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t.farmerName}</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="person-outline" size={17} color={MUTED} style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      placeholder={t.farmerNamePlaceholderInput}
                      placeholderTextColor="#94A3B8"
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t.villageOrFarm}</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="home-outline" size={17} color={MUTED} style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      placeholder={t.villageOrFarmPlaceholder}
                      placeholderTextColor="#94A3B8"
                      value={village}
                      onChangeText={setVillage}
                    />
                  </View>
                </View>
              </>
            )}

            {/* Email Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t.emailField}</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={17} color={MUTED} style={styles.inputIcon} />
                <TextInput
                  style={styles.textInput}
                  placeholder={t.emailPlaceholder}
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>

            {/* Password Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t.passwordField}</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={17} color={MUTED} style={styles.inputIcon} />
                <TextInput
                  style={[styles.textInput, { paddingRight: 40 }]}
                  placeholder={t.passwordPlaceholder}
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.passwordEyeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={MUTED}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Feedback Messages */}
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={DANGER} style={{ marginRight: 6 }} />
                <Text style={styles.errorBoxText}>{error}</Text>
              </View>
            )}

            {!!info && (
              <View style={styles.infoBox}>
                <Ionicons name="information-circle" size={16} color={GREEN} style={{ marginRight: 6 }} />
                <Text style={styles.infoBoxText}>{info}</Text>
              </View>
            )}

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.primaryActionBtn, { marginTop: 12 }, busy && styles.btnDisabled]}
              onPress={handleSubmitAuth}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name={mode === 'signUp' ? 'person-add-outline' : 'log-in-outline'}
                    size={18}
                    color="#FFFFFF"
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.primaryActionBtnText}>
                    {mode === 'signUp' ? t.createFarmerAccount : t.signIn}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {/* Forgot Password for Sign In */}
            {mode === 'signIn' && (
              <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotPasswordBtn}>
                <Text style={styles.forgotPasswordText}>{t.forgotPassword}</Text>
              </TouchableOpacity>
            )}

            {/* Offline SQLite Reassurance Note */}
            <View style={styles.reassuranceCard}>
              <Ionicons name="shield-checkmark" size={20} color={GREEN} style={styles.reassuranceIcon} />
              <Text style={styles.reassuranceText}>{t.offlineNotice}</Text>
            </View>
          </View>
        )}
      </View>

      {/* 2. Notifications & Farm Reminders Card */}
      <View style={[styles.card, { marginTop: 14 }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerIconContainer}>
            <Ionicons name="notifications-outline" size={22} color={GREEN} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.cardTitle}>{t.notificationsTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.notificationsSubtitle}</Text>
          </View>
        </View>

        {/* Daily 7:00 PM Diary Reminder Toggle */}
        <View style={styles.reminderRow}>
          <View style={styles.reminderTextWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alarm-outline" size={18} color={GREEN} />
              <Text style={styles.reminderTitle}>{t.dailyReminder}</Text>
            </View>
            <Text style={styles.reminderSubtitle}>{t.dailyReminderSubtitle}</Text>
          </View>
          <Switch
            value={dailyReminder}
            onValueChange={handleToggleDailyReminder}
            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
            thumbColor={dailyReminder ? GREEN : '#F1F5F9'}
          />
        </View>

        {/* Alarm Tone Picker & Preview Banner */}
        <View style={styles.alarmToneBanner}>
          <View style={styles.alarmToneHeader}>
            <Ionicons name="musical-notes-outline" size={18} color={GREEN} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.alarmToneTitle}>{t.alarmToneTitle}</Text>
              <Text style={styles.alarmToneSubtitle}>{t.alarmToneSubtitle}</Text>
            </View>
          </View>
          <View style={styles.alarmToneBtnRow}>
            <TouchableOpacity
              style={styles.chooseToneBtn}
              onPress={handleChooseAlarmTone}
              activeOpacity={0.85}
            >
              <Ionicons name="settings-outline" size={15} color="#FFFFFF" />
              <Text style={styles.chooseToneBtnText}>{t.chooseAlarmTone}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.previewToneBtn, previewingTone && styles.btnDisabled]}
              onPress={handlePreviewAlarmTone}
              disabled={previewingTone}
              activeOpacity={0.85}
            >
              <Ionicons name="volume-high-outline" size={15} color={GREEN} />
              <Text style={styles.previewToneBtnText}>{t.previewAlarmTone}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.alarmTroubleshootText}>{t.alarmTroubleshootHint}</Text>
        </View>

        <View style={styles.divider} />

        {/* Morning Weather & Spray Alert (6:30 AM) Toggle */}
        <View style={styles.reminderRow}>
          <View style={styles.reminderTextWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sunny-outline" size={18} color={GREEN} />
              <Text style={styles.reminderTitle}>{t.morningWeatherAlert}</Text>
            </View>
            <Text style={styles.reminderSubtitle}>{t.morningWeatherAlertSubtitle}</Text>
          </View>
          <Switch
            value={morningWeatherAlert}
            onValueChange={handleToggleMorningWeatherAlert}
            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
            thumbColor={morningWeatherAlert ? GREEN : '#F1F5F9'}
          />
        </View>

        <View style={styles.divider} />

        {/* Configurable Mandi Morning Wake-Up Alarm */}
        <View style={styles.reminderRow}>
          <View style={styles.reminderTextWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="storefront-outline" size={18} color={GREEN} />
              <Text style={styles.reminderTitle}>{t.mandiAlarmTitle}</Text>
            </View>
            <Text style={styles.reminderSubtitle}>{t.mandiAlarmSubtitle}</Text>
          </View>
          <Switch
            value={mandiAlarmEnabled}
            onValueChange={handleToggleMandiAlarm}
            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
            thumbColor={mandiAlarmEnabled ? GREEN : '#F1F5F9'}
          />
        </View>

        <View style={styles.mandiAlarmBox}>
          <Text style={styles.mandiAlarmTimeLabel}>
            {t.mandiAlarmTimeLabel}:{' '}
            <Text style={{ color: GREEN }}>
              {formatDisplayTime12h(
                `${String(mandiAlarmHour).padStart(2, '0')}:${String(mandiAlarmMinute).padStart(2, '0')}`
              )}
            </Text>
          </Text>
          <View style={styles.mandiPresetRow}>
            {MANDI_ALARM_PRESETS.map(preset => {
              const active = mandiAlarmHour === preset.hour && mandiAlarmMinute === preset.minute;
              return (
                <TouchableOpacity
                  key={preset.hhmm}
                  onPress={() => handleSelectMandiPreset(preset.hour, preset.minute)}
                  style={[styles.mandiPresetChip, active && styles.mandiPresetChipActive]}
                >
                  <Text style={[styles.mandiPresetText, active && styles.mandiPresetTextActive]}>
                    {formatDisplayTime12h(preset.hhmm)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.mandiCustomRow}>
            <TextInput
              value={mandiCustomTime}
              onChangeText={setMandiCustomTime}
              placeholder={t.mandiAlarmCustomTimePlaceholder}
              placeholderTextColor="#94A3B8"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              style={styles.mandiCustomInput}
            />
            <TouchableOpacity onPress={handleApplyCustomMandiTime} style={styles.mandiSetBtn}>
              <Text style={styles.mandiSetBtnText}>{t.mandiAlarmSetTimeBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Crop Stage Milestone Morning Alerts Info */}
        <View style={styles.milestoneNoticeRow}>
          <Ionicons name="calendar-outline" size={18} color={GREEN} style={{ marginRight: 8, marginTop: 2 }} />
          <Text style={styles.milestoneNoticeText}>{t.cropMilestonesActive}</Text>
        </View>

        {notifStatus ? (
          <View style={styles.notifStatusWrap}>
            <Text style={[styles.notifStatusText, { color: notifStatusError ? DANGER : GREEN }]}>
              {notifStatus}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Owner Payment & 3 Scanner Setup Card */}
      {profile && (
        <View style={[styles.card, { marginTop: 14 }]}>
          <View style={styles.cardHeader}>
            <View style={styles.headerIconContainer}>
              <Ionicons name="qr-code-outline" size={22} color={GREEN} />
            </View>
            <View style={styles.headerTextWrap}>
              <Text style={styles.cardTitle}>{t.paymentSetupTitle}</Text>
              <Text style={styles.cardSubtitle}>{t.paymentSetupSubtitle}</Text>
            </View>
          </View>

          {/* One-Time Shop / Stall Name, Owner Name & Optional Phone (with voice input) */}
          <View style={{ marginBottom: 12 }}>
            <FormField
              label={t.shopStallNameLabel}
              value={shopNameDraft}
              onChangeText={v => {
                setShopNameDraft(v);
                if (paymentSavedMsg) setPaymentSavedMsg('');
              }}
              placeholder={loadedProfile?.farmName || t.shopStallNamePlaceholder}
              language={language}
              maxLength={80}
            />
            <FormField
              label={t.shopOwnerNameLabel}
              value={ownerNameDraft}
              onChangeText={v => {
                setOwnerNameDraft(v);
                if (paymentSavedMsg) setPaymentSavedMsg('');
              }}
              placeholder={loadedProfile?.farmerName || t.shopOwnerNamePlaceholder}
              language={language}
              maxLength={80}
            />
            <FormField
              label={t.shopPhoneOptionalLabel}
              value={shopPhoneDraft}
              onChangeText={v => {
                setShopPhoneDraft(v);
                if (paymentSavedMsg) setPaymentSavedMsg('');
              }}
              placeholder={t.shopPhonePlaceholder}
              keyboardType="phone-pad"
              enableVoice={true}
              language={language}
              maxLength={20}
            />
          </View>

          <Text style={styles.inputLabel}>{t.paymentScannersHeading}</Text>
          <View style={styles.scannerGrid}>
            {(
              [
                { slot: 1 as const, uri: scanner1Uri },
                { slot: 2 as const, uri: scanner2Uri },
                { slot: 3 as const, uri: scanner3Uri },
              ]
            ).map(item => {
              const slotLabel = t.paymentScannerSlotLabel.replace('{num}', String(item.slot));
              return (
                <View key={item.slot} style={styles.scannerSlotCard}>
                  <Text style={styles.scannerSlotTitle} numberOfLines={1}>
                    {slotLabel}
                  </Text>
                  {item.uri ? (
                    <>
                      <TouchableOpacity
                        onPress={() => void handlePickScanner(item.slot)}
                        activeOpacity={0.8}
                        style={styles.scannerThumbWrap}
                      >
                        <Image
                          source={{ uri: item.uri }}
                          style={styles.scannerThumb}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                      <View style={styles.scannerSlotActions}>
                        <TouchableOpacity
                          onPress={() => void handlePickScanner(item.slot)}
                          style={styles.scannerMiniBtn}
                          disabled={savingPayment}
                        >
                          <Ionicons name="image-outline" size={13} color={GREEN} />
                          <Text style={styles.scannerMiniBtnText} numberOfLines={1}>
                            {t.paymentScannerReplaceBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleRemoveScanner(item.slot)}
                          style={styles.scannerRemoveIconBtn}
                          disabled={savingPayment}
                          accessibilityLabel={t.paymentScannerRemoveBtn}
                        >
                          <Ionicons name="trash-outline" size={14} color={DANGER} />
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <TouchableOpacity
                      onPress={() => void handlePickScanner(item.slot)}
                      style={styles.scannerUploadPlaceholder}
                      disabled={savingPayment}
                    >
                      <Ionicons name="cloud-upload-outline" size={22} color={GREEN} />
                      <Text style={styles.scannerUploadText} numberOfLines={1}>
                        {t.paymentScannerUploadBtn}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>

          <View style={[styles.inputGroup, { marginTop: 12 }]}>
            <Text style={styles.inputLabel}>{t.ownerUpiIdLabel}</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="at-outline" size={17} color={MUTED} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder={t.ownerUpiIdPlaceholder}
                placeholderTextColor="#94A3B8"
                value={upiIdDraft}
                onChangeText={v => {
                  setUpiIdDraft(v);
                  if (paymentSavedMsg) setPaymentSavedMsg('');
                }}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryActionBtn, { marginTop: 6 }, savingPayment && styles.btnDisabled]}
            onPress={() => void handleSavePaymentSetup()}
            disabled={savingPayment}
          >
            {savingPayment ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="save-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryActionBtnText}>{t.savePaymentSetupBtn}</Text>
              </>
            )}
          </TouchableOpacity>

          {!!paymentSavedMsg && (
            <View style={[styles.infoBox, { marginTop: 10 }]}>
              <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} style={{ marginRight: 6 }} />
              <Text style={styles.infoBoxText}>{paymentSavedMsg}</Text>
            </View>
          )}
        </View>
      )}

      {/* Owner Security & Lock Card */}
      <View style={[styles.card, { marginTop: 14 }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerIconContainer}>
            <Ionicons name="shield-checkmark-outline" size={22} color={GREEN} />
          </View>
          <View style={styles.headerTextWrap}>
            <View style={styles.ownerLockTitleRow}>
              <Text style={styles.cardTitle}>{t.ownerLockCardTitle}</Text>
              <View
                style={[
                  styles.badgePill,
                  !ownerLockConfig.enabled && styles.ownerLockBadgeOff,
                ]}
              >
                <Text
                  style={[
                    styles.badgePillText,
                    !ownerLockConfig.enabled && styles.ownerLockBadgeOffText,
                  ]}
                >
                  {ownerLockConfig.enabled ? t.ownerLockStatusActive : t.ownerLockStatusOff}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSubtitle}>{t.ownerLockCardSubtitle}</Text>
          </View>
        </View>

        <View style={styles.reminderRow}>
          <View style={styles.reminderTextWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="lock-closed-outline" size={18} color={GREEN} />
              <Text style={styles.reminderTitle}>{t.ownerLockEnableLabel}</Text>
            </View>
            <Text style={styles.reminderSubtitle}>{t.ownerLockEnableSubtitle}</Text>
          </View>
          <Switch
            value={ownerLockConfig.enabled}
            onValueChange={val => void handleToggleOwnerLock(val)}
            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
            thumbColor={ownerLockConfig.enabled ? GREEN : '#F1F5F9'}
          />
        </View>

        {biometricAvailable && (
          <>
            <View style={styles.divider} />
            <View style={styles.reminderRow}>
              <View style={styles.reminderTextWrap}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="finger-print-outline" size={18} color={GREEN} />
                  <Text style={styles.reminderTitle}>{t.ownerLockBiometricLabel}</Text>
                </View>
                <Text style={styles.reminderSubtitle}>{t.ownerLockBiometricSubtitle}</Text>
              </View>
              <Switch
                value={ownerLockConfig.biometricEnabled}
                onValueChange={val => void handleToggleOwnerBiometric(val)}
                disabled={!ownerLockConfig.enabled}
                trackColor={{ false: '#CBD5E1', true: '#81C784' }}
                thumbColor={
                  ownerLockConfig.enabled && ownerLockConfig.biometricEnabled ? GREEN : '#F1F5F9'
                }
              />
            </View>
          </>
        )}

        {(ownerLockConfig.hasPin || ownerLockConfig.enabled) && (
          <View style={styles.ownerLockBtnRow}>
            <TouchableOpacity
              onPress={handleRequestChangePin}
              style={styles.previewToneBtn}
              activeOpacity={0.85}
            >
              <Ionicons name="keypad-outline" size={15} color={GREEN} />
              <Text style={styles.previewToneBtnText}>{t.ownerLockChangePinBtn}</Text>
            </TouchableOpacity>
            {ownerLockConfig.enabled && (
              <TouchableOpacity
                onPress={handleLockSessionNow}
                style={styles.chooseToneBtn}
                activeOpacity={0.85}
              >
                <Ionicons name="lock-closed-outline" size={15} color="#FFFFFF" />
                <Text style={styles.chooseToneBtnText}>{t.ownerLockLockNowBtn}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={[styles.reassuranceCard, { marginTop: 12 }]}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={GREEN}
            style={styles.reassuranceIcon}
          />
          <Text style={styles.reassuranceText}>{t.ownerLockProtectedHint}</Text>
        </View>

        {!!ownerLockStatusMsg && (
          <View style={[styles.infoBox, { marginTop: 10 }]}>
            <Ionicons
              name="checkmark-circle-outline"
              size={15}
              color={GREEN}
              style={{ marginRight: 6 }}
            />
            <Text style={styles.infoBoxText}>{ownerLockStatusMsg}</Text>
          </View>
        )}
      </View>

      <OwnerLockModal
        visible={ownerLockModal !== null}
        mode={ownerLockModal?.mode ?? 'unlock'}
        isChangingPin={ownerLockModal?.isChangingPin ?? false}
        subtitle={ownerLockModal?.subtitle}
        skipSessionMark={ownerLockModal?.purpose === 'disable_verify'}
        t={t}
        onSuccess={() => void handleOwnerLockModalSuccess()}
        onCancel={() => setOwnerLockModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: INK,
  },
  cardSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
    lineHeight: 16,
    flexWrap: 'wrap',
  },
  loadingContainer: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Signed In
  signedInContent: {
    width: '100%',
  },
  farmerProfileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LIGHT_GREEN,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  farmerAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    flexShrink: 0,
  },
  farmerDetails: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  farmerNameText: {
    fontSize: 16,
    fontWeight: '700',
    color: INK,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  farmerEmailText: {
    fontSize: 13,
    color: MUTED,
    flexShrink: 1,
  },
  verificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  verificationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  verificationBadgeOk: {
    backgroundColor: '#DCFCE7',
  },
  verificationBadgePending: {
    backgroundColor: '#FEF3C7',
  },
  verificationBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  verificationBadgeTextOk: {
    color: '#15803D',
  },
  verificationBadgeTextPending: {
    color: '#B45309',
  },
  refreshStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  refreshStatusPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  resendLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
    textDecorationLine: 'underline',
  },
  resendLinkTextDisabled: {
    color: MUTED,
    textDecorationLine: 'none',
  },
  syncStatusBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  syncStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  syncStatusTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: INK,
    flexShrink: 1,
  },
  badgePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    flexShrink: 0,
  },
  badgePillError: {
    backgroundColor: '#FEE2E2',
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  badgePillTextError: {
    color: '#B91C1C',
  },
  syncTimestampText: {
    fontSize: 12,
    color: MUTED,
    marginTop: 6,
  },
  syncErrorMessage: {
    fontSize: 12,
    color: DANGER,
    marginTop: 4,
    fontWeight: '500',
  },
  buttonActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  primaryActionBtn: {
    flex: 1,
    minWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREEN,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryActionBtn: {
    flex: 1,
    minWidth: 110,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  secondaryActionBtnText: {
    color: INK,
    fontWeight: '600',
    fontSize: 14,
  },
  deleteAccountLink: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 4,
  },
  deleteAccountText: {
    fontSize: 13,
    color: '#94A3B8',
    textDecorationLine: 'underline',
  },
  // Signed Out
  signedOutContent: {
    width: '100%',
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
  },
  modeTabTextActive: {
    color: GREEN,
    fontWeight: '700',
  },
  inputGroup: {
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: INK,
    marginBottom: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    height: 42,
    fontSize: 14,
    color: INK,
  },
  passwordEyeBtn: {
    padding: 6,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  errorBoxText: {
    color: DANGER,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    flexWrap: 'wrap',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  infoBoxText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    flexWrap: 'wrap',
  },
  forgotPasswordBtn: {
    alignItems: 'center',
    marginTop: 10,
    paddingVertical: 4,
  },
  forgotPasswordText: {
    fontSize: 12,
    color: GREEN,
    fontWeight: '600',
  },
  reassuranceCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: LIGHT_GREEN,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  reassuranceIcon: {
    marginRight: 8,
    marginTop: 2,
    flexShrink: 0,
  },
  reassuranceText: {
    fontSize: 12,
    color: '#2E7D32',
    lineHeight: 17,
    flex: 1,
    flexWrap: 'wrap',
  },
  // Notifications
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  reminderTextWrap: {
    flex: 1,
    marginRight: 12,
  },
  reminderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: INK,
  },
  reminderSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 3,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  milestoneNoticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  milestoneNoticeText: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
    flex: 1,
    flexWrap: 'wrap',
  },
  alarmToneBanner: {
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  alarmToneHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  alarmToneTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1B5E20',
  },
  alarmToneSubtitle: {
    fontSize: 12,
    color: '#2E7D32',
    marginTop: 2,
    lineHeight: 16,
  },
  alarmToneBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  chooseToneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  chooseToneBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  previewToneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  previewToneBtnText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '700',
  },
  alarmTroubleshootText: {
    fontSize: 11,
    color: '#3B5C45',
    marginTop: 8,
    lineHeight: 16,
  },
  notifStatusWrap: {
    marginTop: 10,
  },
  notifStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: GREEN,
    flexWrap: 'wrap',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  mandiAlarmBox: {
    backgroundColor: '#F8FAF8',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 10,
    marginTop: 8,
    gap: 8,
  },
  mandiAlarmTimeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  mandiPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  mandiPresetChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  mandiPresetChipActive: {
    borderColor: GREEN,
    backgroundColor: LIGHT_GREEN,
  },
  mandiPresetText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  mandiPresetTextActive: {
    color: GREEN,
  },
  mandiCustomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mandiCustomInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '600',
    color: INK,
  },
  mandiSetBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  mandiSetBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scannerGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  scannerSlotCard: {
    flex: 1,
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
  },
  scannerSlotTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
    marginBottom: 6,
  },
  scannerThumbWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  scannerThumb: {
    width: '100%',
    height: '100%',
  },
  scannerSlotActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 6,
    gap: 4,
  },
  scannerMiniBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: LIGHT_GREEN,
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  scannerMiniBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: GREEN,
  },
  scannerRemoveIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerUploadPlaceholder: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#A5D6A7',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 6,
  },
  scannerUploadText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  ownerLockTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  ownerLockBadgeOff: {
    backgroundColor: '#F1F5F9',
  },
  ownerLockBadgeOffText: {
    color: MUTED,
  },
  ownerLockBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
});
