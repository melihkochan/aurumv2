import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, Switch, TextInput, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { iconFor } from '@/components/ui/TintIcon';
import { addDaysISO, dayLabelTR, formatDateTR, todayISO } from '@/domain/dates';
import { computeHoldings, computeNetFromDeductions } from '@/domain/engine';
import { ASSET_ORDER, ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity, parseAmountToMinor } from '@/domain/money';
import type { AssetKey, LotSide, TransactionDeduction } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { uid } from '@/store/createAurumStore';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi, type AddMode } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { FONT_FAMILY } from '@/theme/typography';

const DEDUCTION_PRESETS = ['İcra', 'BES', 'Avans', 'Vergi'] as const;

const MODES: ReadonlyArray<{ key: AddMode; label: string }> = [
  { key: 'expense', label: 'Gider' },
  { key: 'income', label: 'Gelir' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'asset', label: 'Altın/Döviz' },
];

const TITLES: Record<AddMode, string> = {
  expense: 'Gider ekle',
  income: 'Gelir ekle',
  transfer: 'Hesaplar arası transfer',
  asset: 'Altın / Döviz işlemi',
};

function priceToInput(minor: number | undefined): string {
  if (!minor) return '';
  return (minor / 100).toFixed(2).replace('.', ',');
}

function cleanNumber(s: string): string {
  return s.replace(/[^0-9.,]/g, '');
}

