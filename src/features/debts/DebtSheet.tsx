import React, { useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { addMonthsKey, daysInMonth, monthKey, todayISO, toISO } from '@/domain/dates';
import { ASSET_ORDER, ASSETS } from '@/domain/market';
import { formatMoney, parseAmountToMinor } from '@/domain/money';
import type { DebtDirection, DebtUnit } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

const UNITS: ReadonlyArray<{ key: DebtUnit; label: string }> = [
  { key: 'quarterGold', label: 'Çeyrek' },
  { key: 'gramGold', label: 'Gram' },
  { key: 'halfGold', label: 'Yarım' },
  { key: 'fullGold', label: 'Tam' },
  { key: 'TRY', label: 'TL' },
  { key: 'usd', label: 'USD' },
  { key: 'eur', label: 'EUR' },
];

const DUE_MONTH_OPTIONS = [0, 1, 3, 6, 12] as const;

function dueDateInMonths(months: number): string | undefined {
  if (months === 0) return undefined;
  const today = todayISO();
  const key = addMonthsKey(monthKey(today), months);
  const [y, m] = key.split('-').map(Number);
  const day = Number(today.slice(8, 10)) || 15;
  return toISO(y ?? 1970, m ?? 1, Math.min(day, daysInMonth(y ?? 1970, m ?? 1)));
}

export function DebtSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'debt';
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);
  const prices = useAurum((s) => s.prices);

  const [direction, setDirection] = useState<DebtDirection>('owe');
  const [personName, setPersonName] = useState('');
  const [unit, setUnit] = useState<DebtUnit>('quarterGold');
  const [amountInput, setAmountInput] = useState('');
  const [dueMonths, setDueMonths] = useState<(typeof DUE_MONTH_OPTIONS)[number]>(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setDirection('owe');
    setPersonName('');
    setUnit('quarterGold');
    setAmountInput('');
    setDueMonths(0);
    setNote('');
    setError('');
  }, [visible]);

  const qty = Number(amountInput.replace(',', '.')) || 0;
  const tryMinor = parseAmountToMinor(amountInput);
  const previewTryMinor =
    unit === 'TRY'
      ? tryMinor
      : ASSET_ORDER.includes(unit)
        ? Math.round(qty * (prices[unit] ?? 0))
        : 0;

  const submit = () => {
    setError('');
    if (!personName.trim()) return setError('Kişi veya yer adı gir (ör. Abim).');
    const totalAmount = unit === 'TRY' ? tryMinor : qty;
    if (totalAmount <= 0) return setError('Miktar veya tutar gir.');

    aurumStore.getState().addDebt({
      direction,
      personName: personName.trim(),
      unit,
      totalAmount,
      dueOn: dueDateInMonths(dueMonths),
      note: note.trim() || undefined,
    });
    Keyboard.dismiss();
    success();
    showToast(direction === 'owe' ? 'Borç kaydedildi' : 'Alacak kaydedildi');
    close();
  };

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label="Kaydet" onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title="Yeni borç / alacak" onClose={close} footer={footer}>
      <Segmented
        options={[
          { key: 'owe', label: 'Borcum' },
          { key: 'owed', label: 'Alacağım' },
        ]}
        value={direction}
        onChange={setDirection}
      />

      <Field
        label={direction === 'owe' ? 'Kime borcun var?' : 'Kimden alacağın var?'}
        value={personName}
        onChangeText={setPersonName}
        placeholder="ör. Abim, Emirhan, Kuyumcu"
      />

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Birim</FieldLabel>
        <ChipRow>
          {UNITS.map((u) => (
            <Chip
              key={u.key}
              label={u.label}
              active={unit === u.key}
              onPress={() => {
                tap();
                setUnit(u.key);
              }}
            />
          ))}
        </ChipRow>
      </View>

      <Field
        label={unit === 'TRY' ? 'Tutar' : `Toplam miktar (${ASSETS[unit].unit})`}
        suffix={unit === 'TRY' ? '₺' : ASSETS[unit].unit}
        value={amountInput}
        onChangeText={(t) => setAmountInput(t.replace(/[^0-9.,]/g, ''))}
        keyboardType="decimal-pad"
        placeholder={unit === 'TRY' ? '15.000' : '7'}
      />

      {unit !== 'TRY' && previewTryMinor > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderRadius: RADIUS.md,
            backgroundColor: c.goldSoft,
            borderWidth: 1,
            borderColor: c.goldBorder,
          }}
        >
          <AText weight="semibold" style={{ fontSize: 13, color: c.gold }}>
            Güncel TL karşılığı ({ASSETS[unit].short})
          </AText>
          <AText weight="bold" tabular style={{ fontSize: 15, color: c.gold }}>
            ≈ {formatMoney(previewTryMinor, { decimals: false })}
          </AText>
        </View>
      ) : null}

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Vade tarihi (opsiyonel)</FieldLabel>
        <ChipRow>
          {DUE_MONTH_OPTIONS.map((m) => (
            <Chip
              key={m}
              label={m === 0 ? 'Vadesiz' : m === 12 ? '1 yıl' : `${m} ay`}
              active={dueMonths === m}
              onPress={() => {
                tap();
                setDueMonths(m);
              }}
            />
          ))}
        </ChipRow>
      </View>

      <Field label="Not (opsiyonel)" value={note} onChangeText={setNote} placeholder="ör. Düğün desteği" />
    </Sheet>
  );
}
