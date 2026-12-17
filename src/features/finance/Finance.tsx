import { useState } from 'react';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, orgWhere, useAction, useDoc, useList } from '@/services/data';
import { env } from '@/config/env';
import { Form, type Field, type Values } from '@/components/Form';
import { ResourcePage } from '@/components/Resource';
import { Badge, Button, Card, Empty, ErrorNote, Loading, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import { formatMoney, parseMoney } from '@/utils/money';
import { formatDate, today } from '@/utils/format';
import { download, toCsv } from '@/utils/csv';
import { balances, expenseBy, incomeAndExpense, type LedgerAccount, type LedgerEntry } from '@/utils/accounting';
import type { Row } from '@/services/types';

export const DEFAULT_HIGH_VALUE = 10_000_000; // ₦100,000 in kobo; matches the security rules

const STANDARD_CHART: [string, string, LedgerAccount['type']][] = [
  ['1000', 'Cash', 'asset'], ['1010', 'Bank', 'asset'], ['3000', 'Opening balance', 'equity'],
  ['4000', 'Tithes', 'income'], ['4010', 'Offerings', 'income'], ['4020', 'Donations', 'income'], ['4030', 'Special programmes', 'income'],
  ['4040', 'Welfare contributions', 'income'], ['4050', 'Project contributions', 'income'], ['4060', 'Pledges received', 'income'], ['4900', 'Other income', 'income'],
  ['5000', 'Administration', 'expense'], ['5010', 'Welfare', 'expense'], ['5020', 'Utilities', 'expense'], ['5030', 'Transport', 'expense'], ['5040', 'Equipment', 'expense'],
  ['5050', 'Events', 'expense'], ['5060', 'Department expenditure', 'expense'], ['5070', 'Building projects', 'expense'], ['5900', 'Other expenses', 'expense'],
];

export function Finance() {
  const [tab, setTab] = useState('transactions');
  const accounts = useList('financialAccounts', { where: orgWhere });
  const list = (accounts.rows as unknown as LedgerAccount[]).sort((a, b) => (a.code ?? '').localeCompare(b.code ?? ''));
  return (
    <>
      <PageHeader title="Finance" description="Every entry debits one account and credits another. A second person approves before it counts, and posted entries can only be reversed." />
      <Tabs value={tab} onChange={setTab} tabs={[['transactions', 'Transactions'], ['reports', 'Reports'], ['accounts', 'Accounts'], ['budgets', 'Budgets']]} />
      <ErrorNote error={accounts.error} />
      {accounts.isLoading ? <Loading /> : tab === 'transactions' ? <Transactions accounts={list} />
        : tab === 'reports' ? <Reports accounts={list} /> : tab === 'accounts' ? <Accounts count={list.length} /> : <Budgets accounts={list} />}
    </>
  );
}

function Accounts({ count }: { count: number }) {
  const session = useSession();
  const seed = useAction(async () => {
    for (const [code, name, type] of STANDARD_CHART) {
      await backend.set('financialAccounts', `${env.orgId}_${code}`, { organizationId: env.orgId, code, name, type, active: true });
    }
    await audit(session.profile!, 'financialAccounts.seed', env.orgId);
  });
  return (
    <>
      {count === 0 && session.can('finance.manage') && <Button className="mb-3" busy={seed.isPending} onClick={() => seed.mutate(undefined)}>Create standard chart of accounts</Button>}
      <ErrorNote error={seed.error} />
      <ResourcePage config={{
        collection: 'financialAccounts', title: 'Chart of accounts', singular: 'account', branchScoped: false, create: 'finance.manage', edit: 'finance.manage',
        fields: [
          { name: 'code', label: 'Code', required: true }, { name: 'name', label: 'Name', required: true },
          { name: 'type', label: 'Type (cannot be changed later)', type: 'select', required: true, options: ['asset', 'liability', 'equity', 'income', 'expense'] },
          { name: 'active', label: 'In use', type: 'checkbox', default: true },
        ],
        columns: ['code', 'name', 'type', 'active'],
      }} />
    </>
  );
}

const KINDS: Record<string, { debit: string[]; credit: string[]; debitLabel: string; creditLabel: string }> = {
  income: { debit: ['asset'], credit: ['income'], debitLabel: 'Received into', creditLabel: 'Income category' },
  expense: { debit: ['expense'], credit: ['asset'], debitLabel: 'Expense category', creditLabel: 'Paid from' },
  transfer: { debit: ['asset'], credit: ['asset'], debitLabel: 'Move into', creditLabel: 'Move out of' },
  journal: { debit: ['asset', 'liability', 'equity', 'income', 'expense'], credit: ['asset', 'liability', 'equity', 'income', 'expense'], debitLabel: 'Debit account', creditLabel: 'Credit account' },
};

function Entry({ kind, accounts, initial, onDone }: { kind: string; accounts: LedgerAccount[]; initial?: Row; onDone: () => void }) {
  const { profile, branch } = useSession();
  const me = profile!;
  const departments = useList('departments', { where: orgWhere });
  const options = (types: string[]) => accounts.filter((a) => types.includes(a.type)).map((a) => [a.id, a.name] as [string, string]);
  const k = KINDS[kind];
  const fields: Field[] = [
    { name: 'date', label: 'Date', type: 'date', required: true, default: today() },
    { name: 'amount', label: 'Amount (₦)', required: true, help: 'For example 25,000.50' },
    { name: 'debitAccountId', label: k.debitLabel, type: 'select', required: true, options: options(k.debit) },
    { name: 'creditAccountId', label: k.creditLabel, type: 'select', required: true, options: options(k.credit) },
    { name: 'description', label: 'Description', required: true },
    { name: 'reference', label: 'Receipt or voucher number' },
    { name: 'contributor', label: 'Received from / paid to' },
    { name: 'departmentId', label: 'Department', type: 'select', options: departments.rows.map((d) => [d.id, d.name] as [string, string]) },
    { name: 'fund', label: 'Project or fund' },
  ];
  const save = useAction(async (v: Values) => {
    const amountMinor = parseMoney(v.amount);
    if (!amountMinor) throw new Error('Enter an amount greater than zero, with at most two decimal places.');
    if (v.debitAccountId === v.creditAccountId) throw new Error('Choose two different accounts.');
    const rest = Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'amount'));
    const id = initial?.id ?? backend.newId('financialTransactions');
    await backend.set('financialTransactions', id, {
      ...rest, amountMinor, organizationId: me.organizationId, branchId: initial?.branchId ?? branch, status: 'draft',
      createdBy: me.id, createdAt: initial?.createdAt ?? backend.now(), reversalOf: '',
    });
    await audit(me, 'finance.draft', id);
    onDone();
  });
  return <Form fields={fields} submitLabel="Save draft" initial={initial ? { ...initial, amount: (initial.amountMinor / 100).toFixed(2) } : undefined} onSubmit={(v) => save.mutateAsync(v)} />;
}

