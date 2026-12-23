// BrowserBudget logic without any DOM or storage access: money, dates, schedules, summaries, file format.
// Loaded as a classic script (global BB) and by the Node tests (module.exports).
(function (global) {
  'use strict';

  var VERSION = 1;
  var UNITS = ['day', 'week', 'month', 'year'];
  var ACCOUNT_TYPES = { bank: 'Bank account', card: 'Credit card', cash: 'Cash', wallet: 'E-wallet', other: 'Other' };
  var MIN_DATE = '2000-01-01';
  var MAX_DATE = '2099-12-31';
  var MAX_AMOUNT = 1e11; // in hundredths

  // ── Dates: always 'YYYY-MM-DD' strings, which sort and compare as text ──
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); } // m is 1-12
  function make(y, m, d) { return y + '-' + pad(m) + '-' + pad(Math.min(d, daysInMonth(y, m))); }
  function split(s) { return s.split('-').map(Number); }
  function toMs(s) { var p = split(s); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { return new Date(toMs(s) + n * 864e5).toISOString().slice(0, 10); }
  function diffDays(a, b) { return Math.round((toMs(b) - toMs(a)) / 864e5); }
  // The day is clamped to the month's length: 31 Jan + 1 month = 28 or 29 Feb.
  function addMonths(s, n) {
    var p = split(s);
    var t = p[0] * 12 + p[1] - 1 + n;
    return make(Math.floor(t / 12), t % 12 + 1, p[2]);
  }
  function shiftMonth(ym, n) { return addMonths(ym + '-01', n).slice(0, 7); }
  function monthEnd(ym) { return make(+ym.slice(0, 4), +ym.slice(5, 7), 31); }
  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < MIN_DATE || s > MAX_DATE) return false;
    var p = split(s);
    return p[1] >= 1 && p[1] <= 12 && p[2] >= 1 && p[2] <= daysInMonth(p[0], p[1]);
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // ── Money: integer hundredths, whatever the currency ──
  // Accepts 12.5, 12,50, 1,234.56 and 1.234,56. Returns null when it is not a positive amount.
  function parseAmount(text) {
    var s = String(text).trim().replace(/[\s\u00A0\u202F']/g, '');
    if (/^[.,]/.test(s)) s = '0' + s;
    var m = /^([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(s);
    if (!m) return null;
    var value = Number(m[1].replace(/[.,]/g, '')) * 100 + Number(((m[2] || '') + '00').slice(0, 2));
    return value > 0 && value <= MAX_AMOUNT ? value : null;
  }

  // ── Schedules ──
  // { type: 'interval', times, every, unit }   `times` payments spread evenly over every `every` units
  // { type: 'monthdays', days: [1, 15] }       these days of each month
  // { type: 'yeardates', dates: ['03-15'] }    these dates (MM-DD) of each year
  function checkSchedule(s) {
    if (!s || typeof s !== 'object') return 'Choose how often it repeats.';
    if (s.type === 'interval') {
      var whole = function (n) { return Number.isInteger(n) && n >= 1 && n <= 999; };
      if (UNITS.indexOf(s.unit) < 0 || !whole(s.every) || !whole(s.times)) return 'Use whole numbers from 1 to 999.';
      if (s.times > s.every * { day: 1, week: 7, month: 28, year: 365 }[s.unit]) return 'At most one payment per day is possible.';
      return '';
    }
    if (s.type === 'monthdays') {
      return Array.isArray(s.days) && s.days.length && s.days.every(function (d) { return Number.isInteger(d) && d >= 1 && d <= 31; })
        ? '' : 'Enter days from 1 to 31, separated by commas.';
    }
    if (s.type === 'yeardates') {
      return Array.isArray(s.dates) && s.dates.length && s.dates.every(function (d) { return typeof d === 'string' && isDate('2024-' + d); })
        ? '' : 'Enter dates as MM-DD, separated by commas.';
    }
    return 'Choose how often it repeats.';
  }

  // All payment dates of a rule from `from` to `to`, both included, in order.
  function occurrences(rule, from, to) {
    var s = rule.schedule;
    var out = [];
    if (from < rule.start) from = rule.start;
    if (rule.end && to > rule.end) to = rule.end;
    if (from > to) return out;
    function push(d) { if (d >= from && d <= to && out.indexOf(d, Math.max(0, out.length - 31)) < 0) out.push(d); }

    if (s.type === 'monthdays') {
      var days = s.days.slice().sort(function (a, b) { return a - b; });
      for (var ym = from.slice(0, 7); ym <= to.slice(0, 7); ym = shiftMonth(ym, 1)) {
        days.forEach(function (d) { push(make(+ym.slice(0, 4), +ym.slice(5), d)); });
      }
      return out;
    }
    if (s.type === 'yeardates') {
      var dates = s.dates.slice().sort();
      for (var y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) {
        dates.forEach(function (d) { push(make(y, +d.slice(0, 2), +d.slice(3))); });
      }
      return out;
    }

    var unit = s.unit, every = s.every, times = s.times;
    // Whole-month steps where possible: 4 times a year means every 3 months on the same day.
    if (unit === 'year') { unit = 'month'; every *= 12; }
    if (unit === 'month' && every % times === 0) { every /= times; times = 1; }
    if (unit === 'week') { unit = 'day'; every *= 7; }
    // Every cycle is counted from the start date, so a payment on the 31st never drifts to the 28th.
    var cycle = function (i) { return unit === 'day' ? addDays(rule.start, i * every) : addMonths(rule.start, i * every); };
    var first = Math.max(0, Math.floor(diffDays(rule.start, from) / (every * (unit === 'day' ? 1 : 31))) - 1);
    for (var i = first, a = cycle(i); a <= to; i++) {
      var b = cycle(i + 1), length = diffDays(a, b);
      for (var k = 0; k < times; k++) push(addDays(a, Math.floor(k * length / times)));
      a = b;
    }
    return out;
  }

  function plural(n, word) { return n === 1 ? word : n + ' ' + word + 's'; }
  function dayName(md) {
    return new Date(toMs('2024-' + md)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  function describe(s) {
    if (s.type === 'monthdays') return 'Monthly on day ' + s.days.join(', ');
    if (s.type === 'yeardates') return 'Yearly on ' + s.dates.map(dayName).join(', ');
    if (s.times === 1) {
      if (s.every === 1) return { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[s.unit];
      if (s.every === 3 && s.unit === 'month') return 'Quarterly';
      return 'Every ' + plural(s.every, s.unit);
    }
    return s.times + ' times ' + (s.every === 1 ? 'a ' + s.unit : 'every ' + plural(s.every, s.unit));
  }

  // Average cost of a rule per year, in hundredths.
  function yearlyCost(rule) {
    var s = rule.schedule;
    var count = s.type === 'monthdays' ? s.days.length * 12
      : s.type === 'yeardates' ? s.dates.length
      : s.times / s.every * { day: 365.25, week: 365.25 / 7, month: 12, year: 1 }[s.unit];
    return Math.round(rule.amount * count);
  }

  // Turns recurring payments that are due into normal expenses. Each rule remembers the day it was
  // processed up to, so an expense the user deleted or changed is never added again.
  function postDue(data, day) {
    var added = 0;
    data.recurring.forEach(function (rule) {
      if (rule.paused || (rule.postedThrough && rule.postedThrough >= day)) return;
      var from = rule.postedThrough ? addDays(rule.postedThrough, 1) : rule.start;
      occurrences(rule, from, day).forEach(function (date) {
        data.expenses.push({
          id: rule.id + ':' + date, date: date, amount: rule.amount, categoryId: rule.categoryId,
          accountId: rule.accountId, note: rule.name, recurringId: rule.id
        });
        added++;
      });
      rule.postedThrough = day;
    });
    return added;
  }

  // Payments missed while paused are skipped, one due today still counts.
  function setPaused(rule, paused, day) {
    rule.paused = paused;
    var yesterday = addDays(day, -1);
    if (!paused && (!rule.postedThrough || rule.postedThrough < yesterday)) rule.postedThrough = yesterday;
  }

  // Expected payments after `day`, up to `to`: [{ date, rule }].
  function upcoming(data, day, to) {
    var out = [];
    data.recurring.forEach(function (rule) {
      if (rule.paused) return;
      occurrences(rule, addDays(day, 1), to).forEach(function (date) { out.push({ date: date, rule: rule }); });
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  // ── Summaries ──
  function total(list) { return list.reduce(function (sum, e) { return sum + e.amount; }, 0); }
  // period: '2026-12' or '2026'
  function inPeriod(list, period) { return list.filter(function (e) { return e.date.indexOf(period + '-') === 0; }); }
  // Every filter is optional: period ('2026-12', '2026'), from, to, category, account, type ('single' or 'recurring'),
  // and test, a function for anything else. Newest first.
  function filterExpenses(list, f) {
    return list.filter(function (e) {
      return (!f.period || e.date.indexOf(f.period + '-') === 0) && (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to)
        && (!f.category || e.categoryId === f.category) && (!f.account || e.accountId === f.account)
        && (!f.type || (f.type === 'recurring') === !!e.recurringId) && (!f.test || f.test(e));
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }
  // [{ id, amount }] by descending amount; key is 'categoryId' or 'accountId'
  function groupBy(list, key) {
    var sums = new Map();
    list.forEach(function (e) { sums.set(e[key], (sums.get(e[key]) || 0) + e.amount); });
    return Array.from(sums, function (x) { return { id: x[0], amount: x[1] }; })
      .sort(function (a, b) { return b.amount - a.amount; });
  }
  function monthTotals(list, lastMonth, count) {
    var out = [];
    for (var i = count - 1; i >= 0; i--) out.push({ month: shiftMonth(lastMonth, -i), amount: 0 });
    var index = new Map(out.map(function (m) { return [m.month, m]; }));
    list.forEach(function (e) { var m = index.get(e.date.slice(0, 7)); if (m) m.amount += e.amount; });
    return out;
  }

  // ── Data ──
  function newId() {
    var bytes = global.crypto.getRandomValues(new Uint8Array(8));
    return Array.from(bytes, function (b) { return (b + 256).toString(16).slice(1); }).join('');
  }

  function defaults() {
    var categories = [
      ['housing', 'Housing & rent'], ['utilities', 'Utilities & internet'], ['groceries', 'Groceries'], ['eating-out', 'Eating out'],
      ['transport', 'Transport'], ['health', 'Health'], ['insurance', 'Insurance'], ['subscriptions', 'Subscriptions'],
      ['shopping', 'Shopping'], ['leisure', 'Leisure'], ['travel', 'Travel'], ['other', 'Other']
    ];
    var accounts = [['bank-1', 'Bank 1', 'bank'], ['bank-2', 'Bank 2', 'bank'], ['bank-3', 'Bank 3', 'bank'],
      ['card', 'Credit card', 'card'], ['cash', 'Cash', 'cash']];
    return {
      app: 'browserbudget', version: VERSION, updatedAt: null, currency: 'EUR',
      categories: categories.map(function (c) { return { id: c[0], name: c[1], limit: null, archived: false }; }),
      accounts: accounts.map(function (a) { return { id: a[0], name: a[1], type: a[2], archived: false }; }),
      expenses: [], recurring: []
    };
  }

  // Checks data from a file or from storage and returns a clean copy, or throws an Error with a readable reason.
  function normalize(raw) {
    function fail(msg) { throw new Error(msg); }
    if (!raw || typeof raw !== 'object' || raw.app !== 'browserbudget') fail('This is not a BrowserBudget file.');
    if (!Number.isInteger(raw.version) || raw.version < 1) fail('The file has no valid version.');
    if (raw.version > VERSION) fail('The file was made by a newer version of BrowserBudget.');
    if (typeof raw.currency !== 'string' || !/^[A-Z]{3}$/.test(raw.currency)) fail('The file has no valid currency.');

    function rows(key, label, convert) {
      if (!Array.isArray(raw[key])) fail('The file has no list of ' + key + '.');
      var ids = new Set();
      return raw[key].map(function (r, i) {
        var where = label + ' ' + (i + 1);
        if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) fail(where + ' has no id.');
        if (ids.has(r.id)) fail(where + ' has a duplicate id.');
        ids.add(r.id);
        return convert(r, where);
      });
    }
    function name(r, where) {
      if (typeof r.name !== 'string' || !r.name.trim()) fail(where + ' has no name.');
      return r.name.trim();
    }
    function amount(value, where) {
      if (!Number.isInteger(value) || value <= 0 || value > MAX_AMOUNT) fail(where + ' has an invalid amount.');
      return value;
    }
    function date(value, where) {
      if (!isDate(value)) fail(where + ' has an invalid date.');
      return value;
    }

    var out = { app: 'browserbudget', version: VERSION, updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null, currency: raw.currency };
    out.categories = rows('categories', 'Category', function (r, w) {
      return { id: r.id, name: name(r, w), limit: r.limit == null ? null : amount(r.limit, w), archived: !!r.archived };
    });
    out.accounts = rows('accounts', 'Account', function (r, w) {
      return { id: r.id, name: name(r, w), type: Object.hasOwn(ACCOUNT_TYPES, r.type) ? r.type : 'other', archived: !!r.archived };
    });
    ['categories', 'accounts'].forEach(function (key) {
      if (!out[key].some(function (x) { return !x.archived; })) fail('The file has no active ' + key + '.');
    });
    var categoryIds = new Set(out.categories.map(function (c) { return c.id; }));
    var accountIds = new Set(out.accounts.map(function (a) { return a.id; }));
    function refs(r, where) {
      if (!categoryIds.has(r.categoryId)) fail(where + ' has an unknown category.');
      if (!accountIds.has(r.accountId)) fail(where + ' has an unknown account.');
    }
    out.expenses = rows('expenses', 'Expense', function (r, w) {
      refs(r, w);
      var e = { id: r.id, date: date(r.date, w), amount: amount(r.amount, w), categoryId: r.categoryId, accountId: r.accountId, note: typeof r.note === 'string' ? r.note : '' };
      if (typeof r.recurringId === 'string') e.recurringId = r.recurringId;
      return e;
    });
    out.recurring = rows('recurring', 'Recurring payment', function (r, w) {
      refs(r, w);
      var problem = checkSchedule(r.schedule);
      if (problem) fail(w + ' has an invalid schedule.');
      var s = r.schedule;
      return {
        id: r.id, name: name(r, w), amount: amount(r.amount, w), categoryId: r.categoryId, accountId: r.accountId,
        schedule: s.type === 'interval' ? { type: s.type, times: s.times, every: s.every, unit: s.unit }
          : s.type === 'monthdays' ? { type: s.type, days: s.days.slice() } : { type: s.type, dates: s.dates.slice() },
        start: date(r.start, w), end: r.end == null ? null : date(r.end, w), paused: !!r.paused,
        postedThrough: r.postedThrough == null ? null : date(r.postedThrough, w)
      };
    });
    return out;
  }

  // `list` is the part of data.expenses to export; all of them if left out.
  function toCsv(data, list) {
    var names = function (list) { return new Map(list.map(function (x) { return [x.id, x.name]; })); };
    var categories = names(data.categories), accounts = names(data.accounts);
    function cell(text) {
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // spreadsheets would run it as a formula
      return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }
    var lines = (list || data.expenses).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).map(function (e) {
      return [e.date, (e.amount / 100).toFixed(2), data.currency, categories.get(e.categoryId), accounts.get(e.accountId), e.note, e.recurringId ? 'yes' : 'no'].map(cell).join(',');
    });
    return ['Date,Amount,Currency,Category,Account,Note,Recurring'].concat(lines).join('\r\n') + '\r\n';
  }

  var BB = global.BB = {
    ACCOUNT_TYPES: ACCOUNT_TYPES, MIN_DATE: MIN_DATE, MAX_DATE: MAX_DATE,
    addDays: addDays, addMonths: addMonths, shiftMonth: shiftMonth, monthEnd: monthEnd, diffDays: diffDays, isDate: isDate, today: today,
    parseAmount: parseAmount, checkSchedule: checkSchedule, occurrences: occurrences, describe: describe, yearlyCost: yearlyCost,
    postDue: postDue, setPaused: setPaused, upcoming: upcoming,
    total: total, inPeriod: inPeriod, filterExpenses: filterExpenses, groupBy: groupBy, monthTotals: monthTotals,
    newId: newId, defaults: defaults, normalize: normalize, toCsv: toCsv
  };
  if (typeof module !== 'undefined') module.exports = BB;
}(typeof globalThis !== 'undefined' ? globalThis : this));
