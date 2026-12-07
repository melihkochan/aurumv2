import { formatDateTR, todayISO } from '@/domain/dates';
import {
  accountBalances,
  computeHoldings,
  goalProgress,
  lotTotalMinor,
  netWorth,
  summarizeAllDebts,
  summarizeDebt,
  valueHoldings,
} from '@/domain/engine';
import { ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity } from '@/domain/money';
import type { ISODate } from '@/domain/types';
import type { AurumData } from '@/store/createAurumStore';

export type FinancialReportType =
  | 'monthly_summary'
  | 'account_statement'
  | 'transaction_history'
  | 'debt_summary'
  | 'asset_summary'
  | 'goal_progress';

export const REPORT_TYPES: ReadonlyArray<{ key: FinancialReportType; label: string }> = [
  { key: 'monthly_summary', label: 'Aylık Gelir / Gider' },
  { key: 'account_statement', label: 'Hesap Özeti' },
  { key: 'transaction_history', label: 'İşlem Geçmişi' },
  { key: 'debt_summary', label: 'Borç & Alacak' },
  { key: 'asset_summary', label: 'Varlık & Altın' },
  { key: 'goal_progress', label: 'Hedef İlerlemesi' },
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface BuildReportOptions {
  type: FinancialReportType;
  fromDate: ISODate;
  toDate: ISODate;
}

export function buildFinancialReportHtml(data: AurumData, opts: BuildReportOptions): string {
  const today = todayISO();
  const titleMap: Record<FinancialReportType, string> = {
    monthly_summary: 'Aylık Gelir ve Gider Raporu',
    account_statement: 'Hesap Özeti ve Bakiye Raporu',
    transaction_history: 'İşlem Geçmişi Dökümü',
    debt_summary: 'Borç ve Alacak Özeti',
    asset_summary: 'Altın, Döviz ve Net Varlık Raporu',
    goal_progress: 'Birikim Hedefleri İlerleme Raporu',
  };

  const balances = accountBalances(data.accounts, data.transactions, data.lots, data.debts);
  const holdings = computeHoldings(data.lots);
  const valued = valueHoldings(holdings, data.prices);
  const nw = netWorth(data.accounts, balances, valued, data.prices);
  const debtTotals = summarizeAllDebts(data.debts, data.prices);

  const rangeTxs = data.transactions
    .filter((t) => t.status === 'done' && t.occurredOn >= opts.fromDate && t.occurredOn <= opts.toDate)
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));

  const rangeIncome = rangeTxs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountMinor, 0);
  const rangeExpense = rangeTxs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountMinor, 0);
  const rangeNet = rangeIncome - rangeExpense;

  const accountRows = data.accounts
    .map((a) => {
      const bal = balances[a.id] ?? 0;
      const kindLabel = a.kind === 'bank' ? 'Banka' : a.kind === 'cash' ? 'Nakit' : 'Kredi Kartı';
      return `<tr>
        <td>${escapeHtml(a.name)}</td>
        <td>${kindLabel}</td>
        <td>${a.currency}</td>
        <td class="num">${escapeHtml(formatMoney(bal, { currency: a.currency }))}</td>
      </tr>`;
    })
    .join('');

  const txRows = rangeTxs
    .map((t) => {
      const cat = data.categories.find((c) => c.id === t.categoryId);
      const acc = data.accounts.find((a) => a.id === t.accountId);
      const signedVal = t.kind === 'expense' ? -t.amountMinor : t.amountMinor;
      return `<tr>
        <td>${escapeHtml(formatDateTR(t.occurredOn))}</td>
        <td>${escapeHtml(t.note || cat?.name || t.kind)}</td>
        <td>${escapeHtml(cat?.name ?? (t.kind === 'transfer' ? 'Transfer' : '—'))}</td>
        <td>${escapeHtml(acc?.name ?? '—')}</td>
        <td class="num ${t.kind === 'income' ? 'pos' : t.kind === 'expense' ? 'neg' : ''}">
          ${escapeHtml(formatMoney(signedVal, { signed: t.kind !== 'transfer' }))}
        </td>
      </tr>`;
    })
    .join('');

  const assetRows = valued
    .filter((h) => h.quantity > 0)
    .map((h) => {
      const meta = ASSETS[h.assetKey];
      return `<tr>
        <td>${escapeHtml(meta.name)}</td>
        <td>${escapeHtml(formatQuantity(h.quantity))} ${escapeHtml(meta.unit)}</td>
        <td class="num">${escapeHtml(formatMoney(h.avgCostMinor, { decimals: false }))}</td>
        <td class="num">${escapeHtml(formatMoney(h.marketValueMinor, { decimals: false }))}</td>
        <td class="num ${h.unrealizedPnlMinor >= 0 ? 'pos' : 'neg'}">
          ${escapeHtml(formatMoney(h.unrealizedPnlMinor, { signed: true, decimals: false }))}
        </td>
      </tr>`;
    })
    .join('');

  const debtRows = data.debts
    .map((d) => {
      const s = summarizeDebt(d, data.prices);
      const meta = d.unit === 'TRY' ? null : ASSETS[d.unit];
      const remLabel = meta
        ? `${formatQuantity(s.remainingAmount)} ${meta.unit}`
        : formatMoney(s.remainingAmount, { decimals: false });
      return `<tr>
        <td>${escapeHtml(d.personName)}</td>
        <td>${d.direction === 'owe' ? 'Borcum' : 'Alacağım'}</td>
        <td>${meta ? escapeHtml(meta.name) : 'TRY'}</td>
        <td>%${Math.round(s.progressPct * 100)}</td>
        <td class="num">${escapeHtml(remLabel)}</td>
        <td class="num">${escapeHtml(formatMoney(s.remainingTryMinor, { decimals: false }))}</td>
      </tr>`;
    })
    .join('');

  const goalRows = data.goals
    .map((g) => {
      const p = goalProgress(g, today);
      return `<tr>
        <td>${escapeHtml(g.title)}</td>
        <td class="num">${escapeHtml(formatMoney(g.savedMinor, { decimals: false }))}</td>
        <td class="num">${escapeHtml(formatMoney(g.targetMinor, { decimals: false }))}</td>
        <td>%${Math.round(p.pct * 100)}</td>
        <td>${g.targetOn ? escapeHtml(formatDateTR(g.targetOn)) : 'Süresiz'}</td>
      </tr>`;
    })
    .join('');

  const lotRows = data.lots
    .slice(0, 25)
    .map((l) => {
      const meta = ASSETS[l.assetKey];
      return `<tr>
        <td>${escapeHtml(formatDateTR(l.occurredOn))}</td>
        <td>${l.side === 'buy' ? 'Alış' : 'Satış'}</td>
        <td>${escapeHtml(meta.short)}</td>
        <td>${escapeHtml(formatQuantity(l.quantity))} ${escapeHtml(meta.unit)}</td>
        <td class="num">${escapeHtml(formatMoney(lotTotalMinor(l), { decimals: false }))}</td>
      </tr>`;
    })
    .join('');

  let bodySection = '';
  if (opts.type === 'monthly_summary' || opts.type === 'transaction_history') {
    bodySection = `
      <div class="kpis">
        <div class="kpi"><div class="label">Dönem Geliri</div><div class="val pos">${escapeHtml(formatMoney(rangeIncome, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Dönem Gideri</div><div class="val neg">${escapeHtml(formatMoney(rangeExpense, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Net Akış</div><div class="val">${escapeHtml(formatMoney(rangeNet, { signed: true, decimals: false }))}</div></div>
      </div>
      <h2>İşlemler (${rangeTxs.length})</h2>
      <table>
        <thead><tr><th>Tarih</th><th>Açıklama</th><th>Kategori</th><th>Hesap</th><th class="num">Tutar</th></tr></thead>
        <tbody>${txRows || '<tr><td colspan="5" class="muted">Bu tarih aralığında işlem yok.</td></tr>'}</tbody>
      </table>`;
  } else if (opts.type === 'account_statement') {
    bodySection = `
      <div class="kpis">
        <div class="kpi"><div class="label">Toplam Nakit (TL)</div><div class="val">${escapeHtml(formatMoney(nw.liquidMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Altın & Döviz</div><div class="val">${escapeHtml(formatMoney(nw.assetsMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Toplam Net Varlık</div><div class="val">${escapeHtml(formatMoney(nw.totalMinor, { decimals: false }))}</div></div>
      </div>
      <h2>Hesaplar (${data.accounts.length})</h2>
      <table>
        <thead><tr><th>Hesap</th><th>Tür</th><th>Birim</th><th class="num">Bakiye</th></tr></thead>
        <tbody>${accountRows}</tbody>
      </table>
      <h2>Dönem Hareketleri (${rangeTxs.length})</h2>
      <table>
        <thead><tr><th>Tarih</th><th>Açıklama</th><th>Kategori</th><th>Hesap</th><th class="num">Tutar</th></tr></thead>
        <tbody>${txRows || '<tr><td colspan="5" class="muted">Hareket yok.</td></tr>'}</tbody>
      </table>`;
  } else if (opts.type === 'debt_summary') {
    bodySection = `
      <div class="kpis">
        <div class="kpi"><div class="label">Toplam Kalan Borç</div><div class="val neg">${escapeHtml(formatMoney(debtTotals.totalOweTryMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Toplam Alacak</div><div class="val pos">${escapeHtml(formatMoney(debtTotals.totalOwedTryMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Aktif Kayıt</div><div class="val">${debtTotals.activeCount}</div></div>
      </div>
      <h2>Borç & Alacak Listesi</h2>
      <table>
        <thead><tr><th>Kişi</th><th>Yön</th><th>Birim</th><th>İlerleme</th><th class="num">Kalan</th><th class="num">TL Karşılığı</th></tr></thead>
        <tbody>${debtRows || '<tr><td colspan="6" class="muted">Kayıt yok.</td></tr>'}</tbody>
      </table>`;
  } else if (opts.type === 'asset_summary') {
    bodySection = `
      <div class="kpis">
        <div class="kpi"><div class="label">Altın & Döviz Değeri</div><div class="val">${escapeHtml(formatMoney(nw.assetsMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Nakit Varlık</div><div class="val">${escapeHtml(formatMoney(nw.liquidMinor, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Net Varlık</div><div class="val">${escapeHtml(formatMoney(nw.totalMinor, { decimals: false }))}</div></div>
      </div>
      <h2>Varlık Pozisyonları</h2>
      <table>
        <thead><tr><th>Varlık</th><th>Miktar</th><th class="num">Ort. Maliyet</th><th class="num">Güncel Değer</th><th class="num">Kâr / Zarar</th></tr></thead>
        <tbody>${assetRows || '<tr><td colspan="5" class="muted">Altın veya döviz pozisyonu yok.</td></tr>'}</tbody>
      </table>
      <h2>Son Alış / Satışlar</h2>
      <table>
        <thead><tr><th>Tarih</th><th>İşlem</th><th>Varlık</th><th>Miktar</th><th class="num">Toplam</th></tr></thead>
        <tbody>${lotRows || '<tr><td colspan="5" class="muted">İşlem yok.</td></tr>'}</tbody>
      </table>`;
  } else {
    const totalSaved = data.goals.reduce((s, g) => s + g.savedMinor, 0);
    const totalTarget = data.goals.reduce((s, g) => s + g.targetMinor, 0);
    bodySection = `
      <div class="kpis">
        <div class="kpi"><div class="label">Toplam Biriken</div><div class="val pos">${escapeHtml(formatMoney(totalSaved, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Toplam Hedef</div><div class="val">${escapeHtml(formatMoney(totalTarget, { decimals: false }))}</div></div>
        <div class="kpi"><div class="label">Hedef Sayısı</div><div class="val">${data.goals.length}</div></div>
      </div>
      <h2>Birikim Hedefleri</h2>
      <table>
        <thead><tr><th>Hedef</th><th class="num">Biriken</th><th class="num">Hedef Tutar</th><th>İlerleme</th><th>Hedef Tarih</th></tr></thead>
        <tbody>${goalRows || '<tr><td colspan="5" class="muted">Hedef yok.</td></tr>'}</tbody>
      </table>`;
  }

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>Aurum — ${escapeHtml(titleMap[opts.type])}</title>
<style>
  @page { margin: 18mm 14mm; @bottom-right { content: "Sayfa " counter(page) " / " counter(pages); font-size: 10px; color: #77766F; } }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #22221F; background: #FFFEFA; margin: 0; padding: 24px; font-size: 12.5px; line-height: 1.45; }
  .header { background: #101113; color: #F3F1EB; padding: 20px 24px; border-radius: 14px; border-bottom: 3px solid #D6BD8A; display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
  .brand { font-size: 18px; font-weight: 800; color: #D6BD8A; letter-spacing: 0.4px; }
  .title { font-size: 17px; font-weight: 700; margin-top: 4px; }
  .meta { font-size: 11px; color: #92939A; text-align: right; }
  .kpis { display: flex; gap: 12px; margin-bottom: 20px; }
  .kpi { flex: 1; background: #F5F2EA; border: 1px solid #E4DFD4; border-radius: 10px; padding: 12px 14px; }
  .kpi .label { font-size: 11px; color: #77766F; font-weight: 600; }
  .kpi .val { font-size: 17px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  h2 { font-size: 14px; margin: 18px 0 8px; color: #22221F; border-bottom: 1px solid #E4DFD4; padding-bottom: 5px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #E4DFD4; font-variant-numeric: tabular-nums; }
  th { font-size: 11px; color: #77766F; text-transform: uppercase; letter-spacing: 0.3px; }
  .num { text-align: right; font-weight: 600; }
  .pos { color: #2E8B67; }
  .neg { color: #C24D4D; }
  .muted { color: #77766F; text-align: center; padding: 16px; }
  .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #E4DFD4; font-size: 10.5px; color: #77766F; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">AURUM</div>
      <div class="title">${escapeHtml(titleMap[opts.type])}</div>
    </div>
    <div class="meta">
      <div>${data.profile.name ? escapeHtml(data.profile.name) : 'Kişisel Finans'}</div>
      <div>${escapeHtml(formatDateTR(opts.fromDate))} – ${escapeHtml(formatDateTR(opts.toDate))}</div>
      <div>Oluşturulma: ${escapeHtml(formatDateTR(today))}</div>
    </div>
  </div>
  ${bodySection}
  <div class="footer">
    <span>Aurum Kişisel Finans Platformu · Özel Rapor (Herkese açık bağlantı oluşturulmaz)</span>
    <span>${escapeHtml(formatDateTR(today))}</span>
  </div>
</body>
</html>`;
}
