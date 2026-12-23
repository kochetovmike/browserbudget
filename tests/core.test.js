'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const BB = require('../src/core.js');

const rule = (schedule, start, extra) => ({
  id: 'r', name: 'Rent', amount: 1000, categoryId: 'housing', accountId: 'cash', schedule, start, end: null, paused: false, postedThrough: null, ...extra
});
const every = (times, n, unit) => ({ type: 'interval', times, every: n, unit });
const withRule = (r) => ({ ...BB.defaults(), recurring: [r] });

test('parseAmount reads both decimal styles', () => {
  const cases = { '12': 1200, '12.5': 1250, '12,50': 1250, '1,234.56': 123456, '1.234,56': 123456, '1 234,5': 123450, '1,234': 123400, '.5': 50, '0.29': 29 };
  for (const [text, value] of Object.entries(cases)) assert.equal(BB.parseAmount(text), value, text);
  for (const text of ['', '0', '-5', 'abc', '1.2.3', '0.125', '1e5', '99999999999']) assert.equal(BB.parseAmount(text), null, text);
});

test('monthly on the 31st clamps without drifting', () => {
  assert.deepEqual(BB.occurrences(rule(every(1, 1, 'month'), '2027-01-31'), '2027-01-01', '2027-05-01'),
    ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('yearly on 29 February', () => {
  assert.deepEqual(BB.occurrences(rule(every(1, 1, 'year'), '2024-02-29'), '2025-01-01', '2028-12-31'),
    ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
});

test('several times per period', () => {
  assert.deepEqual(BB.occurrences(rule(every(4, 1, 'year'), '2026-01-15'), '2026-01-01', '2026-12-31'),
    ['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15']);
  assert.deepEqual(BB.occurrences(rule(every(2, 1, 'month'), '2026-04-01'), '2026-04-01', '2026-05-31'),
    ['2026-04-01', '2026-04-16', '2026-05-01', '2026-05-16']);
  assert.equal(BB.occurrences(rule(every(5, 1, 'year'), '2026-01-01'), '2026-01-01', '2026-12-31').length, 5);
});

test('day and date lists', () => {
  assert.deepEqual(BB.occurrences(rule({ type: 'monthdays', days: [30, 31, 1] }, '2027-02-01'), '2027-02-01', '2027-03-31'),
    ['2027-02-01', '2027-02-28', '2027-03-01', '2027-03-30', '2027-03-31']);
  assert.deepEqual(BB.occurrences(rule({ type: 'yeardates', dates: ['09-15', '03-15'] }, '2026-04-01'), '2026-01-01', '2027-12-31'),
    ['2026-09-15', '2027-03-15', '2027-09-15']);
});

test('a window gives the same dates as filtering the full series', () => {
  for (const s of [every(1, 1, 'day'), every(2, 3, 'week'), every(3, 5, 'day'), every(3, 2, 'month'), every(5, 1, 'year'), every(1, 7, 'month')]) {
    const r = rule(s, '2020-01-31');
    const full = BB.occurrences(r, '2020-01-01', '2030-12-31');
    for (const from of ['2020-02-29', '2023-06-15', '2027-01-01']) {
      const to = BB.addDays(from, 500);
      assert.deepEqual(BB.occurrences(r, from, to), full.filter((d) => d >= from && d <= to), JSON.stringify(s) + from);
    }
  }
});

test('start and end limit a rule', () => {
  assert.deepEqual(BB.occurrences(rule(every(1, 1, 'week'), '2026-01-05', { end: '2026-01-19' }), '2025-01-01', '2027-01-01'),
    ['2026-01-05', '2026-01-12', '2026-01-19']);
});

test('postDue adds each payment once and does not restore deleted ones', () => {
  const data = withRule(rule(every(1, 1, 'month'), '2026-01-10'));
  assert.equal(BB.postDue(data, '2026-03-10'), 3);
  assert.equal(BB.postDue(data, '2026-03-10'), 0);
  data.expenses.pop();
  assert.equal(BB.postDue(data, '2026-03-20'), 0);
  assert.equal(BB.postDue(data, '2026-04-10'), 1);
  assert.equal(data.expenses.at(-1).date, '2026-04-10');
});

test('payments missed while paused are skipped', () => {
  const data = withRule(rule(every(1, 1, 'month'), '2026-01-10'));
  BB.postDue(data, '2026-01-10');
  BB.setPaused(data.recurring[0], true, '2026-01-11');
  assert.equal(BB.postDue(data, '2026-04-10'), 0);
  assert.equal(BB.upcoming(data, '2026-04-10', '2026-12-31').length, 0);
  BB.setPaused(data.recurring[0], false, '2026-04-10');
  assert.equal(BB.postDue(data, '2026-04-10'), 1);
});

test('summaries', () => {
  const list = [['2026-11-30', 100, 'a'], ['2026-12-01', 200, 'b'], ['2026-12-31', 300, 'a']].map(([date, amount, categoryId]) => ({ date, amount, categoryId }));
  assert.equal(BB.total(BB.inPeriod(list, '2026-12')), 500);
  assert.deepEqual(BB.groupBy(list, 'categoryId'), [{ id: 'a', amount: 400 }, { id: 'b', amount: 200 }]);
  assert.deepEqual(BB.monthTotals(list, '2027-01', 3).map((m) => m.amount), [100, 500, 0]);
  assert.equal(BB.yearlyCost(rule(every(2, 1, 'month'), '2026-01-01')), 24000);
});

test('normalize round-trips valid data and rejects broken files', () => {
  const data = withRule(rule({ type: 'monthdays', days: [1, 15] }, '2026-01-01'));
  BB.postDue(data, '2026-02-01');
  assert.deepEqual(BB.normalize(JSON.parse(JSON.stringify(data))), data);
  const broken = (change) => { const d = structuredClone(data); change(d); return () => BB.normalize(d); };
  assert.throws(() => BB.normalize({}), /not a BrowserBudget file/);
  assert.throws(broken((d) => { d.version = 99; }), /newer version/);
  assert.throws(broken((d) => { d.expenses[1].date = '2026-02-30'; }), /Expense 2 has an invalid date/);
  assert.throws(broken((d) => { d.expenses[0].categoryId = 'x'; }), /unknown category/);
  assert.throws(broken((d) => { d.expenses[0].amount = 1.5; }), /invalid amount/);
  assert.throws(broken((d) => { d.recurring[0].schedule = every(40, 1, 'month'); }), /invalid schedule/);
});

test('filterExpenses combines filters, and toCsv exports only the given list', () => {
  const data = withRule(rule(every(1, 1, 'month'), '2026-01-10'));
  BB.postDue(data, '2026-03-10');
  data.expenses.push({ id: 'x', date: '2026-02-10', amount: 500, categoryId: 'other', accountId: 'card', note: 'one' });
  const ids = (f) => BB.filterExpenses(data.expenses, f).map((e) => e.id);
  assert.equal(ids({}).length, 4);
  assert.deepEqual(ids({ from: '2026-02-10', to: '2026-03-09' }), ['r:2026-02-10', 'x']);
  assert.deepEqual(ids({ type: 'single' }), ['x']);
  assert.deepEqual(ids({ type: 'recurring', period: '2026-02', account: 'cash' }), ['r:2026-02-10']);
  assert.deepEqual(ids({ period: '2026', category: 'other' }), ['x']);
  const csv = BB.toCsv(data, BB.filterExpenses(data.expenses, { type: 'single' })).trim().split('\r\n');
  assert.deepEqual(csv.slice(1), ['2026-02-10,5.00,EUR,Other,Credit card,one,no']);
});

test('toCsv quotes text and defuses formulas', () => {
  const data = BB.defaults();
  data.expenses.push({ id: '1', date: '2026-01-01', amount: 1205, categoryId: 'other', accountId: 'cash', note: '=1+1, "x"' });
  assert.equal(BB.toCsv(data).split('\r\n')[1], '2026-01-01,12.05,EUR,Other,Cash,"\'=1+1, ""x""",no');
});