function Transactions({ accounts }: { accounts: LedgerAccount[] }) {
  const session = useSession();
  const me = session.profile!;
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<{ kind: string; row?: Row } | null>(null);
  const [receipt, setReceipt] = useState<Row | null>(null);
  const settings = useDoc('financeSettings', env.orgId);
  const threshold = settings.data?.highValueMinor ?? DEFAULT_HIGH_VALUE;
  const q = useList('financialTransactions', { where: status ? [...orgWhere, ['status', '==', status]] : orgWhere, orderBy: ['date', 'desc'], limit: 200 });
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  const act = useAction(async ({ row, action }: { row: Row; action: string }) => {
    const id = row.id;
    if (action === 'submit') await backend.update('financialTransactions', id, { status: 'submitted', submittedAt: backend.now() });
    if (action === 'approve') await backend.update('financialTransactions', id, { status: 'posted', approvedBy: me.id, postedAt: backend.now() });
    if (action === 'reject') {
      const rejectReason = prompt('Why is this being rejected?');
      if (rejectReason === null) return;
      await backend.update('financialTransactions', id, { status: 'rejected', rejectedBy: me.id, rejectReason: rejectReason.slice(0, 300) });
    }
    if (action === 'delete') {
      if (!confirm('Delete this draft?')) return;
      await backend.remove('financialTransactions', id);
    }
    if (action === 'reverse') {
      if (!confirm('Create a reversal draft? It must be submitted and approved like any entry.')) return;
      await backend.set('financialTransactions', `${id}_rev`, {
        organizationId: row.organizationId, branchId: row.branchId ?? '', date: today(), debitAccountId: row.creditAccountId, creditAccountId: row.debitAccountId,
        amountMinor: row.amountMinor, description: `Reversal of: ${row.description}`.slice(0, 300), reference: row.reference ?? '', contributor: row.contributor ?? '',
        departmentId: row.departmentId ?? '', fund: row.fund ?? '', status: 'draft', createdBy: me.id, createdAt: backend.now(), reversalOf: id,
      });
    }
    await audit(me, `finance.${action}`, id);
  });
  const run = (row: Row, action: string, label: string) => <Button variant="secondary" onClick={() => act.mutate({ row, action })}>{label}</Button>;
  const actions = (t: Row) => {
    const mine = t.createdBy === me.id && session.can('finance.create');
    const editable = mine && ['draft', 'rejected'].includes(t.status);
    const approver = session.can('finance.approve') && t.status === 'submitted';
    return (
      <div className="flex flex-wrap gap-1">
        {editable && !t.reversalOf && <Button variant="secondary" onClick={() => setEditing({ kind: 'journal', row: t })}>Edit</Button>}
        {editable && run(t, 'submit', 'Submit')}
        {mine && t.status === 'draft' && run(t, 'delete', 'Delete')}
        {approver && t.createdBy !== me.id && (t.amountMinor <= threshold || session.can('finance.approve_high'))
          ? run(t, 'approve', 'Approve and post') : null}
        {approver && run(t, 'reject', 'Reject')}
        {approver && t.createdBy === me.id && <span className="text-xs text-slate-500">Someone else must approve</span>}
        {t.status === 'posted' && !t.reversalOf && session.can('finance.create') && !q.rows.some((x) => x.id === `${t.id}_rev`) && run(t, 'reverse', 'Reverse')}
        {t.status === 'posted' && <Button variant="ghost" onClick={() => setReceipt(t)}>Receipt</Button>}
      </div>
    );
  };
  const setLimit = useAction(async () => {
    const value = parseMoney(prompt('Entries above this amount need the Owner or Finance Administrator to approve (₦):', String(threshold / 100)) ?? '');
    if (value === null) return;
    await backend.set('financeSettings', env.orgId, { organizationId: env.orgId, highValueMinor: value });
    await audit(me, 'finance.threshold', env.orgId);
  });
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {session.can('finance.create') && ['income', 'expense', 'transfer', 'journal'].map((k) => <Button key={k} disabled={!accounts.length} onClick={() => setEditing({ kind: k })}>New {k}</Button>)}
        <select className="input w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>{['draft', 'submitted', 'posted', 'rejected'].map((s) => <option key={s}>{s}</option>)}
        </select>
        {session.can('finance.approve_high') && <Button variant="ghost" onClick={() => setLimit.mutate(undefined)}>Approval limit: {formatMoney(threshold)}</Button>}
      </div>
      {!accounts.length && <Empty>Create the chart of accounts first (Accounts tab).</Empty>}
      <ErrorNote error={q.error ?? act.error ?? setLimit.error} />
      {q.isLoading ? <Loading /> : q.rows.length === 0 ? <Empty>No transactions.</Empty> : (
        <Table head={['Date', 'Description', 'Debit', 'Credit', 'Amount', 'Status', '']} rows={q.rows.map((t) => ({ key: t.id, cells: [
          formatDate(t.date), t.description, name(t.debitAccountId), name(t.creditAccountId), formatMoney(t.amountMinor), <><Badge>{t.status}</Badge>{t.rejectReason && <p className="text-xs">{t.rejectReason}</p>}</>, actions(t)] }))} />
      )}
      {editing && <Modal title={`${editing.row ? 'Edit' : 'New'} ${editing.kind} entry`} onClose={() => setEditing(null)}><Entry kind={editing.kind} initial={editing.row} accounts={accounts} onDone={() => setEditing(null)} /></Modal>}
      {receipt && (
        <Modal title="Receipt" onClose={() => setReceipt(null)}>
          <div className="print-area">
            <dl className="grid grid-cols-2 gap-1 text-sm">
              {[['Number', receipt.reference || receipt.id], ['Date', formatDate(receipt.date)], ['Received from / paid to', receipt.contributor || '—'], ['For', receipt.description], ['Amount', formatMoney(receipt.amountMinor)], ['Category', `${name(receipt.debitAccountId)} / ${name(receipt.creditAccountId)}`]]
                .map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
          <Button className="mt-4" onClick={() => window.print()}>Print</Button>
        </Modal>
      )}
    </>
  );
}

