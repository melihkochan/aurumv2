import { useMemo } from 'react';
import { monthKey, todayISO } from '@/domain/dates';
import {
  accountBalances,
  categoryBreakdown,
  computeHoldings,
  monthlyCashflow,
  netWorth,
  remainingMonthProjection,
  summarizeAllDebts,
  upcomingRecurring,
  valueHoldings,
} from '@/domain/engine';
import { useAurum } from './useAurum';

/** Ekranların ortak kullandığı türetilmiş finans verileri. */
export function useDerived() {
  const accounts = useAurum((s) => s.accounts);
  const categories = useAurum((s) => s.categories);
  const transactions = useAurum((s) => s.transactions);
  const lots = useAurum((s) => s.lots);
  const recurring = useAurum((s) => s.recurring);
  const debts = useAurum((s) => s.debts);
  const prices = useAurum((s) => s.prices);

  return useMemo(() => {
    const today = todayISO();
    const month = monthKey(today);
    const balances = accountBalances(accounts, transactions, lots, debts);
    const holdings = computeHoldings(lots);
    const valued = valueHoldings(holdings, prices);
    const nw = netWorth(accounts, balances, valued, prices, debts);
    const cf = monthlyCashflow(transactions, month, lots, debts);
    const expenseShares = categoryBreakdown(transactions, categories, month, 'expense', lots, debts);
    const upcoming = upcomingRecurring(recurring, today, 31);
    const projection = remainingMonthProjection(recurring, today);
    const debtTotals = summarizeAllDebts(debts, prices);
    return { today, month, balances, holdings, valued, nw, cf, expenseShares, upcoming, projection, debtTotals };
  }, [accounts, categories, transactions, lots, recurring, debts, prices]);
}
