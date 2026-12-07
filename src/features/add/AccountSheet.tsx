import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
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
  const editingAcc = useAurum((s) => (editingId ? s.accounts.find((a) => a.id === editingId) : undefined));

  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('bank');
  const [currency, setCurrency] = useState<Currency>('TRY');
  const [opening, setOpening] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (editingAcc) {
      setName(editingAcc.name);
      setKind(editingAcc.kind);
      setCurrency(editingAcc.currency);
      setOpening(minorToInput(editingAcc.openingBalanceMinor));
    } else {
      setName('');
      setKind('bank');
      setCurrency('TRY');
      setOpening('');
    }
    setError('');
  }, [visible, editingAcc]);

  const submit = () => {
    if (!name.trim()) return setError('Hesaba bir ad ver.');
    const raw = opening.trim().startsWith('-')
      ? -parseAmountToMinor(opening.replace('-', ''))
      : parseAmountToMinor(opening);
    if (editingAcc) {
      aurumStore.getState().updateAccount(editingAcc.id, {
        name: name.trim(),
        kind,
        currency,
        openingBalanceMinor: raw,
      });
    } else {
      aurumStore.getState().addAccount({ name: name.trim(), kind, currency, openingBalanceMinor: raw });
    }
    success();
    close();
  };

  return (
    <Sheet visible={visible} title={editingAcc ? 'Hesabı düzenle' : 'Yeni hesap'} onClose={close}>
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
      <Field
        label="Açılış bakiyesi (kredi kartı borcu için - ile yaz)"
        value={opening}
        onChangeText={(t) => setOpening(t.replace(/[^0-9.,-]/g, ''))}
        keyboardType="numbers-and-punctuation"
        placeholder="0,00"
      />
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label={editingAcc ? 'Değişiklikleri kaydet' : 'Hesabı ekle'} onPress={submit} />
    </Sheet>
  );
}
