export interface LedgerAccount { id: string; code?: string; name: string; type: 'asset' | 'liability' | 'equity' | 'income' | 'expense' }
export interface LedgerEntry {
  id: string; date: string; debitAccountId: string; creditAccountId: string; amountMinor: number;
  status: string; departmentId?: string; fund?: string; description?: string; reference?: string;
}

/** Each entry debits one account and credits another for the same amount, so the ledger always balances. */
export function balances(accounts: LedgerAccount[], entries: LedgerEntry[]) {
  const totals = new Map(accounts.map((a) => [a.id, { account: a, debit: 0, credit: 0, balance: 0 }]));
  for (const e of entries) {
    if (e.status !== 'posted') continue;
    const dr = totals.get(e.debitAccountId);
    const cr = totals.get(e.creditAccountId);
    if (dr) dr.debit += e.amountMinor;
    if (cr) cr.credit += e.amountMinor;
  }
  for (const t of totals.values()) {
    const debitNormal = t.account.type === 'asset' || t.account.type === 'expense';
    t.balance = debitNormal ? t.debit - t.credit : t.credit - t.debit;
  }
  return [...totals.values()];
}

export function incomeAndExpense(accounts: LedgerAccount[], entries: LedgerEntry[]) {
  const rows = balances(accounts, entries);
  const income = rows.filter((r) => r.account.type === 'income' && r.balance !== 0);
  const expense = rows.filter((r) => r.account.type === 'expense' && r.balance !== 0);
  const sum = (list: typeof rows) => list.reduce((n, r) => n + r.balance, 0);
  return { income, expense, totalIncome: sum(income), totalExpense: sum(expense), surplus: sum(income) - sum(expense) };
}

/** Net expense per department (reversals reduce it). */
export function expenseBy(key: 'departmentId' | 'fund', accounts: LedgerAccount[], entries: LedgerEntry[]) {
  const type = new Map(accounts.map((a) => [a.id, a.type]));
  const out = new Map<string, { income: number; expense: number }>();
  for (const e of entries) {
    const k = e[key];
    if (e.status !== 'posted' || !k) continue;
    const row = out.get(k) ?? { income: 0, expense: 0 };
    if (type.get(e.debitAccountId) === 'expense') row.expense += e.amountMinor;
    if (type.get(e.creditAccountId) === 'expense') row.expense -= e.amountMinor;
    if (type.get(e.creditAccountId) === 'income') row.income += e.amountMinor;
    if (type.get(e.debitAccountId) === 'income') row.income -= e.amountMinor;
    out.set(k, row);
  }
  return out;
}
