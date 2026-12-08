import { formatDateTR, monthKey, todayISO } from './dates';
import { lotTotalMinor } from './engine';
import { ASSETS } from './market';
import { formatMoney, formatQuantity } from './money';
import type {
  Account,
  AssetLot,
  Category,
  DebtRecord,
  ISODate,
  Transaction,
  VaultDocument,
} from './types';

export type AccountLedgerSource =
  | 'income'
  | 'expense'
  | 'transfer_in'
  | 'transfer_out'
  | 'asset_buy'
  | 'asset_sell'
  | 'debt_pay'
  | 'debt_collect';

export interface AccountLedgerEntry {
  id: string;
  source: AccountLedgerSource;
  title: string;
  subtitle: string;
  categoryName: string;
  occurredOn: ISODate;
  createdAt: string;
  deltaMinor: number;
  runningBalanceMinor: number;
  txId?: string;
  attachmentCount: number;
}

export interface AccountPeriodSummary {
  inflowMinor: number;
  outflowMinor: number;
  netMinor: number;
  count: number;
}

const KIND_LABELS: Record<Account['kind'], string> = {
  bank: 'Banka Hesabı',
  cash: 'Nakit',
  card: 'Kredi Kartı',
};

const SOURCE_LABELS: Record<AccountLedgerSource, string> = {
  income: 'Gelir',
  expense: 'Gider',
  transfer_in: 'Gelen Transfer',
  transfer_out: 'Giden Transfer',
  asset_buy: 'Varlık Alışı',
  asset_sell: 'Varlık Satışı',
  debt_pay: 'Borç Ödemesi',
  debt_collect: 'Alacak Tahsilatı',
};

