import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithCredential, signInWithPopup,
  updateProfile, type User,
} from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { auth, isFirebaseConfigured } from '../firebase/config';
import {
  clearStoredDriveToken,
  GOOGLE_DRIVE_SCOPES,
  setStoredDriveToken,
} from '../services/googleDriveAuth';

// Firebase's own error messages are developer-facing ("Firebase: Error
// (auth/wrong-password).") — map the common ones to farmer-facing copy.
// Anything not listed here falls back to a generic message rather than
// leaking the raw Firebase string.
const ERROR_MESSAGE_KEYS: Record<string, keyof import('../i18n/copy').Copy> = {
  'auth/invalid-email': 'authErrorInvalidEmail',
  'auth/missing-password': 'authErrorInvalidEmail',
  'auth/email-already-in-use': 'authErrorEmailInUse',
  'auth/weak-password': 'authErrorWeakPassword',
  'auth/invalid-credential': 'authErrorWrongCredentials',
  'auth/wrong-password': 'authErrorWrongCredentials',
  'auth/user-not-found': 'authErrorWrongCredentials',
  'auth/too-many-requests': 'authErrorTooManyRequests',
  'auth/unauthorized-domain': 'authErrorUnauthorizedDomain',
  'auth/network-request-failed': 'authErrorNetwork',
  'auth/popup-closed-by-user': 'authErrorPopupClosed',
};

function getAuthErrorText(err: unknown): string {
  if (!err) return '';
  const parts: string[] = [];
  if (typeof err === 'object' && 'code' in err && (err as { code?: unknown }).code) {
    parts.push(String((err as { code: unknown }).code));
  }
  if (err instanceof Error && err.message) {
    parts.push(err.message);
  } else if (typeof err === 'object' && 'message' in err && (err as { message?: unknown }).message) {
    parts.push(String((err as { message: unknown }).message));
  } else if (typeof err === 'string') {
    parts.push(err);
  }
  return parts.join(' ');
}

export function isAuthRateLimitError(err: unknown): boolean {
  const text = getAuthErrorText(err);
  return text.includes('auth/too-many-requests') || text.includes('TOO_MANY_ATTEMPTS_TRY_LATER');
}

export function isAuthUnauthorizedDomainError(err: unknown): boolean {
  const text = getAuthErrorText(err);
  return text.includes('auth/unauthorized-domain') || text.includes('UNAUTHORIZED_DOMAIN');
}

export function authErrorKey(err: unknown): keyof import('../i18n/copy').Copy {
  if (isAuthRateLimitError(err)) return 'authErrorTooManyRequests';
  if (isAuthUnauthorizedDomainError(err)) return 'authErrorUnauthorizedDomain';
  const code = err instanceof Error && 'code' in err ? String((err as { code: unknown }).code) : '';
  return ERROR_MESSAGE_KEYS[code] ?? 'authErrorGeneric';
}

export function verificationErrorKey(err: unknown): keyof import('../i18n/copy').Copy {
  if (isAuthRateLimitError(err)) return 'verificationEmailRateLimited';
  if (isAuthUnauthorizedDomainError(err)) return 'authErrorUnauthorizedDomain';
  return authErrorKey(err);
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [loading, setLoading] = useState(isFirebaseConfigured);

  useEffect(() => {
    if (!auth) return;
    try {
      const unsubscribe = onAuthStateChanged(auth, nextUser => {
        setUser(nextUser);
        setEmailVerified(Boolean(nextUser?.emailVerified));
        setLoading(false);
      });
      return () => {
        try {
          if (typeof unsubscribe === 'function') {
            unsubscribe();
          }
        } catch (err) {
          console.warn('Auth unsubscribe failed:', err);
        }
      };
    } catch (err) {
      console.warn('onAuthStateChanged setup failed:', err);
    }
  }, []);

  const requireAuth = useCallback(() => {
    if (!auth) throw new Error('auth/not-configured');
    return auth;
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const cred = await createUserWithEmailAndPassword(requireAuth(), email, password);
    if (displayName && cred.user) {
      await updateProfile(cred.user, { displayName }).catch(() => {});
    }
    if (cred.user) {
      // Trigger Firebase verification email (configurable under bhoomishakti.in in Firebase Console);
      // fall back to default verification link if custom domain isn't yet allowlisted.
      await sendEmailVerification(cred.user, {
        url: 'https://app.bhoomishakti.in',
        handleCodeInApp: false,
      }).catch(() => sendEmailVerification(cred.user, { url: 'https://app.bhoomishakti.in', handleCodeInApp: false }).catch(() => {}));
    }
  }, [requireAuth]);

  const resendEmailVerification = useCallback(async (): Promise<boolean> => {
    const currentUser = requireAuth().currentUser;
    if (!currentUser || currentUser.emailVerified) return false;
    try {
      await sendEmailVerification(currentUser, {
        url: 'https://app.bhoomishakti.in',
        handleCodeInApp: false,
      });
      return true;
    } catch (err) {
      if (isAuthRateLimitError(err) || isAuthUnauthorizedDomainError(err)) {
        throw err;
      }
      const text = getAuthErrorText(err);
      if (
        text.includes('auth/unauthorized-continue-uri') ||
        text.includes('auth/invalid-continue-uri') ||
        text.includes('auth/missing-continue-uri')
      ) {
        await sendEmailVerification(currentUser, { url: 'https://app.bhoomishakti.in', handleCodeInApp: false });
        return true;
      }
      throw err;
    }
  }, [requireAuth]);

  const reloadUser = useCallback(async (): Promise<boolean> => {
    const currentUser = requireAuth().currentUser;
    if (!currentUser) return false;
    await currentUser.reload();
    await currentUser.getIdToken(true).catch(() => {});
    const verified = Boolean(currentUser.emailVerified);
    setEmailVerified(verified);
    setUser(currentUser);
    return verified;
  }, [requireAuth]);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(requireAuth(), email, password);
  }, [requireAuth]);

  const signOutUser = useCallback(async () => {
    clearStoredDriveToken();
    await signOut(requireAuth());
  }, [requireAuth]);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(requireAuth(), email);
  }, [requireAuth]);

  // Web only: opens a real Google OAuth popup requesting the two non-sensitive
  // Drive scopes (drive.appdata + drive.file) and captures the short-lived accessToken.
  const signInWithGoogleWeb = useCallback(async (): Promise<{ accessToken: string | null; email: string | null }> => {
    if (Platform.OS !== 'web') throw new Error('auth/wrong-platform');
    const provider = new GoogleAuthProvider();
    for (const scope of GOOGLE_DRIVE_SCOPES) {
      provider.addScope(scope);
    }
    const result = await signInWithPopup(requireAuth(), provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    const email = result.user?.email ?? null;
    if (accessToken) {
      setStoredDriveToken(accessToken, undefined, email);
    }
    return { accessToken, email };
  }, [requireAuth]);

  // Native: exchanges an ID token obtained via expo-auth-session (see
  // AuthScreen) for a Firebase credential. Requires a development build —
  // Expo Go cannot register the OAuth redirect scheme this needs.
  const signInWithGoogleIdToken = useCallback(async (idToken: string) => {
    await signInWithCredential(requireAuth(), GoogleAuthProvider.credential(idToken));
  }, [requireAuth]);

  return {
    user, emailVerified, loading, isFirebaseConfigured,
    signUp, signIn, signOutUser, resetPassword, resendEmailVerification, reloadUser,
    signInWithGoogleWeb, signInWithGoogleIdToken,
  };
}
