import React, { useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { ASSET_ORDER, ASSETS } from '@/domain/market';
import { formatMoney, parseAmountToMinor } from '@/domain/money';
import type { DebtDirection, DebtUnit, ISODate } from '@/domain/types';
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

function amountToInput(debtUnit: DebtUnit, totalAmount: number): string {
  if (debtUnit === 'TRY') return (totalAmount / 100).toFixed(2).replace('.', ',');
  return String(totalAmount).replace('.', ',');
}

export function DebtSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'debt';
  const editingDebtId = useUi((s) => s.editingDebtId);
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);
  const prices = useAurum((s) => s.prices);
  const debts = useAurum((s) => s.debts);

  const editingDebt = editingDebtId ? debts.find((d) => d.id === editingDebtId) : undefined;

  const [direction, setDirection] = useState<DebtDirection>('owe');
  const [personName, setPersonName] = useState('');
  const [unit, setUnit] = useState<DebtUnit>('quarterGold');
  const [amountInput, setAmountInput] = useState('');
  const [dueOn, setDueOn] = useState<ISODate | undefined>(undefined);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    if (editingDebt) {
      setDirection(editingDebt.direction);
      setPersonName(editingDebt.personName);
      setUnit(editingDebt.unit);
      setAmountInput(amountToInput(editingDebt.unit, editingDebt.totalAmount));
      setDueOn(editingDebt.dueOn);
      setNote(editingDebt.note ?? '');
      return;
    }
    setDirection('owe');
    setPersonName('');
    setUnit('quarterGold');
    setAmountInput('');
    setDueOn(undefined);
    setNote('');
  }, [visible, editingDebtId, editingDebt]);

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

    if (editingDebt) {
      aurumStore.getState().updateDebt(editingDebt.id, {
        direction,
        personName: personName.trim(),
        unit,
        totalAmount,
        dueOn,
        note: note.trim() || undefined,
      });
      Keyboard.dismiss();
      success();
      showToast('Borç kaydı güncellendi');
      return close();
    }

    aurumStore.getState().addDebt({
      direction,
      personName: personName.trim(),
      unit,
      totalAmount,
      dueOn,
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
      <GoldButton label={editingDebt ? 'Değişiklikleri kaydet' : 'Kaydet'} onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title={editingDebt ? 'Borç / alacak düzenle' : 'Yeni borç / alacak'} onClose={close} footer={footer}>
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

      <DatePickerField
        label="Vade tarihi (opsiyonel)"
        value={dueOn}
        onChange={setDueOn}
        allowClear
        emptyLabel="Vadesiz"
        presetMode="future"
      />

      <Field label="Not (opsiyonel)" value={note} onChangeText={setNote} placeholder="ör. Düğün desteği" />
    </Sheet>
  );
}