export function buildAccountLedger(
  account: Account,
  transactions: readonly Transaction[],
  categories: readonly Category[],
  accounts: readonly Account[],
  lots: readonly AssetLot[],
  debts: readonly DebtRecord[],
  documents: readonly VaultDocument[],
): AccountLedgerEntry[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const docCounts = new Map<string, number>();
  for (const d of documents) {
    if (d.transactionId) {
      docCounts.set(d.transactionId, (docCounts.get(d.transactionId) ?? 0) + 1);
    }
  }

  const raw: Omit<AccountLedgerEntry, 'runningBalanceMinor'>[] = [];

  for (const tx of transactions) {
    if (tx.status !== 'done') continue;
    const amt = Math.max(0, tx.amountMinor);
    const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name ?? 'Diğer' : '';

    if (tx.kind === 'income' && tx.accountId === account.id) {
      raw.push({
        id: tx.id,
        source: 'income',
        title: tx.note || catName || 'Gelir',
        subtitle: catName || 'Gelir',
        categoryName: catName || 'Gelir',
        occurredOn: tx.occurredOn,
        createdAt: tx.createdAt,
        deltaMinor: amt,
        txId: tx.id,
        attachmentCount: docCounts.get(tx.id) ?? 0,
      });
    } else if (tx.kind === 'expense' && tx.accountId === account.id) {
      raw.push({
        id: tx.id,
        source: 'expense',
        title: tx.note || catName || 'Gider',
        subtitle: catName || 'Gider',
        categoryName: catName || 'Gider',
        occurredOn: tx.occurredOn,
        createdAt: tx.createdAt,
        deltaMinor: -amt,
        txId: tx.id,
        attachmentCount: docCounts.get(tx.id) ?? 0,
      });
    } else if (tx.kind === 'transfer') {
      if (tx.accountId === account.id) {
        const targetName = tx.toAccountId ? accMap.get(tx.toAccountId)?.name ?? 'Hesap' : 'Hesap';
        raw.push({
          id: `${tx.id}:out`,
          source: 'transfer_out',
          title: tx.note || `${targetName} hesabına transfer`,
          subtitle: `→ ${targetName}`,
          categoryName: 'Transfer',
          occurredOn: tx.occurredOn,
          createdAt: tx.createdAt,
          deltaMinor: -amt,
          txId: tx.id,
          attachmentCount: docCounts.get(tx.id) ?? 0,
        });
      }
      if (tx.toAccountId === account.id) {
        const fromName = accMap.get(tx.accountId)?.name ?? 'Hesap';
        raw.push({
          id: `${tx.id}:in`,
          source: 'transfer_in',
          title: tx.note || `${fromName} hesabından transfer`,
          subtitle: `← ${fromName}`,
          categoryName: 'Transfer',
          occurredOn: tx.occurredOn,
          createdAt: tx.createdAt,
          deltaMinor: amt,
          txId: tx.id,
          attachmentCount: docCounts.get(tx.id) ?? 0,
        });
      }
    }
  }

  for (const lot of lots) {
    if (lot.fundingAccountId !== account.id) continue;
    const total = Math.max(0, lotTotalMinor(lot));
    const assetMeta = ASSETS[lot.assetKey];
    const isBuy = lot.side === 'buy';
    raw.push({
      id: `lot:${lot.id}`,
      source: isBuy ? 'asset_buy' : 'asset_sell',
      title: `${assetMeta.name} ${isBuy ? 'alışı' : 'satışı'}`,
      subtitle: `${formatQuantity(lot.quantity)} ${assetMeta.unit}`,
      categoryName: assetMeta.group === 'gold' ? 'Altın' : 'Döviz',
      occurredOn: lot.occurredOn,
      createdAt: lot.createdAt,
      deltaMinor: isBuy ? -total : total,
      attachmentCount: 0,
    });
  }

  for (const debt of debts) {
    for (const p of debt.payments) {
      if (p.fundingAccountId !== account.id) continue;
      const paid = Math.max(0, p.totalPaidMinor);
      const isOwed = debt.direction === 'owed';
      const unitLabel = debt.unit === 'TRY' ? '' : ` · ${formatQuantity(p.quantity)} ${ASSETS[debt.unit].short}`;
      raw.push({
        id: `dp:${p.id}`,
        source: isOwed ? 'debt_collect' : 'debt_pay',
        title: `${debt.personName} (${isOwed ? 'Tahsilat' : 'Borç ödemesi'})`,
        subtitle: `${p.note || (isOwed ? 'Alacak tahsilatı' : 'Borç ödemesi')}${unitLabel}`,
        categoryName: isOwed ? 'Alacak' : 'Borç',
        occurredOn: p.occurredOn,
        createdAt: p.createdAt,
        deltaMinor: isOwed ? paid : -paid,
        attachmentCount: 0,
      });
    }
  }

  // Kronolojik artan sırayla koşan bakiye hesapla, sonra UI için yeniden eskiye çevir.
  raw.sort((a, b) =>
    a.occurredOn === b.occurredOn
      ? a.createdAt.localeCompare(b.createdAt)
      : a.occurredOn.localeCompare(b.occurredOn),
  );

  let running = account.openingBalanceMinor;
  const ascending: AccountLedgerEntry[] = raw.map((item) => {
    running += item.deltaMinor;
    return { ...item, runningBalanceMinor: running };
  });

  return ascending.reverse();
}

export function accountMonthlySummary(
  ledger: readonly AccountLedgerEntry[],
  month: string | 'all',
): AccountPeriodSummary {
  let inflowMinor = 0;
  let outflowMinor = 0;
  let count = 0;
  for (const entry of ledger) {
    if (month !== 'all' && monthKey(entry.occurredOn) !== month) continue;
    if (entry.deltaMinor >= 0) inflowMinor += entry.deltaMinor;
    else outflowMinor += Math.abs(entry.deltaMinor);
    count += 1;
  }
  return {
    inflowMinor,
    outflowMinor,
    netMinor: inflowMinor - outflowMinor,
    count,
  };
}

