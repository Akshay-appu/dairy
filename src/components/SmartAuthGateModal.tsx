import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authErrorKey, type useAuth } from '../hooks/useAuth';
import type { Copy } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { notifyBhoomiEmailService } from '../services/notifications';
import { DANGER, GREEN, INK, MUTED } from '../theme';
import type { VaaniLang } from '../vaani/types';
import { stopAllVoiceActivity } from '../vaani/voiceService';
import { BrandLogo } from './BrandLogo';

export type SmartAuthGateReason = 'new_user_5s' | 'post_logout' | 'manual';
export type SmartAuthMode = 'signUp' | 'signIn';

interface SmartAuthStrings {
  titleRegister: string;
  titleSignIn: string;
  subtitleNewUser: string;
  subtitlePostLogout: string;
  signedOutBanner: string;
  tabRegister: string;
  tabSignIn: string;
  privacyBadge: string;
  nameLabel: string;
  namePlaceholder: string;
  emailLabel: string;
  passwordLabel: string;
  registerBtn: string;
  signInBtn: string;
  googleBtn: string;
  forgotPasswordBtn: string;
  switchToSignIn: string;
  switchToRegister: string;
  exploreFirstBtn: string;
  orText: string;
  roles: [string, string, string, string, string];
}

const SMART_AUTH_STRINGS: Record<VaaniLang, SmartAuthStrings> = {
  'en-IN': {
    titleRegister: 'Create Your Free BS Diary Account',
    titleSignIn: 'Welcome Back to BS Diary',
    subtitleNewUser: 'Voice-first diary, live mandi rates, billing & Google Drive backup in 7 languages.',
    subtitlePostLogout: 'Sign back in or create a new account to sync your personal records.',
    signedOutBanner: 'You have been signed out safely — Sign in or create a new account.',
    tabRegister: 'Register',
    tabSignIn: 'Sign In',
    privacyBadge: 'Private SQLite + Google Drive Backup',
    nameLabel: 'Your Name / Farm or Shop Name (Optional)',
    namePlaceholder: 'e.g. Ramesh Farm / Sri Lakshmi Traders',
    emailLabel: 'Email Address',
    passwordLabel: 'Password (min 6 characters)',
    registerBtn: 'Create Free Account',
    signInBtn: 'Sign In',
    googleBtn: 'Continue with Google',
    forgotPasswordBtn: 'Forgot password?',
    switchToSignIn: 'Already registered? Sign In',
    switchToRegister: 'New here? Create Free Account',
    exploreFirstBtn: 'Explore First',
    orText: 'OR',
    roles: ['Farmer', 'Dairy', 'Wholesaler', 'Retailer', 'Customer'],
  },
  'kn-IN': {
    titleRegister: 'ನಿಮ್ಮ ಉಚಿತ BS ಡೈರಿ ಖಾತೆ ತೆರೆಯಿರಿ',
    titleSignIn: 'BS ಡೈರಿಗೆ ಮತ್ತೆ ಸ್ವಾಗತ',
    subtitleNewUser: '7 ಭಾಷೆಗಳಲ್ಲಿ ಧ್ವನಿ ಡೈರಿ, ಮಂಡಿ ದರ, ಬಿಲ್ಲಿಂಗ್ ಮತ್ತು Google Drive ಬ್ಯಾಕಪ್.',
    subtitlePostLogout: 'ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ಮುಂದುವರಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ ಅಥವಾ ಹೊಸ ಖಾತೆ ತೆರೆಯಿರಿ.',
    signedOutBanner: 'ನೀವು ಸುರಕ್ಷಿತವಾಗಿ ಸೈನ್ ಔಟ್ ಆಗಿದ್ದೀರಿ — ಸೈನ್ ಇನ್ ಮಾಡಿ ಅಥವಾ ಹೊಸ ಖಾತೆ ತೆರೆಯಿರಿ.',
    tabRegister: 'ನೋಂದಣಿ',
    tabSignIn: 'ಸೈನ್ ಇನ್',
    privacyBadge: 'ಖಾಸಗಿ SQLite + Google Drive ಬ್ಯಾಕಪ್',
    nameLabel: 'ನಿಮ್ಮ ಹೆಸರು / ಫಾರ್ಮ್ ಅಥವಾ ಅಂಗಡಿ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    namePlaceholder: 'ಉದಾ: ರಮೇಶ್ ಫಾರ್ಮ್ / ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಟ್ರೇಡರ್ಸ್',
    emailLabel: 'ಇಮೇಲ್ ವಿಳಾಸ',
    passwordLabel: 'ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರ)',
    registerBtn: 'ಉಚಿತ ಖಾತೆ ರಚಿಸಿ',
    signInBtn: 'ಸೈನ್ ಇನ್ ಮಾಡಿ',
    googleBtn: 'Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ',
    forgotPasswordBtn: 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿದ್ದೀರಾ?',
    switchToSignIn: 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ? ಸೈನ್ ಇನ್',
    switchToRegister: 'ಹೊಸ ಬಳಕೆದಾರರೇ? ಉಚಿತ ಖಾತೆ ತೆರೆಯಿರಿ',
    exploreFirstBtn: 'ಮೊದಲು ನೋಡಿ',
    orText: 'ಅಥವಾ',
    roles: ['ರೈತರು', 'ಡೈರಿ', 'ಹೋಲ್‌ಸೇಲ್', 'ರಿಟೇಲ್', 'ಗ್ರಾಹಕರು'],
  },
  'kn-en': {
    titleRegister: 'Free BS Diary Account Create Maadi',
    titleSignIn: 'BS Diary ge Matte Swagata',
    subtitleNewUser: '7 bhashegalalli voice diary, mandi rate, billing & Google Drive backup.',
    subtitlePostLogout: 'Nimma records sync maadakke Sign In aagi athava hosa account open maadi.',
    signedOutBanner: 'Neevu safe aagi sign out aagiddira — Sign in maadi athava hosa account open maadi.',
    tabRegister: 'Register',
    tabSignIn: 'Sign In',
    privacyBadge: 'Private SQLite + Google Drive Backup',
    nameLabel: 'Nimma Hesaru / Farm athava Shop Name (Optional)',
    namePlaceholder: 'e.g. Ramesh Farm / Sri Lakshmi Traders',
    emailLabel: 'Email Address',
    passwordLabel: 'Password (min 6 characters)',
    registerBtn: 'Free Account Create Maadi',
    signInBtn: 'Sign In Maadi',
    googleBtn: 'Google jothe Continue Maadi',
    forgotPasswordBtn: 'Password marethiddira?',
    switchToSignIn: 'Already account ideya? Sign In',
    switchToRegister: 'Hosa user aa? Free Account Create Maadi',
    exploreFirstBtn: 'Modalu Nodi (Explore)',
    orText: 'ATHAVA',
    roles: ['Farmer', 'Dairy', 'Wholesaler', 'Retailer', 'Customer'],
  },
  'te-IN': {
    titleRegister: 'మీ ఉచిత BS డైరీ ఖాతా తెరవండి',
    titleSignIn: 'BS డైరీకి తిరిగి స్వాగతం',
    subtitleNewUser: '7 భాషల్లో వాయిస్ డైరీ, మండీ ధరలు, బిల్లింగ్ & Google Drive బ్యాకప్.',
    subtitlePostLogout: 'మీ రికార్డులను సింక్ చేయడానికి సైన్ ఇన్ చేయండి లేదా కొత్త ఖాతా తెరవండి.',
    signedOutBanner: 'మీరు సురక్షితంగా సైన్ అవుట్ అయ్యారు — సైన్ ఇన్ చేయండి లేదా కొత్త ఖాతా తెరవండి.',
    tabRegister: 'రిజిస్టర్',
    tabSignIn: 'సైన్ ఇన్',
    privacyBadge: 'ప్రైవేట్ SQLite + Google Drive బ్యాకప్',
    nameLabel: 'మీ పేరు / ఫామ్ లేదా షాప్ పేరు (ఐచ్ఛికం)',
    namePlaceholder: 'ఉదా: రమేష్ ఫామ్ / శ్రీ లక్ష్మి ట్రేడర్స్',
    emailLabel: 'ఇమెయిల్ చిరునామా',
    passwordLabel: 'పాస్‌వర్డ్ (కనీసం 6 అక్షరాలు)',
    registerBtn: 'ఉచిత ఖాతా సృష్టించండి',
    signInBtn: 'సైన్ ఇన్',
    googleBtn: 'Google తో కొనసాగండి',
    forgotPasswordBtn: 'పాస్‌వర్డ్ మర్చిపోయారా?',
    switchToSignIn: 'ఇప్పటికే ఖాతా ఉందా? సైన్ ఇన్',
    switchToRegister: 'కొత్త వినియోగదారు? ఉచిత ఖాతా తెరవండి',
    exploreFirstBtn: 'ముందుగా చూడండి',
    orText: 'లేదా',
    roles: ['రైతు', 'డైరీ', 'హోల్‌సేల్', 'రిటైల్', 'కస్టమర్'],
  },
  'ta-IN': {
    titleRegister: 'இலவச BS டைரி கணக்கைத் தொடங்குங்கள்',
    titleSignIn: 'BS டைரிக்கு மீண்டும் வரவேற்கிறோம்',
    subtitleNewUser: '7 மொழிகளில் குரல் டைரி, மண்டி விலை, பில்லிங் மற்றும் Google Drive காப்பு.',
    subtitlePostLogout: 'உங்கள் பதிவுகளைத் தொடர உள்நுழையவும் அல்லது புதிய கணக்கை உருவாக்கவும்.',
    signedOutBanner: 'நீங்கள் பாதுகாப்பாக வெளியேறிவிட்டீர்கள் — உள்நுழையவும் அல்லது புதிய கணக்கு உருவாக்கவும்.',
    tabRegister: 'பதிவு செய்',
    tabSignIn: 'உள்நுழை',
    privacyBadge: 'தனிப்பட்ட SQLite + Google Drive காப்பு',
    nameLabel: 'உங்கள் பெயர் / பண்ணை அல்லது கடை பெயர் (விருப்பம்)',
    namePlaceholder: 'எ.கா: ரமேஷ் பண்ணை / ஸ்ரீ லட்சுமி டிரேடர்ஸ்',
    emailLabel: 'மின்னஞ்சல் முகவரி',
    passwordLabel: 'கடவுச்சொல் (குறைந்தது 6 எழுத்துகள்)',
    registerBtn: 'இலவச கணக்கு உருவாக்கு',
    signInBtn: 'உள்நுழைக',
    googleBtn: 'Google மூலம் தொடரவும்',
    forgotPasswordBtn: 'கடவுச்சொல் மறந்துவிட்டதா?',
    switchToSignIn: 'ஏற்கனவே கணக்கு உள்ளதா? உள்நுழை',
    switchToRegister: 'புதிய பயனரா? இலவச கணக்கு உருவாக்கு',
    exploreFirstBtn: 'முதலில் பார்வையிடு',
    orText: 'அல்லது',
    roles: ['விவசாயி', 'பால் பண்ணை', 'மொத்த வியாபாரி', 'சில்லறை', 'வாடிக்கையாளர்'],
  },
  'ml-IN': {
    titleRegister: 'സൗജന്യ BS ഡയറി അക്കൗണ്ട് തുടങ്ങൂ',
    titleSignIn: 'BS ഡയറിയിലേക്ക് വീണ്ടും സ്വാഗതം',
    subtitleNewUser: '7 ഭാഷകളിൽ വോയ്‌സ് ഡയറി, മണ്ടി വില, ബില്ലിംഗ്, Google Drive ബാക്കപ്പ്.',
    subtitlePostLogout: 'നിങ്ങളുടെ രേഖകൾക്കായി സൈൻ ഇൻ ചെയ്യുകയോ പുതിയ അക്കൗണ്ട് തുറക്കുകയോ ചെയ്യുക.',
    signedOutBanner: 'നിങ്ങൾ സുരക്ഷിതമായി സൈൻ ഔട്ട് ചെയ്തു — സൈൻ ഇൻ ചെയ്യുക അല്ലെങ്കിൽ പുതിയ അക്കൗണ്ട് തുടങ്ങുക.',
    tabRegister: 'രജിസ്റ്റർ',
    tabSignIn: 'സൈൻ ഇൻ',
    privacyBadge: 'സ്വകാര്യ SQLite + Google Drive ബാക്കപ്പ്',
    nameLabel: 'നിങ്ങളുടെ പേര് / ഫാം അല്ലെങ്കിൽ കടയുടെ പേര് (ഓപ്ഷണൽ)',
    namePlaceholder: 'ഉദാ: രമേശ് ഫാം / ശ്രീ ലക്ഷ്മി ട്രേഡേഴ്‌സ്',
    emailLabel: 'ഇമെയിൽ വിലാസം',
    passwordLabel: 'പാസ്‌വേഡ് (കുറഞ്ഞത് 6 അക്ഷരം)',
    registerBtn: 'സൗജന്യ അക്കൗണ്ട് സൃഷ്ടിക്കുക',
    signInBtn: 'സൈൻ ഇൻ',
    googleBtn: 'Google വഴി തുടരുക',
    forgotPasswordBtn: 'പാസ്‌വേഡ് മറന്നോ?',
    switchToSignIn: 'അക്കൗണ്ട് ഉണ്ടോ? സൈൻ ഇൻ',
    switchToRegister: 'പുതിയ ഉപയോക്താവാണോ? സൗജന്യ അക്കൗണ്ട് തുടങ്ങൂ',
    exploreFirstBtn: 'ആദ്യം കാണുക',
    orText: 'അല്ലെങ്കിൽ',
    roles: ['കർഷകൻ', 'ഡെയറി', 'മൊത്തവ്യാപാരി', 'റീട്ടെയിൽ', 'ഉപഭോക്താവ്'],
  },
  'hi-IN': {
    titleRegister: 'अपना मुफ़्त BS डायरी खाता बनाएँ',
    titleSignIn: 'BS डायरी में फिर से स्वागत है',
    subtitleNewUser: '7 भाषाओं में वॉइस डायरी, मंडी भाव, बिलिंग और Google Drive बैकअप।',
    subtitlePostLogout: 'अपने रिकॉर्ड सिंक करने के लिए साइन इन करें या नया खाता बनाएँ।',
    signedOutBanner: 'आप सुरक्षित रूप से साइन आउट हो गए हैं — साइन इन करें या नया खाता बनाएँ।',
    tabRegister: 'रजिस्टर करें',
    tabSignIn: 'साइन इन',
    privacyBadge: 'निजी SQLite + Google Drive बैकअप',
    nameLabel: 'आपका नाम / फ़ार्म या दुकान का नाम (वैकल्पिक)',
    namePlaceholder: 'उदा: रमेश फ़ार्म / श्री लक्ष्मी ट्रेडर्स',
    emailLabel: 'ईमेल पता',
    passwordLabel: 'पासवर्ड (कम से कम 6 अक्षर)',
    registerBtn: 'मुफ़्त खाता बनाएँ',
    signInBtn: 'साइन इन करें',
    googleBtn: 'Google के साथ जारी रखें',
    forgotPasswordBtn: 'पासवर्ड भूल गए?',
    switchToSignIn: 'पहले से खाता है? साइन इन करें',
    switchToRegister: 'नए उपयोगकर्ता हैं? मुफ़्त खाता बनाएँ',
    exploreFirstBtn: 'पहले देखें',
    orText: 'या',
    roles: ['किसान', 'डेयरी', 'थोक व्यापारी', 'रिटेलर', 'ग्राहक'],
  },
};

