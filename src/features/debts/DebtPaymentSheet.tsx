import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel } from '@/components/ui/Controls';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { addDaysISO, dayLabelTR, formatDateTR, todayISO } from '@/domain/dates';
import { summarizeDebt } from '@/domain/engine';
import { ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity, parseAmountToMinor } from '@/domain/money';
import { success, tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

function priceToInput(minor: number | undefined): string {
  if (!minor) return '';
  return (minor / 100).toFixed(2).replace('.', ',');
}

export function DebtPaymentSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'debt-payment';
  const debtId = useUi((s) => s.selectedDebtId);
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);

  const debts = useAurum((s) => s.debts);
  const accounts = useAurum((s) => s.accounts);
  const prices = useAurum((s) => s.prices);

  const debt = debts.find((d) => d.id === debtId);
  const today = todayISO();

  const [qty, setQty] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !debt) return;
    setQty(debt.unit === 'TRY' ? '1' : '');
    setUnitPrice(debt.unit === 'TRY' ? '' : priceToInput(prices[debt.unit]));
    setAccountId(null);
    setDate(todayISO());
    setNote('');
    setError('');
  }, [visible, debt, prices]);

  if (!debt) {
    return (
      <Sheet visible={visible} title="Ödeme / Alım gir" onClose={close}>
        <AText weight="medium" muted style={{ fontSize: 13 }}>
          Kayıt bulunamadı.
        </AText>
      </Sheet>
    );
  }

  const summary = summarizeDebt(debt, prices);
  const meta = debt.unit === 'TRY' ? null : ASSETS[debt.unit];
  const isTry = meta === null;
  const qtyNum = isTry ? 1 : Number(qty.replace(',', '.')) || 0;
  const priceMinor = parseAmountToMinor(unitPrice);
  const totalPaidMinor = isTry ? priceMinor : Math.round(qtyNum * priceMinor);

  const remainingLabel = isTry
    ? formatMoney(summary.remainingAmount)
    : `${formatQuantity(summary.remainingAmount)} ${meta!.unit}`;

  const submit = () => {
    setError('');
    if (!isTry && qtyNum <= 0) return setError('Kaç adet / gram aldığını gir.');
    if (priceMinor <= 0) return setError(isTry ? 'Ödenen tutarı gir.' : 'Birim fiyat (kaçtan aldın) gir.');

    aurumStore.getState().addDebtPayment(debt.id, {
      quantity: qtyNum,
      unitPriceMinor: priceMinor,
      occurredOn: date,
      fundingAccountId: accountId ?? undefined,
      note: note.trim() || undefined,
    });
    Keyboard.dismiss();
    success();
    showToast('Ödeme kaydedildi');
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
    <Sheet
      visible={visible}
      title={debt.direction === 'owe' ? 'Ödeme / Alım gir' : 'Tahsilat gir'}
      onClose={close}
      footer={footer}
    >
      <View
        style={{
          padding: 14,
          borderRadius: RADIUS.md,
          backgroundColor: c.surface2,
          borderWidth: 1,
          borderColor: c.border,
          gap: 3,
        }}
      >
        <AText weight="bold" style={{ fontSize: 15 }}>
          {debt.personName} · {isTry ? 'TL' : meta!.name}
        </AText>
        <AText weight="medium" muted style={{ fontSize: 12.5 }}>
          Kalan: {remainingLabel}
        </AText>
      </View>

      {isTry ? (
        <Field
          label={debt.direction === 'owe' ? 'Ödenen tutar' : 'Tahsil edilen tutar'}
          suffix="₺"
          value={unitPrice}
          onChangeText={(t) => setUnitPrice(t.replace(/[^0-9.,]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0,00"
        />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: SPACING.md }}>
            <View style={{ flex: 1 }}>
              <Field
                label={`Kaç ${meta!.unit} aldın?`}
                suffix={meta!.unit}
                value={qty}
                onChangeText={(t) => setQty(t.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="2"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Kaçtan aldın? (birim)"
                suffix="₺"
                value={unitPrice}
                onChangeText={(t) => setUnitPrice(t.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="8.420"
              />
            </View>
          </View>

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
              Toplam tutar
            </AText>
            <AText weight="bold" tabular style={{ fontSize: 15.5, color: c.gold }}>
              {formatMoney(totalPaidMinor)}
            </AText>
          </View>
        </>
      )}

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>{debt.direction === 'owe' ? 'Hangi hesaptan ödendi?' : 'Hangi hesaba yattı?'}</FieldLabel>
        <ChipRow scroll>
          <Chip label="Hesaba işleme" active={accountId === null} onPress={() => setAccountId(null)} />
          {accounts.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              active={accountId === a.id}
              onPress={() => {
                tap();
                setAccountId(a.id);
              }}
            />
          ))}
        </ChipRow>
      </View>

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Tarih</FieldLabel>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface2,
            paddingHorizontal: 6,
            minHeight: 46,
          }}
        >
          <Pressable onPress={() => setDate((d) => addDaysISO(d, -1))} style={{ padding: 10 }}>
            <ChevronLeft size={17} color={c.text} />
          </Pressable>
          <AText weight="semibold" style={{ fontSize: 13.5 }}>
            {dayLabelTR(date, today)} · {formatDateTR(date)}
          </AText>
          <Pressable onPress={() => setDate((d) => addDaysISO(d, 1))} style={{ padding: 10 }}>
            <ChevronRight size={17} color={c.text} />
          </Pressable>
        </View>
      </View>

      <Field label="Not (opsiyonel)" value={note} onChangeText={setNote} placeholder="ör. Kuyumcukent'ten alındı" />
    </Sheet>
  );
}
