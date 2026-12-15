import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  Platform, ScrollView, StatusBar, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import * as SQLite from 'expo-sqlite';
import * as WebBrowser from 'expo-web-browser';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { AlertModal } from './src/components/AlertModal';
import {
  getLocalizedBrandTitle,
  getLocalizedVaaniTabLabel,
  LanguageProvider,
  languageToVaaniLang,
} from './src/i18n/LanguageContext';
import type { VaaniLang } from './src/vaani/types';
import { BrandLogo } from './src/components/BrandLogo';
import {
  SmartAuthGateModal,
  type SmartAuthGateReason,
} from './src/components/SmartAuthGateModal';
import { useCrossPlatformAlert } from './src/hooks/useCrossPlatformAlert';
import { useResponsive } from './src/hooks/useResponsive';
import { useActivities } from './src/hooks/useActivities';
import { useFarmProfile } from './src/hooks/useFarmProfile';
import { usePlots } from './src/hooks/usePlots';
import { useCrops } from './src/hooks/useCrops';
import { useFinance } from './src/hooks/useFinance';
import { useHarvests } from './src/hooks/useHarvests';
import { useMarketRecords } from './src/hooks/useMarketRecords';
import { useBackup } from './src/hooks/useBackup';
import { useAuth } from './src/hooks/useAuth';
import { useClaimLocalData } from './src/hooks/useClaimLocalData';
import { useSync } from './src/hooks/useSync';
import { useAccountDeletion } from './src/hooks/useAccountDeletion';
import { useWorkspaces } from './src/hooks/useWorkspaces';
import { AuthScreen } from './src/screens/AuthScreen';
import { AccountHubModal } from './src/screens/AccountHubModal';
import { DeleteAccountModal } from './src/screens/DeleteAccountModal';
import { ExportReportModal } from './src/components/ExportReportModal';
import { AppLanguageDropdown } from './src/components/LanguageDropdown';
import { MuddyHandsVoiceModal } from './src/components/MuddyHandsVoiceModal';
import { OwnerLockModal } from './src/components/OwnerLockModal';
import { WebBillReceiptView } from './src/components/WebBillReceiptView';
import type { QuickBillOrderPrefill } from './src/components/WholesaleProcurementModal';
import { QuickBillModal } from './src/screens/QuickBillModal';
import { openDatabase, Crop, Entry, FinanceEntry, Harvest, MarketRecord, Plot } from './src/db/schema';
import { BackupData } from './src/db/backupRepo';
import { subscribeDataChanged } from './src/db/dataChangeBus';
import { copy, Language } from './src/i18n/copy';
import { getSpeechLocale } from './src/i18n/languageUtils';
import { seasonLabel } from './src/i18n/vocab';
import { ActivityFormModal } from './src/screens/ActivityFormModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { CustomerHubScreen } from './src/screens/CustomerHubScreen';
import { DiaryScreen } from './src/screens/DiaryScreen';
import { VaaniAssistantScreen } from './src/screens/VaaniAssistantScreen';
import { VaaniHubScreen } from './src/screens/VaaniHubScreen';
import { FarmScreen } from './src/screens/FarmScreen';
import { RecordsScreen, RecordsSection } from './src/screens/RecordsScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { getCustomerTabLabel, type CustomerHubTab } from './src/vaani/customerHubI18n';
import { getVaaniHubTabLabel } from './src/vaani/vaaniHubI18n';
import { stopAllVoiceActivity } from './src/vaani/voiceService';
import { shared } from './src/styles/shared';
import { GREEN } from './src/theme';
import { useGoogleDriveAuth } from './src/services/googleDriveAuth';
import {
  getOwnerLockConfig,
  shouldPromptOwnerLock,
  subscribeOwnerLockConfig,
} from './src/services/ownerLock';
import {
  rescheduleAllActiveRemindersForLanguage,
  setupNotificationChannels,
  setupNotificationHandler,
} from './src/services/notifications';

type Tab = 'Home' | 'Customer' | 'Diary' | 'Vaani' | 'VaaniHub' | 'Farm' | 'Records' | 'More';

// Complete any pending web or native OAuth redirect popup immediately at app startup
WebBrowser.maybeCompleteAuthSession();

function resolveWebFontUri(source: unknown): string | null {
  if (typeof source === 'string' && source.trim()) {
    return source;
  }
  if (source && typeof source === 'object') {
    const obj = source as { uri?: unknown; localUri?: unknown; default?: unknown };
    if (typeof obj.uri === 'string' && obj.uri.trim()) return obj.uri;
    if (typeof obj.localUri === 'string' && obj.localUri.trim()) return obj.localUri;
    if (typeof obj.default === 'string' && obj.default.trim()) return obj.default;
  }
  return null;
}