function csvCell(val: string): string {
  if (val.includes(';') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function buildAccountStatementCsv(
  account: Account,
  entries: readonly AccountLedgerEntry[],
): string {
  const lines = [
    ['Tarih', 'Tür', 'Açıklama', 'Kategori', 'Tutar', 'Bakiye'].map(csvCell).join(';'),
  ];
  for (const e of entries) {
    lines.push(
      [
        e.occurredOn,
        SOURCE_LABELS[e.source],
        e.title,
        e.categoryName,
        formatMoney(e.deltaMinor, { currency: account.currency, signed: true }),
        formatMoney(e.runningBalanceMinor, { currency: account.currency }),
      ]
        .map(csvCell)
        .join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildAccountStatementHtml(
  account: Account,
  entries: readonly AccountLedgerEntry[],
  currentBalanceMinor: number,
  summary: AccountPeriodSummary,
  periodLabel: string,
): string {
  const cur = account.currency;
  const rows =
    entries.length === 0
      ? `<tr><td colspan="5" style="text-align:center;padding:18px;color:#6B4426;">Bu dönemde hesap hareketi bulunmuyor.</td></tr>`
      : entries
          .map((e) => {
            const color = e.deltaMinor >= 0 ? '#1E7A56' : '#B83B3B';
            return `<tr>
              <td>${escapeHtml(formatDateTR(e.occurredOn))}</td>
              <td>${escapeHtml(e.title)}</td>
              <td>${escapeHtml(e.categoryName)}</td>
              <td style="text-align:right;font-weight:600;color:${color};">${escapeHtml(
                formatMoney(e.deltaMinor, { currency: cur, signed: true }),
              )}</td>
              <td style="text-align:right;">${escapeHtml(
                formatMoney(e.runningBalanceMinor, { currency: cur }),
              )}</td>
            </tr>`;
          })
          .join('');

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>Aurum — ${escapeHtml(account.name)} Ekstresi</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #22221F; padding: 28px; margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #A9874F; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 11px; letter-spacing: 2px; color: #9A5F31; font-weight: 700; text-transform: uppercase; }
  h1 { margin: 4px 0 2px; font-size: 22px; }
  .sub { font-size: 12px; color: #666; }
  .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
  .box { background: #F7EFE2; border: 1px solid #DFCEB8; border-radius: 10px; padding: 10px 12px; }
  .lbl { font-size: 11px; color: #6B4426; margin-bottom: 3px; }
  .val { font-size: 15px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; padding: 8px 6px; border-bottom: 1px solid #C9B294; color: #6B4426; font-size: 11px; }
  td { padding: 8px 6px; border-bottom: 1px solid #EFE3D0; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">AURUM HESAP EKSTRESİ</div>
      <h1>${escapeHtml(account.name)}</h1>
      <div class="sub">${escapeHtml(KIND_LABELS[account.kind])} · ${escapeHtml(cur)} · Dönem: ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="sub">Tarih: ${escapeHtml(formatDateTR(todayISO()))}</div>
  </div>
  <div class="kpi">
    <div class="box"><div class="lbl">Güncel Bakiye</div><div class="val">${escapeHtml(formatMoney(currentBalanceMinor, { currency: cur }))}</div></div>
    <div class="box"><div class="lbl">Dönem Girişi</div><div class="val" style="color:#1E7A56;">${escapeHtml(formatMoney(summary.inflowMinor, { currency: cur, signed: true }))}</div></div>
    <div class="box"><div class="lbl">Dönem Çıkışı</div><div class="val" style="color:#B83B3B;">${escapeHtml(formatMoney(-summary.outflowMinor, { currency: cur }))}</div></div>
    <div class="box"><div class="lbl">İşlem Sayısı</div><div class="val">${summary.count}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Tarih</th>
        <th>Açıklama</th>
        <th>Kategori</th>
        <th style="text-align:right;">Tutar</th>
        <th style="text-align:right;">Bakiye</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}
