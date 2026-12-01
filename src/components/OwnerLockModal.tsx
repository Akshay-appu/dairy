import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Copy } from '../i18n/copy';
import {
  authenticateWithBiometrics,
  getOwnerLockConfig,
  isBiometricHardwareAvailable,
  markOwnerSessionUnlocked,
  setOwnerPin,
  verifyOwnerPin,
} from '../services/ownerLock';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';

export type OwnerLockModalMode = 'setup' | 'unlock';

const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['clear', '0', 'back'],
];

export function OwnerLockModal({
  visible,
  mode,
  isChangingPin = false,
  subtitle,
  skipSessionMark = false,
  t,
  onSuccess,
  onCancel,
}: {
  visible: boolean;
  mode: OwnerLockModalMode;
  isChangingPin?: boolean;
  subtitle?: string;
  skipSessionMark?: boolean;
  t: Copy;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [prevSessionKey, setPrevSessionKey] = useState('');
  const biometricPromptedRef = useRef(false);

  const sessionKey = visible ? `${mode}:${isChangingPin ? '1' : '0'}` : '';
  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    if (visible) {
      setStep('enter');
      setFirstPin('');
      setPin('');
      setErrorMsg('');
      setBusy(false);
      setBiometricReady(false);
    }
  }

  const triggerBiometricUnlock = useCallback(async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await authenticateWithBiometrics(t.ownerLockBiometricPrompt, {
        fallbackLabel: t.ownerLockBiometricFallback,
        cancelLabel: t.cancel,
      });
      if (res.success) {
        if (!skipSessionMark) {
          markOwnerSessionUnlocked();
        }
        onSuccess();
        return;
      }
      if (
        res.error &&
        res.error !== 'user_cancel' &&
        res.error !== 'app_cancel' &&
        res.error !== 'system_cancel' &&
        res.error !== 'user_fallback'
      ) {
        setErrorMsg(t.ownerLockBiometricFailed);
      }
    } finally {
      setBusy(false);
    }
  }, [
    onSuccess,
    skipSessionMark,
    t.cancel,
    t.ownerLockBiometricFailed,
    t.ownerLockBiometricFallback,
    t.ownerLockBiometricPrompt,
  ]);

  useEffect(() => {
    if (!visible) {
      biometricPromptedRef.current = false;
      return;
    }
    if (mode !== 'unlock') return;

    let alive = true;
    (async () => {
      const [cfg, hwAvailable] = await Promise.all([
        getOwnerLockConfig(),
        isBiometricHardwareAvailable(),
      ]);
      if (!alive) return;
      const canUseBio = cfg.biometricEnabled && hwAvailable;
      setBiometricReady(canUseBio);
      if (canUseBio && !biometricPromptedRef.current) {
        biometricPromptedRef.current = true;
        void triggerBiometricUnlock();
      }
    })();

    return () => {
      alive = false;
    };
  }, [visible, mode, triggerBiometricUnlock]);

  const handleCompletePin = useCallback(
    async (completedPin: string) => {
      if (mode === 'setup') {
        if (step === 'enter') {
          setFirstPin(completedPin);
          setPin('');
          setStep('confirm');
          setErrorMsg('');
          return;
        }
        if (completedPin !== firstPin) {
          setPin('');
          setErrorMsg(t.ownerLockPinMismatch);
          return;
        }
        setBusy(true);
        try {
          await setOwnerPin(completedPin);
          if (!skipSessionMark) {
            markOwnerSessionUnlocked();
          }
          onSuccess();
        } catch {
          setErrorMsg(t.ownerLockPinInvalid);
          setPin('');
        } finally {
          setBusy(false);
        }
        return;
      }

      // Unlock mode
      setBusy(true);
      try {
        const ok = await verifyOwnerPin(completedPin);
        if (ok) {
          if (!skipSessionMark) {
            markOwnerSessionUnlocked();
          }
          onSuccess();
        } else {
          setPin('');
          setErrorMsg(t.ownerLockWrongPin);
        }
      } finally {
        setBusy(false);
      }
    },
    [
      firstPin,
      mode,
      onSuccess,
      skipSessionMark,
      step,
      t.ownerLockPinInvalid,
      t.ownerLockPinMismatch,
      t.ownerLockWrongPin,
    ]
  );

  const handleKeyPress = (key: string) => {
    if (busy) return;
    if (key === 'clear') {
      setPin('');
      setErrorMsg('');
      return;
    }
    if (key === 'back') {
      setPin(prev => prev.slice(0, -1));
      if (errorMsg) setErrorMsg('');
      return;
    }
    if (pin.length >= 4) return;
    const nextPin = `${pin}${key}`;
    setPin(nextPin);
    if (errorMsg) setErrorMsg('');
    if (nextPin.length === 4) {
      void handleCompletePin(nextPin);
    }
  };

  const titleText =
    mode === 'setup'
      ? isChangingPin
        ? t.ownerLockChangeTitle
        : t.ownerLockSetupTitle
      : t.ownerLockUnlockTitle;

  const promptText =
    mode === 'setup'
      ? step === 'enter'
        ? t.ownerLockEnterNewPin
        : t.ownerLockConfirmNewPin
      : subtitle || t.ownerLockUnlockSubtitle;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.iconBadge}>
              <Ionicons
                name={mode === 'setup' ? 'shield-checkmark' : 'lock-closed'}
                size={22}
                color={GREEN}
              />
            </View>
            <TouchableOpacity
              onPress={onCancel}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t.cancel}
            >
              <Ionicons name="close" size={20} color={MUTED} />
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>{titleText}</Text>
          <Text style={styles.subtitle}>{promptText}</Text>

          {mode === 'setup' && step === 'confirm' && (
            <TouchableOpacity
              onPress={() => {
                setStep('enter');
                setFirstPin('');
                setPin('');
                setErrorMsg('');
              }}
              style={styles.backStepBtn}
            >
              <Ionicons name="arrow-back-outline" size={14} color={GREEN} />
              <Text style={styles.backStepText}>{t.ownerLockStepBack}</Text>
            </TouchableOpacity>
          )}

          {/* 4-Digit PIN Dots */}
          <View style={styles.dotsRow}>
            {[0, 1, 2, 3].map(idx => {
              const filled = idx < pin.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    filled && styles.dotFilled,
                    !!errorMsg && styles.dotError,
                  ]}
                />
              );
            })}
          </View>

          {busy ? (
            <View style={styles.statusSlot}>
              <ActivityIndicator size="small" color={GREEN} />
            </View>
          ) : errorMsg ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={15} color={DANGER} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : (
            <View style={styles.statusSlot} />
          )}

          {/* 1-Tap Fingerprint Button (when available in Unlock mode) */}
          {mode === 'unlock' && biometricReady && (
            <TouchableOpacity
              onPress={() => void triggerBiometricUnlock()}
              disabled={busy}
              style={[styles.biometricBtn, busy && styles.disabled]}
              activeOpacity={0.85}
            >
              <Ionicons name="finger-print" size={20} color={GREEN} />
              <Text style={styles.biometricBtnText}>{t.ownerLockUseFingerprintBtn}</Text>
            </TouchableOpacity>
          )}

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.keypadRow}>
                {row.map(key => {
                  const isAction = key === 'clear' || key === 'back';
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() => handleKeyPress(key)}
                      disabled={busy}
                      activeOpacity={0.7}
                      style={[
                        styles.keyBtn,
                        isAction && styles.keyBtnAction,
                        busy && styles.disabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={key}
                    >
                      {key === 'back' ? (
                        <Ionicons name="backspace-outline" size={22} color={INK} />
                      ) : key === 'clear' ? (
                        <Ionicons name="refresh-outline" size={20} color={MUTED} />
                      ) : (
                        <Text style={styles.keyText}>{key}</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>

          <TouchableOpacity onPress={onCancel} style={styles.cancelLink}>
            <Text style={styles.cancelLinkText}>{t.cancel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: INK,
  },
  subtitle: {
    fontSize: 13,
    color: MUTED,
    marginTop: 4,
    lineHeight: 18,
  },
  backStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  backStepText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 18,
    marginBottom: 10,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
  },
  dotFilled: {
    borderColor: GREEN,
    backgroundColor: GREEN,
  },
  dotError: {
    borderColor: DANGER,
  },
  statusSlot: {
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 28,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: DANGER,
    flexShrink: 1,
    textAlign: 'center',
  },
  biometricBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 8,
    marginBottom: 4,
  },
  biometricBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
  keypad: {
    marginTop: 10,
    gap: 10,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  keyBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBtnAction: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  keyText: {
    fontSize: 21,
    fontWeight: '800',
    color: INK,
  },
  cancelLink: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 4,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
  },
  disabled: {
    opacity: 0.6,
  },
});
