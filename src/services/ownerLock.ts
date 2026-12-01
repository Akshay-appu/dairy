import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type OwnerLockConfig = {
  enabled: boolean;
  biometricEnabled: boolean;
  hasPin: boolean;
};

export const OWNER_SESSION_TIMEOUT_MS = 5 * 60 * 1000;

const PIN_HASH_STORAGE_KEY = 'bsdiary_owner_lock_pin_hash_v1';
const CONFIG_STORAGE_KEY = 'bsdiary_owner_lock_config_v1';
const APP_PIN_PEPPER = 'BhoomiShaktiDiary::OwnerLock::v1';

// In-memory session unlock deadline (epoch ms); resets automatically on app restart or after 5 minutes.
let sessionUnlockedUntilMs = 0;

type OwnerLockConfigListener = (cfg: OwnerLockConfig) => void;
const configListeners = new Set<OwnerLockConfigListener>();

function notifyOwnerLockListeners(cfg: OwnerLockConfig): void {
  for (const listener of configListeners) {
    try {
      listener(cfg);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeOwnerLockConfig(listener: OwnerLockConfigListener): () => void {
  configListeners.add(listener);
  return () => {
    configListeners.delete(listener);
  };
}

// FIPS 180-4 SHA-256 initial hash values & round constants
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function utf8ToBytes(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function sha256Hex(input: string): string {
  const data = utf8ToBytes(input);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map(n => n.toString(16).padStart(8, '0'))
    .join('');
}

function generateSaltHex(bytesLen: number = 16): string {
  const bytes = new Uint8Array(bytesLen);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytesLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function hashPinWithSalt(pin: string, saltHex: string): string {
  // Iterative SHA-256 stretching keeps 4-digit PINs resistant to trivial offline lookup
  let digest = sha256Hex(`${APP_PIN_PEPPER}:${saltHex}:${pin}`);
  for (let i = 0; i < 64; i++) {
    digest = sha256Hex(`${digest}:${saltHex}:${i}`);
  }
  return `v1$${saltHex}$${digest}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function readSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      return await SecureStore.getItemAsync(key);
    }
  } catch (err) {
    console.warn('SecureStore read fallback to AsyncStorage:', err);
  }
  return AsyncStorage.getItem(key);
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
  } catch (err) {
    console.warn('SecureStore write fallback to AsyncStorage:', err);
  }
  await AsyncStorage.setItem(key, value);
}

type StoredConfig = {
  enabled?: boolean;
  biometricEnabled?: boolean;
};

async function readStoredConfig(): Promise<StoredConfig> {
  try {
    const raw = await readSecret(CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredConfig;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeStoredConfig(cfg: StoredConfig): Promise<void> {
  await writeSecret(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
}

export function isValidOwnerPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function getOwnerLockConfig(): Promise<OwnerLockConfig> {
  const [storedCfg, pinHash] = await Promise.all([
    readStoredConfig(),
    readSecret(PIN_HASH_STORAGE_KEY),
  ]);
  const hasPin = Boolean(pinHash && pinHash.startsWith('v1$'));
  return {
    enabled: hasPin && Boolean(storedCfg.enabled),
    biometricEnabled: storedCfg.biometricEnabled ?? true,
    hasPin,
  };
}

export async function setOwnerPin(pin: string): Promise<OwnerLockConfig> {
  if (!isValidOwnerPin(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const saltHex = generateSaltHex(16);
  const hashed = hashPinWithSalt(pin, saltHex);
  await writeSecret(PIN_HASH_STORAGE_KEY, hashed);
  const next = await getOwnerLockConfig();
  notifyOwnerLockListeners(next);
  return next;
}

export async function verifyOwnerPin(pin: string): Promise<boolean> {
  if (!isValidOwnerPin(pin)) return false;
  const storedHash = await readSecret(PIN_HASH_STORAGE_KEY);
  if (!storedHash || !storedHash.startsWith('v1$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const saltHex = parts[1];
  const candidate = hashPinWithSalt(pin, saltHex);
  return constantTimeEqual(storedHash, candidate);
}

export async function setOwnerLockEnabled(enabled: boolean): Promise<OwnerLockConfig> {
  const current = await getOwnerLockConfig();
  if (enabled && !current.hasPin) {
    throw new Error('Set a 4-digit PIN before enabling Owner Lock.');
  }
  await writeStoredConfig({
    enabled,
    biometricEnabled: current.biometricEnabled,
  });
  if (!enabled) {
    lockOwnerSessionNow();
  }
  const next = await getOwnerLockConfig();
  notifyOwnerLockListeners(next);
  return next;
}

export async function setBiometricEnabled(enabled: boolean): Promise<OwnerLockConfig> {
  const current = await getOwnerLockConfig();
  await writeStoredConfig({
    enabled: current.enabled,
    biometricEnabled: enabled,
  });
  const next = await getOwnerLockConfig();
  notifyOwnerLockListeners(next);
  return next;
}

export type BiometricAvailabilityStatus = {
  available: boolean;
  hasHardware: boolean;
  isEnrolled: boolean;
  isWeb: boolean;
};

export async function getBiometricAvailabilityStatus(): Promise<BiometricAvailabilityStatus> {
  if (Platform.OS === 'web') {
    return { available: false, hasHardware: false, isEnrolled: false, isWeb: true };
  }
  try {
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return {
      available: Boolean(hasHardware && isEnrolled),
      hasHardware: Boolean(hasHardware),
      isEnrolled: Boolean(isEnrolled),
      isWeb: false,
    };
  } catch {
    return { available: false, hasHardware: false, isEnrolled: false, isWeb: false };
  }
}

export async function isBiometricHardwareAvailable(): Promise<boolean> {
  const status = await getBiometricAvailabilityStatus();
  return status.available;
}

export async function authenticateWithBiometrics(
  promptMessage: string,
  options?: { fallbackLabel?: string; cancelLabel?: string }
): Promise<{ success: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return { success: false, error: 'not_available' };
  }
  try {
    const available = await isBiometricHardwareAvailable();
    if (!available) {
      return { success: false, error: 'not_available' };
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: options?.fallbackLabel ?? 'Use PIN',
      cancelLabel: options?.cancelLabel ?? 'Cancel',
      disableDeviceFallback: true,
    });
    if (result.success) {
      return { success: true };
    }
    return { success: false, error: result.error };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'unknown',
    };
  }
}

export function isOwnerSessionUnlocked(): boolean {
  return sessionUnlockedUntilMs > Date.now();
}

export function markOwnerSessionUnlocked(): void {
  sessionUnlockedUntilMs = Date.now() + OWNER_SESSION_TIMEOUT_MS;
}

export function lockOwnerSessionNow(): void {
  sessionUnlockedUntilMs = 0;
}

export async function shouldPromptOwnerLock(): Promise<boolean> {
  if (isOwnerSessionUnlocked()) return false;
  const cfg = await getOwnerLockConfig();
  return cfg.enabled && cfg.hasPin;
}
