import { ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { TintIcon } from '@/components/ui/TintIcon';
import { dayLabelTR } from '@/domain/dates';
import type { Account, AccountKind, Transaction } from '@/domain/types';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

const KIND_ICON: Record<AccountKind, string> = { bank: 'Landmark', cash: 'Wallet', card: 'CreditCard' };
const KIND_LABEL: Record<AccountKind, string> = { bank: 'Banka', cash: 'Nakit', card: 'Kredi kartı' };

interface AccountCardProps {
  account: Account;
  balanceMinor: number;
  txCount?: number;
  recentTxs?: Transaction[];
  today?: string;
  expanded?: boolean;
  error?: string;
  onPress?: () => void;
  onOpenTx?: (txId: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function AccountCard({
  account,
  balanceMinor,
  txCount = 0,
  recentTxs = [],
  today = '',
  expanded = false,
  error,
  onPress,
  onOpenTx,
  onEdit,
  onDelete,
}: AccountCardProps) {
  const c = useColors();
  const accent = account.cardColor;

  return (
    <View>
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACING.md,
            paddingVertical: 12,
            borderLeftWidth: accent ? 4 : 0,
            borderLeftColor: accent ?? 'transparent',
            paddingLeft: accent ? 10 : 0,
            borderRadius: accent ? 6 : 0,
          }}
        >
          {accent ? (
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: `${accent}24`,
                borderWidth: 1,
                borderColor: `${accent}66`,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AText weight="bold" style={{ fontSize: 12, color: accent }}>
                {account.name.slice(0, 2).toUpperCase()}
              </AText>
            </View>
          ) : (
            <TintIcon name={KIND_ICON[account.kind]} colorKey={account.id} />
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <AText weight="semibold" style={{ fontSize: 14.5 }} numberOfLines={1}>
              {account.name}
            </AText>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              {KIND_LABEL[account.kind]} · {account.currency}
              {txCount > 0 ? ` · ${txCount} işlem` : ''}
            </AText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Money
              minor={balanceMinor}
              currency={account.currency}
              tone={balanceMinor < 0 ? 'neg' : 'default'}
              weight="bold"
              size={15}
            />
            {expanded ? (
              <ChevronDown size={14} color={c.gold} strokeWidth={2} />
            ) : (
              <ChevronRight size={14} color={c.muted} strokeWidth={1.8} />
            )}
          </View>
        </View>
      </Pressable>

      {expanded ? (
        <View style={{ gap: 8, marginBottom: 12 }}>
          {recentTxs.length > 0 ? (
            <View
              style={{
                gap: 6,
                padding: 10,
                borderRadius: RADIUS.md,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <AText weight="semibold" muted style={{ fontSize: 11.5 }}>
                Son hesap hareketleri
              </AText>
              {recentTxs.slice(0, 3).map((tx) => (
                <Pressable
                  key={tx.id}
                  onPress={() => onOpenTx?.(tx.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 3 }}
                >
                  <AText weight="medium" style={{ fontSize: 12.5, flex: 1 }} numberOfLines={1}>
                    {tx.note || tx.kind} · {today ? dayLabelTR(tx.occurredOn, today) : tx.occurredOn}
                  </AText>
                  <Money
                    minor={tx.kind === 'expense' ? -tx.amountMinor : tx.amountMinor}
                    signed={tx.kind !== 'transfer'}
                    tone={tx.kind === 'transfer' ? 'default' : 'auto'}
                    size={12.5}
                    weight="semibold"
                    decimals={false}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {onEdit ? (
              <View style={{ flex: 1 }}>
                <SecondaryButton
                  label="Düzenle"
                  small
                  icon={<Pencil size={13} color={c.text} />}
                  onPress={onEdit}
                />
              </View>
            ) : null}
            {onDelete ? (
              <View style={{ flex: 1 }}>
                <GoldButton
                  label="Hesabı sil"
                  variant="danger"
                  small
                  icon={<Trash2 size={14} color={c.neg} />}
                  onPress={onDelete}
                />
              </View>
            ) : null}
          </View>

          {error ? (
            <AText weight="medium" style={{ fontSize: 12, color: c.neg, textAlign: 'center' }}>
              {error}
            </AText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
