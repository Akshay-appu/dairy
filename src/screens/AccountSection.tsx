import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  StyleSheet,
  Switch,
  Text,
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
import { FormField, VoiceTextInput } from '../components/FormField';
import { OwnerLockModal, type OwnerLockModalMode } from '../components/OwnerLockModal';
import { ShopUpiSetupCard } from '../components/ShopUpiSetupCard';
import { Copy, Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  getUpiUiStrings,
  saveUpiSettings,
  validateUpiId,
} from '../services/upiService';
import {
  getBiometricAvailabilityStatus,
  getOwnerLockConfig,
  isOwnerSessionUnlocked,
  lockOwnerSessionNow,
  setBiometricEnabled,
  setOwnerLockEnabled,
  type BiometricAvailabilityStatus,
  type OwnerLockConfig,
} from '../services/ownerLock';
import { GREEN, LIGHT_GREEN, DANGER, INK, MUTED } from '../theme';
import { notifyBhoomiEmailService } from '../services/notifications';

type AuthMode = 'signUp' | 'signIn';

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
  sync: _sync,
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

  // Email verification states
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
  const [paymentErrorMsg, setPaymentErrorMsg] = useState('');
  const { vaaniLang } = useActiveLanguage();
  const upiUi = getUpiUiStrings(vaaniLang);
  const [syncedPaymentProfile, setSyncedPaymentProfile] = useState<typeof profile extends undefined ? null : (NonNullable<typeof profile>['profile'] | undefined)>(undefined);

  // Owner Security & Lock state
  const [ownerLockConfig, setOwnerLockConfig] = useState<OwnerLockConfig>({
    enabled: false,
    biometricEnabled: true,
    hasPin: false,
  });
  const [biometricStatus, setBiometricStatus] = useState<BiometricAvailabilityStatus>({
    available: false,
    hasHardware: false,
    isEnrolled: false,
    isWeb: Platform.OS === 'web',
  });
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
    setPaymentErrorMsg('');
    const cleanUpi = upiIdDraft.trim();
    if (cleanUpi && !validateUpiId(cleanUpi)) {
      setPaymentErrorMsg(upiUi.invalidUpiError);
      return;
    }
    await saveUpiSettings({
      upiId: cleanUpi,
      payeeName: shopNameDraft.trim() || ownerNameDraft.trim() || loadedProfile?.farmName || '',
    });
    await commitPaymentSettings({
      upiId: cleanUpi || null,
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
      const [lockCfg, bioStatus] = await Promise.all([
        getOwnerLockConfig(),
        getBiometricAvailabilityStatus(),
      ]);
      if (alive) {
        setOwnerLockConfig(lockCfg);
        setBiometricStatus(bioStatus);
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

            {/* Private Local + Google Drive Storage Status Banner */}
            <View style={styles.syncStatusBox}>
              <View style={styles.syncStatusHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, flexShrink: 1 }}>
                  <Ionicons name="shield-checkmark" size={18} color={GREEN} />
                  <Text style={styles.syncStatusTitle} numberOfLines={1}>
                    Google Drive Only Storage
                  </Text>
                </View>
                <View style={styles.badgePill}>
                  <Text style={styles.badgePillText}>Private</Text>
                </View>
              </View>

              <Text style={styles.syncTimestampText}>
                All farm, diary, khata, billing, finance, and BS Vaani records stay locally on this device and back up strictly to your own Google Drive below.
              </Text>
            </View>

            {/* Sign Out Button */}
            <View style={styles.buttonActionRow}>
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
                  <VoiceTextInput
                    placeholder={t.farmerNamePlaceholderInput}
                    placeholderTextColor="#94A3B8"
                    value={name}
                    onChangeText={setName}
                    language={language}
                    leftAdornment={
                      <Ionicons name="person-outline" size={17} color={MUTED} style={styles.inputIcon} />
                    }
                    containerStyle={styles.inputWrapper}
                    inputStyle={styles.textInput}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t.villageOrFarm}</Text>
                  <VoiceTextInput
                    placeholder={t.villageOrFarmPlaceholder}
                    placeholderTextColor="#94A3B8"
                    value={village}
                    onChangeText={setVillage}
                    language={language}
                    leftAdornment={
                      <Ionicons name="home-outline" size={17} color={MUTED} style={styles.inputIcon} />
                    }
                    containerStyle={styles.inputWrapper}
                    inputStyle={styles.textInput}
                  />
                </View>
              </>
            )}

            {/* Email Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t.emailField}</Text>
              <VoiceTextInput
                placeholder={t.emailPlaceholder}
                placeholderTextColor="#94A3B8"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                enableVoice={false}
                leftAdornment={
                  <Ionicons name="mail-outline" size={17} color={MUTED} style={styles.inputIcon} />
                }
                containerStyle={styles.inputWrapper}
                inputStyle={styles.textInput}
              />
            </View>

            {/* Password Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t.passwordField}</Text>
              <VoiceTextInput
                placeholder={t.passwordPlaceholder}
                placeholderTextColor="#94A3B8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                enableVoice={false}
                leftAdornment={
                  <Ionicons name="lock-closed-outline" size={17} color={MUTED} style={styles.inputIcon} />
                }
                rightAdornment={
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={{ padding: 6 }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={MUTED}
                    />
                  </TouchableOpacity>
                }
                containerStyle={styles.inputWrapper}
                inputStyle={styles.textInput}
              />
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

      {/* 2. Owner Security & Lock Card */}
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

        <View style={styles.divider} />
        <View style={styles.reminderRow}>
          <View style={styles.reminderTextWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Ionicons
                name="finger-print-outline"
                size={18}
                color={biometricStatus.available ? GREEN : MUTED}
              />
              <Text style={styles.reminderTitle}>{t.ownerLockBiometricLabel}</Text>
              <View
                style={[
                  styles.badgePill,
                  !biometricStatus.available && styles.ownerLockBadgeOff,
                ]}
              >
                <Text
                  style={[
                    styles.badgePillText,
                    !biometricStatus.available && styles.ownerLockBadgeOffText,
                  ]}
                >
                  {biometricStatus.available
                    ? t.ownerLockBiometricAvailableBadge
                    : biometricStatus.isWeb
                      ? t.ownerLockBiometricWebBadge
                      : t.ownerLockBiometricNotEnrolledBadge}
                </Text>
              </View>
            </View>
            <Text style={styles.reminderSubtitle}>
              {biometricStatus.available
                ? t.ownerLockBiometricSubtitle
                : biometricStatus.isWeb
                  ? t.ownerLockBiometricWebNote
                  : t.ownerLockBiometricNotEnrolledNote}
            </Text>
          </View>
          <Switch
            value={biometricStatus.available && ownerLockConfig.biometricEnabled}
            onValueChange={val => void handleToggleOwnerBiometric(val)}
            disabled={!ownerLockConfig.enabled || !biometricStatus.available}
            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
            thumbColor={
              biometricStatus.available && ownerLockConfig.enabled && ownerLockConfig.biometricEnabled
                ? GREEN
                : '#F1F5F9'
            }
          />
        </View>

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

      {/* 2b. Shop UPI Payment Setup Card (0% Fee Direct UPI) */}
      <ShopUpiSetupCard
        variant="card"
        defaultPayeeName={shopNameDraft || loadedProfile?.shopName || loadedProfile?.farmName || ''}
        onSaved={async (saved) => {
          setUpiIdDraft(saved.upiId);
          if (saved.payeeName && !shopNameDraft.trim()) {
            setShopNameDraft(saved.payeeName);
          }
          if (profile) {
            await profile.savePaymentSettings({
              upiId: saved.upiId || null,
              paymentScanner1Uri: scanner1Uri,
              paymentScanner2Uri: scanner2Uri,
              paymentScanner3Uri: scanner3Uri,
              shopName: saved.payeeName || shopNameDraft.trim() || null,
              ownerName: ownerNameDraft.trim() || null,
              shopPhone: shopPhoneDraft.trim() || null,
            });
          }
        }}
      />

      {/* 3. Owner Payment & 3 Scanner Setup Card */}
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
            <VoiceTextInput
              placeholder={t.ownerUpiIdPlaceholder}
              placeholderTextColor="#94A3B8"
              value={upiIdDraft}
              onChangeText={v => {
                setUpiIdDraft(v);
                if (paymentSavedMsg) setPaymentSavedMsg('');
                if (paymentErrorMsg) setPaymentErrorMsg('');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              language={language}
              leftAdornment={
                <Ionicons name="at-outline" size={17} color={MUTED} style={styles.inputIcon} />
              }
              containerStyle={styles.inputWrapper}
              inputStyle={styles.textInput}
            />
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

          {!!paymentErrorMsg && (
            <View style={[styles.errorBox, { marginTop: 10 }]}>
              <Ionicons name="alert-circle" size={15} color={DANGER} style={{ marginRight: 6 }} />
              <Text style={styles.errorBoxText}>{paymentErrorMsg}</Text>
            </View>
          )}

          {!!paymentSavedMsg && (
            <View style={[styles.infoBox, { marginTop: 10 }]}>
              <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} style={{ marginRight: 6 }} />
              <Text style={styles.infoBoxText}>{paymentSavedMsg}</Text>
            </View>
          )}
        </View>
      )}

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
