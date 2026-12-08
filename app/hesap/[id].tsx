import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, IconButton, ProgressBar } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import {
  accountMonthlySummary,
  buildAccountLedger,
  buildAccountStatementCsv,
  buildAccountStatementHtml,
  type AccountLedgerSource,
} from '@/domain/accountStatement';
import { addMonthsKey, dayLabelTR, formatMonthTR, monthKey, todayISO } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import type { AccountKind } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { exportFinancialReportPdf } from '@/lib/pdfReports';
import { exportAccountStatementCsv } from '@/lib/statementExport';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type LedgerFilter = 'all' | 'inflow' | 'outflow' | 'transfer' | 'asset_debt';

const KIND_LABEL: Record<AccountKind, string> = {
  bank: 'Banka Hesabı',
  cash: 'Nakit',
  card: 'Kredi Kartı',
};

const SOURCE_ICON: Record<AccountLedgerSource, string> = {
  income: 'Banknote',
  expense: 'ShoppingBag',
  transfer_in: 'ArrowDownLeft',
  transfer_out: 'ArrowUpRight',
  asset_buy: 'Coins',
  asset_sell: 'Coins',
  debt_pay: 'ArrowLeftRight',
  debt_collect: 'ArrowLeftRight',
};

export default function AccountDetailScreen() {
  const c = useColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const today = todayISO();
  const currentMonth = monthKey(today);

  const accounts = useAurum((s) => s.accounts);
  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const lots = useAurum((s) => s.lots);
  const debts = useAurum((s) => s.debts);
  const documents = useAurum((s) => s.documents);
  const prices = useAurum((s) => s.prices);
  const hidden = useAurum((s) => s.profile.hideBalances);

  const openAccount = useUi((s) => s.openAccount);
  const openAdd = useUi((s) => s.openAdd);
  const openTxDetail = useUi((s) => s.openTxDetail);
  const openDocumentUpload = useUi((s) => s.openDocumentUpload);
  const openDocumentPreview = useUi((s) => s.openDocumentPreview);
  const d = useDerived();

  const [month, setMonth] = useState<string>(currentMonth);
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const account = accounts.find((a) => a.id === id);

  const ledger = useMemo(() => {
    if (!account) return [];
    return buildAccountLedger(account, transactions, categories, accounts, lots, debts, documents);
  }, [account, transactions, categories, accounts, lots, debts, documents]);

  const activePeriod = showAllMonths ? 'all' : month;
  const periodSummary = useMemo(() => accountMonthlySummary(ledger, activePeriod), [ledger, activePeriod]);

  const filteredEntries = useMemo(() => {
    return ledger.filter((e) => {
      if (activePeriod !== 'all' && monthKey(e.occurredOn) !== activePeriod) return false;
      if (filter === 'inflow' && e.deltaMinor < 0) return false;
      if (filter === 'outflow' && e.deltaMinor >= 0) return false;
      if (filter === 'transfer' && e.source !== 'transfer_in' && e.source !== 'transfer_out') return false;
      if (
        filter === 'asset_debt' &&
        e.source !== 'asset_buy' &&
        e.source !== 'asset_sell' &&
        e.source !== 'debt_pay' &&
        e.source !== 'debt_collect'
      ) {
        return false;
      }
      return true;
    });
  }, [ledger, activePeriod, filter]);

  const linkedDocs = useMemo(() => {
    if (!account) return [];
    const accountTxIds = new Set(
      transactions
        .filter((t) => t.accountId === account.id || t.toAccountId === account.id)
        .map((t) => t.id),
    );
    return documents.filter((doc) => doc.transactionId && accountTxIds.has(doc.transactionId));
  }, [account, transactions, documents]);

  if (!account) {
    return (
      <Screen tabs={false} header={<DetailPageHeader title="Hesap bulunamadı" />}>
        <EmptyCard title="Hesap bulunamadı" text="Bu hesap silinmiş veya taşınmış olabilir.">
          <GoldButton label="Varlıklarıma dön" onPress={() => router.replace('/kasa')} />
        </EmptyCard>
      </Screen>
    );
  }

  const balanceMinor = d.balances[account.id] ?? account.openingBalanceMinor;
  const isCard = account.kind === 'card';
  const tryRate =
    account.currency === 'TRY' ? null : (prices[account.currency === 'USD' ? 'usd' : 'eur'] ?? 0);
  const tryEquivalentMinor =
    tryRate !== null ? Math.round((balanceMinor / 100) * tryRate) : null;

  const limitMinor = account.creditLimitMinor ?? 0;
  const usedCardDebtMinor = isCard && balanceMinor < 0 ? Math.abs(balanceMinor) : 0;
  const availableLimitMinor = isCard && limitMinor > 0 ? Math.max(0, limitMinor + balanceMinor) : null;
  const cardUtilPct = isCard && limitMinor > 0 ? Math.min(1, usedCardDebtMinor / limitMinor) : 0;

  const isCurrentMonth = month === currentMonth;
  const periodLabel = showAllMonths ? 'Tüm Zamanlar' : formatMonthTR(month);
  const canDelete = ledger.length === 0 && accounts.length > 1;

  const handleExportPdf = async () => {
    tap();
    setExportStatus(null);
    const html = buildAccountStatementHtml(
      account,
      filteredEntries,
      balanceMinor,
      periodSummary,
      periodLabel,
    );
    await exportFinancialReportPdf(html, `Aurum_${account.name}_${activePeriod}.pdf`);
    success();
    setExportStatus('PDF ekstre hazırlandı');
  };

  const handleExportCsv = async () => {
    tap();
    setExportStatus(null);
    const csv = buildAccountStatementCsv(account, filteredEntries);
    await exportAccountStatementCsv(csv, `aurum-${account.name}-${activePeriod}.csv`);
    success();
    setExportStatus('CSV dosyası indirildi');
  };

  const handleArchive = () => {
    tap();
    aurumStore.getState().toggleArchiveAccount(account.id);
    success();
  };

  const handleDelete = () => {
    if (!canDelete) return;
    tap();
    const ok = aurumStore.getState().deleteAccount(account.id);
    if (ok) {
      success();
      if (router.canGoBack()) router.back();
      else router.replace('/kasa');
    }
  };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title={account.name}
          subtitle={`${KIND_LABEL[account.kind]} · ${account.currency}`}
          statusBadge={account.archived ? 'Arşiv' : undefined}
          right={
            <IconButton accessibilityLabel="Hesabı düzenle" onPress={() => openAccount(account.id)}>
              <Pencil size={16} color={c.text} />
            </IconButton>
          }
        />
      }
    >
      {/* Hero Bakiye & Dönem Nakit Akışı */}
      <Panel padding={SPACING.base} gap={SPACING.md}>
        <View style={{ gap: 4 }}>
          <AText weight="medium" muted style={{ fontSize: 12 }}>
            {isCard
              ? balanceMinor < 0
                ? 'Güncel kart borcu'
                : 'Kart artı bakiyesi'
              : 'Kullanılabilir bakiye'}
          </AText>
          <Money
            minor={balanceMinor}
            currency={account.currency}
            size={34}
            weight="bold"
            tone={isCard && balanceMinor < 0 ? 'neg' : 'default'}
          />
          {tryEquivalentMinor !== null ? (
            <AText weight="medium" muted tabular style={{ fontSize: 12 }}>
              ≈ {formatMoney(tryEquivalentMinor, { decimals: false, hidden })} TL karşılığı
            </AText>
          ) : null}
        </View>

        {isCard && limitMinor > 0 ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Kullanılabilir limit
              </AText>
              <AText weight="semibold" tabular style={{ fontSize: 12 }}>
                {formatMoney(availableLimitMinor ?? 0, { currency: account.currency, decimals: false, hidden })} /{' '}
                {formatMoney(limitMinor, { currency: account.currency, decimals: false, hidden })}
              </AText>
            </View>
            <ProgressBar
              value={cardUtilPct}
              color={cardUtilPct > 0.8 ? c.neg : c.gold}
              height={5}
            />
          </View>
        ) : null}

        <View style={{ height: 1, backgroundColor: c.border }} />

        {/* Ay Seçici */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <IconButton
              accessibilityLabel="Önceki ay"
              size={30}
              onPress={() => {
                setShowAllMonths(false);
                setMonth((m) => addMonthsKey(m, -1));
              }}
            >
              <ChevronLeft size={15} color={c.text} />
            </IconButton>
            <AText weight="semibold" style={{ fontSize: 13.5, minWidth: 100, textAlign: 'center' }}>
              {periodLabel}
            </AText>
            <IconButton
              accessibilityLabel="Sonraki ay"
              size={30}
              onPress={() => {
                if (showAllMonths) {
                  setShowAllMonths(false);
                  return;
                }
                if (!isCurrentMonth) setMonth((m) => addMonthsKey(m, 1));
              }}
            >
              <ChevronRight size={15} color={c.text} style={{ opacity: !showAllMonths && isCurrentMonth ? 0.25 : 1 }} />
            </IconButton>
          </View>
          <Pressable
            onPress={() => setShowAllMonths((v) => !v)}
            style={({ pressed }) => ({
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: RADIUS.pill,
              backgroundColor: showAllMonths ? c.goldSoft : c.surface2,
              borderWidth: 1,
              borderColor: showAllMonths ? c.goldBorder : c.border,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <AText weight="semibold" style={{ fontSize: 11.5, color: showAllMonths ? c.gold : c.muted }}>
              Tümü
            </AText>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, gap: 3, paddingRight: SPACING.sm }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Giriş
            </AText>
            <Money minor={periodSummary.inflowMinor} currency={account.currency} tone="pos" weight="bold" size={14.5} decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingHorizontal: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Çıkış
            </AText>
            <Money minor={-periodSummary.outflowMinor} currency={account.currency} tone="neg" weight="bold" size={14.5} decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingLeft: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Net
            </AText>
            <Money minor={periodSummary.netMinor} currency={account.currency} tone="auto" signed weight="bold" size={14.5} decimals={false} />
          </View>
        </View>
      </Panel>

      {/* Kompakt Eylem Şeridi */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm, paddingRight: 16 }}>
        <Pressable
          onPress={() => void handleExportPdf()}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.goldSoft,
            borderWidth: 1,
            borderColor: c.goldBorder,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <FileDown size={14} color={c.gold} strokeWidth={2} />
          <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
            PDF Ekstre
          </AText>
        </Pressable>

        <Pressable
          onPress={() => void handleExportCsv()}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <Download size={14} color={c.text} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            CSV İndir
          </AText>
        </Pressable>

        <Pressable
          onPress={() => openAdd(isCard ? 'expense' : 'income')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <Plus size={14} color={c.pos} strokeWidth={2} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            İşlem Ekle
          </AText>
        </Pressable>

        <Pressable
          onPress={() => openDocumentUpload()}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <Paperclip size={14} color={c.muted} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Ekstre / Belge
          </AText>
        </Pressable>

        <Pressable
          onPress={handleArchive}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          {account.archived ? (
            <ArchiveRestore size={14} color={c.gold} strokeWidth={1.9} />
          ) : (
            <Archive size={14} color={c.muted} strokeWidth={1.9} />
          )}
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            {account.archived ? 'Arşivden Çıkar' : 'Arşivle'}
          </AText>
        </Pressable>

        {canDelete ? (
          <Pressable
            onPress={handleDelete}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 13,
              paddingVertical: 9,
              borderRadius: RADIUS.pill,
              backgroundColor: c.negSoft,
              borderWidth: 1,
              borderColor: c.neg + '44',
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <Trash2 size={14} color={c.neg} strokeWidth={1.9} />
            <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
              Sil
            </AText>
          </Pressable>
        ) : null}
      </ScrollView>

      {exportStatus ? (
        <AText weight="semibold" style={{ fontSize: 12, color: c.pos, marginTop: -8 }}>
          {exportStatus}
        </AText>
      ) : null}

      {/* Hesap Hareketleri & Koşan Bakiye */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title={`Hesap hareketleri (${filteredEntries.length})`} />

        <ChipRow scroll>
          {(
            [
              { key: 'all', label: 'Tümü' },
              { key: 'inflow', label: 'Giriş' },
              { key: 'outflow', label: 'Çıkış' },
              { key: 'transfer', label: 'Transfer' },
              { key: 'asset_debt', label: 'Altın & Borç' },
            ] as const
          ).map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ChipRow>

        {filteredEntries.length === 0 ? (
          <EmptyCard
            title="Bu dönemde hareket yok"
            text="Seçilen dönem veya filtrede hesap hareketi bulunmuyor."
          />
        ) : (
          <Panel padding={4}>
            {filteredEntries.map((entry, idx) => (
              <View key={entry.id} style={{ paddingHorizontal: SPACING.md }}>
                {idx > 0 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
                <Pressable
                  disabled={!entry.txId}
                  onPress={() => entry.txId && openTxDetail(entry.txId)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACING.md,
                    paddingVertical: 12,
                    opacity: pressed && entry.txId ? 0.74 : 1,
                  })}
                >
                  <TintIcon
                    name={SOURCE_ICON[entry.source]}
                    color={entry.deltaMinor >= 0 ? c.pos : c.neg}
                    box={38}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <AText weight="semibold" style={{ fontSize: 14, flexShrink: 1 }} numberOfLines={1}>
                        {entry.title}
                      </AText>
                      {entry.attachmentCount > 0 ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            paddingHorizontal: 6,
                            paddingVertical: 1.5,
                            borderRadius: RADIUS.pill,
                            backgroundColor: c.surface2,
                          }}
                        >
                          <Paperclip size={10} color={c.muted} />
                          <AText weight="semibold" tabular muted style={{ fontSize: 10 }}>
                            {entry.attachmentCount}
                          </AText>
                        </View>
                      ) : null}
                    </View>
                    <AText weight="medium" muted style={{ fontSize: 11.5 }} numberOfLines={1}>
                      {dayLabelTR(entry.occurredOn, today)} · {entry.subtitle}
                    </AText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Money
                      minor={entry.deltaMinor}
                      currency={account.currency}
                      tone="auto"
                      signed
                      weight="bold"
                      size={14}
                    />
                    <AText weight="medium" muted tabular style={{ fontSize: 10.5 }}>
                      {formatMoney(entry.runningBalanceMinor, { currency: account.currency, hidden })}
                    </AText>
                  </View>
                </Pressable>
              </View>
            ))}
          </Panel>
        )}
      </View>

      {/* İlişkili Belgeler */}
      {linkedDocs.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`İlişkili belgeler (${linkedDocs.length})`} />
          <View style={{ gap: SPACING.sm }}>
            {linkedDocs.map((doc) => {
              const tx = transactions.find((t) => t.id === doc.transactionId);
              return (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  today={today}
                  linkedTx={tx}
                  onPress={() => openDocumentPreview(doc.id)}
                />
              );
            })}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
