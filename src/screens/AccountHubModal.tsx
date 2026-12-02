import React, { useEffect, useState } from 'react';
import {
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
import type { BackupData } from '../db/backupRepo';
import type { useAuth } from '../hooks/useAuth';
import type { useFarmProfile } from '../hooks/useFarmProfile';
import type { useSync } from '../hooks/useSync';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import type { GoogleDriveController } from '../services/googleDriveAuth';
import {
  getOwnerLockConfig,
  lockOwnerSessionNow,
  subscribeOwnerLockConfig,
} from '../services/ownerLock';
import { GREEN, INK, MUTED } from '../theme';
import { AppLanguageDropdown } from '../components/LanguageDropdown';
import { AccountSection } from './AccountSection';
import { GoogleDriveBackupCard } from './BackupSection';

export function AccountHubModal({
  visible,
  isMobile,
  t,
  language,
  auth,
  sync,
  db,
  ownerId,
  activeWorkspaceId,
  profile,
  drive,
  onSignIn,
  onSignOutConfirm,
  onDeleteAccount,
  onConfirmRestore,
  onClose,
}: {
  visible: boolean;
  isMobile: boolean;
  t: Copy;
  language: Language;
  auth: ReturnType<typeof useAuth>;
  sync: ReturnType<typeof useSync>;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  activeWorkspaceId: string;
  profile?: ReturnType<typeof useFarmProfile>;
  drive?: GoogleDriveController;
  onSignIn: () => void;
  onSignOutConfirm: () => void;
  onDeleteAccount: () => void;
  onConfirmRestore: (data: BackupData) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  useStopVoiceOnHide(visible);
  const [ownerLockEnabled, setOwnerLockEnabled] = useState(false);

  useEffect(() => {
    let alive = true;
    void getOwnerLockConfig().then(cfg => {
      if (alive) setOwnerLockEnabled(cfg.enabled);
    });
    const unsubscribe = subscribeOwnerLockConfig(cfg => {
      if (alive) setOwnerLockEnabled(cfg.enabled);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [visible]);

  const handleQuickLockNow = () => {
    lockOwnerSessionNow();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent={!isMobile}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, !isMobile && styles.backdropDesktop]}>
        <View
          style={[
            styles.sheet,
            isMobile
              ? { flex: 1, width: '100%' }
              : styles.sheetDesktop,
          ]}
        >
          {/* Header Bar */}
          <View
            style={[
              styles.header,
              isMobile && { paddingTop: Math.max(topInset, 12) },
            ]}
          >
            <TouchableOpacity
              onPress={onClose}
              style={styles.backBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t.cancel}
            >
              <Ionicons
                name={isMobile ? 'arrow-back' : 'close'}
                size={20}
                color={INK}
              />
            </TouchableOpacity>

            <View style={styles.headerTextWrap}>
              <View style={styles.headerTitleRow}>
                <Ionicons
                  name={ownerLockEnabled ? 'shield-checkmark' : 'person-circle-outline'}
                  size={19}
                  color={GREEN}
                />
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.accountHubTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t.accountHubSubtitle}
              </Text>
            </View>

            {ownerLockEnabled && (
              <TouchableOpacity
                onPress={handleQuickLockNow}
                style={styles.quickLockBtn}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={t.ownerLockLockNowBtn}
              >
                <Ionicons name="lock-closed-outline" size={14} color="#FFFFFF" />
                <Text style={styles.quickLockBtnText}>{t.ownerLockLockNowBtn}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Body: 1) Account & Sync, 2) Owner Lock, 3) Payment/Shop Setup, 4) Google Drive Backup */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(28, insets.bottom + 18) },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            <AppLanguageDropdown variant="field" label={t.language} />

            <AccountSection
              t={t}
              language={language}
              auth={auth}
              sync={sync}
              onSignIn={onSignIn}
              onSignOutConfirm={onSignOutConfirm}
              onDeleteAccount={onDeleteAccount}
              db={db}
              profile={profile}
            />

            <GoogleDriveBackupCard
              t={t}
              language={language}
              db={db}
              ownerId={ownerId}
              activeWorkspaceId={activeWorkspaceId}
              drive={drive}
              onConfirmRestore={onConfirmRestore}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#F5F9F5',
  },
  backdropDesktop: {
    backgroundColor: 'rgba(13, 32, 20, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#F5F9F5',
    overflow: 'hidden',
  },
  sheetDesktop: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '92%',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 22,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5EDE6',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  headerSubtitle: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
  },
  quickLockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    flexShrink: 0,
  },
  quickLockBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
  },
});
