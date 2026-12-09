import { Fingerprint, Lock, ShieldCheck, Unlock } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, TextInput, View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { success as hapticSuccess, tap } from '@/lib/haptics';
import {
  authenticateBiometrics,
  canUseBiometrics,
  getLocalVaultPinHash,
  saveLocalVaultPinHash,
  sha256Hex,
} from '@/lib/vaultLock';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';

interface PinLockGateProps {
  mode: 'unlock' | 'setup';
  title?: string;
  subtitle?: string;
  onUnlocked?: (pinHash: string) => void;
  onCancel?: () => void;
}

export function PinLockGate({
  mode,
  title,
  subtitle,
  onUnlocked,
  onCancel,
}: PinLockGateProps) {
  const c = useColors();
  const remotePinHash = useAurum((s) => s.profile.vaultPinHash);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const [savedHash, setSavedHash] = useState<string | null>(remotePinHash ?? null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    void Promise.all([getLocalVaultPinHash(), canUseBiometrics()]).then(([localHash, bio]) => {
      if (!alive) return;
      const effective = remotePinHash || localHash || null;
      setSavedHash(effective);
      if (remotePinHash && remotePinHash !== localHash) {
        void saveLocalVaultPinHash(remotePinHash);
      }
      setBioAvailable(bio);
    });
    return () => {
      alive = false;
    };
  }, [remotePinHash]);

  const triggerShake = () => {
    tap();
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const completeCode = async (digits: string) => {
    setErr('');
    if (mode === 'setup') {
      if (step === 'enter') {
        setFirstPin(digits);
        setCode('');
        setStep('confirm');
        tap();
        return;
      }
      if (digits !== firstPin) {
        setErr('İki PIN birbirini tutmuyor. Tekrar dene.');
        setCode('');
        setFirstPin('');
        setStep('enter');
        triggerShake();
        return;
      }
      const digest = sha256Hex(digits);
      await saveLocalVaultPinHash(digest);
      aurumStore.getState().setVaultPinHash(digest);
      setSavedHash(digest);
      hapticSuccess();
      onUnlocked?.(digest);
      return;
    }

    // unlock mode
    const digest = sha256Hex(digits);
    const expected = remotePinHash || savedHash;
    if (!expected || digest === expected) {
      hapticSuccess();
      setCode('');
      onUnlocked?.(digest);
    } else {
      setErr('PIN hatalı. Tekrar dene.');
      setCode('');
      triggerShake();
    }
  };

  const handleChange = (txt: string) => {
    const clean = txt.replace(/\D/g, '').slice(0, 6);
    setCode(clean);
    if (clean.length === 6) {
      void completeCode(clean);
    }
  };

  const handleBiometric = async () => {
    setErr('');
    const ok = await authenticateBiometrics();
    if (ok) {
      hapticSuccess();
      onUnlocked?.(remotePinHash || savedHash || '');
    } else {
      setErr('Biyometrik doğrulama tamamlanamadı.');
    }
  };

  const effectiveTitle =
    title ??
    (mode === 'setup'
      ? step === 'enter'
        ? '6 Haneli Kasa PIN Belirle'
        : 'PIN Kodunu Tekrar Gir'
      : 'Kasa Kilitli');

  const effectiveSubtitle =
    subtitle ??
    (mode === 'setup'
      ? step === 'enter'
        ? 'Kasayı ve belgeleri korumak için 6 rakamlı gizli kodunu oluştur.'
        : 'Doğrulamak için aynı 6 rakamı tekrar gir.'
      : 'Devam etmek için 6 haneli PIN kodunu gir veya biyometrik kilit aç.');

  return (
    <Panel>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 20,
            backgroundColor: c.goldSoft,
            borderWidth: 1,
            borderColor: c.goldBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {mode === 'setup' ? <ShieldCheck size={26} color={c.gold} /> : <Lock size={26} color={c.gold} />}
        </View>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
          {effectiveTitle}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12.5, textAlign: 'center', lineHeight: 18 }}>
          {effectiveSubtitle}
        </Text>
      </View>

      {/* BeUI-Inspired 6-Box Tactile OTP PIN Row */}
      <Animated.View style={{ marginTop: 14, transform: [{ translateX: shakeAnim }] }}>
        <Pressable
          onPress={() => inputRef.current?.focus()}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, position: 'relative' }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const filled = i < code.length;
            const active = i === code.length;
            return (
              <View
                key={i}
                style={{
                  width: 42,
                  height: 50,
                  borderRadius: RADIUS.md,
                  backgroundColor: filled ? c.goldSoft : c.surface2,
                  borderWidth: 1.5,
                  borderColor: err ? c.neg : active || filled ? c.gold : c.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {filled ? (
                  <View
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 5.5,
                      backgroundColor: c.gold,
                    }}
                  />
                ) : null}
              </View>
            );
          })}
          <TextInput
            ref={inputRef}
            value={code}
            onChangeText={handleChange}
            keyboardType="number-pad"
            maxLength={6}
            caretHidden
            autoFocus
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              opacity: 0.02,
              color: 'transparent',
            }}
          />
        </Pressable>
      </Animated.View>

      {err ? (
        <Text style={{ color: c.neg, fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 10 }}>
          {err}
        </Text>
      ) : null}

      <View style={{ gap: 8, marginTop: 16 }}>
        <GoldButton
          label={mode === 'setup' ? (step === 'enter' ? 'Devam Et' : 'PIN Kaydet') : 'Kilidi Aç'}
          icon={<Unlock size={15} color={c.onGold} />}
          onPress={() => {
            if (code.length < 6) {
              setErr('Lütfen 6 haneli PIN gir.');
              triggerShake();
              return;
            }
            void completeCode(code);
          }}
        />

        {mode === 'unlock' && bioAvailable ? (
          <SecondaryButton
            label="Face ID / Touch ID ile Aç"
            icon={<Fingerprint size={15} color={c.gold} />}
            onPress={() => void handleBiometric()}
          />
        ) : null}

        {onCancel ? <SecondaryButton label="Vazgeç" onPress={onCancel} /> : null}
      </View>
    </Panel>
  );
}