export function AddSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'add';
  const mode = useUi((s) => s.addMode);
  const addAssetKey = useUi((s) => s.addAssetKey);
  const addAssetSide = useUi((s) => s.addAssetSide);
  const close = useUi((s) => s.close);
  const openAdd = useUi((s) => s.openAdd);
  const showToast = useUi((s) => s.showToast);

  const accounts = useAurum((s) => s.accounts);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const categories = useAurum((s) => s.categories);
  const prices = useAurum((s) => s.prices);
  const lots = useAurum((s) => s.lots);

  const today = todayISO();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(today);
  const [repeat, setRepeat] = useState(false);
  const [installments, setInstallments] = useState('');
  const [assetKey, setAssetKey] = useState<AssetKey>('quarterGold');
  const [side, setSide] = useState<LotSide>('buy');
  const [qty, setQty] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [funding, setFunding] = useState<string | null>(null);
  const [deductionsOpen, setDeductionsOpen] = useState(false);
  const [deductions, setDeductions] = useState<TransactionDeduction[]>([]);
  const [dedLabel, setDedLabel] = useState('İcra');
  const [dedAmount, setDedAmount] = useState('');
  const [error, setError] = useState('');

  const kindCategories = useMemo(
    () => categories.filter((cat) => cat.kind === (mode === 'income' ? 'income' : 'expense')),
    [categories, mode],
  );

  useEffect(() => {
    if (!visible) return;
    setAmount('');
    setNote('');
    setDate(todayISO());
    setRepeat(false);
    setInstallments('');
    setQty('');
    setSide('buy');
    setFunding(null);
    setDeductionsOpen(false);
    setDeductions([]);
    setDedLabel('İcra');
    setDedAmount('');
    setError('');
    setAccountId(activeAccounts[0]?.id ?? accounts[0]?.id ?? '');
    setToAccountId(activeAccounts[1]?.id ?? accounts[1]?.id ?? accounts[0]?.id ?? '');
    const initialAsset = addAssetKey ?? 'quarterGold';
    setSide(addAssetSide ?? 'buy');
    setAssetKey(initialAsset);
    setUnitPrice(priceToInput(prices[initialAsset]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    setCategoryId(kindCategories[0]?.id ?? '');
    setError('');
    setRepeat(false);
  }, [visible, mode, kindCategories]);

  const pickAsset = (key: AssetKey) => {
    setAssetKey(key);
    setUnitPrice(priceToInput(prices[key]));
  };

  const qtyNum = Number(qty.replace(',', '.')) || 0;
  const unitMinor = parseAmountToMinor(unitPrice);
  const lotTotal = Math.round(qtyNum * unitMinor);
  const heldQty = computeHoldings(lots).find((h) => h.assetKey === assetKey)?.quantity ?? 0;

  const isFuture = date > today;

  const submit = () => {
    const store = aurumStore.getState();
    setError('');

    if (mode === 'asset') {
      if (qtyNum <= 0) return setError('Miktar gir.');
      if (unitMinor <= 0) return setError('Birim fiyat gir.');
      if (side === 'sell' && qtyNum > heldQty + 1e-9) {
        return setError(`Elinde sadece ${formatQuantity(heldQty)} ${ASSETS[assetKey].unit} var.`);
      }
      store.addLot({
        assetKey,
        side,
        quantity: qtyNum,
        unitPriceMinor: unitMinor,
        occurredOn: date,
        note: note.trim() || undefined,
        fundingAccountId: funding ?? undefined,
      });
      Keyboard.dismiss();
      success();
      showToast('Varlık işlemi kaydedildi');
      return close();
    }

    const amountMinor = parseAmountToMinor(amount);
    if (amountMinor <= 0) return setError('Tutar gir.');
    if (!accountId) return setError('Hesap seç.');

    if (mode === 'transfer') {
      if (!toAccountId || toAccountId === accountId) return setError('Farklı iki hesap seç.');
      store.addTransaction({
        kind: 'transfer',
        amountMinor,
        accountId,
        toAccountId,
        note: note.trim() || undefined,
        occurredOn: date,
        status: isFuture ? 'planned' : 'done',
      });
      Keyboard.dismiss();
      success();
      showToast('Transfer kaydedildi');
      return close();
    }

    const kind = mode === 'income' ? 'income' : 'expense';
    const catName = kindCategories.find((x) => x.id === categoryId)?.name ?? (kind === 'income' ? 'Gelir' : 'Gider');
    const hasDeductions = kind === 'income' && deductions.length > 0;
    const { netMinor } = hasDeductions
      ? computeNetFromDeductions(amountMinor, deductions)
      : { netMinor: amountMinor };

    if (repeat) {
      const n = Number(installments);
      store.addRecurring({
        kind,
        name: note.trim() || catName,
        amountMinor: netMinor,
        accountId,
        categoryId: categoryId || undefined,
        frequency: 'monthly',
        dayOfMonth: Number(date.slice(8, 10)),
        startOn: date,
        installmentsTotal: n > 1 ? Math.floor(n) : undefined,
      });
    } else {
      store.addTransaction({
        kind,
        amountMinor: netMinor,
        grossMinor: hasDeductions ? amountMinor : undefined,
        deductions: hasDeductions ? deductions : undefined,
        accountId,
        categoryId: categoryId || undefined,
        note: note.trim() || undefined,
        occurredOn: date,
        status: isFuture ? 'planned' : 'done',
      });
    }
    Keyboard.dismiss();
    success();
    showToast(
      repeat
        ? 'Tekrarlayan plan eklendi'
        : isFuture
          ? 'Planlı işlem kaydedildi'
          : kind === 'income'
            ? 'Gelir kaydedildi'
            : 'Gider kaydedildi',
    );
    close();
  };

  const rawIncomeMinor = parseAmountToMinor(amount);
  const incomeCalc = computeNetFromDeductions(rawIncomeMinor, deductions);

  const AccountChips = ({
    value,
    onChange,
    allowNone,
  }: {
    value: string | null;
    onChange: (id: string | null) => void;
    allowNone?: boolean;
  }) => (
    <ChipRow scroll>
      {allowNone ? <Chip label="Hesaba işleme" active={value === null} onPress={() => onChange(null)} /> : null}
      {accounts.map((a) => (
        <Chip
          key={a.id}
          label={a.name}
          active={value === a.id}
          onPress={() => {
            tap();
            onChange(a.id);
          }}
        />
      ))}
    </ChipRow>
  );

  const amountWidth = Math.min(250, Math.max(84, (amount || '0').length * 26 + 24));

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
    <Sheet visible={visible} title={TITLES[mode]} onClose={close} footer={footer}>
      <Segmented options={MODES} value={mode} onChange={(m) => openAdd(m)} />

      {mode !== 'asset' ? (
        <View
          style={{
            alignItems: 'center',
            paddingVertical: SPACING.md,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <AText weight="bold" style={{ fontSize: 28, color: c.muted }}>
              ₺
            </AText>
            <TextInput
              value={amount}
              onChangeText={(t) => setAmount(cleanNumber(t))}
              keyboardType="decimal-pad"
              returnKeyType="done"
              placeholder="0"
              placeholderTextColor={c.placeholder}
              accessibilityLabel="Tutar"
              style={
                {
                  width: amountWidth,
                  fontSize: 40,
                  letterSpacing: -1,
                  textAlign: 'center',
                  color: mode === 'income' ? c.pos : mode === 'expense' ? c.text : c.gold,
                  fontFamily: FONT_FAMILY.bold,
                  fontVariant: ['tabular-nums'],
                  ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
                } as never
              }
            />
          </View>
        </View>
      ) : (
        <View style={{ gap: SPACING.md }}>
          <Segmented
            options={[
              { key: 'buy', label: 'Alış' },
              { key: 'sell', label: 'Satış' },
            ]}
            value={side}
            onChange={setSide}
          />
          <ChipRow>
            {ASSET_ORDER.map((k) => (
              <Chip key={k} label={ASSETS[k].short} active={assetKey === k} onPress={() => pickAsset(k)} />
            ))}
          </ChipRow>
          <View style={{ flexDirection: 'row', gap: SPACING.md }}>
            <View style={{ flex: 1 }}>
              <Field
                label={`Miktar (${ASSETS[assetKey].unit})`}
                value={qty}
                onChangeText={(t) => setQty(cleanNumber(t))}
                keyboardType="decimal-pad"
                placeholder="0"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Birim fiyat"
                suffix="₺"
                value={unitPrice}
                onChangeText={(t) => setUnitPrice(cleanNumber(t))}
                keyboardType="decimal-pad"
                placeholder="0,00"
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
              Toplam {side === 'sell' ? '(elde edilen)' : '(ödenen)'}
            </AText>
            <AText weight="bold" tabular style={{ fontSize: 15.5, color: c.gold }}>
              {formatMoney(lotTotal)}
            </AText>
          </View>
          {side === 'sell' ? (
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Elinde: {formatQuantity(heldQty)} {ASSETS[assetKey].unit}
            </AText>
          ) : null}
        </View>
      )}

      {mode === 'expense' || mode === 'income' ? (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>Kategori</FieldLabel>
          <ChipRow>
            {kindCategories.map((cat) => {
              const Icon = iconFor(cat.icon);
              const active = categoryId === cat.id;
              return (
                <Chip
                  key={cat.id}
                  label={cat.name}
                  active={active}
                  icon={<Icon size={14} color={active ? c.gold : c.muted} />}
                  onPress={() => {
                    tap();
                    setCategoryId(cat.id);
                  }}
                />
              );
            })}
          </ChipRow>
        </View>
      ) : null}

      {mode === 'income' ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Kesintiler (İcra, BES, Avans...)
            </AText>
            <Pressable
              onPress={() => {
                tap();
                setDeductionsOpen((v) => !v);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <Plus size={12} color={c.gold} />
              <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
                {deductionsOpen ? 'Gizle' : 'Kesinti ekle'}
              </AText>
            </Pressable>
          </View>

          {deductions.length > 0 ? (
            <View
              style={{
                gap: 8,
                padding: 12,
                borderRadius: RADIUS.md,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              {deductions.map((d) => (
                <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <AText weight="semibold" style={{ fontSize: 13, flex: 1 }}>
                    {d.label}
                  </AText>
                  <AText weight="semibold" tabular style={{ fontSize: 13, color: c.neg }}>
                    -{formatMoney(d.amountMinor, { decimals: false })}
                  </AText>
                  <Pressable onPress={() => setDeductions((prev) => prev.filter((x) => x.id !== d.id))} style={{ padding: 4 }}>
                    <Trash2 size={13} color={c.neg} />
                  </Pressable>
                </View>
              ))}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                }}
              >
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                  Hesaba yatan net
                </AText>
                <AText weight="bold" tabular style={{ fontSize: 14, color: c.pos }}>
                  {formatMoney(incomeCalc.netMinor)}
                </AText>
              </View>
            </View>
          ) : null}

          {deductionsOpen ? (
            <View
              style={{
                gap: 10,
                padding: 12,
                borderRadius: RADIUS.md,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <ChipRow>
                {DEDUCTION_PRESETS.map((p) => (
                  <Chip key={p} label={p} active={dedLabel === p} onPress={() => setDedLabel(p)} />
                ))}
              </ChipRow>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Ad" value={dedLabel} onChangeText={setDedLabel} placeholder="İcra" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Tutar"
                    suffix="₺"
                    value={dedAmount}
                    onChangeText={(t) => setDedAmount(cleanNumber(t))}
                    keyboardType="decimal-pad"
                    placeholder="0"
                  />
                </View>
              </View>
              <GoldButton
                label="Listeye ekle"
                small
                variant="soft"
                onPress={() => {
                  const m = parseAmountToMinor(dedAmount);
                  if (m <= 0) return;
                  tap();
                  setDeductions((prev) => [...prev, { id: uid('ded'), label: dedLabel.trim() || 'Kesinti', amountMinor: m }]);
                  setDedAmount('');
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {mode === 'transfer' ? (
        <>
          <View style={{ gap: SPACING.sm }}>
            <FieldLabel>Nereden</FieldLabel>
            <AccountChips value={accountId} onChange={(id) => setAccountId(id ?? '')} />
          </View>
          <View style={{ gap: SPACING.sm }}>
            <FieldLabel>Nereye</FieldLabel>
            <AccountChips value={toAccountId} onChange={(id) => setToAccountId(id ?? '')} />
          </View>
        </>
      ) : mode === 'asset' ? (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>{side === 'buy' ? 'Hangi hesaptan ödendi?' : 'Hangi hesaba yattı?'}</FieldLabel>
          <AccountChips value={funding} onChange={setFunding} allowNone />
        </View>
      ) : (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>{mode === 'income' ? 'Hangi hesaba?' : 'Hangi hesaptan?'}</FieldLabel>
          <AccountChips value={accountId} onChange={(id) => setAccountId(id ?? '')} />
        </View>
      )}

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
          <Pressable onPress={() => setDate((d) => addDaysISO(d, -1))} accessibilityLabel="Önceki gün" style={{ padding: 10 }}>
            <ChevronLeft size={17} color={c.text} />
          </Pressable>
          <Pressable onPress={() => setDate(todayISO())} style={{ alignItems: 'center' }}>
            <AText weight="semibold" style={{ fontSize: 13.5 }}>
              {dayLabelTR(date, today)} · {formatDateTR(date)}
            </AText>
          </Pressable>
          <Pressable onPress={() => setDate((d) => addDaysISO(d, 1))} accessibilityLabel="Sonraki gün" style={{ padding: 10 }}>
            <ChevronRight size={17} color={c.text} />
          </Pressable>
        </View>
        {isFuture && mode !== 'asset' && !repeat ? (
          <AText weight="medium" muted style={{ fontSize: 12 }}>
            Gelecek tarihli — planlı olarak kaydedilir, tarihi gelince hesaba işler.
          </AText>
        ) : null}
      </View>

      <Field
        label={mode === 'asset' ? 'Not (opsiyonel)' : repeat ? 'Ad (ör. Maaş, Kira, Telefon taksiti)' : 'Not (opsiyonel)'}
        value={note}
        onChangeText={setNote}
        placeholder={mode === 'asset' ? 'Kuyumcu, banka…' : 'Açıklama'}
      />

      {mode === 'expense' || mode === 'income' ? (
        <View style={{ gap: SPACING.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="semibold" style={{ fontSize: 14 }}>
                Her ay tekrarla
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                {mode === 'income' ? 'Maaş gibi düzenli gelirler' : 'Kira, fatura, taksit gibi düzenli giderler'}
              </AText>
            </View>
            <Switch value={repeat} onValueChange={setRepeat} trackColor={{ false: c.surface3, true: c.gold }} thumbColor="#FFFFFF" />
          </View>
          {repeat ? (
            <Field
              label="Taksit sayısı (boş = süresiz)"
              value={installments}
              onChangeText={(t) => setInstallments(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="ör. 8"
            />
          ) : null}
        </View>
      ) : null}

    </Sheet>
  );
}
