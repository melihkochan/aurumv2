import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel } from '@/components/ui/Controls';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { parseAmountToMinor } from '@/domain/money';
import type { AccountKind, Currency } from '@/domain/types';
import { success } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

const KINDS: ReadonlyArray<{ key: AccountKind; label: string }> = [
  { key: 'bank', label: 'Banka' },
  { key: 'cash', label: 'Nakit' },
  { key: 'card', label: 'Kredi kartı' },
];
const CURRENCIES: Currency[] = ['TRY', 'USD', 'EUR'];
const CARD_COLOR_PRESETS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#1E7A56', label: 'Garanti BBVA' },
  { hex: '#0F52BA', label: 'Yapı Kredi' },
  { hex: '#6E44FF', label: 'Papara' },
  { hex: '#D92D20', label: 'Akbank' },
  { hex: '#1D4ED8', label: 'İş Bankası' },
  { hex: '#0E7490', label: 'Enpara' },
  { hex: '#B91C1C', label: 'Ziraat' },
  { hex: '#B45309', label: 'VakıfBank' },
  { hex: '#D6BD8A', label: 'Aurum Gold' },
  { hex: '#1F2937', label: 'Obsidian' },
];

function minorToInput(minor: number): string {
  if (!minor) return '';
  const sign = minor < 0 ? '-' : '';
  return `${sign}${(Math.abs(minor) / 100).toFixed(2).replace('.', ',')}`;
}

