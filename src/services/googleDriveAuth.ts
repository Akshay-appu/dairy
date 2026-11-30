import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';

// Complete any pending web or native browser OAuth redirect cleanly
WebBrowser.maybeCompleteAuthSession();

// Strictly request ONLY the two non-sensitive Google Drive scopes:
//  - drive.appdata: hidden app-specific backup JSON files
//  - drive.file:    only files & folders explicitly created by BS Diary ("BS Diary" folder)
export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.file',
] as const;

const GOOGLE_DRIVE_SCOPES_LIST: string[] = [...GOOGLE_DRIVE_SCOPES];
const NATIVE_REDIRECT_URI_OPTIONS = { scheme: 'bsdiary' };

const DRIVE_LAST_BACKUP_KEY = '@bhoomi_drive_last_backup_at';
const TOKEN_SAFETY_BUFFER_MS = 60 * 1000;
const DEFAULT_TOKEN_TTL_SEC = 55 * 60;

export type DriveTokenInfo = {
  accessToken: string;
  expiresAtMs: number;
  email?: string | null;
};

export type DriveAuthError = Error & {
  code: string;
  detail?: string;
};

function createDriveAuthError(code: string, message: string, detail?: string): DriveAuthError {
  const err = new Error(message) as DriveAuthError;
  err.code = code;
  if (detail) {
    err.detail = detail;
  }
  return err;
}

// Short-lived OAuth access token kept strictly in memory (never written to disk)
let currentDriveToken: DriveTokenInfo | null = null;
const tokenListeners = new Set<() => void>();

function notifyTokenListeners() {
  for (const listener of tokenListeners) {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  }
}

export function getStoredDriveToken(): DriveTokenInfo | null {
  if (!currentDriveToken) return null;
  if (Date.now() >= currentDriveToken.expiresAtMs - TOKEN_SAFETY_BUFFER_MS) {
    currentDriveToken = null;
    notifyTokenListeners();
    return null;
  }
  return currentDriveToken;
}

export function setStoredDriveToken(
  accessToken: string,
  expiresInSeconds: number = DEFAULT_TOKEN_TTL_SEC,
  email?: string | null
): void {
  const clean = accessToken.trim();
  if (!clean) return;
  const ttlSec = Number.isFinite(expiresInSeconds) && expiresInSeconds > 120
    ? expiresInSeconds
    : DEFAULT_TOKEN_TTL_SEC;
  currentDriveToken = {
    accessToken: clean,
    expiresAtMs: Date.now() + ttlSec * 1000,
    email: email ?? currentDriveToken?.email ?? null,
  };
  notifyTokenListeners();
}

export function clearStoredDriveToken(): void {
  if (!currentDriveToken) return;
  currentDriveToken = null;
  notifyTokenListeners();
}

export function subscribeDriveToken(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export function getGoogleDriveClientIds() {
  return {
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || '',
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
  };
}

export function getWebOAuthRedirectUri(): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return undefined;
  }
  const origin = window.location?.origin?.trim();
  if (!origin || origin === 'null') {
    return undefined;
  }
  return origin.replace(/\/+$/, '');
}

export function isNativeGoogleDriveConfigured(): boolean {
  const ids = getGoogleDriveClientIds();
  if (Platform.OS === 'android') {
    return Boolean(ids.androidClientId);
  }
  if (Platform.OS === 'ios') {
    return Boolean(ids.iosClientId || ids.webClientId);
  }
  return Boolean(ids.webClientId);
}

export async function getLastDriveBackupAt(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DRIVE_LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export async function setLastDriveBackupAt(isoTimestamp: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DRIVE_LAST_BACKUP_KEY, isoTimestamp);
  } catch {
    // Non-fatal metadata write
  }
}

async function fetchGoogleAccountEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { email?: string };
    return typeof json.email === 'string' && json.email.trim() ? json.email.trim() : null;
  } catch {
    return null;
  }
}