function injectWebVectorIconFontFaces(): Promise<void> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.resolve();
  }

  const fontMap: Record<string, unknown> = {
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
    ...MaterialIcons.font,
  };

  const rules: string[] = [];
  const families: string[] = [];

  for (const [family, source] of Object.entries(fontMap)) {
    const uri = resolveWebFontUri(source);
    if (!uri) continue;
    families.push(family);
    rules.push(
      `@font-face{font-family:${JSON.stringify(family)};src:url(${JSON.stringify(uri)}) format("truetype");font-style:normal;font-weight:400;font-display:block;}`
    );
  }

  if (rules.length > 0 && document.head) {
    const styleId = 'bsdiary-vector-icon-fonts';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = rules.join('\n');
  }

  const fontSet = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fontSet && typeof fontSet.load === 'function' && families.length > 0) {
    return Promise.allSettled(
      families.map(family => fontSet.load(`16px ${JSON.stringify(family)}`))
    ).then(() => undefined);
  }

  return Promise.resolve();
}

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
  void openDatabase().catch(() => {});
}

function MainApp() {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [dbReady, setDbReady] = useState(false);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const splashHiddenRef = useRef(false);
  const [tab, setTab] = useState<Tab>('Home');
  const [customerInitialSubTab, setCustomerInitialSubTab] = useState<CustomerHubTab | undefined>(undefined);
  const [recordsSection, setRecordsSection] = useState<RecordsSection>('overview');
  const [language, setLanguage] = useState<Language>('en');
  const [vaaniLang, setVaaniLang] = useState<VaaniLang>('en-IN');
  const [showAdd, setShowAdd] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [note, setNote] = useState('');
  const [activityPlotId, setActivityPlotId] = useState<number | null>(null);
  const [activityCropId, setActivityCropId] = useState<number | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showSmartAuthGate, setShowSmartAuthGate] = useState(false);
  const [smartAuthReason, setSmartAuthReason] = useState<SmartAuthGateReason>('new_user_5s');
  const [justLoggedOut, setJustLoggedOut] = useState(false);
  const hasShownNewUserGateRef = useRef(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showQuickBill, setShowQuickBill] = useState(false);
  const [showMuddyHandsVoice, setShowMuddyHandsVoice] = useState(false);
  const [muddyHandsAutoStart, setMuddyHandsAutoStart] = useState(false);
  const [voiceLaunchTriggerId, setVoiceLaunchTriggerId] = useState(0);
  const [showAccountHub, setShowAccountHub] = useState(false);
  const [quickBillOrderPrefill, setQuickBillOrderPrefill] =
    useState<QuickBillOrderPrefill | null>(null);
  const [showAccountLockModal, setShowAccountLockModal] = useState(false);
  const [ownerLockEnabled, setOwnerLockEnabled] = useState(false);

  const { isMobile, lg, horizontalPadding, gridColumns, cardWidth, contentMaxWidth } = useResponsive();
  const { webAlert, setWebAlert, showAlert } = useCrossPlatformAlert();
  const auth = useAuth();
  const drive = useGoogleDriveAuth({
    isFirebaseConfigured: auth.isFirebaseConfigured,
    signInWithGoogleWeb: auth.signInWithGoogleWeb,
    signInWithGoogleIdToken: auth.signInWithGoogleIdToken,
  });
  // Every entity query is scoped by this value (see schema.ts's
  // SyncColumns): null while signed out (today's local-only behavior,
  // untouched), the Firebase uid once signed in.
  const ownerId: string | null = auth.user?.uid ?? null;
  const workspaces = useWorkspaces(db, dbReady, ownerId);
  const activeWsId = workspaces.activeWorkspaceId;
  const activities = useActivities(db, dbReady, ownerId, activeWsId);
  const profile = useFarmProfile(db, dbReady, ownerId, activeWsId);
  const plots = usePlots(db, dbReady, ownerId, activeWsId);
  const crops = useCrops(db, dbReady, ownerId, activeWsId);
  const finance = useFinance(db, dbReady, ownerId, activeWsId);
  const harvests = useHarvests(db, dbReady, ownerId, activeWsId);
  const marketRecords = useMarketRecords(db, dbReady, ownerId, activeWsId);
  const backup = useBackup(db, ownerId, activeWsId);

  const refreshAllEntities = useCallback(async () => {
    await Promise.all([
      activities.refresh(), profile.refresh(), plots.refresh(),
      crops.refresh(), finance.refresh(), harvests.refresh(), marketRecords.refresh(),
    ]);
  }, [activities, profile, plots, crops, finance, harvests, marketRecords]);

  // Real-Time Cross-Screen Reactivity: refresh entity lists immediately whenever
  // any SQLite repo (Vaani, Quick Bill, Khata, Diary, Muddy-Hands, Drive Restore) writes.
  useEffect(() => {
    if (!dbReady || !db) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeDataChanged(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void refreshAllEntities();
      }, 60);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [db, dbReady, refreshAllEntities]);

  // Shared lock between sync and account deletion: deletion sets this true
  // for its whole duration so neither the periodic sync interval nor a
  // manual "Sync Now" click can recreate cloud documents mid-deletion.
  const syncPausedRef = useRef(false);
  const sync = useSync(db, ownerId, refreshAllEntities, syncPausedRef);
  const claimLocalData = useClaimLocalData(db, ownerId, () => {
    void refreshAllEntities().then(() => sync.syncNow());
  });
  const accountDeletion = useAccountDeletion(db, ownerId, auth.user, sync.syncingRef, syncPausedRef);

  const t = useMemo(() => copy[language], [language]);
  const localizedBrand = useMemo(
    () => getLocalizedBrandTitle(language, vaaniLang),
    [language, vaaniLang]
  );
  const localizedVaaniTab = useMemo(
    () => getLocalizedVaaniTabLabel(language, vaaniLang),
    [language, vaaniLang]
  );
  const localizedCustomerTab = useMemo(
    () => getCustomerTabLabel(vaaniLang),
    [vaaniLang]
  );
  const localizedVaaniHubTab = useMemo(
    () => getVaaniHubTabLabel(vaaniLang),
    [vaaniLang]
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const database = await openDatabase();
        if (!alive) return;
        setDb(database);
      } catch (err) {
        console.error('[DB Init]', err);
        if (Platform.OS !== 'web') {
          showAlert('Local storage error', 'Could not initialize the diary database. Please restart the app.');
        }
      } finally {
        if (alive) setDbReady(true);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setupNotificationHandler();
    const channelTimer = setTimeout(() => {
      void setupNotificationChannels();
    }, 300);
    return () => clearTimeout(channelTimer);
  }, []);

  // Rule A & Rule B: Never interrupt signed-in users; show 5-second delayed Registration prompt once for brand-new visitors
  useEffect(() => {
    if (auth.loading || !auth.isFirebaseConfigured) return;
    if (auth.user) {
      hasShownNewUserGateRef.current = true;
      return;
    }
    if (
      justLoggedOut ||
      hasShownNewUserGateRef.current ||
      showAuth ||
      showAccountHub ||
      showSmartAuthGate
    ) {
      return;
    }
    const timer = setTimeout(() => {
      hasShownNewUserGateRef.current = true;
      setSmartAuthReason('new_user_5s');
      setShowSmartAuthGate(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, [
    auth.isFirebaseConfigured,
    auth.loading,
    auth.user,
    justLoggedOut,
    showAccountHub,
    showAuth,
    showSmartAuthGate,
  ]);

  // Rule C: Explicit logout triggers instant (0ms) Sign-In / Register Gate with safe sign-out banner
  const handleSignOutWithGate = useCallback(async () => {
    setJustLoggedOut(true);
    setShowAccountHub(false);
    try {
      await auth.signOutUser();
    } finally {
      setSmartAuthReason('post_logout');
      setShowSmartAuthGate(true);
    }
  }, [auth]);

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
  }, []);

  // Open Vaani tab + voice greeting ONLY when launched via bsdiary://vaani or bsdiary://muddy-hands
  // (from Gemini / Google Assistant or pinned Android shortcuts). Manual launcher icon opens Home normally.
  useEffect(() => {
    let initialHandled = false;
    const triggerFromDeepLink = (url: string | null | undefined, isInitial = false) => {
      if (!isVaaniSmartEarDeepLink(url) && !isMuddyHandsDeepLink(url)) return;
      if (isInitial) {
        if (initialHandled) return;
        initialHandled = true;
      }
      setTab('Vaani');
      setVoiceLaunchTriggerId(prev => prev + 1);
    };

    let alive = true;
    void Linking.getInitialURL()
      .then(initialUrl => {
        if (!alive) return;
        triggerFromDeepLink(initialUrl, true);
      })
      .catch(() => {});

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      triggerFromDeepLink(window.location.href, true);
    }

    const sub = Linking.addEventListener('url', event => {
      triggerFromDeepLink(event.url, false);
    });

    const handleWebHashChange = () => {
      if (typeof window !== 'undefined') {
        triggerFromDeepLink(window.location.href, false);
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('hashchange', handleWebHashChange);
    }

    return () => {
      alive = false;
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('hashchange', handleWebHashChange);
      }
    };
  }, []);

  const openMuddyHandsManual = useCallback(() => {
    setMuddyHandsAutoStart(false);
    setShowMuddyHandsVoice(true);
  }, []);

  const handleOpenAccountHub = useCallback(async () => {
    const needsUnlock = await shouldPromptOwnerLock();
    if (needsUnlock) {
      setShowAccountLockModal(true);
      return;
    }
    setShowAccountHub(true);
  }, []);

  useEffect(() => {
    if (!dbReady || !db) return;
    void rescheduleAllActiveRemindersForLanguage(db, activeWsId, language, copy[language]);
  }, [db, dbReady, activeWsId, language]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const timer = setTimeout(() => setBootTimedOut(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  // Dismiss splash as soon as core SQLite schema is ready; entity lists, auth,
  // and cloud sync populate asynchronously after HomeScreen renders.
  const isBootReady = bootTimedOut || dbReady;

  const hideSplashIfReady = useCallback(() => {
    if (!isBootReady || splashHiddenRef.current || Platform.OS === 'web') return;
    splashHiddenRef.current = true;
    void SplashScreen.hideAsync().catch(() => {});
  }, [isBootReady]);

  useEffect(() => {
    hideSplashIfReady();
  }, [hideSplashIfReady]);

  useEffect(() => {
    if (!claimLocalData.pendingClaim) return;
    showAlert(t.claimLocalDataTitle, t.claimLocalDataMessage, [
      { text: t.claimLocalDataSkip, style: 'cancel', onPress: () => claimLocalData.skip() },
      { text: t.claimLocalDataConfirm, onPress: () => claimLocalData.claim() },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claimLocalData.pendingClaim]);

  const openAddActivity = useCallback(() => {
    setEditingEntryId(null);
    setTitle('');
    setCategory('General');
    setNote('');
    setActivityPlotId(null);
    setActivityCropId(null);
    setShowAdd(true);
  }, []);

  const openEditActivity = useCallback((entry: Entry) => {
    setEditingEntryId(entry.id);
    setTitle(entry.title);
    setCategory(entry.category);
    setNote(entry.note);
    setActivityPlotId(entry.plotId);
    setActivityCropId(entry.cropId);
    setShowAdd(true);
  }, []);

  const saveActivity = useCallback(async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showAlert(t.requiredTitle, t.enterActivity);
      return;
    }
    if (!db) {
      showAlert('Please wait', 'Local storage is still initializing.');
      return;
    }
    const input = { title: cleanTitle, category, note: note.trim(), plotId: activityPlotId, cropId: activityCropId };
    try {
      if (editingEntryId === null) {
        await activities.add(input);
        setTab('Diary');
      } else {
        await activities.update(editingEntryId, input);
      }
      setShowAdd(false);
    } catch {
      showAlert('Save failed', 'Your activity was not saved. Please try again.');
    }
  }, [activities, activityCropId, activityPlotId, category, db, editingEntryId, note, showAlert, t.enterActivity, t.requiredTitle, title]);

  const deleteActivity = useCallback((id: number) => {
    showAlert(t.deleteEntry, t.deleteConfirm, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => activities.remove(id) },
    ]);
  }, [activities, showAlert, t.cancel, t.delete, t.deleteConfirm, t.deleteEntry]);

  const deletePlotConfirm = useCallback((plot: Plot) => {
    showAlert(t.deletePlot, t.deleteConfirmGeneric, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => plots.remove(plot.id) },
    ]);
  }, [plots, showAlert, t.cancel, t.delete, t.deleteConfirmGeneric, t.deletePlot]);

  const deleteCropConfirm = useCallback((crop: Crop) => {
    showAlert(t.deleteCrop, t.deleteConfirmGeneric, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => crops.remove(crop.id) },
    ]);
  }, [crops, showAlert, t.cancel, t.delete, t.deleteConfirmGeneric, t.deleteCrop]);

  const deleteFinanceConfirm = useCallback((entry: FinanceEntry) => {
    const title = entry.type === 'expense' ? t.deleteExpense : t.deleteIncome;
    showAlert(title, t.deleteConfirmGeneric, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => finance.remove(entry.id) },
    ]);
  }, [finance, showAlert, t.cancel, t.delete, t.deleteConfirmGeneric, t.deleteExpense, t.deleteIncome]);

  const deleteHarvestConfirm = useCallback((harvest: Harvest) => {
    showAlert(t.deleteHarvest, t.deleteConfirmGeneric, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => harvests.remove(harvest.id) },
    ]);
  }, [harvests, showAlert, t.cancel, t.delete, t.deleteConfirmGeneric, t.deleteHarvest]);

  const deleteMarketRecordConfirm = useCallback((record: MarketRecord) => {
    showAlert(t.deleteMarketRecord, t.deleteConfirmGeneric, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: () => marketRecords.remove(record.id) },
    ]);
  }, [marketRecords, showAlert, t.cancel, t.delete, t.deleteConfirmGeneric, t.deleteMarketRecord]);

  const openMarketLedger = useCallback(() => {
    setRecordsSection('market');
    setTab('Records');
  }, []);

  const confirmRestore = useCallback((data: BackupData) => {
    showAlert(t.restoreWarningTitle, t.replaceDataWarning, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.confirmRestore,
        style: 'destructive',
        onPress: async () => {
          try {
            await backup.restore(data);
            await refreshAllEntities();
            showAlert(t.restoreSuccess, '');
          } catch (err) {
            showAlert('Save failed', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  }, [backup, refreshAllEntities, showAlert, t.cancel, t.confirmRestore, t.replaceDataWarning, t.restoreSuccess, t.restoreWarningTitle]);

  const activeWorkspace = workspaces.workspaces.find(w => (w.uuid ?? w.id) === activeWsId);
  const workspaceName = activeWorkspace?.name ?? 'Default Workspace';

  const dateLabel = new Date().toLocaleDateString(
    getSpeechLocale(language),
    { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
  );

  const totalIncome = finance.items.filter(i => i.type === 'income').reduce((sum, i) => sum + i.amount, 0);
  const totalExpenses = finance.items.filter(i => i.type === 'expense').reduce((sum, i) => sum + i.amount, 0);
  const netBalance = totalIncome - totalExpenses;

  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0);

  if (Platform.OS !== 'web' && !isBootReady) {
    return null;
  }

  return (
    <LanguageProvider
      language={language}
      setLanguage={setLanguage}
      vaaniLang={vaaniLang}
      setVaaniLang={setVaaniLang}
      farmProfileState={profile.profile?.state}
    >
      <SafeAreaView edges={['left', 'right']} style={shared.safe} onLayout={hideSplashIfReady}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={[
          shared.header,
          {
            paddingTop: topInset,
            minHeight: 62 + topInset,
          }
        ]}>
          <View style={[shared.headerInner, { maxWidth: contentMaxWidth, paddingHorizontal: horizontalPadding }]}>
            <BrandLogo
              size={42}
              accessibilityLabel={`${localizedBrand} — BhoomiShakti`}
            />
            <View style={{ flex: 1, minWidth: 0, flexShrink: 1, marginRight: 8 }}>
              <Text style={[shared.brand, lg && shared.brandLg]} numberOfLines={1}>{localizedBrand}</Text>
              <Text style={[shared.brandSub, lg && shared.brandSubLg]} numberOfLines={1} ellipsizeMode="tail">BhoomiShakti · {t.tagline}</Text>
            </View>
            <AppLanguageDropdown
              language={language}
              variant="header"
            />
            <TouchableOpacity
              style={shared.accountButton}
              onPress={() => void handleOpenAccountHub()}
              accessibilityRole="button"
              accessibilityLabel={t.accountHeaderBtnLabel}
            >
              <Ionicons
                name={ownerLockEnabled ? 'shield-checkmark-outline' : 'person-circle-outline'}
                size={21}
                color={GREEN}
              />
              {ownerLockEnabled && (
                <View style={shared.accountLockDot}>
                  <Ionicons name="lock-closed" size={8} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {tab === 'Vaani' ? (
          <VaaniAssistantScreen
            appLanguage={language}
            db={db}
            ownerId={ownerId}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            crops={crops.items}
            isMobile={isMobile}
            lg={lg}
            horizontalPadding={horizontalPadding}
            contentMaxWidth={contentMaxWidth}
            voiceLaunchTriggerId={voiceLaunchTriggerId}
            onFinanceSaved={() => void refreshAllEntities()}
            onOpenCustomerHub={(subTab) => {
              setCustomerInitialSubTab(subTab);
              setTab('Customer');
            }}
            onOpenQuickBillWithPrefill={(prefill) => {
              setQuickBillOrderPrefill(prefill);
              setShowQuickBill(true);
            }}
            onShowAlert={(alertTitle, alertMsg) => showAlert(alertTitle, alertMsg)}
          />
        ) : tab === 'VaaniHub' ? (
          <VaaniHubScreen
            db={db}
            ownerId={ownerId}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            isMobile={isMobile}
            horizontalPadding={horizontalPadding}
            contentMaxWidth={contentMaxWidth}
            onOpenQuickBillWithPrefill={(prefill) => {
              setQuickBillOrderPrefill(prefill);
              setShowQuickBill(true);
            }}
            onDataSaved={() => void refreshAllEntities()}
            onShowAlert={(alertTitle, alertMsg) => showAlert(alertTitle, alertMsg)}
          />
        ) : tab === 'Customer' ? (
          <CustomerHubScreen
            db={db}
            ownerId={ownerId}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            initialSubTab={customerInitialSubTab}
          />
        ) : (
        <ScrollView
        contentContainerStyle={[
          shared.content,
          { paddingHorizontal: horizontalPadding, paddingTop: isMobile ? 18 : 28, maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {tab === 'Home' && (
          <HomeScreen
            t={t}
            language={language}
            lg={lg}
            gridColumns={gridColumns}
            cardWidth={cardWidth}
            dateLabel={dateLabel}
            entries={activities.entries}
            plotsCount={plots.items.length}
            cropsCount={crops.items.length}
            workspaceName={workspaceName}
            workspaceId={activeWsId}
            db={db}
            ownerId={ownerId}
            farmProfile={profile.profile}
            financeTotals={{ totalIncome, totalExpenses, netBalance }}
            currentSeasonLabel={crops.items.length ? seasonLabel(language, crops.items[0].season) : ''}
            onAddPress={openAddActivity}
            onDeleteEntry={id => deleteActivity(id)}
            onViewAll={() => setTab('Diary')}
            onOpenExport={() => setShowExportModal(true)}
            onOpenMarket={openMarketLedger}
            onOpenQuickBill={() => setShowQuickBill(true)}
            onOpenVoiceLog={openMuddyHandsManual}
            onOpenVaani={() => setTab('Vaani')}
            onDataSaved={() => void refreshAllEntities()}
          />
        )}
        {tab === 'Diary' && (
          <DiaryScreen
            t={t}
            language={language}
            lg={lg}
            isMobile={isMobile}
            gridColumns={gridColumns}
            cardWidth={cardWidth}
            db={db}
            ownerId={ownerId}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            crops={crops.items}
            plots={plots.items}
            entries={activities.entries}
            onAddPress={openAddActivity}
            onOpenVoiceLog={openMuddyHandsManual}
            onEditEntry={openEditActivity}
            onDeleteEntry={id => deleteActivity(id)}
            onError={message => showAlert('Save failed', message)}
          />
        )}
        {tab === 'Farm' && (
          <FarmScreen
            t={t}
            language={language}
            lg={lg}
            isMobile={isMobile}
            gridColumns={gridColumns}
            cardWidth={cardWidth}
            db={db}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            drive={drive}
            profile={profile}
            plots={plots}
            crops={crops}
            onDeletePlotConfirm={deletePlotConfirm}
            onDeleteCropConfirm={deleteCropConfirm}
            onOpenVoiceLog={openMuddyHandsManual}
            onError={message => showAlert('Save failed', message)}
          />
        )}
        {tab === 'Records' && (
          <RecordsScreen
            t={t}
            language={language}
            lg={lg}
            isMobile={isMobile}
            gridColumns={gridColumns}
            cardWidth={cardWidth}
            section={recordsSection}
            onSectionChange={setRecordsSection}
            db={db}
            workspaceId={activeWsId}
            workspaceName={workspaceName}
            farmProfile={profile.profile}
            activitiesCount={activities.entries.length}
            marketRecords={marketRecords}
            finance={finance}
            harvests={harvests}
            crops={crops.items}
            plots={plots.items}
            drive={drive}
            onDeleteMarketConfirm={deleteMarketRecordConfirm}
            onDeleteFinanceConfirm={deleteFinanceConfirm}
            onDeleteHarvestConfirm={deleteHarvestConfirm}
            onError={message => showAlert('Save failed', message)}
            onOpenExport={() => setShowExportModal(true)}
            onOpenQuickBill={() => setShowQuickBill(true)}
          />
        )}
        {tab === 'More' && (
          <MoreScreen
            t={t}
            lg={lg}
            language={language}
            onLanguageChange={next => {
              setLanguage(next);
              setVaaniLang(languageToVaaniLang(next));
            }}
            backup={backup}
            workspaces={workspaces.workspaces}
            activeWorkspaceId={workspaces.activeWorkspaceId}
            onSwitchWorkspace={workspaces.switchWorkspace}
            onCreateWorkspace={workspaces.createWorkspace}
            onUpdateWorkspace={workspaces.updateWorkspace}
            onDeleteWorkspace={workspaces.deleteWorkspace}
            onError={message => showAlert('Save failed', message)}
            onConfirmRestore={confirmRestore}
            onOpenExport={() => setShowExportModal(true)}
          />
        )}
      </ScrollView>
        )}

      <View style={[shared.bottomNav, { paddingBottom: Math.max(8, insets.bottom) }]}>
        <View style={[shared.bottomNavInner, { maxWidth: isMobile ? '100%' : contentMaxWidth, paddingHorizontal: isMobile ? 2 : horizontalPadding }]}>
          {([
            ['Home', tab === 'Home' ? 'home' : 'home-outline', t.home, 'ionic'],
            ['Customer', tab === 'Customer' ? 'basket' : 'basket-outline', localizedCustomerTab, 'ionic'],
            ['Diary', tab === 'Diary' ? 'book' : 'book-outline', t.diary, 'ionic'],
            ['Vaani', tab === 'Vaani' ? 'mic' : 'mic-outline', localizedVaaniTab, 'ionic'],
            ['VaaniHub', 'hub', localizedVaaniHubTab, 'mi'],
            ['Farm', tab === 'Farm' ? 'sprout' : 'sprout-outline', t.farm, 'mci'],
            ['Records', tab === 'Records' ? 'bar-chart' : 'bar-chart-outline', t.records, 'ionic'],
            ['More', tab === 'More' ? 'ellipsis-horizontal' : 'ellipsis-horizontal-outline', t.more, 'ionic'],
          ] as [Tab, string, string, 'ionic' | 'mci' | 'mi'][]).map(([key, iconName, label, family]) => {
            const isActive = tab === key;
            const iconColor = isActive ? GREEN : '#87948A';
            return (
              <TouchableOpacity
                key={key}
                style={[
                  shared.navItem,
                  { minWidth: 0, paddingHorizontal: isMobile ? 1 : 6 },
                  lg && shared.navItemLg,
                  isActive && lg && shared.navItemLgActive,
                ]}
                onPress={() => {
                  if (key !== tab) {
                    stopAllVoiceActivity();
                  }
                  setTab(key);
                }}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                {family === 'mci' ? (
                  <MaterialCommunityIcons name={iconName as any} size={isMobile ? 18 : 22} color={iconColor} style={{ height: isMobile ? 21 : 24 }} />
                ) : family === 'mi' ? (
                  <MaterialIcons name={iconName as any} size={isMobile ? 18 : 22} color={iconColor} style={{ height: isMobile ? 21 : 24 }} />
                ) : (
                  <Ionicons name={iconName as any} size={isMobile ? 18 : 22} color={iconColor} style={{ height: isMobile ? 21 : 24 }} />
                )}
                <Text
                  style={[
                    shared.navLabel,
                    isMobile && { fontSize: 9 },
                    lg && shared.navLabelLg,
                    isActive && shared.navActive,
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ActivityFormModal
        visible={showAdd}
        isMobile={isMobile}
        isEdit={editingEntryId !== null}
        t={t}
        language={language}
        title={title}
        category={category}
        note={note}
        plotId={activityPlotId}
        cropId={activityCropId}
        plots={plots.items}
        crops={crops.items}
        onTitleChange={setTitle}
        onCategoryChange={setCategory}
        onNoteChange={setNote}
        onPlotChange={setActivityPlotId}
        onCropChange={setActivityCropId}
        onSave={saveActivity}
        onClose={() => setShowAdd(false)}
      />

      <AuthScreen visible={showAuth} isMobile={isMobile} t={t} auth={auth} onClose={() => setShowAuth(false)} />

      <SmartAuthGateModal
        visible={showSmartAuthGate && !auth.user}
        reason={smartAuthReason}
        initialMode={smartAuthReason === 'post_logout' ? 'signIn' : 'signUp'}
        t={t}
        auth={auth}
        onDismiss={() => {
          setShowSmartAuthGate(false);
        }}
        onSuccess={() => {
          setJustLoggedOut(false);
          setShowSmartAuthGate(false);
        }}
      />

      <DeleteAccountModal
        visible={showDeleteAccount}
        isMobile={isMobile}
        t={t}
        isPasswordAccount={auth.user?.providerData.some(p => p.providerId === 'password') ?? false}
        deletion={accountDeletion}
        backup={backup}
        onClose={() => setShowDeleteAccount(false)}
      />

      <ExportReportModal
        visible={showExportModal}
        isMobile={isMobile}
        t={t}
        language={language}
        db={db}
        ownerId={ownerId}
        workspaceId={activeWsId}
        workspaceName={workspaceName}
        userEmail={auth.user?.email ?? null}
        counts={{
          activities: activities.entries.length,
          finance: finance.items.length,
          harvests: harvests.items.length,
        }}
        drive={drive}
        onClose={() => setShowExportModal(false)}
      />

      <QuickBillModal
        visible={showQuickBill}
        isMobile={isMobile}
        db={db}
        ownerId={ownerId}
        workspaceId={activeWsId}
        workspaceName={workspaceName}
        farmProfile={profile.profile}
        initialOrderPrefill={quickBillOrderPrefill}
        onRefreshProfile={profile.refresh}
        t={t}
        language={language}
        onClose={() => {
          setShowQuickBill(false);
          setQuickBillOrderPrefill(null);
        }}
        onError={message => showAlert('Save failed', message)}
      />

      <AccountHubModal
        visible={showAccountHub}
        isMobile={isMobile}
        t={t}
        language={language}
        auth={auth}
        sync={sync}
        db={db}
        ownerId={ownerId}
        activeWorkspaceId={activeWsId}
        profile={profile}
        drive={drive}
        onSignIn={() => {
          setShowAccountHub(false);
          setSmartAuthReason('manual');
          setShowSmartAuthGate(true);
        }}
        onSignOutConfirm={() => void handleSignOutWithGate()}
        onDeleteAccount={() => {
          setShowAccountHub(false);
          setShowDeleteAccount(true);
        }}
        onConfirmRestore={confirmRestore}
        onClose={() => setShowAccountHub(false)}
      />

      <OwnerLockModal
        visible={showAccountLockModal}
        mode="unlock"
        subtitle={t.ownerLockUnlockAccountSubtitle}
        t={t}
        onSuccess={() => {
          setShowAccountLockModal(false);
          setShowAccountHub(true);
        }}
        onCancel={() => setShowAccountLockModal(false)}
      />

      <MuddyHandsVoiceModal
        visible={showMuddyHandsVoice}
        isMobile={isMobile}
        db={db}
        ownerId={ownerId}
        workspaceId={activeWsId}
        crops={crops.items}
        autoStartListening={muddyHandsAutoStart}
        t={t}
        language={language}
        onSaved={refreshAllEntities}
        onClose={() => {
          setShowMuddyHandsVoice(false);
          setMuddyHandsAutoStart(false);
        }}
        onError={message => showAlert('Save failed', message)}
      />

      <AlertModal alert={webAlert} onClose={() => setWebAlert(null)} />
    </SafeAreaView>
  </LanguageProvider>
  );
}

function isVaaniSmartEarDeepLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  if (!lower) return false;
  if (/^bsdiary:\/\/\/?vaani(?:[/?#]|$)/.test(lower)) return true;
  if (/#\/?vaani(?:[/?]|$)/.test(lower)) return true;
  try {
    const parsed = Linking.parse(url.trim());
    const host = (parsed.hostname || '').toLowerCase();
    const pathPart = (parsed.path || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    if (host === 'vaani' || pathPart === 'vaani') return true;
    const actionParam = parsed.queryParams?.action;
    if (
      (typeof actionParam === 'string' && actionParam.toLowerCase() === 'vaani') ||
      (Array.isArray(actionParam) &&
        actionParam.some(v => typeof v === 'string' && v.toLowerCase() === 'vaani'))
    ) {
      return true;
    }
  } catch {
    if (/[?&]action=vaani(?:&|#|$)/.test(lower)) return true;
  }
  return false;
}

function isMuddyHandsDeepLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  // Direct scheme match: bsdiary://muddy-hands (with optional trailing path/query/hash)
  if (/^bsdiary:\/\/\/?muddy-hands(?:[/?#]|$)/.test(lower)) {
    return true;
  }

  // Hash fragment match: #muddy-hands
  if (/#\/?muddy-hands(?:[/?]|$)/.test(lower)) {
    return true;
  }

  // Query param match: ?action=muddy-hands
  try {
    const parsed = Linking.parse(trimmed);
    const parsedHost = (parsed.hostname || '').toLowerCase();
    const parsedPath = (parsed.path || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    if (parsedHost === 'muddy-hands' || parsedPath === 'muddy-hands') {
      return true;
    }
    const actionParam = parsed.queryParams?.action;
    if (
      (typeof actionParam === 'string' && actionParam.toLowerCase() === 'muddy-hands') ||
      (Array.isArray(actionParam) &&
        actionParam.some(v => typeof v === 'string' && v.toLowerCase() === 'muddy-hands'))
    ) {
      return true;
    }
  } catch {
    if (/[?&]action=muddy-hands(?:&|#|$)/.test(lower)) {
      return true;
    }
  }

  return false;
}

function readInitialWebBillParam(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('bill');
    return val && val.trim().length > 0 ? val : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [webBillParam, setWebBillParam] = useState<string | null>(() => readInitialWebBillParam());
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
    ...MaterialIcons.font,
  });
  const [webFontsReady, setWebFontsReady] = useState(Platform.OS !== 'web');
  const [fontTimedOut, setFontTimedOut] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let alive = true;
    void injectWebVectorIconFontFaces()
      .catch(() => {})
      .finally(() => {
        if (alive) setWebFontsReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError || (Platform.OS === 'web' && webFontsReady)) return;
    const timer = setTimeout(() => setFontTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError, webFontsReady]);

  const iconsReady =
    Platform.OS === 'web'
      ? webFontsReady || fontsLoaded || Boolean(fontError) || fontTimedOut
      : fontsLoaded || Boolean(fontError) || fontTimedOut;

  const handleOpenAppFromReceipt = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('bill');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch {
        // Ignore history API errors
      }
    }
    setWebBillParam(null);
  }, []);

  if (!iconsReady) {
    return Platform.OS === 'web' ? <View style={{ flex: 1, backgroundColor: '#F5F9F5' }} /> : null;
  }

  if (Platform.OS === 'web' && webBillParam) {
    return (
      <SafeAreaProvider>
        <ErrorBoundary>
          <WebBillReceiptView
            encodedBill={webBillParam}
            onOpenApp={handleOpenAppFromReceipt}
          />
        </ErrorBoundary>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <MainApp />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