export function AccountSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'account';
  const editingId = useUi((s) => s.editingAccountId);
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);
  const editingAcc = useAurum((s) => (editingId ? s.accounts.find((a) => a.id === editingId) : undefined));

  const [name, setName] = useState('');
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('');
  const [last4, setLast4] = useState('');
  const [expiry, setExpiry] = useState('');
  const [iban, setIban] = useState('');
  const [kind, setKind] = useState<AccountKind>('bank');
  const [currency, setCurrency] = useState<Currency>('TRY');
  const [opening, setOpening] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [cardColor, setCardColor] = useState('#1E7A56');
  const [error, setError] = useState('');
  const profileName = useAurum((s) => s.profile.name);

  useEffect(() => {
    if (!visible) return;
    if (editingAcc) {
      setName(editingAcc.name);
      setBankName(editingAcc.bankName ?? '');
      setHolderName(editingAcc.holderName ?? profileName ?? '');
      setLast4(editingAcc.last4 ?? '');
      setExpiry(editingAcc.expiry ?? '');
      setIban(editingAcc.iban ?? '');
      setKind(editingAcc.kind);
      setCurrency(editingAcc.currency);
      setOpening(minorToInput(editingAcc.openingBalanceMinor));
      setCreditLimit(editingAcc.creditLimitMinor ? minorToInput(editingAcc.creditLimitMinor) : '');
      setDueDay(editingAcc.paymentDueDay ? String(editingAcc.paymentDueDay) : '');
      setCardColor(editingAcc.cardColor ?? '#1E7A56');
    } else {
      setName('');
      setBankName('');
      setHolderName(profileName || '');
      setLast4('');
      setExpiry('');
      setIban('');
      setKind('bank');
      setCurrency('TRY');
      setOpening('');
      setCreditLimit('');
      setDueDay('');
      setCardColor('#1E7A56');
    }
    setError('');
  }, [visible, editingAcc, profileName]);

  const submit = () => {
    if (!name.trim()) return setError('Hesaba bir ad ver.');
    const raw = opening.trim().startsWith('-')
      ? -parseAmountToMinor(opening.replace('-', ''))
      : parseAmountToMinor(opening);
    const limitVal = kind === 'card' ? parseAmountToMinor(creditLimit) : 0;
    const creditLimitMinor = limitVal > 0 ? limitVal : undefined;
    const parsedDay = Number(dueDay);
    const paymentDueDay =
      kind === 'card' && Number.isFinite(parsedDay) && parsedDay >= 1
        ? Math.min(31, Math.max(1, Math.round(parsedDay)))
        : undefined;
    const accountPayload = {
      name: name.trim(),
      bankName: bankName.trim() || undefined,
      holderName: holderName.trim() || undefined,
      last4: last4.replace(/\D/g, '').slice(-4) || undefined,
      expiry: expiry.trim() || undefined,
      iban: iban.trim().toUpperCase() || undefined,
      kind,
      currency,
      openingBalanceMinor: raw,
      creditLimitMinor,
      paymentDueDay,
      cardColor,
    };
    if (editingAcc) {
      aurumStore.getState().updateAccount(editingAcc.id, accountPayload);
    } else {
      aurumStore.getState().addAccount(accountPayload);
    }
    Keyboard.dismiss();
    success();
    showToast(editingAcc ? 'Hesap güncellendi' : 'Hesap eklendi');
    close();
  };

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label={editingAcc ? 'Değişiklikleri kaydet' : 'Hesabı ekle'} onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title={editingAcc ? 'Hesabı düzenle' : 'Yeni hesap'} onClose={close} footer={footer}>
      <Field label="Hesap adı" value={name} onChangeText={setName} placeholder="ör. Garanti, Cüzdan" />
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Tür</FieldLabel>
        <ChipRow>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} active={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Para birimi</FieldLabel>
        <ChipRow>
          {CURRENCIES.map((cur) => (
            <Chip key={cur} label={cur} active={currency === cur} onPress={() => setCurrency(cur)} />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Hızlı Banka &amp; Kart Rengi Seç</FieldLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CARD_COLOR_PRESETS.map((p) => {
            const active = bankName === p.label || cardColor.toUpperCase() === p.hex.toUpperCase();
            return (
              <Pressable
                key={p.hex}
                onPress={() => {
                  setCardColor(p.hex);
                  setBankName(p.label);
                  if (!name.trim()) setName(p.label);
                }}
                style={{
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 12,
                  backgroundColor: active ? `${p.hex}22` : c.surface2,
                  borderWidth: 1,
                  borderColor: active ? p.hex : c.border,
                  flexDirection: 'row',
                }}
              >
                <View
                  style={{
                    width: 15,
                    height: 15,
                    borderRadius: 7.5,
                    backgroundColor: p.hex,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {active ? <Check size={10} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
                <AText weight={active ? 'bold' : 'medium'} style={{ fontSize: 11.5 }}>
                  {p.label}
                </AText>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Field label="Banka / Kurum (opsiyonel)" value={bankName} onChangeText={setBankName} placeholder="ör. Garanti BBVA, Papara" />
      <Field label="Kart / Hesap Sahibi" value={holderName} onChangeText={setHolderName} placeholder="ör. Melih Koçan" />
      <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Son 4 Hane"
            value={last4}
            onChangeText={(t) => setLast4(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            placeholder="0806"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="SKT (AA/YY)"
            value={expiry}
            onChangeText={(t) => setExpiry(t.slice(0, 5))}
            placeholder="08/29"
          />
        </View>
      </View>
      <Field label="IBAN (opsiyonel)" value={iban} onChangeText={(t) => setIban(t.toUpperCase())} placeholder="TR00 0000..." />
      <Field
        label="Açılış bakiyesi (kredi kartı borcu için - ile yaz)"
        value={opening}
        onChangeText={(t) => setOpening(t.replace(/[^0-9.,-]/g, ''))}
        keyboardType="numbers-and-punctuation"
        placeholder="0,00"
      />
      {kind === 'card' ? (
        <>
          <Field
            label="Kart limiti (isteğe bağlı)"
            value={creditLimit}
            onChangeText={(t) => setCreditLimit(t.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="ör. 75.000,00"
          />
          <Field
            label="Son ödeme günü (1–31, isteğe bağlı)"
            value={dueDay}
            onChangeText={(t) => setDueDay(t.replace(/[^0-9]/g, '').slice(0, 2))}
            keyboardType="number-pad"
            placeholder="ör. 20"
          />
        </>
      ) : null}
    </Sheet>
  );
}