function classifyOAuthError(
  rawCode: string,
  rawDescription: string,
  redirectUri?: string
): DriveAuthError {
  const codeTrimmed = rawCode.trim();
  const descTrimmed = rawDescription.trim();
  const combined = [codeTrimmed, descTrimmed].filter(Boolean).join(': ');
  const lower = combined.toLowerCase();

  if (lower.includes('redirect_uri_mismatch')) {
    return createDriveAuthError(
      'drive/redirect-uri-mismatch',
      combined || 'redirect_uri_mismatch',
      redirectUri || combined
    );
  }
  if (lower.includes('access_denied')) {
    return createDriveAuthError(
      'drive/access-denied',
      combined || 'access_denied',
      descTrimmed || undefined
    );
  }
  if (
    lower.includes('err_web_browser_blocked') ||
    lower.includes('popup_blocked') ||
    lower.includes('popup-blocked') ||
    lower.includes('blocked')
  ) {
    return createDriveAuthError(
      'drive/popup-blocked',
      combined || 'Popup blocked by browser',
      descTrimmed || codeTrimmed || undefined
    );
  }
  if (
    lower.includes('invalid_client') ||
    lower.includes('unauthorized_client') ||
    lower.includes('deleted_client')
  ) {
    return createDriveAuthError(
      'drive/not-configured',
      combined || 'Invalid Google OAuth Client ID',
      combined || undefined
    );
  }
  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('offline')
  ) {
    return createDriveAuthError('drive/network', combined || 'Network error');
  }
  if (
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled') ||
    lower.includes('canceled')
  ) {
    return createDriveAuthError('drive/cancelled', combined || 'Sign-in cancelled');
  }

  return createDriveAuthError(
    'drive/unknown',
    combined || 'Google OAuth failed',
    combined || undefined
  );
}

export type GoogleDriveController = {
  isConnected: boolean;
  connectedEmail: string | null;
  connecting: boolean;
  lastBackupAt: string | null;
  getValidAccessToken: () => string | null;
  connect: () => Promise<string>;
  disconnect: () => void;
  recordBackupTimestamp: (isoTimestamp: string) => Promise<void>;
};

