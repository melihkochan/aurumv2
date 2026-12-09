import { Plus, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, Switch, TextInput, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel, Segmented } from '@/components/ui/Controls';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { iconFor } from '@/components/ui/TintIcon';
import { getSubcategoriesForCategory } from '@/domain/categories';
import { todayISO } from '@/domain/dates';
import { computeGrossFromNet, computeHoldings } from '@/domain/engine';
import { ASSET_ORDER, ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity, parseAmountToMinor } from '@/domain/money';
import type { AssetKey, LotSide, TransactionDeduction, TransactionLineItem } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { uid } from '@/store/createAurumStore';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi, type AddMode } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { FONT_FAMILY } from '@/theme/typography';

const DEDUCTION_PRESETS = ['İcra', 'SGK / Vergi', 'BES', 'Avans'] as const;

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

function minorToInput(minor: number | undefined): string {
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
  const editingTxId = useUi((s) => s.editingTxId);
  const editingLotId = useUi((s) => s.editingLotId);
  const close = useUi((s) => s.close);
  const openAdd = useUi((s) => s.openAdd);
  const showToast = useUi((s) => s.showToast);

  const accounts = useAurum((s) => s.accounts);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const categories = useAurum((s) => s.categories);
  const transactions = useAurum((s) => s.transactions);
  const lots = useAurum((s) => s.lots);
  const prices = useAurum((s) => s.prices);
  const customSubcategories = useAurum((s) => s.profile.customSubcategories);

  const editingTx = useMemo(
    () => (editingTxId ? transactions.find((t) => t.id === editingTxId) : undefined),
    [editingTxId, transactions],
  );
  const editingLot = useMemo(
    () => (editingLotId ? lots.find((l) => l.id === editingLotId) : undefined),
    [editingLotId, lots],
  );
  const isEditing = Boolean(editingTx || editingLot);

  const effectiveMode: AddMode = editingLot
    ? 'asset'
    : editingTx
      ? editingTx.kind
      : mode;

  const today = todayISO();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [customSubOpen, setCustomSubOpen] = useState(false);
  const [customSubInput, setCustomSubInput] = useState('');
  const [lineItemsOpen, setLineItemsOpen] = useState(false);
  const [lineItems, setLineItems] = useState<TransactionLineItem[]>([]);
  const [itemLabel, setItemLabel] = useState('');
  const [itemAmount, setItemAmount] = useState('');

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
    () => categories.filter((cat) => cat.kind === (effectiveMode === 'income' ? 'income' : 'expense')),
    [categories, effectiveMode],
  );

  const availableSubcategories = useMemo(
    () => getSubcategoriesForCategory(categoryId, customSubcategories),
    [categoryId, customSubcategories],
  );

  useEffect(() => {
    if (!visible) return;
    setError('');
    setRepeat(false);
    setInstallments('');
    setCustomSubOpen(false);
    setCustomSubInput('');
    setItemLabel('');
    setItemAmount('');
    setDeductionsOpen(false);
    setDedLabel('İcra');
    setDedAmount('');

    if (editingLot) {
      setAssetKey(editingLot.assetKey);
      setSide(editingLot.side);
      setQty(String(editingLot.quantity).replace('.', ','));
      setUnitPrice(minorToInput(editingLot.unitPriceMinor));
      setFunding(editingLot.fundingAccountId ?? null);
      setDate(editingLot.occurredOn);
      setNote(editingLot.note ?? '');
      return;
    }

    if (editingTx) {
      setAmount(minorToInput(editingTx.amountMinor));
      setNote(editingTx.note ?? '');
      setCategoryId(editingTx.categoryId ?? '');
      setSubcategory(editingTx.subcategory ?? '');
      setLineItems(editingTx.lineItems ?? []);
      setLineItemsOpen(Boolean(editingTx.lineItems && editingTx.lineItems.length > 0));
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId ?? activeAccounts[1]?.id ?? accounts[0]?.id ?? '');
      setDate(editingTx.occurredOn);
      setDeductions(editingTx.deductions ?? []);
      return;
    }

    setAmount('');
    setNote('');
    setSubcategory('');
    setLineItems([]);
    setLineItemsOpen(false);
    setDate(todayISO());
    setQty('');
    const initialAsset = addAssetKey ?? 'quarterGold';
    setSide(addAssetSide ?? 'buy');
    setAssetKey(initialAsset);
    setUnitPrice(minorToInput(prices[initialAsset]));
    setFunding(null);
    setDeductions([]);
    setAccountId(activeAccounts[0]?.id ?? accounts[0]?.id ?? '');
    setToAccountId(activeAccounts[1]?.id ?? accounts[1]?.id ?? accounts[0]?.id ?? '');
    setCategoryId(kindCategories[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, editingTxId, editingLotId]);

  useEffect(() => {
    if (!visible || isEditing) return;
    setCategoryId(kindCategories[0]?.id ?? '');
    setSubcategory('');
    setLineItems([]);
    setLineItemsOpen(false);
    setError('');
    setRepeat(false);
  }, [visible, mode, kindCategories, isEditing]);

  const pickAsset = (key: AssetKey) => {
    setAssetKey(key);
    setUnitPrice(minorToInput(prices[key]));
  };

  const qtyNum = Number(qty.replace(',', '.')) || 0;
  const unitMinor = parseAmountToMinor(unitPrice);
  const lotTotal = Math.round(qtyNum * unitMinor);
  const heldQtyRaw = computeHoldings(lots).find((h) => h.assetKey === assetKey)?.quantity ?? 0;
  const heldQty =
    editingLot && editingLot.assetKey === assetKey && editingLot.side === 'sell'
      ? heldQtyRaw + editingLot.quantity
      : heldQtyRaw;

  const isFuture = date > today;
  const lineItemsTotal = lineItems.reduce((s, x) => s + x.amountMinor, 0);

  const submit = () => {
    const store = aurumStore.getState();
    setError('');

    if (effectiveMode === 'asset') {
      if (qtyNum <= 0) return setError('Miktar gir.');
      if (unitMinor <= 0) return setError('Birim fiyat gir.');
      if (side === 'sell' && qtyNum > heldQty + 1e-9) {
        return setError(`Elinde sadece ${formatQuantity(heldQty)} ${ASSETS[assetKey].unit} var.`);
      }
      if (editingLot) {
        store.updateLot(editingLot.id, {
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
        showToast('Varlık kaydı güncellendi');
        return close();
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

    const parsedAmount = parseAmountToMinor(amount);
    const amountMinor = parsedAmount > 0 ? parsedAmount : effectiveMode === 'expense' ? lineItemsTotal : 0;
    if (amountMinor <= 0) return setError('Tutar gir.');
    if (!accountId) return setError('Hesap seç.');

    if (effectiveMode === 'transfer') {
      if (!toAccountId || toAccountId === accountId) return setError('Farklı iki hesap seç.');
      if (editingTx) {
        store.updateTransaction(editingTx.id, {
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
        showToast('Transfer güncellendi');
        return close();
      }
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

    const kind = effectiveMode === 'income' ? 'income' : 'expense';
    const catName = kindCategories.find((x) => x.id === categoryId)?.name ?? (kind === 'income' ? 'Gelir' : 'Gider');
    const hasDeductions = kind === 'income' && deductions.length > 0;
    const { grossMinor } = hasDeductions
      ? computeGrossFromNet(amountMinor, deductions)
      : { grossMinor: amountMinor };

    if (editingTx) {
      store.updateTransaction(editingTx.id, {
        kind,
        amountMinor,
        grossMinor: hasDeductions ? grossMinor : undefined,
        deductions: hasDeductions ? deductions : undefined,
        accountId,
        categoryId: categoryId || undefined,
        subcategory: kind === 'expense' ? (subcategory.trim() || undefined) : undefined,
        lineItems: kind === 'expense' && lineItems.length > 0 ? lineItems : undefined,
        note: note.trim() || undefined,
        occurredOn: date,
        status: isFuture ? 'planned' : 'done',
      });
      Keyboard.dismiss();
      success();
      showToast('İşlem güncellendi');
      return close();
    }

    if (repeat) {
      const n = Number(installments);
      store.addRecurring({
        kind,
        name: note.trim() || subcategory.trim() || catName,
        amountMinor,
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
        amountMinor,
        grossMinor: hasDeductions ? grossMinor : undefined,
        deductions: hasDeductions ? deductions : undefined,
        accountId,
        categoryId: categoryId || undefined,
        subcategory: kind === 'expense' ? (subcategory.trim() || undefined) : undefined,
        lineItems: kind === 'expense' && lineItems.length > 0 ? lineItems : undefined,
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
  const incomeCalc = computeGrossFromNet(rawIncomeMinor, deductions);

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
  const sheetTitle = editingLot
    ? 'Varlık kaydını düzenle'
    : editingTx
      ? 'İşlemi düzenle'
      : TITLES[effectiveMode];

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label={isEditing ? 'Değişiklikleri kaydet' : 'Kaydet'} onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title={sheetTitle} onClose={close} footer={footer}>
      {!isEditing ? <Segmented options={MODES} value={effectiveMode} onChange={(m) => openAdd(m)} /> : null}

      {effectiveMode !== 'asset' ? (
        <View
          style={{
            alignItems: 'center',
            paddingVertical: SPACING.md,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
            gap: 4,
          }}
        >
          {effectiveMode === 'income' ? (
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Hesaba yatan net tutar
            </AText>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <AText weight="bold" style={{ fontSize: 28, color: c.muted }}>
              ₺
            </AText>
            <TextInput
              value={amount}
              onChangeText={(t) => setAmount(cleanNumber(t))}
              keyboardType="decimal-pad"
              returnKeyType="done"
              placeholder={effectiveMode === 'expense' && lineItemsTotal > 0 ? minorToInput(lineItemsTotal) : '0'}
              placeholderTextColor={c.placeholder}
              accessibilityLabel="Tutar"
              style={
                {
                  width: amountWidth,
                  fontSize: 40,
                  letterSpacing: -1,
                  textAlign: 'center',
                  color: effectiveMode === 'income' ? c.pos : effectiveMode === 'expense' ? c.text : c.gold,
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

      {effectiveMode === 'expense' || effectiveMode === 'income' ? (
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
                    setSubcategory('');
                  }}
                />
              );
            })}
          </ChipRow>
        </View>
      ) : null}

      {/* Alt Kategori / Kalem (Fatura -> Su, İnternet; Market -> Ekmek, Kola...) */}
      {effectiveMode === 'expense' && categoryId ? (
        <View style={{ gap: SPACING.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <FieldLabel>Alt kalem (opsiyonel)</FieldLabel>
            <Pressable
              onPress={() => {
                tap();
                setCustomSubOpen((v) => !v);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Plus size={12} color={c.gold} />
              <AText weight="semibold" style={{ fontSize: 11.5, color: c.gold }}>
                Özel alt kalem
              </AText>
            </Pressable>
          </View>
          <ChipRow scroll>
            {availableSubcategories.map((sub) => (
              <Chip
                key={sub}
                label={sub}
                active={subcategory === sub}
                onPress={() => {
                  tap();
                  setSubcategory((cur) => (cur === sub ? '' : sub));
                }}
              />
            ))}
          </ChipRow>
          {customSubOpen ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Yeni alt kalem"
                  value={customSubInput}
                  onChangeText={setCustomSubInput}
                  placeholder="ör. Kola, Fiber İnternet"
                />
              </View>
              <GoldButton
                label="Ekle"
                small
                variant="soft"
                onPress={() => {
                  const clean = customSubInput.trim();
                  if (!clean) return;
                  tap();
                  aurumStore.getState().addCustomSubcategory(categoryId, clean);
                  setSubcategory(clean);
                  setCustomSubInput('');
                  setCustomSubOpen(false);
                }}
              />
            </View>
          ) : null}

          {/* Tek İşlem İçinde Ürün / Kalem Kırılımı */}
          <View style={{ gap: 8, marginTop: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                Ürün / fiş kalemleri ({lineItems.length})
              </AText>
              <Pressable
                onPress={() => {
                  tap();
                  setLineItemsOpen((v) => !v);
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
                  {lineItemsOpen ? 'Gizle' : 'Kalem ekle'}
                </AText>
              </Pressable>
            </View>

            {lineItems.length > 0 ? (
              <View
                style={{
                  gap: 6,
                  padding: 12,
                  borderRadius: RADIUS.md,
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                {lineItems.map((li) => (
                  <View key={li.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <AText weight="semibold" style={{ fontSize: 13, flex: 1 }}>
                      {li.label}
                    </AText>
                    <AText weight="semibold" tabular style={{ fontSize: 13 }}>
                      {formatMoney(li.amountMinor, { decimals: false })}
                    </AText>
                    <Pressable onPress={() => setLineItems((prev) => prev.filter((x) => x.id !== li.id))} style={{ padding: 4 }}>
                      <Trash2 size={13} color={c.neg} />
                    </Pressable>
                  </View>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6, borderTopWidth: 1, borderTopColor: c.border }}>
                  <AText weight="medium" muted style={{ fontSize: 12 }}>
                    Kalem toplamı
                  </AText>
                  <AText weight="bold" tabular style={{ fontSize: 13, color: c.gold }}>
                    {formatMoney(lineItemsTotal)}
                  </AText>
                </View>
              </View>
            ) : null}

            {lineItemsOpen ? (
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
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1.3 }}>
                    <Field label="Ürün / kalem" value={itemLabel} onChangeText={setItemLabel} placeholder="ör. Kola, Ekmek" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Fiyat"
                      suffix="₺"
                      value={itemAmount}
                      onChangeText={(t) => setItemAmount(cleanNumber(t))}
                      keyboardType="decimal-pad"
                      placeholder="55"
                    />
                  </View>
                </View>
                <GoldButton
                  label="Kaleme ekle"
                  small
                  variant="soft"
                  onPress={() => {
                    const m = parseAmountToMinor(itemAmount);
                    const lbl = itemLabel.trim();
                    if (!lbl || m <= 0) return;
                    tap();
                    setLineItems((prev) => [...prev, { id: uid('li'), label: lbl, amountMinor: m }]);
                    setItemLabel('');
                    setItemAmount('');
                  }}
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {effectiveMode === 'income' ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Kesintiler (bilgi amaçlı — net tutardan düşülmez)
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
                <AText weight="semibold" muted style={{ fontSize: 12.5 }}>
                  Kesintisiz normal maaş
                </AText>
                <AText weight="bold" tabular style={{ fontSize: 13.5, color: c.gold }}>
                  {formatMoney(incomeCalc.grossMinor)}
                </AText>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.pos }}>
                  Hesaba yatan net
                </AText>
                <AText weight="bold" tabular style={{ fontSize: 14, color: c.pos }}>
                  {formatMoney(rawIncomeMinor)}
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

      {effectiveMode === 'transfer' ? (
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
      ) : effectiveMode === 'asset' ? (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>{side === 'buy' ? 'Hangi hesaptan ödendi?' : 'Hangi hesaba yattı?'}</FieldLabel>
          <AccountChips value={funding} onChange={setFunding} allowNone />
        </View>
      ) : (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>{effectiveMode === 'income' ? 'Hangi hesaba?' : 'Hangi hesaptan?'}</FieldLabel>
          <AccountChips value={accountId} onChange={(id) => setAccountId(id ?? '')} />
        </View>
      )}

      <DatePickerField
        label="Tarih"
        value={date}
        onChange={(next) => next && setDate(next)}
        presetMode="past"
        hint={
          isFuture && effectiveMode !== 'asset' && !repeat
            ? 'Gelecek tarihli — planlı olarak kaydedilir, tarihi gelince hesaba işler.'
            : undefined
        }
      />

      <Field
        label={effectiveMode === 'asset' ? 'Not (opsiyonel)' : repeat ? 'Ad (ör. Maaş, Kira, Telefon taksiti)' : 'Not (opsiyonel)'}
        value={note}
        onChangeText={setNote}
        placeholder={effectiveMode === 'asset' ? 'Kuyumcu, banka…' : 'Açıklama'}
      />

      {!isEditing && (effectiveMode === 'expense' || effectiveMode === 'income') ? (
        <View style={{ gap: SPACING.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="semibold" style={{ fontSize: 14 }}>
                Her ay tekrarla
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                {effectiveMode === 'income' ? 'Maaş gibi düzenli gelirler' : 'Kira, fatura, taksit gibi düzenli giderler'}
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
