// Expenses: the filtered list. The filters live in the address, so the Overview can link to them.
(function () {
  'use strict';
  var ui = BB.ui, esc = ui.esc;
  var PAGE = 100;
  var filters = document.getElementById('filters');
  var results = document.getElementById('results');
  var query = new URLSearchParams(location.search);
  var state = {
    period: query.get('period') || BB.today().slice(0, 7),
    category: query.get('category') || '',
    account: query.get('account') || '',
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
    else if (!/^\d{4}$/.test(state.period) && state.period !== 'all') state.period = BB.today().slice(0, 7);
    var years = new Set(Array.from(months, function (m) { return m.slice(0, 4); }));
    if (/^\d{4}$/.test(state.period)) years.add(state.period);
    var periods = [];
    Array.from(years).sort().reverse().forEach(function (y) {
      periods.push([y, 'Year ' + y]);
      Array.from(months).filter(function (m) { return m.slice(0, 4) === y; }).sort().reverse().forEach(function (m) { periods.push([m, ui.month(m)]); });
    });
    var row = function (x) { return [x.id, x.name]; };
    filters.querySelector('.selects').innerHTML = select('period', 'Period', 'All time', periods)
      + select('category', 'Category', 'All categories', data.categories.map(row))
      + select('account', 'Account', 'All accounts', data.accounts.map(row));
  }

  function matching() {
    var data = BB.store.get();
    var q = state.q.trim().toLowerCase();
    return (state.period === 'all' ? data.expenses : BB.inPeriod(data.expenses, state.period)).filter(function (e) {
      return (!state.category || e.categoryId === state.category) && (!state.account || e.accountId === state.account)
        && (!q || (e.note + ' ' + ui.nameOf('categories', e.categoryId)).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  function renderResults() {
    var list = matching();
    results.innerHTML = '<p class="result-line" role="status"><b>' + ui.money(BB.total(list)) + '</b> <span class="muted">in ' + list.length + ' expense' + (list.length === 1 ? '' : 's') + '</span></p>'
      + (list.length ? ui.expenseTable(list.slice(0, shown)) : '<p class="muted">No expenses match these filters.</p>')
      + (list.length > shown ? '<p><button type="button" class="ghost" data-more>Show more</button></p>' : '');
  }
  function render() { renderFilters(); renderResults(); }

  filters.addEventListener('submit', function (e) { e.preventDefault(); });
  filters.addEventListener('input', function (e) {
    state[e.target.name] = e.target.value || (e.target.name === 'period' ? 'all' : '');
    shown = PAGE;
    var params = new URLSearchParams();
    Object.keys(state).forEach(function (k) { if (state[k]) params.set(k, state[k]); });
    history.replaceState(null, '', '?' + params);
    renderResults();
  });
  results.addEventListener('click', function (e) { if (e.target.closest('[data-more]')) { shown += PAGE; renderResults(); } });

  filters.elements.q.value = state.q;
  ui.start(render);
}());