export function useGoogleDriveAuth(options: {
  isFirebaseConfigured: boolean;
  signInWithGoogleWeb?: () => Promise<{ accessToken: string | null; email: string | null }>;
  signInWithGoogleIdToken: (idToken: string) => Promise<void>;
}): GoogleDriveController {
  const { isFirebaseConfigured, signInWithGoogleIdToken } = options;
  const [tokenSnapshot, setTokenSnapshot] = useState<DriveTokenInfo | null>(() => getStoredDriveToken());
  const [connecting, setConnecting] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  const clientIds = getGoogleDriveClientIds();
  const webRedirectUri = getWebOAuthRedirectUri();

  // Google.useAuthRequest asserts a non-empty platform clientId on render; pass a safe
  // placeholder when unconfigured and guard connect() with explicit platform checks.
  // On web, pass explicit redirectUri = window.location.origin so there are no fragile
  // path/hash/trailing-slash mismatches. On native, disable auto-exchange so connect()
  // exchanges the authorization code cleanly and surfaces exact OAuth errors.
  const [request, , promptAsync] = Google.useAuthRequest(
    {
      webClientId: clientIds.webClientId || 'unconfigured-web-client-id',
      androidClientId: clientIds.androidClientId || 'unconfigured-android-client-id',
      iosClientId: clientIds.iosClientId || clientIds.webClientId || 'unconfigured-ios-client-id',
      scopes: GOOGLE_DRIVE_SCOPES_LIST,
      selectAccount: true,
      shouldAutoExchangeCode: false,
      ...(Platform.OS === 'web' && webRedirectUri ? { redirectUri: webRedirectUri } : {}),
    },
    NATIVE_REDIRECT_URI_OPTIONS
  );

  useEffect(() => {
    const unsubscribe = subscribeDriveToken(() => {
      setTokenSnapshot(getStoredDriveToken());
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let alive = true;
    void getLastDriveBackupAt().then(ts => {
      if (alive) setLastBackupAt(ts);
    });
    return () => {
      alive = false;
    };
  }, []);

  const getValidAccessToken = useCallback((): string | null => {
    return getStoredDriveToken()?.accessToken ?? null;
  }, []);

  const connect = useCallback(async (): Promise<string> => {
    setConnecting(true);
    try {
      const ids = getGoogleDriveClientIds();
      if (Platform.OS === 'web' && !ids.webClientId) {
        throw createDriveAuthError(
          'drive/missing-web-client-id',
          'Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
          'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'
        );
      }
      if (Platform.OS === 'android' && !ids.androidClientId) {
        throw createDriveAuthError(
          'drive/missing-android-client-id',
          'Missing EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID',
          'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID'
        );
      }
      if (Platform.OS === 'ios' && !ids.iosClientId && !ids.webClientId) {
        throw createDriveAuthError(
          'drive/missing-ios-client-id',
          'Missing EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
          'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID'
        );
      }

      if (!request) {
        throw createDriveAuthError(
          'drive/request-not-ready',
          'Google OAuth request is still initializing.'
        );
      }

      const activeRedirectUri = request.redirectUri || webRedirectUri;
      let result: AuthSession.AuthSessionResult;
      try {
        result = await promptAsync();
      } catch (promptErr) {
        const rawCode =
          promptErr instanceof Error && 'code' in promptErr
            ? String((promptErr as { code: unknown }).code)
            : '';
        const rawMsg = promptErr instanceof Error ? promptErr.message : String(promptErr);
        throw classifyOAuthError(rawCode, rawMsg, activeRedirectUri);
      }

      if (result.type === 'cancel' || result.type === 'dismiss') {
        throw createDriveAuthError(
          'drive/cancelled',
          'Google sign-in popup was closed or cancelled.'
        );
      }

      if (result.type === 'locked') {
        throw createDriveAuthError(
          'drive/auth-locked',
          'Another Google sign-in window is already open.'
        );
      }

      if (result.type === 'error') {
        const rawCode =
          result.params?.error ||
          result.error?.code ||
          result.errorCode ||
          'oauth_error';
        const rawDesc =
          result.params?.error_description ||
          result.error?.message ||
          '';
        throw classifyOAuthError(rawCode, rawDesc, activeRedirectUri);
      }

      if (result.type !== 'success') {
        throw createDriveAuthError(
          'drive/unknown',
          `Google OAuth ended with status "${result.type}".`,
          `status=${result.type}`
        );
      }

      let accessToken =
        result.authentication?.accessToken ||
        (typeof result.params?.access_token === 'string' ? result.params.access_token : '');
      let idToken =
        result.authentication?.idToken ||
        (typeof result.params?.id_token === 'string' ? result.params.id_token : '');
      let expiresIn =
        typeof result.authentication?.expiresIn === 'number'
          ? result.authentication.expiresIn
          : Number(result.params?.expires_in) || DEFAULT_TOKEN_TTL_SEC;

      // Native PKCE flow returns an authorization code that must be exchanged for tokens
      if (!accessToken && typeof result.params?.code === 'string' && result.params.code) {
        try {
          const tokenRequest = new AuthSession.AccessTokenRequest({
            clientId: request.clientId,
            redirectUri: request.redirectUri,
            scopes: GOOGLE_DRIVE_SCOPES_LIST,
            code: result.params.code,
            extraParams: request.codeVerifier
              ? { code_verifier: request.codeVerifier }
              : undefined,
          });
          const tokenResponse = await tokenRequest.performAsync(Google.discovery);
          accessToken = tokenResponse.accessToken || '';
          idToken = tokenResponse.idToken || idToken;
          if (typeof tokenResponse.expiresIn === 'number') {
            expiresIn = tokenResponse.expiresIn;
          }
        } catch (exchangeErr) {
          const rawCode =
            exchangeErr instanceof Error && 'code' in exchangeErr
              ? String((exchangeErr as { code: unknown }).code)
              : 'token_exchange_failed';
          const rawMsg =
            exchangeErr instanceof Error ? exchangeErr.message : String(exchangeErr);
          throw classifyOAuthError(rawCode, rawMsg, activeRedirectUri);
        }
      }

      if (!accessToken) {
        throw createDriveAuthError(
          'drive/unknown',
          'Google OAuth completed without returning an access token.',
          'missing access_token in OAuth response'
        );
      }

      const email = await fetchGoogleAccountEmail(accessToken);
      setStoredDriveToken(accessToken, expiresIn, email);

      if (idToken && isFirebaseConfigured) {
        await signInWithGoogleIdToken(idToken).catch(fbErr => {
          console.warn('Google Drive connected; optional Firebase ID token sign-in skipped:', fbErr);
        });
      }

      return accessToken;
    } finally {
      setConnecting(false);
    }
  }, [isFirebaseConfigured, promptAsync, request, signInWithGoogleIdToken, webRedirectUri]);

  const disconnect = useCallback(() => {
    clearStoredDriveToken();
  }, []);

  const recordBackupTimestamp = useCallback(async (isoTimestamp: string) => {
    setLastBackupAt(isoTimestamp);
    await setLastDriveBackupAt(isoTimestamp);
  }, []);

  return {
    isConnected: Boolean(tokenSnapshot?.accessToken),
    connectedEmail: tokenSnapshot?.email ?? null,
    connecting,
    lastBackupAt,
    getValidAccessToken,
    connect,
    disconnect,
    recordBackupTimestamp,
  };
}