export function periodRange(kind: string, year: number, part: number): [string, string] {
  const [from, to] = kind === 'year' ? [1, 12] : kind === 'quarter' ? [part * 3 - 2, part * 3] : [part, part];
  const last = new Date(Date.UTC(year, to, 0)).getUTCDate();
  return [`${year}-${String(from).padStart(2, '0')}-01`, `${year}-${String(to).padStart(2, '0')}-${last}`];
}

function Reports({ accounts }: { accounts: LedgerAccount[] }) {
  const session = useSession();
  const [kind, setKind] = useState('month');
  const [year, setYear] = useState(Number(today().slice(0, 4)));
  const [part, setPart] = useState(Number(today().slice(5, 7)));
  const [report, setReport] = useState('income');
  const q = useList('financialTransactions', { where: [...orgWhere, ['status', '==', 'posted']], orderBy: ['date', 'desc'], limit: 5000 });
  const budgets = useList('budgets', { where: orgWhere });
  const departments = useList('departments', { where: orgWhere });
  const all = q.rows as unknown as (LedgerEntry & Row)[];
  const [from, to] = periodRange(kind, year, kind === 'quarter' ? Math.min(4, part) : part);
  const inPeriod = all.filter((t) => t.date >= from && t.date <= to);
  const summary = incomeAndExpense(accounts, inPeriod);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;

  let head: string[] = [];
  let rows: (string | number)[][] = [];
  if (report === 'income') {
    head = ['Category', 'Type', 'Amount'];
    rows = [...summary.income.map((r) => [r.account.name, 'Income', formatMoney(r.balance)]), ['Total income', '', formatMoney(summary.totalIncome)],
      ...summary.expense.map((r) => [r.account.name, 'Expense', formatMoney(r.balance)]), ['Total expenses', '', formatMoney(summary.totalExpense)], ['Surplus / (deficit)', '', formatMoney(summary.surplus)]];
  } else if (report === 'balances') {
    head = ['Account', 'Debits', 'Credits', 'Balance'];
    rows = balances(accounts, all.filter((t) => t.date <= to)).map((r) => [r.account.name, formatMoney(r.debit), formatMoney(r.credit), formatMoney(r.balance)]);
  } else if (report === 'cashbook') {
    head = ['Date', 'Account', 'Description', 'In', 'Out'];
    const cash = new Set(accounts.filter((a) => a.type === 'asset').map((a) => a.id));
    rows = [...inPeriod].reverse().flatMap((t) => [
      ...(cash.has(t.debitAccountId) ? [[formatDate(t.date), name(t.debitAccountId), t.description ?? '', formatMoney(t.amountMinor), '']] : []),
      ...(cash.has(t.creditAccountId) ? [[formatDate(t.date), name(t.creditAccountId), t.description ?? '', '', formatMoney(t.amountMinor)]] : []),
    ]);
  } else if (report === 'budget') {
    head = ['Account', 'Budget', 'Actual', 'Remaining'];
    const annual = balances(accounts, all.filter((t) => t.date.startsWith(String(year))));
    rows = budgets.rows.filter((b) => Number(b.year) === year).map((b) => {
      const actual = annual.find((r) => r.account.id === b.accountId)?.balance ?? 0;
      return [name(b.accountId), formatMoney(b.amountMinor), formatMoney(actual), formatMoney(b.amountMinor - actual)];
    });
  } else {
    const key = report === 'department' ? 'departmentId' : 'fund';
    head = [report === 'department' ? 'Department' : 'Project or fund', 'Income', 'Expense'];
    rows = [...expenseBy(key, accounts, inPeriod)].map(([k, v]) => [key === 'departmentId' ? departments.rows.find((d) => d.id === k)?.name ?? k : k, formatMoney(v.income), formatMoney(v.expense)]);
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input w-auto" aria-label="Report" value={report} onChange={(e) => setReport(e.target.value)}>
          <option value="income">Income and expenditure</option><option value="balances">Account balances (to period end)</option><option value="cashbook">Cashbook</option>
          <option value="budget">Budget versus actual (year)</option><option value="department">By department</option><option value="fund">By project or fund</option>
        </select>
        <select className="input w-auto" aria-label="Period" value={kind} onChange={(e) => { setKind(e.target.value); setPart(1); }}>
          <option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option>
        </select>
        {kind !== 'year' && <select className="input w-auto" aria-label="Which" value={part} onChange={(e) => setPart(Number(e.target.value))}>
          {Array.from({ length: kind === 'month' ? 12 : 4 }, (_, i) => <option key={i} value={i + 1}>{kind === 'month' ? i + 1 : `Q${i + 1}`}</option>)}</select>}
        <input className="input w-28" type="number" aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        {session.can('finance.export') && <Button variant="secondary" onClick={() => {
          void audit(session.profile!, 'finance.export', report);
          download(`${report}-${from}-${to}.csv`, toCsv(rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))), head));
        }}>Export CSV</Button>}
        <Button variant="secondary" onClick={() => window.print()}>Print</Button>
      </div>
      <p className="mb-2 text-sm text-slate-600">Posted entries only, {formatDate(from)} to {formatDate(to)}.</p>
      {q.rows.length === 5000 && <p role="alert" className="text-sm text-red-700">More than 5,000 entries exist: balances here are incomplete.</p>}
      <ErrorNote error={q.error} />
      <div className="print-area">{q.isLoading ? <Loading /> : rows.length === 0 ? <Empty>Nothing to report.</Empty> : <Table head={head} rows={rows.map((r, i) => ({ key: String(i), cells: r }))} />}</div>
    </>
  );
}

