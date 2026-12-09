import { FilePlus2, FileText, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { TintIcon } from '@/components/ui/TintIcon';
import { formatDateTR, formatMonthTR, monthKey, todayISO } from '@/domain/dates';
import { computeGrossFromNet } from '@/domain/engine';
import { formatMoney, parseAmountToMinor } from '@/domain/money';
import type { TransactionDeduction } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { uid } from '@/store/createAurumStore';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

const DEDUCTION_PRESETS = ['İcra kesintisi', 'SGK / Vergi', 'BES', 'Avans'] as const;

export function TxDetailSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'tx-detail';
  const txId = useUi((s) => s.selectedTxId);
  const close = useUi((s) => s.close);
  const openEditTx = useUi((s) => s.openEditTx);
  const openDocumentUpload = useUi((s) => s.openDocumentUpload);
  const openDocumentPreview = useUi((s) => s.openDocumentPreview);

  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const accounts = useAurum((s) => s.accounts);
  const documents = useAurum((s) => s.documents);
  const hidden = useAurum((s) => s.profile.hideBalances);

  const tx = transactions.find((t) => t.id === txId);
  const [dedLabel, setDedLabel] = useState('İcra kesintisi');
  const [dedAmount, setDedAmount] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDedLabel('İcra kesintisi');
    setDedAmount('');
    setAddOpen(false);
  }, [visible, txId]);

  if (!tx) {
    return (
      <Sheet visible={visible} title="İşlem detayı" onClose={close}>
        <AText weight="medium" muted style={{ fontSize: 13 }}>
          İşlem bulunamadı.
        </AText>
      </Sheet>
    );
  }

  const cat = categories.find((x) => x.id === tx.categoryId);
  const acc = accounts.find((a) => a.id === tx.accountId);
  const toAcc = accounts.find((a) => a.id === tx.toAccountId);
  const isIncome = tx.kind === 'income';
  const isTransfer = tx.kind === 'transfer';
  const attachedDocs = documents.filter((d) => d.transactionId === tx.id);
  const today = todayISO();

  const deductions = tx.deductions ?? [];
  const netMinor = tx.amountMinor;
  const { totalDeductionsMinor, grossMinor } = computeGrossFromNet(netMinor, deductions);

  const handleAddDeduction = () => {
    const amountMinor = parseAmountToMinor(dedAmount);
    if (amountMinor <= 0) return;
    const next: TransactionDeduction[] = [
      ...deductions,
      { id: uid('ded'), label: dedLabel.trim() || 'Kesinti', amountMinor },
    ];
    aurumStore.getState().updateTransactionDeductions(tx.id, netMinor, next);
    success();
    setDedAmount('');
    setAddOpen(false);
  };

  const handleRemoveDeduction = (dedId: string) => {
    tap();
    const next = deductions.filter((d) => d.id !== dedId);
    aurumStore.getState().updateTransactionDeductions(tx.id, netMinor, next);
  };

  const handleOpenSalarySlipUpload = () => {
    tap();
    openDocumentUpload({
      transactionId: tx.id,
      defaultCategory: 'salary_slip',
      defaultTitle: `${formatMonthTR(monthKey(tx.occurredOn))} Maaş Bordrosu`,
    });
  };

  const handleOpenGeneralAttachment = () => {
    tap();
    openDocumentUpload({
      transactionId: tx.id,
      defaultCategory: tx.categoryId === 'rent' ? 'rent_agreement' : 'receipt',
      defaultTitle: tx.note ? `${tx.note} Belgesi` : undefined,
    });
  };

  return (
    <Sheet visible={visible} title={tx.note || tx.subcategory || cat?.name || 'İşlem detayı'} onClose={close}>
      {/* Hero Özet */}
      <Panel gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
          <TintIcon
            name={isTransfer ? 'Repeat' : (cat?.icon ?? (isIncome ? 'Banknote' : 'Circle'))}
            colorKey={isTransfer ? 'transfer' : (tx.categoryId ?? tx.kind)}
            box={44}
            size={19}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <AText weight="bold" style={{ fontSize: 16 }}>
                {tx.note || tx.subcategory || cat?.name || (isIncome ? 'Gelir' : isTransfer ? 'Transfer' : 'Gider')}
              </AText>
              {tx.subcategory ? (
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: RADIUS.pill,
                    backgroundColor: c.goldSoft,
                    borderWidth: 1,
                    borderColor: c.goldBorder,
                  }}
                >
                  <AText weight="semibold" style={{ fontSize: 11, color: c.gold }}>
                    {tx.subcategory}
                  </AText>
                </View>
              ) : null}
            </View>
            <AText weight="medium" muted style={{ fontSize: 12.5 }}>
              {formatDateTR(tx.occurredOn)} ·{' '}
              {isTransfer ? `${acc?.name ?? '—'} → ${toAcc?.name ?? '—'}` : [cat?.name, acc?.name].filter(Boolean).join(' · ')}
            </AText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Money
            minor={tx.kind === 'expense' ? -tx.amountMinor : tx.amountMinor}
            signed={tx.kind !== 'transfer'}
            tone={isTransfer ? 'default' : 'auto'}
            size={30}
            weight="bold"
          />
          <SecondaryButton
            label="Düzenle"
            small
            icon={<Pencil size={13} color={c.text} />}
            onPress={() => {
              tap();
              openEditTx(tx.id);
            }}
          />
        </View>
      </Panel>

      {/* Ürün / Fiş Kalemleri */}
      {tx.lineItems && tx.lineItems.length > 0 ? (
        <Panel gap={SPACING.sm}>
          <AText weight="bold" style={{ fontSize: 15 }}>
            Ürün / Kalem Dökümü ({tx.lineItems.length})
          </AText>
          {tx.lineItems.map((li) => (
            <View
              key={li.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: RADIUS.sm,
                backgroundColor: c.surface2,
              }}
            >
              <AText weight="semibold" style={{ fontSize: 13.5 }}>
                {li.label}
              </AText>
              <Money minor={-li.amountMinor} tone="neg" signed size={13.5} weight="bold" />
            </View>
          ))}
        </Panel>
      ) : null}

      {/* Maaş & Kesinti Dökümü */}
      {isIncome ? (
        <Panel gap={SPACING.md}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AText weight="bold" style={{ fontSize: 15 }}>
              Kesinti dökümü
            </AText>
            <Pressable
              onPress={() => {
                tap();
                setAddOpen((v) => !v);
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
                {addOpen ? 'Kapat' : 'Kesinti ekle'}
              </AText>
            </Pressable>
          </View>

          {deductions.length > 0 ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AText weight="medium" muted style={{ fontSize: 13 }}>
                  Kesintisiz normal maaş
                </AText>
                <Money minor={grossMinor} size={14} weight="semibold" />
              </View>
              <ProgressBar value={grossMinor > 0 ? netMinor / grossMinor : 1} color={c.pos} height={6} />

              <View style={{ gap: 8 }}>
                {deductions.map((d) => {
                  const pct = grossMinor > 0 ? Math.round((d.amountMinor / grossMinor) * 100) : 0;
                  return (
                    <View
                      key={d.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: RADIUS.md,
                        backgroundColor: c.surface2,
                      }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <AText weight="semibold" style={{ fontSize: 13.5 }}>
                          {d.label}
                        </AText>
                        <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                          Normal maaşın %{pct} kadarı
                        </AText>
                      </View>
                      <Money minor={-d.amountMinor} tone="neg" signed size={14} weight="semibold" />
                      <Pressable onPress={() => handleRemoveDeduction(d.id)} accessibilityLabel="Kesintiyi kaldır" style={{ padding: 6 }}>
                        <Trash2 size={14} color={c.neg} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                }}
              >
                <View>
                  <AText weight="bold" style={{ fontSize: 13 }}>
                    Hesaba yatan net (değişmez)
                  </AText>
                  <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                    Toplam kesinti: {formatMoney(totalDeductionsMinor, { decimals: false, hidden })}
                  </AText>
                </View>
                <Money minor={netMinor} tone="pos" weight="bold" size={18} />
              </View>
            </>
          ) : (
            <AText weight="medium" muted style={{ fontSize: 12.5, lineHeight: 18 }}>
              İcra, BES, avans veya SGK kesintisini bilgi amaçlı ekleyebilirsin; girdiğin net tutar düşmez.
            </AText>
          )}

          {addOpen ? (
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
              <FieldLabel>Kesinti türü</FieldLabel>
              <ChipRow>
                {DEDUCTION_PRESETS.map((p) => (
                  <Chip key={p} label={p} active={dedLabel === p} onPress={() => setDedLabel(p)} />
                ))}
              </ChipRow>
              <Field label="Açıklama" value={dedLabel} onChangeText={setDedLabel} placeholder="ör. İcra, Avans" />
              <Field
                label="Kesilen tutar"
                suffix="₺"
                value={dedAmount}
                onChangeText={(t) => setDedAmount(t.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="0,00"
              />
              <GoldButton label="Kesintiyi ekle" small onPress={handleAddDeduction} />
            </View>
          ) : null}
        </Panel>
      ) : null}

      {/* Belgeler & Ekler */}
      <Panel gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Paperclip size={15} color={c.gold} />
            <AText weight="bold" style={{ fontSize: 15 }}>
              Ekli Belgeler ({attachedDocs.length})
            </AText>
          </View>
        </View>

        {attachedDocs.length > 0 ? (
          <View style={{ gap: SPACING.sm }}>
            {attachedDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                doc={doc}
                today={today}
                compact
                onPress={() => openDocumentPreview(doc.id)}
              />
            ))}
          </View>
        ) : (
          <AText weight="medium" muted style={{ fontSize: 12.5 }}>
            {isIncome
              ? 'Bu gelire maaş bordrosu (PDF / görsel) veya dekont ekleyebilirsin.'
              : 'Bu işleme fiş, fatura veya dekont ekleyebilirsin.'}
          </AText>
        )}

        <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
          {isIncome ? (
            <View style={{ flex: 1 }}>
              <GoldButton
                label="Bordro Ekle"
                small
                variant="soft"
                icon={<FileText size={14} color={c.gold} />}
                onPress={handleOpenSalarySlipUpload}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label="Belge / Fiş Ekle"
              small
              icon={<FilePlus2 size={14} color={c.text} />}
              onPress={handleOpenGeneralAttachment}
            />
          </View>
        </View>
      </Panel>

      <GoldButton
        label="İşlemi sil"
        variant="danger"
        icon={<Trash2 size={15} color={c.neg} />}
        onPress={() => {
          aurumStore.getState().deleteTransaction(tx.id);
          close();
        }}
      />
    </Sheet>
  );
}
