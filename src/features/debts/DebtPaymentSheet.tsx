import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { todayISO } from '@/domain/dates';
import { computeHoldings, summarizeDebt } from '@/domain/engine';
import { ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity, parseAmountToMinor } from '@/domain/money';
import type { DebtPaymentSource } from '@/domain/types';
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
  const editingPaymentId = useUi((s) => s.editingDebtPaymentId);
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);

  const debts = useAurum((s) => s.debts);
  const accounts = useAurum((s) => s.accounts);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const lots = useAurum((s) => s.lots);
  const prices = useAurum((s) => s.prices);

  const debt = debts.find((d) => d.id === debtId);
  const editingPayment =
    debt && editingPaymentId ? debt.payments.find((p) => p.id === editingPaymentId) : undefined;
  const today = todayISO();

  const [qty, setQty] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [paymentSource, setPaymentSource] = useState<DebtPaymentSource>('none');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !debt) return;
    setError('');
    if (editingPayment) {
      setQty(debt.unit === 'TRY' ? '1' : String(editingPayment.quantity).replace('.', ','));
      setUnitPrice(priceToInput(editingPayment.unitPriceMinor));
      const src: DebtPaymentSource =
        editingPayment.paymentSource ?? (editingPayment.fundingAccountId ? 'account' : 'none');
      setPaymentSource(src);
      setAccountId(editingPayment.fundingAccountId ?? activeAccounts[0]?.id ?? null);
      setDate(editingPayment.occurredOn);
      setNote(editingPayment.note ?? '');
      return;
    }

    setQty(debt.unit === 'TRY' ? '1' : '');
    setUnitPrice(debt.unit === 'TRY' ? '' : priceToInput(prices[debt.unit]));
    setPaymentSource('none');
    setAccountId(activeAccounts[0]?.id ?? accounts[0]?.id ?? null);
    setDate(todayISO());
    setNote('');
  }, [visible, debt, editingPayment, prices, activeAccounts, accounts]);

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

  const rawHeldQty = !isTry
    ? computeHoldings(lots).find((h) => h.assetKey === debt.unit)?.quantity ?? 0
    : 0;
  const availablePortfolioQty =
    editingPayment?.paymentSource === 'portfolio' && debt.direction === 'owe'
      ? rawHeldQty + editingPayment.quantity
      : rawHeldQty;

  const remainingLabel = isTry
    ? formatMoney(summary.remainingAmount)
    : `${formatQuantity(summary.remainingAmount)} ${meta!.unit}`;

  const submit = () => {
    setError('');
    if (!isTry && qtyNum <= 0) return setError('Kaç adet / gram olduğunu gir.');
    if (priceMinor <= 0) return setError(isTry ? 'Ödenen tutarı gir.' : 'Birim fiyat (kaçtan alındı) gir.');

    const resolvedSource: DebtPaymentSource = isTry
      ? accountId
        ? 'account'
        : 'none'
      : paymentSource;

    if (resolvedSource === 'account' && !accountId) {
      return setError('Ödeme için bir hesap seç.');
    }
    if (resolvedSource === 'portfolio' && !isTry && debt.direction === 'owe' && qtyNum > availablePortfolioQty + 1e-9) {
      return setError(`Portföyünde sadece ${formatQuantity(availablePortfolioQty)} ${meta!.unit} ${meta!.short} var.`);
    }

    const payload = {
      quantity: qtyNum,
      unitPriceMinor: priceMinor,
      occurredOn: date,
      paymentSource: resolvedSource,
      fundingAccountId: resolvedSource === 'account' ? (accountId ?? undefined) : undefined,
      note: note.trim() || undefined,
    };

    if (editingPayment) {
      aurumStore.getState().updateDebtPayment(debt.id, editingPayment.id, payload);
      Keyboard.dismiss();
      success();
      showToast('Ödeme kaydı güncellendi');
      return close();
    }

    aurumStore.getState().addDebtPayment(debt.id, payload);
    Keyboard.dismiss();
    success();
    showToast(
      resolvedSource === 'portfolio'
        ? debt.direction === 'owe'
          ? 'Portföyden düşülüp borç ödendi'
          : 'Tahsilat portföye eklendi'
        : 'Ödeme kaydedildi',
    );
    close();
  };

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label={editingPayment ? 'Değişiklikleri kaydet' : 'Kaydet'} onPress={submit} />
    </>
  );

  return (
    <Sheet
      visible={visible}
      title={
        editingPayment
          ? 'Ödemeyi düzenle'
          : debt.direction === 'owe'
            ? 'Ödeme / Alım gir'
            : 'Tahsilat gir'
      }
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
                label={`Kaç ${meta!.unit}?`}
                suffix={meta!.unit}
                value={qty}
                onChangeText={(t) => setQty(t.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="2"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Birim fiyat"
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
              Toplam değer
            </AText>
            <AText weight="bold" tabular style={{ fontSize: 15.5, color: c.gold }}>
              {formatMoney(totalPaidMinor)}
            </AText>
          </View>
        </>
      )}

      {!isTry ? (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>{debt.direction === 'owe' ? 'Ödeme yöntemi' : 'Tahsilat nereye?'}</FieldLabel>
          <Segmented
            options={[
              { key: 'portfolio', label: debt.direction === 'owe' ? 'Portföyden düş' : 'Portföye ekle' },
              { key: 'account', label: debt.direction === 'owe' ? 'Hesaptan öde' : 'Hesaba yatır' },
              { key: 'none', label: 'Hesaba işleme' },
            ]}
            value={paymentSource}
            onChange={(next) => {
              tap();
              setPaymentSource(next);
            }}
          />

          {paymentSource === 'portfolio' ? (
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: RADIUS.sm,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <AText weight="medium" muted style={{ fontSize: 12, lineHeight: 17 }}>
                {debt.direction === 'owe'
                  ? `Elindeki ${meta!.short} portföyünden (${formatQuantity(availablePortfolioQty)} ${meta!.unit}) düşülür; banka hesabından ikinci kez para kesilmez.`
                  : `Aldığın ${meta!.short} doğrudan portföyüne eklenir; banka hesabına nakit girişi yazılmaz.`}
              </AText>
            </View>
          ) : null}

          {paymentSource === 'account' ? (
            <ChipRow scroll>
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
          ) : null}
        </View>
      ) : (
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
      )}

      <DatePickerField
        label="Tarih"
        value={date}
        onChange={(next) => next && setDate(next)}
        presetMode="past"
      />

      <Field label="Not (opsiyonel)" value={note} onChangeText={setNote} placeholder="ör. Kuyumcukent'ten alındı" />
    </Sheet>
  );
}