const ROLE_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  'leaf-outline',
  'water-outline',
  'business-outline',
  'storefront-outline',
  'basket-outline',
];

export interface SmartAuthGateModalProps {
  visible: boolean;
  reason: SmartAuthGateReason;
  initialMode?: SmartAuthMode;
  t: Copy;
  auth: ReturnType<typeof useAuth>;
  onDismiss: () => void;
  onSuccess: () => void;
}

export function SmartAuthGateModal({
  visible,
  reason,
  initialMode,
  t,
  auth,
  onDismiss,
  onSuccess,
}: SmartAuthGateModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { vaaniLang } = useActiveLanguage();
  const ui = SMART_AUTH_STRINGS[vaaniLang] || SMART_AUTH_STRINGS['en-IN'];
  const isCompact = width < 420;

  const defaultMode: SmartAuthMode =
    initialMode ?? (reason === 'post_logout' ? 'signIn' : 'signUp');

  const [mode, setMode] = useState<SmartAuthMode>(defaultMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    stopAllVoiceActivity();
    const timer = setTimeout(() => {
      setMode(initialMode ?? (reason === 'post_logout' ? 'signIn' : 'signUp'));
      setError('');
      setInfo('');
    }, 0);
    return () => clearTimeout(timer);
  }, [initialMode, reason, visible]);

  const resetAndClose = (wasSuccess: boolean) => {
    setDisplayName('');
    setEmail('');
    setPassword('');
    setError('');
    setInfo('');
    setBusy(false);
    if (wasSuccess) {
      onSuccess();
    } else {
      onDismiss();
    }
  };

  const handleSubmit = async () => {
    setError('');
    setInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError(t.authErrorInvalidEmail);
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signUp') {
        const cleanName = displayName.trim() || undefined;
        await auth.signUp(cleanEmail, password, cleanName);
        void notifyBhoomiEmailService({
          event: 'account_created',
          email: cleanEmail,
          farmerName: cleanName,
        });
      } else {
        await auth.signIn(cleanEmail, password);
      }
      resetAndClose(true);
    } catch (err) {
      setError(t[authErrorKey(err)]);
    } finally {
      setBusy(false);
    }
  };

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

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    if (Platform.OS !== 'web') {
      setError(t.authErrorGoogleNeedsDevBuild);
      return;
    }
    setBusy(true);
    try {
      await auth.signInWithGoogleWeb();
      resetAndClose(true);
    } catch (err) {
      setError(t[authErrorKey(err)]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => resetAndClose(false)}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.card,
            isCompact && styles.cardCompact,
            {
              marginTop: Math.max(16, insets.top + 8),
              marginBottom: Math.max(16, insets.bottom + 8),
            },
          ]}
        >
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => resetAndClose(false)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={ui.exploreFirstBtn}
          >
            <Ionicons name="close" size={20} color={MUTED} />
          </TouchableOpacity>

          <ScrollView
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Emblem + Headline */}
            <View style={styles.heroHeader}>
              <BrandLogo size="lg" variant="badge" accessibilityLabel="BS Diary Logo" />
              <Text style={styles.title}>
                {mode === 'signUp' ? ui.titleRegister : ui.titleSignIn}
              </Text>
              <Text style={styles.subtitle}>
                {reason === 'post_logout' ? ui.subtitlePostLogout : ui.subtitleNewUser}
              </Text>
            </View>

            {/* Post-Logout Safe Confirmation Banner */}
            {reason === 'post_logout' && (
              <View style={styles.signedOutBanner}>
                <Ionicons name="shield-checkmark" size={16} color="#14532D" />
                <Text style={styles.signedOutBannerText}>{ui.signedOutBanner}</Text>
              </View>
            )}

            {/* 5-Role Preview Strip + Privacy Trust Badge */}
            <View style={styles.rolesStrip}>
              {ui.roles.map((roleLabel, idx) => (
                <View key={idx} style={styles.roleChip}>
                  <Ionicons name={ROLE_ICONS[idx]} size={13} color="#14532D" />
                  <Text style={styles.roleChipText}>{roleLabel}</Text>
                </View>
              ))}
            </View>

            <View style={styles.privacyPill}>
              <Ionicons name="lock-closed-outline" size={13} color="#14532D" />
              <Text style={styles.privacyPillText}>{ui.privacyBadge}</Text>
            </View>

            {/* Segmented Mode Tabs (Register / Sign In) */}
            <View style={styles.segmentedRow}>
              <TouchableOpacity
                style={[styles.segmentBtn, mode === 'signUp' && styles.segmentBtnActive]}
                onPress={() => {
                  setMode('signUp');
                  setError('');
                  setInfo('');
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'signUp' }}
              >
                <Ionicons
                  name="person-add-outline"
                  size={14}
                  color={mode === 'signUp' ? '#FFFFFF' : '#14532D'}
                />
                <Text
                  style={[
                    styles.segmentBtnText,
                    mode === 'signUp' && styles.segmentBtnTextActive,
                  ]}
                >
                  {ui.tabRegister}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, mode === 'signIn' && styles.segmentBtnActive]}
                onPress={() => {
                  setMode('signIn');
                  setError('');
                  setInfo('');
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'signIn' }}
              >
                <Ionicons
                  name="log-in-outline"
                  size={14}
                  color={mode === 'signIn' ? '#FFFFFF' : '#14532D'}
                />
                <Text
                  style={[
                    styles.segmentBtnText,
                    mode === 'signIn' && styles.segmentBtnTextActive,
                  ]}
                >
                  {ui.tabSignIn}
                </Text>
              </TouchableOpacity>
            </View>

            {/* 1-Tap Google Continue Button */}
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={() => void handleGoogleSignIn()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={ui.googleBtn}
            >
              <Ionicons name="logo-google" size={17} color="#14532D" />
              <Text style={styles.googleBtnText}>{ui.googleBtn}</Text>
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{ui.orText}</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Email & Password Form */}
            {mode === 'signUp' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{ui.nameLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder={ui.namePlaceholder}
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="words"
                  editable={!busy}
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{ui.emailLabel}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={t.emailPlaceholder}
                placeholderTextColor="#94A3B8"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{ui.passwordLabel}</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder={t.passwordPlaceholder}
                placeholderTextColor="#94A3B8"
                secureTextEntry
                autoCapitalize="none"
                editable={!busy}
                onSubmitEditing={() => void handleSubmit()}
              />
            </View>

            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={15} color={DANGER} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {!!info && (
              <View style={styles.infoBox}>
                <Ionicons name="checkmark-circle" size={15} color={GREEN} />
                <Text style={styles.infoText}>{info}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, busy && { opacity: 0.7 }]}
              onPress={() => void handleSubmit()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={mode === 'signUp' ? ui.registerBtn : ui.signInBtn}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name={mode === 'signUp' ? 'checkmark-circle' : 'log-in'}
                    size={17}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryBtnText}>
                    {mode === 'signUp' ? ui.registerBtn : ui.signInBtn}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {mode === 'signIn' && (
              <TouchableOpacity
                onPress={() => void handleForgotPassword()}
                disabled={busy}
                style={styles.inlineLinkBtn}
              >
                <Text style={styles.inlineLinkText}>{ui.forgotPasswordBtn}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => {
                setMode((prev) => (prev === 'signUp' ? 'signIn' : 'signUp'));
                setError('');
                setInfo('');
              }}
              style={styles.inlineLinkBtn}
            >
              <Text style={styles.inlineLinkText}>
                {mode === 'signUp' ? ui.switchToSignIn : ui.switchToRegister}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.exploreBtn}
              onPress={() => resetAndClose(false)}
              accessibilityRole="button"
              accessibilityLabel={ui.exploreFirstBtn}
            >
              <Text style={styles.exploreBtnText}>{ui.exploreFirstBtn}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 46, 26, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D6E7D9',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0B2E1A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 22,
    elevation: 8,
  },
  cardCompact: {
    borderRadius: 16,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F4F7F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    gap: 11,
  },
  heroHeader: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0B2E1A',
    textAlign: 'center',
    marginTop: 4,
  },
  subtitle: {
    fontSize: 12.5,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 18,
  },
  signedOutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  signedOutBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#14532D',
    lineHeight: 17,
  },
  rolesStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  roleChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#14532D',
  },
  privacyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    alignSelf: 'center',
    backgroundColor: '#FEFCE8',
    borderWidth: 1,
    borderColor: '#FDE047',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  privacyPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#14532D',
  },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F2',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentBtnActive: {
    backgroundColor: '#14532D',
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#14532D',
  },
  segmentBtnTextActive: {
    color: '#FFFFFF',
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8FAF8',
    borderWidth: 1.5,
    borderColor: '#C5DBC9',
    borderRadius: 12,
    paddingVertical: 11,
  },
  googleBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#14532D',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2EBE4',
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '800',
    color: MUTED,
  },
  fieldGroup: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  input: {
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#D1E2D5',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: INK,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: DANGER,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#14532D',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 2,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  inlineLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  inlineLinkText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
  },
  exploreBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F4F7F5',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  exploreBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: MUTED,
  },
});
