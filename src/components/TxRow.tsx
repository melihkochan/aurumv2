import { Paperclip, Repeat } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { TintIcon } from '@/components/ui/TintIcon';
import { dayLabelTR } from '@/domain/dates';
import type { Account, Category, Transaction } from '@/domain/types';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';

interface TxRowProps {
  tx: Transaction;
  categories: readonly Category[];
  accounts: readonly Account[];
  today: string;
  showDay?: boolean;
  attachmentCount?: number;
}

/** Kompakt işlem satırı (ikon + başlık + ek/kesinti rozeti + tutar). */
export function TxRow({
  tx,
  categories,
  accounts,
  today,
  showDay = false,
  attachmentCount = 0,
}: TxRowProps) {
  const c = useColors();
  const cat = categories.find((x) => x.id === tx.categoryId);
  const acc = accounts.find((a) => a.id === tx.accountId);
  const toAcc = accounts.find((a) => a.id === tx.toAccountId);

  const isTransfer = tx.kind === 'transfer';
  const icon = isTransfer ? 'Repeat' : (cat?.icon ?? (tx.kind === 'income' ? 'Banknote' : 'Circle'));
  const title = tx.note || tx.subcategory || (isTransfer ? 'Transfer' : cat?.name) || (tx.kind === 'income' ? 'Gelir' : 'Gider');
  const subtitle = isTransfer
    ? `${acc?.name ?? '—'} → ${toAcc?.name ?? '—'}`
    : [cat?.name, tx.subcategory, acc?.name].filter(Boolean).join(' · ');
  const planned = tx.status === 'planned';
  const dedCount = tx.deductions?.length ?? 0;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, opacity: planned ? 0.6 : 1 }}>
      <TintIcon name={icon} colorKey={isTransfer ? 'transfer' : (tx.categoryId ?? tx.kind)} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <AText weight="semibold" style={{ fontSize: 14, flexShrink: 1 }} numberOfLines={1}>
            {title}
          </AText>
          {dedCount > 0 ? (
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 1.5,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <AText weight="semibold" style={{ fontSize: 10.5, color: c.gold }}>
                {dedCount} kesinti
              </AText>
            </View>
          ) : null}
          {attachmentCount > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 1.5,
                borderRadius: RADIUS.pill,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <Paperclip size={10} color={c.gold} />
              <AText weight="semibold" style={{ fontSize: 10.5, color: c.text }}>
                {attachmentCount}
              </AText>
            </View>
          ) : null}
          {tx.recurringId ? <Repeat size={11} color={c.muted} /> : null}
        </View>
        <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
          {showDay ? `${dayLabelTR(tx.occurredOn, today)} · ` : ''}
          {planned ? 'Planlı · ' : ''}
          {subtitle}
        </AText>
      </View>
      <Money
        minor={tx.kind === 'expense' ? -tx.amountMinor : tx.amountMinor}
        signed={tx.kind !== 'transfer'}
        tone={isTransfer ? 'default' : 'auto'}
        weight="bold"
        size={14}
      />
    </View>
  );
}

export const TransactionRow = TxRow;

export function Divider({ inset = 50 }: { inset?: number }) {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.border, marginLeft: inset }} />;
}
