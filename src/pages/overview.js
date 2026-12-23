// Overview: totals, spending per month, by category and by account, upcoming payments, latest expenses.
(function () {
  'use strict';
  var ui = BB.ui, esc = ui.esc, money = ui.money;
  var root = document.getElementById('app');
  var mode = BB.store.prefs().overviewMode === 'year' ? 'year' : 'month';
  var month = BB.today().slice(0, 7);
  var tableOpen = false;

  function percent(part, whole) { return whole ? Math.round(part / whole * 100) + '%' : '0%'; }

  function stat(label, value, note) {
    return '<div class="stat"><span class="stat-label">' + label + '</span><span class="stat-value">' + value + '</span><span class="stat-note">' + (note || '') + '</span></div>';
  }

  function comparison(now, before, label) {
    if (!before) return 'Nothing recorded in ' + label;
    var diff = now - before;
    return diff === 0 ? 'Same as ' + label : money(Math.abs(diff)) + (diff > 0 ? ' more than ' : ' less than ') + label;
  }

  function monthChart(months, period) {
    var max = Math.max.apply(null, months.map(function (m) { return m.amount; }));
    if (!max) return '<p class="muted">Nothing recorded in these months.</p>';
    return '<div class="chart" role="group" aria-label="Spending per month">'
      + '<div class="chart-max"><span>' + money(max) + '</span></div><div class="bars">'
      + months.map(function (m) {
        var current = m.month === period;
        return '<button type="button" class="bar' + (current ? ' current' : '') + '" data-month="' + m.month + '"' + (current ? ' aria-current="true"' : '')
          + ' aria-label="' + ui.month(m.month) + ': ' + esc(money(m.amount)) + '">'
          + '<span class="bar-plot"><span class="bar-fill" style="height:' + (m.amount / max * 100).toFixed(2) + '%"></span></span>'
          + '<span class="bar-label">' + ui.month(m.month, 'short') + '</span>'
          + '<span class="bar-tip" aria-hidden="true">' + ui.month(m.month) + '<b>' + esc(money(m.amount)) + '</b></span></button>';
      }).join('') + '</div></div>'
      + '<details class="as-table"' + (tableOpen ? ' open' : '') + '><summary>Show as table</summary><table class="data compact"><thead><tr><th>Month</th><th class="num">Spent</th></tr></thead><tbody>'
      + months.map(function (m) { return '<tr><td>' + ui.month(m.month) + '</td><td class="num">' + money(m.amount) + '</td></tr>'; }).join('') + '</tbody></table></details>';
  }

  function breakdown(key, param, list, period) {
    var groups = BB.groupBy(list, param + 'Id');
    var sum = BB.total(list);
    if (mode === 'month' && key === 'categories') {
      // A category with a limit shows even before anything was spent in it.
      BB.store.get().categories.forEach(function (c) {
        if (c.limit && !c.archived && !groups.some(function (g) { return g.id === c.id; })) groups.push({ id: c.id, amount: 0 });
      });
    }
    if (!groups.length) return '<p class="muted">Nothing recorded in this period.</p>';
    var max = groups[0].amount;
    return '<ul class="breakdown">' + groups.map(function (g) {
      var limit = mode === 'month' && key === 'categories' ? (ui.byId(key, g.id) || {}).limit : null;
      var over = limit && g.amount > limit;
      return '<li><div class="bd-head"><a href="expenses/?period=' + period + '&amp;' + param + '=' + encodeURIComponent(g.id) + '">' + esc(ui.nameOf(key, g.id)) + '</a>'
        + '<span class="bd-value">' + money(g.amount) + ' <span class="muted">' + percent(g.amount, sum) + '</span></span></div>'
        + '<div class="bd-track"><span style="width:' + (max ? (g.amount / max * 100).toFixed(2) : 0) + '%"></span></div>'
        + (limit ? '<div class="bd-limit' + (over ? ' over' : '') + '">' + (over ? '\u26A0 ' + money(g.amount - limit) + ' over the limit of ' + money(limit) : money(limit - g.amount) + ' left of ' + money(limit)) + '</div>' : '')
        + '</li>';
    }).join('') + '</ul>';
  }

  function render() {
    var data = BB.store.get();
    var today = BB.today();
    var thisMonth = today.slice(0, 7);
    var latest = data.expenses.reduce(function (max, e) { return e.date > max ? e.date : max; }, today).slice(0, 7);
    var year = month.slice(0, 4);
    var period = mode === 'year' ? year : month;
    var list = BB.inPeriod(data.expenses, period);
    var sum = BB.total(list);
    var recurring = BB.total(list.filter(function (e) { return e.recurringId; }));
    var isCurrent = mode === 'year' ? year === thisMonth.slice(0, 4) : month === thisMonth;

    // A running period is compared with the same days of the previous one.
    var step = mode === 'year' ? 12 : 1;
    var previous = BB.shiftMonth(month, -step);
    var previousList = BB.inPeriod(data.expenses, mode === 'year' ? previous.slice(0, 4) : previous);
    var soFar = list;
    if (isCurrent) {
      var until = BB.addMonths(today, -step);
      previousList = previousList.filter(function (e) { return e.date <= until; });
      soFar = list.filter(function (e) { return e.date <= today; });
    }
    var previousName = (isCurrent ? 'the same days of ' : '') + (mode === 'year' ? previous.slice(0, 4) : ui.month(previous));

    var last = thisMonth;
    if (month > last || BB.shiftMonth(month, 11) < last) last = month;
    var months = BB.monthTotals(data.expenses, mode === 'year' ? year + '-12' : last, 12);

    var stats = stat('Spent', money(sum), comparison(BB.total(soFar), BB.total(previousList), previousName))
      + stat('Recurring', money(recurring), percent(recurring, sum) + ' of the spending');
    if (isCurrent) {
      var rest = BB.upcoming(data, today, mode === 'year' ? year + '-12-31' : BB.monthEnd(month));
      stats += stat('Still to come', money(rest.reduce(function (s, u) { return s + u.rule.amount; }, 0)),
        rest.length + ' recurring payment' + (rest.length === 1 ? '' : 's') + ' until the end of the ' + mode);
    } else {
      stats += stat('Expenses', String(list.length), list.length ? money(Math.round(sum / list.length)) + ' on average' : '');
    }

    var next = BB.upcoming(data, today, BB.addDays(today, 30));
    var recent = data.expenses.map(function (e, i) { return [e, i]; }).sort(function (a, b) {
      return a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : b[1] - a[1];
    }).slice(0, 5).map(function (x) { return x[0]; });
    var atEnd = mode === 'year' ? year >= latest.slice(0, 4) : month >= latest;

    var focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    var refocus = focused.month ? '[data-month="' + focused.month + '"]' : focused.step ? '[data-step="' + focused.step + '"]' : focused.mode ? '[data-mode="' + focused.mode + '"]' : '';

    root.innerHTML = '<div class="toolbar"><div class="controls">'
      + '<button type="button" class="ghost icon-btn" data-step="-1" aria-label="Previous ' + mode + '">\u2039</button>'
      + '<strong class="period" aria-live="polite">' + (mode === 'year' ? year : ui.month(month)) + '</strong>'
      + '<button type="button" class="ghost icon-btn" data-step="1" aria-label="Next ' + mode + '"' + (atEnd ? ' disabled' : '') + '>\u203A</button>'
      + '<div class="segments" role="group" aria-label="Period">'
      + ['month', 'year'].map(function (m) { return '<button type="button" data-mode="' + m + '" aria-pressed="' + (m === mode) + '">' + (m === 'month' ? 'Month' : 'Year') + '</button>'; }).join('')
      + '</div></div><button type="button" data-add-expense>Add expense</button></div>'
      + (data.expenses.length || data.recurring.length ? '' : '<div class="card"><h2>Start here</h2><ul class="points">'
        + '<li><b>Add an expense</b> with the button above. Twelve common categories are ready to use.</li>'
        + '<li><b>Add rent and subscriptions</b> under <a href="recurring/">Recurring</a>; they are then entered for you when due.</li>'
        + '<li><b>Rename the accounts</b> to match yours under <a href="setup/">Categories &amp; accounts</a>.</li></ul></div>')
      + '<div class="stats">' + stats + '</div>'
      + '<section class="card"><h2>Spending per month</h2>' + monthChart(months, mode === 'year' ? '' : month) + '</section>'
      + '<div class="columns"><section class="card"><h2>By category</h2>' + breakdown('categories', 'category', list, period) + '</section>'
      + '<section class="card"><h2>By account</h2>' + breakdown('accounts', 'account', list, period) + '</section></div>'
      + '<section class="card"><h2>Due in the next 30 days</h2>' + (next.length
        ? '<table class="data compact"><tbody>' + next.map(function (u) {
          return '<tr><td class="nowrap">' + ui.day(u.date) + '</td><td class="main">' + esc(u.rule.name) + '</td><td class="num">' + money(u.rule.amount) + '</td></tr>';
        }).join('') + '</tbody></table>'
        : '<p class="muted">No recurring payments are due.</p>') + '</section>'
      + '<section class="card"><h2>Latest expenses</h2>' + (recent.length ? ui.expenseTable(recent) + '<p class="note"><a href="expenses/">All expenses</a></p>' : '<p class="muted">Nothing recorded yet.</p>') + '</section>';
    if (refocus && root.querySelector(refocus)) root.querySelector(refocus).focus();
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.step) month = BB.shiftMonth(month, b.dataset.step * (mode === 'year' ? 12 : 1));
    else if (b.dataset.mode) { mode = b.dataset.mode; BB.store.setPrefs({ overviewMode: mode }); }
    else if (b.dataset.month) { month = b.dataset.month; mode = 'month'; BB.store.setPrefs({ overviewMode: mode }); }
    else return;
    render();
  });
  root.addEventListener('toggle', function (e) { if (e.target.classList.contains('as-table')) tableOpen = e.target.open; }, true);

  ui.start(render);

  // The installed app's "Add expense" shortcut opens ./?add
  if (new URLSearchParams(location.search).has('add')) {
    history.replaceState(null, '', location.pathname);
    ui.expenseForm();
  }
}());
