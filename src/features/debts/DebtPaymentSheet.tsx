import { Check, Coins } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { formatDateTR, todayISO } from '@/domain/dates';
import { computeHoldings, summarizeDebt, valueHoldings } from '@/domain/engine';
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
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const debtUnit = debt?.unit;
  const isTryDebt = !debtUnit || debtUnit === 'TRY';

  const valuedPortfolio = useMemo(
    () =>
      valueHoldings(
        computeHoldings(lots).filter((h) => h.quantity > 1e-6),
        prices,
      ),
    [lots, prices],
  );
  const totalPortfolioMinor = useMemo(
    () => valuedPortfolio.reduce((sum, h) => sum + h.marketValueMinor, 0),
    [valuedPortfolio],
  );
  const rawHeldQty = !isTryDebt && debtUnit
    ? valuedPortfolio.find((h) => h.assetKey === debtUnit)?.quantity ?? 0
    : 0;
  const matchingBuyLots = useMemo(() => {
    if (isTryDebt || !debtUnit) return [];
    return [...lots]
      .filter((l) => l.assetKey === debtUnit && l.side === 'buy')
      .sort((a, b) =>
        a.occurredOn === b.occurredOn ? b.createdAt.localeCompare(a.createdAt) : b.occurredOn.localeCompare(a.occurredOn),
      );
  }, [lots, debtUnit, isTryDebt]);

  useEffect(() => {
    if (!visible || !debt) return;
    setError('');
    setSelectedLotId(null);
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
    setPaymentSource(debt.unit !== 'TRY' && debt.direction === 'owe' && rawHeldQty > 0 ? 'portfolio' : 'none');
    setAccountId(activeAccounts[0]?.id ?? accounts[0]?.id ?? null);
    setDate(todayISO());
    setNote('');
  }, [visible, debt, editingPayment, prices, activeAccounts, accounts, rawHeldQty]);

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
            <View style={{ gap: SPACING.sm }}>
              {/* Tüm Varlıklar Özeti */}
              <View
                style={{
                  padding: 12,
                  borderRadius: RADIUS.md,
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Coins size={14} color={c.gold} />
                    <AText weight="bold" style={{ fontSize: 12.5 }}>
                      Portföyündeki Varlıklar
                    </AText>
                  </View>
                  <AText weight="bold" tabular style={{ fontSize: 12.5, color: c.gold }}>
                    Toplam {formatMoney(totalPortfolioMinor, { decimals: false })}
                  </AText>
                </View>

                {valuedPortfolio.length === 0 ? (
                  <AText weight="medium" muted style={{ fontSize: 12, lineHeight: 17 }}>
                    Portföyünde henüz aktif altın veya döviz varlığı yok. Altın aldığında veya hesabından ödeme seçtiğinde burada listelenir.
                  </AText>
                ) : (
                  <View style={{ gap: 6 }}>
                    {valuedPortfolio.map((h) => {
                      const hm = ASSETS[h.assetKey];
                      const isTarget = h.assetKey === debt.unit;
                      return (
                        <View
                          key={h.assetKey}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: RADIUS.sm,
                            backgroundColor: isTarget ? c.goldSoft : c.surface,
                            borderWidth: 1,
                            borderColor: isTarget ? c.goldBorder : c.border,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <AText weight={isTarget ? 'bold' : 'semibold'} style={{ fontSize: 12.5, color: isTarget ? c.gold : c.text }}>
                              {hm.name}: {formatQuantity(h.quantity)} {hm.unit}
                            </AText>
                            <AText weight="medium" muted style={{ fontSize: 11 }}>
                              Ort. maliyet {formatMoney(h.avgCostMinor, { decimals: false })}
                            </AText>
                          </View>
                          <AText weight="bold" tabular style={{ fontSize: 12.5 }}>
                            {formatMoney(h.marketValueMinor, { decimals: false })}
                          </AText>
                        </View>
                      );
                    })}
                  </View>
                )}

                {debt.direction === 'owe' && availablePortfolioQty <= 0 ? (
                  <AText weight="semibold" style={{ fontSize: 11.5, color: c.warning, lineHeight: 16 }}>
                    Elinde {meta!.name} bulunmuyor. Kuyumcu/bankadan yeni aldıysan yukarıdan &ldquo;Hesaptan öde&rdquo;yi seçebilirsin.
                  </AText>
                ) : debt.direction === 'owe' ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <AText weight="medium" muted style={{ fontSize: 11.5, flex: 1 }}>
                      Banka bakiyenden tekrar düşülmez.
                    </AText>
                    <Pressable
                      onPress={() => {
                        tap();
                        const fillQty = Math.min(summary.remainingAmount, availablePortfolioQty);
                        setQty(String(fillQty).replace('.', ','));
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: RADIUS.pill,
                        backgroundColor: c.goldSoft,
                        borderWidth: 1,
                        borderColor: c.goldBorder,
                      }}
                    >
                      <AText weight="bold" style={{ fontSize: 11.5, color: c.gold }}>
                        {formatQuantity(Math.min(summary.remainingAmount, availablePortfolioQty))} {meta!.unit} doldur
                      </AText>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* İlgili varlığın alış kayıtlarından tek tıkla seçim */}
              {debt.direction === 'owe' && matchingBuyLots.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <AText weight="semibold" muted style={{ fontSize: 11.5 }}>
                    Alış kayıtlarından seç (dokununca adet & fiyat dolar)
                  </AText>
                  {matchingBuyLots.slice(0, 6).map((l) => {
                    const selected = selectedLotId === l.id;
                    const accName = l.fundingAccountId
                      ? accounts.find((a) => a.id === l.fundingAccountId)?.name
                      : undefined;
                    return (
                      <Pressable
                        key={l.id}
                        onPress={() => {
                          tap();
                          setSelectedLotId(l.id);
                          const usable = availablePortfolioQty > 0 ? availablePortfolioQty : l.quantity;
                          const pickQty = Math.min(l.quantity, Math.max(0.0001, usable), summary.remainingAmount || l.quantity);
                          setQty(String(Number(pickQty.toFixed(4))).replace('.', ','));
                          setUnitPrice(priceToInput(l.unitPriceMinor));
                          if (l.note && !note.trim()) setNote(`${l.note} portföyünden`);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          paddingHorizontal: 11,
                          paddingVertical: 9,
                          borderRadius: RADIUS.sm,
                          backgroundColor: selected ? c.goldSoft : c.surface2,
                          borderWidth: 1,
                          borderColor: selected ? c.goldBorder : c.border,
                        }}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <AText weight="semibold" style={{ fontSize: 12.5, color: selected ? c.gold : c.text }}>
                            {formatQuantity(l.quantity)} {meta!.unit} · {formatMoney(l.unitPriceMinor, { decimals: false })}
                          </AText>
                          <AText weight="medium" muted style={{ fontSize: 11 }}>
                            {formatDateTR(l.occurredOn)}
                            {accName ? ` · ${accName}` : ''}
                            {l.note ? ` · ${l.note}` : ''}
                          </AText>
                        </View>
                        {selected ? <Check size={15} color={c.gold} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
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
