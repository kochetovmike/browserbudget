// Expenses: the filtered list and its CSV export. The filters live in the address, so the Overview can link to them.
(function () {
  'use strict';
  var ui = BB.ui, esc = ui.esc;
  var PAGE = 100;
  var filters = document.getElementById('filters');
  var results = document.getElementById('results');
  var range = document.getElementById('range');
  var exportButton = document.getElementById('export');
  var query = new URLSearchParams(location.search);
  var state = {
    period: query.get('period') || BB.today().slice(0, 7),
    category: query.get('category') || '',
    account: query.get('account') || '',
    type: query.get('type') || '',
    from: query.get('from') || '',
    to: query.get('to') || '',
    q: query.get('q') || ''
  };
  var shown = PAGE;

  function select(name, label, all, choices) {
    return ui.field(label, '<select class="fmt" name="' + name + '"><option value="">' + all + '</option>' + choices.map(function (c) {
      return '<option value="' + esc(c[0]) + '"' + (c[0] === state[name] ? ' selected' : '') + '>' + esc(c[1]) + '</option>';
    }).join('') + '</select>');
  }

  function renderFilters() {
    var data = BB.store.get();
    var months = new Set([BB.today().slice(0, 7)]);
    data.expenses.forEach(function (e) { months.add(e.date.slice(0, 7)); });
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(state.period)) months.add(state.period);
    else if (!/^\d{4}$/.test(state.period) && state.period !== 'all' && state.period !== 'range') state.period = BB.today().slice(0, 7);
    var years = new Set(Array.from(months, function (m) { return m.slice(0, 4); }));
    if (/^\d{4}$/.test(state.period)) years.add(state.period);
    var periods = [];
    Array.from(years).sort().reverse().forEach(function (y) {
      periods.push([y, 'Year ' + y]);
      Array.from(months).filter(function (m) { return m.slice(0, 4) === y; }).sort().reverse().forEach(function (m) { periods.push([m, ui.month(m)]); });
    });
    var row = function (x) { return [x.id, x.name]; };
    periods.unshift(['range', 'Custom range\u2026']);
    filters.querySelector('.selects').innerHTML = select('period', 'Period', 'All time', periods)
      + select('category', 'Category', 'All categories', data.categories.map(row))
      + select('account', 'Account', 'All accounts', data.accounts.map(row))
      + select('type', 'Type', 'All types', [['single', 'One-time'], ['recurring', 'Recurring']]);
    range.hidden = state.period !== 'range';
  }

  function matching() {
    var q = state.q.trim().toLowerCase();
    var custom = state.period === 'range';
    return BB.filterExpenses(BB.store.get().expenses, {
      period: custom || state.period === 'all' ? '' : state.period, from: custom && state.from, to: custom && state.to,
      category: state.category, account: state.account, type: state.type,
      test: q && function (e) { return (e.note + ' ' + ui.nameOf('categories', e.categoryId)).toLowerCase().indexOf(q) >= 0; }
    });
  }

  function renderResults() {
    var list = matching();
    var reversed = state.period === 'range' && state.from && state.to && state.from > state.to;
    exportButton.disabled = !list.length;
    results.innerHTML = '<p class="result-line" role="status"><b>' + ui.money(BB.total(list)) + '</b> <span class="muted">in ' + list.length + ' expense' + (list.length === 1 ? '' : 's') + '</span></p>'
      + (list.length ? ui.expenseTable(list.slice(0, shown)) : '<p class="muted">' + (reversed ? 'The start date is after the end date.' : 'No expenses match these filters.') + '</p>')
      + (list.length > shown ? '<p><button type="button" class="ghost" data-more>Show more</button></p>' : '');
  }
  function render() { renderFilters(); renderResults(); }

  filters.addEventListener('submit', function (e) { e.preventDefault(); });
  filters.addEventListener('input', function (e) {
    state[e.target.name] = e.target.value || (e.target.name === 'period' ? 'all' : '');
    range.hidden = state.period !== 'range';
    shown = PAGE;
    var params = new URLSearchParams();
    Object.keys(state).forEach(function (k) { if (state[k]) params.set(k, state[k]); });
    history.replaceState(null, '', '?' + params);
    renderResults();
  });
  results.addEventListener('click', function (e) { if (e.target.closest('[data-more]')) { shown += PAGE; renderResults(); } });

  exportButton.addEventListener('click', function () {
    var list = matching();
    var label = state.period === 'range' ? (state.from || 'start') + '_' + (state.to || 'end') : state.period;
    BB.files.downloadCsv(label, list);
    ui.toast('Exported ' + list.length + ' expense' + (list.length === 1 ? '' : 's') + '.');
  });

  ['q', 'from', 'to'].forEach(function (name) { filters.elements[name].value = state[name]; });
  ui.start(render);
}());
