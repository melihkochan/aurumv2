import { Check, Fingerprint, Lock, ShieldCheck, Unlock } from 'lucide-react-native';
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
  embedded?: boolean;
  onUnlocked?: (pinHash: string) => void;
  onCancel?: () => void;
}

export function PinLockGate({
  mode,
  title,
  subtitle,
  embedded = false,
  onUnlocked,
  onCancel,
}: PinLockGateProps) {
  const c = useColors();
  const remotePinHash = useAurum((s) => s.profile.vaultPinHash);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const successScale = useRef(new Animated.Value(1)).current;
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [savedHash, setSavedHash] = useState<string | null>(remotePinHash ?? null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');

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
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => {
      alive = false;
      clearTimeout(focusTimer);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    };
  }, [remotePinHash]);

  const triggerShake = () => {
    tap();
    setStatus('error');
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const triggerSuccessAndProceed = (digest: string) => {
    setErr('');
    setStatus('success');
    hapticSuccess();
    Animated.sequence([
      Animated.spring(successScale, {
        toValue: 1.07,
        speed: 22,
        bounciness: 10,
        useNativeDriver: true,
      }),
      Animated.spring(successScale, {
        toValue: 1,
        speed: 22,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = setTimeout(() => {
      onUnlocked?.(digest);
    }, 440);
  };

  const completeCode = async (digits: string) => {
    if (status === 'success') return;
    setErr('');
    if (mode === 'setup') {
      if (step === 'enter') {
        setFirstPin(digits);
        setCode('');
        setStep('confirm');
        setStatus('idle');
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
      setCode(digits);
      triggerSuccessAndProceed(digest);
      return;
    }

    // unlock mode
    const digest = sha256Hex(digits);
    const expected = remotePinHash || savedHash;
    if (!expected || digest === expected) {
      setCode(digits);
      triggerSuccessAndProceed(digest);
    } else {
      setErr('PIN hatalı. Tekrar dene.');
      setCode('');
      triggerShake();
    }
  };

  const handleChange = (txt: string) => {
    if (status === 'success') return;
    const clean = txt.replace(/\D/g, '').slice(0, 6);
    setStatus('idle');
    setErr('');
    setCode(clean);
    if (clean.length === 6) {
      void completeCode(clean);
    }
  };

  const handleBiometric = async () => {
    if (status === 'success') return;
    setErr('');
    const ok = await authenticateBiometrics();
    if (ok) {
      setCode('••••••');
      triggerSuccessAndProceed(remotePinHash || savedHash || '');
    } else {
      setErr('Biyometrik doğrulama tamamlanamadı.');
      triggerShake();
    }
  };

  const effectiveTitle =
    status === 'success'
      ? mode === 'setup'
        ? 'PIN Kaydedildi'
        : 'Doğrulandı'
      : title ??
        (mode === 'setup'
          ? step === 'enter'
            ? '6 Haneli Kasa PIN Belirle'
            : 'PIN Kodunu Tekrar Gir'
          : 'Kasa Kilitli');

  const effectiveSubtitle =
    status === 'success'
      ? mode === 'setup'
        ? 'Güvenli kasa şifren aktif edildi.'
        : 'Kasa açılıyor…'
      : subtitle ??
        (mode === 'setup'
          ? step === 'enter'
            ? 'Kasayı ve belgeleri korumak için 6 rakamlı gizli kodunu oluştur.'
            : 'Doğrulamak için aynı 6 rakamı tekrar gir.'
          : 'Devam etmek için 6 haneli PIN kodunu gir veya biyometrik kilit aç.');

  const content = (
    <View style={{ paddingVertical: embedded ? 6 : 0 }}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 20,
            backgroundColor: status === 'success' ? c.posSoft : status === 'error' ? c.negSoft : c.goldSoft,
            borderWidth: 1,
            borderColor: status === 'success' ? c.pos : status === 'error' ? c.neg : c.goldBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {status === 'success' ? (
            <Check size={26} color={c.pos} strokeWidth={2.5} />
          ) : mode === 'setup' ? (
            <ShieldCheck size={26} color={c.gold} />
          ) : (
            <Lock size={26} color={c.gold} />
          )}
        </View>
        <Text
          style={{
            color: status === 'success' ? c.pos : c.text,
            fontSize: 17,
            fontWeight: '700',
            textAlign: 'center',
          }}
        >
          {effectiveTitle}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12.5, textAlign: 'center', lineHeight: 18 }}>
          {effectiveSubtitle}
        </Text>
      </View>

      {/* BeUI-Inspired 6-Box Tactile OTP PIN Row */}
      <Animated.View style={{ marginTop: 14, transform: [{ translateX: shakeAnim }, { scale: successScale }] }}>
        <Pressable
          onPress={() => inputRef.current?.focus()}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, position: 'relative' }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const filled = i < code.length;
            const active = i === code.length && status === 'idle';
            const boxBg =
              status === 'success'
                ? c.posSoft
                : status === 'error'
                  ? c.negSoft
                  : filled
                    ? c.goldSoft
                    : c.surface2;
            const boxBorder =
              status === 'success'
                ? c.pos
                : status === 'error'
                  ? c.neg
                  : active || filled
                    ? c.gold
                    : c.border;
            const dotColor = status === 'success' ? c.pos : status === 'error' ? c.neg : c.gold;

            return (
              <View
                key={i}
                style={{
                  width: 42,
                  height: 50,
                  borderRadius: RADIUS.md,
                  backgroundColor: boxBg,
                  borderWidth: status === 'success' ? 2 : 1.5,
                  borderColor: boxBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {filled || status === 'success' ? (
                  <View
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 5.5,
                      backgroundColor: dotColor,
                    }}
                  />
                ) : null}
              </View>
            );
          })}
          <TextInput
            ref={inputRef}
            value={status === 'success' ? '' : code}
            onChangeText={handleChange}
            keyboardType="number-pad"
            maxLength={6}
            caretHidden
            autoFocus
            editable={status !== 'success'}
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
          label={
            status === 'success'
              ? 'Tamamlandı ✓'
              : mode === 'setup'
                ? step === 'enter'
                  ? 'Devam Et'
                  : 'PIN Kaydet'
                : 'Kilidi Aç'
          }
          icon={status === 'success' ? <Check size={15} color={c.onGold} /> : <Unlock size={15} color={c.onGold} />}
          onPress={() => {
            if (status === 'success') return;
            if (code.length < 6) {
              setErr('Lütfen 6 haneli PIN gir.');
              triggerShake();
              return;
            }
            void completeCode(code);
          }}
        />

        {mode === 'unlock' && bioAvailable && status !== 'success' ? (
          <SecondaryButton
            label="Face ID / Touch ID ile Aç"
            icon={<Fingerprint size={15} color={c.gold} />}
            onPress={() => void handleBiometric()}
          />
        ) : null}

        {onCancel && status !== 'success' ? <SecondaryButton label="Vazgeç" onPress={onCancel} /> : null}
      </View>
    </View>
  );

  return embedded ? content : <Panel>{content}</Panel>;
}
