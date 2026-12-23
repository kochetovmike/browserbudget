// Recurring payments: rules that BB.postDue turns into expenses when they are due.
(function () {
  'use strict';
  var ui = BB.ui, esc = ui.esc, store = BB.store;
  var root = document.getElementById('app');

  // Presets for the "Repeats" list; the other choices reveal their own fields.
  var PRESETS = {
    weekly: ['Weekly', 1, 'week'], monthly: ['Monthly', 1, 'month'], quarterly: ['Quarterly', 3, 'month'], yearly: ['Yearly', 1, 'year']
  };

  function nextDate(rule) {
    // The longest possible gap is 999 years, so look only as far as dates are supported.
    var day = BB.today();
    var spans = [400, 4000, BB.diffDays(day, BB.MAX_DATE)];
    for (var i = 0; i < spans.length; i++) {
      var found = BB.occurrences(rule, BB.addDays(day, 1), BB.addDays(day, spans[i]));
      if (found.length) return found[0];
    }
    return null;
  }

  function render() {
    var rules = store.get().recurring.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var today = BB.today();
    if (!rules.length) {
      root.innerHTML = '<div class="card"><p class="muted">No recurring payments yet. Add rent, insurance or subscriptions once and they are entered for you on every due date.</p></div>';
      return;
    }
    var yearly = rules.reduce(function (sum, r) { return sum + (r.paused || (r.end && r.end < today) ? 0 : BB.yearlyCost(r)); }, 0);
    root.innerHTML = '<div class="stats"><div class="stat"><span class="stat-label">Average per month</span><span class="stat-value">' + ui.money(Math.round(yearly / 12)) + '</span></div>'
      + '<div class="stat"><span class="stat-label">Per year</span><span class="stat-value">' + ui.money(yearly) + '</span></div></div>'
      + '<table class="data"><thead><tr><th>Name</th><th>Repeats</th><th>Next</th><th>Category</th><th>Account</th><th class="num">Amount</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'
      + rules.map(function (r) {
        var next = r.paused ? null : nextDate(r);
        var id = esc(r.id), name = esc(r.name);
        return '<tr' + (next ? '' : ' class="inactive"') + '><td class="main">' + name + '</td><td>' + esc(BB.describe(r.schedule)) + '</td><td class="nowrap">' + (r.paused ? '<span class="tag">paused</span>' : next ? ui.day(next) : '<span class="tag">ended</span>')
          + '</td><td>' + esc(ui.nameOf('categories', r.categoryId)) + '</td><td>' + esc(ui.nameOf('accounts', r.accountId)) + '</td><td class="num">' + ui.money(r.amount)
          + '</td><td class="actions"><button class="mini" data-edit="' + id + '" aria-label="Edit ' + name + '">Edit</button> '
          + '<button class="mini" data-pause="' + id + '" aria-label="' + (r.paused ? 'Resume ' : 'Pause ') + name + '">' + (r.paused ? 'Resume' : 'Pause') + '</button> '
          + '<button class="mini" data-delete="' + id + '" aria-label="Delete ' + name + '">Delete</button></td></tr>';
      }).join('') + '</tbody></table><p class="note">Deleting or pausing a payment keeps the expenses it has already added.</p>';
  }

  function choiceOf(s) {
    if (s.type !== 'interval') return s.type;
    return Object.keys(PRESETS).find(function (k) { return s.times === 1 && PRESETS[k][1] === s.every && PRESETS[k][2] === s.unit; }) || 'custom';
  }

  function readSchedule(f) {
    var choice = f.repeats.value;
    var list = function (text) { return text.split(/[\s,;]+/).filter(Boolean); };
    var unique = function (a) { return Array.from(new Set(a)); };
    if (choice === 'monthdays') return { type: 'monthdays', days: unique(list(f.days.value).map(Number)).sort(function (a, b) { return a - b; }) };
    if (choice === 'yeardates') return { type: 'yeardates', dates: unique(list(f.dates.value)).sort() };
    if (choice === 'custom') return { type: 'interval', times: Number(f.times.value), every: Number(f.every.value), unit: f.unit.value };
    return { type: 'interval', times: 1, every: PRESETS[choice][1], unit: PRESETS[choice][2] };
  }

  function edit(rule) {
    var prefs = store.prefs();
    var active = function (key, id) { return (ui.byId(key, id) || { archived: true }).archived ? undefined : id; };
    var v = rule || {
      name: '', categoryId: active('categories', 'subscriptions'), accountId: active('accounts', prefs.lastAccount),
      schedule: { type: 'interval', times: 1, every: 1, unit: 'month' }, start: BB.today(), end: null
    };
    var s = v.schedule;
    var choice = choiceOf(s);
    var choices = Object.keys(PRESETS).map(function (k) { return [k, PRESETS[k][0]]; })
      .concat([['custom', 'Custom interval\u2026'], ['monthdays', 'Days of the month\u2026'], ['yeardates', 'Dates of the year\u2026']]);
    var body = '<div class="form-grid"><div class="wide">'
      + ui.field('Name', '<input type="text" name="name" maxlength="' + ui.MAX_TEXT + '" autofocus value="' + esc(v.name) + '">') + '</div>'
      + ui.amountField(v.amount).replace(' autofocus', '')
      + ui.field('Repeats', '<select class="fmt" name="repeats">' + choices.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === choice ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select>')
      + '<div class="wide interval" data-for="custom"><input type="number" name="times" min="1" max="999" aria-label="Number of payments" value="' + (s.times || 1) + '"> <span>times every</span> '
      + '<input type="number" name="every" min="1" max="999" aria-label="Interval length" value="' + (s.every || 1) + '"> <select class="fmt" name="unit" aria-label="Interval unit">'
      + ['day', 'week', 'month', 'year'].map(function (u) { return '<option value="' + u + '"' + (u === (s.unit || 'month') ? ' selected' : '') + '>' + u + '(s)</option>'; }).join('') + '</select></div>'
      + '<div class="wide" data-for="monthdays">' + ui.field('Days of the month', '<input type="text" name="days" placeholder="1, 15" value="' + (s.days || []).join(', ') + '">', 'In a shorter month, day 31 means its last day.') + '</div>'
      + '<div class="wide" data-for="yeardates">' + ui.field('Dates as MM-DD', '<input type="text" name="dates" placeholder="03-15, 09-15" value="' + (s.dates || []).join(', ') + '">', 'Month first: 03-15 is 15 March.') + '</div>'
      + ui.field('Category', '<select class="fmt" name="category">' + ui.options('categories', v.categoryId) + '</select>')
      + ui.field('Account', '<select class="fmt" name="account">' + ui.options('accounts', v.accountId) + '</select>')
      + ui.field('First payment', ui.dateInput('start', v.start))
      + ui.field('Last payment (optional)', ui.dateInput('end', v.end))
      + '</div><p class="note" data-preview aria-live="polite"></p>';

    // Reads the schedule part of the form: { problem } or { schedule, start, end }.
    function read(f) {
      var schedule = readSchedule(f);
      var problem = BB.checkSchedule(schedule);
      if (!problem && !BB.isDate(f.start.value)) problem = 'Enter a valid date for the first payment.';
      // An incomplete date reads as an empty value, so ask the browser too.
      if (!problem && (f.end.validity.badInput || (f.end.value && !BB.isDate(f.end.value)))) problem = 'Enter a valid date for the last payment, or leave it empty.';
      if (!problem && f.end.value && f.end.value < f.start.value) problem = 'The last payment is before the first one.';
      return problem ? { problem: problem } : { schedule: schedule, start: f.start.value, end: f.end.value || null };
    }

    var dialog = ui.formDialog(rule ? 'Edit recurring payment' : 'Add recurring payment', body, 'Save', function (form) {
      var f = form.elements;
      var name = form.querySelector('[name="name"]').value.trim();
      if (!name) { form.querySelector('[name="name"]').focus(); return 'Enter a name.'; }
      var amount = BB.parseAmount(f.amount.value);
      if (!amount) { f.amount.focus(); return 'Enter an amount above zero, for example 12.50.'; }
      var timing = read(f);
      if (timing.problem) return timing.problem;
      var changes = Object.assign({ name: name, amount: amount, categoryId: f.category.value, accountId: f.account.value }, timing);
      var count = store.get().expenses.length;
      var saved = store.update(function (d) {
        var target = rule && d.recurring.find(function (r) { return r.id === rule.id; });
        if (target) {
          // A changed schedule applies from today on; it must not add payments to the past.
          var yesterday = BB.addDays(BB.today(), -1);
          if (target.postedThrough && target.postedThrough < yesterday) target.postedThrough = yesterday;
          Object.assign(target, changes);
        } else {
          d.recurring.push(Object.assign({ id: BB.newId(), paused: false, postedThrough: null }, changes));
        }
        BB.postDue(d, BB.today());
      });
      if (!saved) return 'Not saved: the browser storage is full or blocked.';
      var added = store.get().expenses.length - count;
      ui.toast('Saved ' + name + '.' + (added > 0 ? ' Added ' + added + ' due payment' + (added === 1 ? '' : 's') + '.' : ''));
    });

    var form = dialog.querySelector('form');
    function preview() {
      var f = form.elements;
      form.querySelectorAll('[data-for]').forEach(function (el) { el.hidden = el.dataset.for !== f.repeats.value; });
      var timing = read(f);
      var out = form.querySelector('[data-preview]');
      if (timing.problem) { out.textContent = timing.problem; return; }
      var today = BB.today();
      var coming = BB.occurrences(timing, BB.addDays(today, 1), BB.addDays(today, 1500)).slice(0, 3);
      var due = rule && rule.postedThrough ? 0 : BB.occurrences(timing, timing.start, today).length;
      out.textContent = (coming.length ? 'Next: ' + coming.map(ui.day).join(', ') + '.' : 'No payments in the next four years.')
        + (due ? ' ' + due + ' payment' + (due === 1 ? '' : 's') + ' up to today will be added now.' : '')
        + (rule && rule.postedThrough ? ' Expenses already added stay as they are.' : '');
    }
    form.addEventListener('input', preview);
    preview();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-add-recurring')) return edit();
    var rule = ui.byId('recurring', b.dataset.edit || b.dataset.pause || b.dataset.delete);
    if (!rule) return;
    if (b.dataset.edit) edit(rule);
    else if (b.dataset.delete) ui.removeRow('recurring', rule, 'Deleted ' + rule.name + '.');
    else {
      store.update(function (d) {
        var target = d.recurring.find(function (r) { return r.id === rule.id; });
        if (target) BB.setPaused(target, !rule.paused, BB.today());
        BB.postDue(d, BB.today());
      });
    }
  });

  ui.start(render);
}());
