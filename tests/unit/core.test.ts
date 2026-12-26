import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assignableRoles, can, isOrgWide, isStaff } from '../../src/config/permissions';
import { indexes, withBlock } from '../../scripts/generate.mjs';
import { balances, expenseBy, incomeAndExpense, type LedgerAccount, type LedgerEntry } from '../../src/utils/accounting';
import { daysUntilBirthday } from '../../src/utils/birthdays';
import { parseCsv, toCsv } from '../../src/utils/csv';
import { addDays, formatDate, today } from '../../src/utils/format';
import { parseMoney } from '../../src/utils/money';
import { initialValues, schemaFor, type Field } from '../../src/components/Form';

describe('permissions', () => {
  const user = (role: string, extra = {}) => ({ role, status: 'active', ...extra });
  it('gives nothing to pending accounts', () => expect(can({ role: 'owner', status: 'pending' }, 'members.view')).toBe(false));
  it('keeps pastoral and finance away from ordinary administrators', () => {
    for (const role of ['super_admin', 'general_admin', 'branch_admin', 'department_head', 'member']) {
      expect(can(user(role), 'pastoral.view')).toBe(false);
      expect(can(user(role), 'finance.view')).toBe(false);
    }
  });
  it('never lets anyone hand out the owner role', () => {
    for (const role of ['owner', 'super_admin', 'general_admin', 'branch_admin']) expect(assignableRoles(user(role))).not.toContain('owner');
  });
  it('limits who can create finance roles', () => {
    for (const role of ['super_admin', 'general_admin', 'branch_admin']) expect(assignableRoles(user(role))).not.toContain('finance_admin');
  });
  it('supports extra grants and branch scoping', () => {
    expect(can(user('member', { grants: ['events.manage'] }), 'events.manage')).toBe(true);
    expect(isOrgWide(user('branch_admin'))).toBe(false);
    expect(isStaff(user('member'))).toBe(false);
  });
});

describe('generated files are up to date (npm run rules:generate)', () => {
  const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  it('rules', () => expect(read('firestore.rules')).toBe(withBlock(read('firestore.rules'))));
  it('indexes', () => expect(JSON.parse(read('firestore.indexes.json'))).toEqual(indexes()));
});

describe('money', () => {
  it('converts naira text to kobo exactly', () => {
    expect(parseMoney('₦1,500.50')).toBe(150050);
    expect(parseMoney('0.1')).toBe(10);
    expect(parseMoney('19.99')).toBe(1999);
  });
  it('rejects negatives, extra decimals and text', () => {
    for (const bad of ['-1', '1.234', 'abc', '', '1e5']) expect(parseMoney(bad)).toBeNull();
  });
});

describe('accounting', () => {
  const accounts: LedgerAccount[] = [{ id: 'c', name: 'Cash', type: 'asset' }, { id: 't', name: 'Tithes', type: 'income' }, { id: 'u', name: 'Utilities', type: 'expense' }];
  const e = (id: string, debit: string, credit: string, amountMinor: number, extra = {}): LedgerEntry =>
    ({ id, date: '2026-01-10', debitAccountId: debit, creditAccountId: credit, amountMinor, status: 'posted', ...extra });
  const entries = [e('1', 'c', 't', 1000), e('2', 'u', 'c', 300, { departmentId: 'd' }), e('3', 'c', 't', 999, { status: 'draft' })];
  it('counts only posted entries and always balances', () => {
    const rows = balances(accounts, entries);
    expect(rows.reduce((n, r) => n + r.debit, 0)).toBe(rows.reduce((n, r) => n + r.credit, 0));
    expect(rows.find((r) => r.account.id === 'c')!.balance).toBe(700);
    expect(incomeAndExpense(accounts, entries)).toMatchObject({ totalIncome: 1000, totalExpense: 300, surplus: 700 });
  });
  it('nets off reversals', () => {
    const reversed = [...entries, e('2_rev', 'c', 'u', 300, { departmentId: 'd' })];
    expect(incomeAndExpense(accounts, reversed).totalExpense).toBe(0);
    expect(expenseBy('departmentId', accounts, reversed).get('d')!.expense).toBe(0);
  });
});

describe('dates and birthdays', () => {
  it('uses Lagos time', () => expect(today(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01'));
  it('formats DD/MM/YYYY', () => expect(formatDate('2026-03-07')).toBe('07/03/2026'));
  it('adds days', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
  it('counts to the next birthday, across the year end and leap days', () => {
    expect(daysUntilBirthday('1990-12-17', '2026-12-17')).toBe(0);
    expect(daysUntilBirthday('1990-01-01', '2026-12-31')).toBe(1);
    expect(daysUntilBirthday('1996-02-29', '2027-02-27')).toBe(1);
  });
});

describe('CSV', () => {
  it('round-trips quoted text', () => expect(parseCsv(toCsv([{ a: 'x,"y"\nz' }], ['a']))).toEqual([['a'], ['x,"y"\nz']]));
  it('neutralises spreadsheet formulas', () => expect(toCsv([{ a: '=HYPERLINK(1)' }], ['a'])).toContain("'=HYPERLINK"));
});

describe('form validation', () => {
  const fields: Field[] = [
    { name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'link', label: 'Link', type: 'url' }, { name: 'consent', label: 'Consent', type: 'checkbox', required: true },
  ];
  const check = (v: object) => schemaFor(fields).safeParse({ ...initialValues(fields), ...v }).success;
  it('requires required fields and consent', () => {
    expect(check({ name: 'A', consent: true })).toBe(true);
    expect(check({ name: ' ', consent: true })).toBe(false);
    expect(check({ name: 'A', consent: false })).toBe(false);
  });
  it('rejects bad emails and unsafe links', () => {
    expect(check({ name: 'A', consent: true, email: 'nope' })).toBe(false);
    expect(check({ name: 'A', consent: true, link: 'javascript:alert(1)' })).toBe(false);
  });
});

import { compareBackup, validateBackup } from '@/utils/backup';
describe('backup check', () => {
  it('rejects files that are not backups or are damaged', () => {
    expect(validateBackup(null)).toBeTruthy();
    expect(validateBackup({ nope: 1 })).toBeTruthy();
    expect(validateBackup({ data: { members: [{ name: 'no id' }] } })).toBeTruthy();
    expect(validateBackup({ data: { members: [{ id: 'a' }] } })).toBeNull();
  });
  it('reports what is missing or newer than the file', () => {
    const [row] = compareBackup({ data: { members: [{ id: 'a' }, { id: 'b' }] } }, { members: [{ id: 'b' }, { id: 'c' }, { id: 'd' }] });
    expect(row).toEqual({ collection: 'members', inFile: 2, now: 3, missingNow: 1, newerThanFile: 2 });
  });
});