function Budgets({ accounts }: { accounts: LedgerAccount[] }) {
  const session = useSession();
  const q = useList('budgets', { where: orgWhere });
  const put = useAction(async (v: Values) => {
    const amountMinor = parseMoney(v.amount);
    if (amountMinor === null) throw new Error('Enter a valid amount.');
    await backend.set('budgets', `${env.orgId}_${v.year}_${v.accountId}`, { organizationId: env.orgId, year: Number(v.year), accountId: v.accountId, amountMinor });
    await audit(session.profile!, 'budgets.save', v.accountId);
  });
  const remove = useAction(async (id: string) => backend.remove('budgets', id));
  return (
    <>
      {session.can('finance.manage') && <Card className="mb-4"><Form resetOnDone submitLabel="Set budget" onSubmit={(v) => put.mutateAsync(v)} fields={[
        { name: 'year', label: 'Year', type: 'number', required: true, default: Number(today().slice(0, 4)) },
        { name: 'accountId', label: 'Category', type: 'select', required: true, options: accounts.filter((a) => a.type === 'income' || a.type === 'expense').map((a) => [a.id, a.name] as [string, string]) },
        { name: 'amount', label: 'Annual amount (₦)', required: true },
      ]} /></Card>}
      <ErrorNote error={q.error ?? remove.error} />
      {q.rows.length === 0 ? <Empty>No budgets set.</Empty> : <Table head={['Year', 'Category', 'Amount', '']} rows={q.rows.map((b) => ({ key: b.id, cells: [b.year, accounts.find((a) => a.id === b.accountId)?.name, formatMoney(b.amountMinor),
        session.can('finance.manage') ? <Button variant="ghost" onClick={() => remove.mutate(b.id)}>Delete</Button> : null] }))} />}
    </>
  );
}
