// Shared UI helpers: formatting, dialogs, the toast and the expense form used on several pages.
(function () {
  'use strict';
  var store = BB.store;
  var MAX_TEXT = 120;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function money(amount) {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: store.get().currency }).format(amount / 100);
  }
  function format(date, options) {
    return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, options));
  }
  function day(date) { return format(date, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function month(ym, style) { return format(ym + '-01', { month: style || 'long', year: style ? undefined : 'numeric' }); }
  function byId(key, id) { return store.get()[key].find(function (x) { return x.id === id; }); }
  function nameOf(key, id) { var x = byId(key, id); return x ? x.name : 'Unknown'; }

  // Options for a category or account list; an archived one shows only if it is the current value.
  function options(key, selected) {
    return store.get()[key].filter(function (x) { return !x.archived || x.id === selected; }).map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === selected ? ' selected' : '') + '>' + esc(x.name) + '</option>';
    }).join('');
  }

  var toastBox;
  var toastTimer;
  function toast(message, undo) {
    if (!toastBox) {
      toastBox = document.createElement('div');
      toastBox.className = 'toast';
      toastBox.setAttribute('role', 'status');
      document.body.appendChild(toastBox);
    }
    toastBox.innerHTML = '<span>' + esc(message) + '</span>' + (undo ? '<button type="button" class="mini">Undo</button>' : '');
    if (undo) toastBox.querySelector('button').onclick = function () { toastBox.classList.remove('on'); undo(); };
    toastBox.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastBox.classList.remove('on'); }, undo ? 8000 : 4000);
  }

  // Opens a modal form. onSubmit(form, submitter) returns an error text, or nothing to close the dialog.
  function formDialog(title, body, submitLabel, onSubmit, extraButtons) {
    var dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    dialog.setAttribute('aria-label', title);
    dialog.innerHTML = '<form novalidate><h2>' + esc(title) + '</h2>' + body
      + '<div class="err" role="alert"></div>'
      + '<div class="controls dialog-actions"><button type="submit">' + esc(submitLabel) + '</button>' + (extraButtons || '')
      + '<button type="button" class="ghost" data-close>Cancel</button></div></form>';
    document.body.appendChild(dialog);
    var form = dialog.querySelector('form');
    var err = dialog.querySelector('.err');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var problem = onSubmit(form, e.submitter);
      err.textContent = problem || '';
      err.classList.toggle('on', !!problem);
      if (!problem) dialog.close();
    });
    dialog.querySelector('[data-close]').onclick = function () { dialog.close(); };
    dialog.addEventListener('close', function () { dialog.remove(); });
    dialog.showModal();
    return dialog;
  }

  function confirmDialog(title, text, label, onYes) {
    formDialog(title, '<p>' + esc(text) + '</p>', label, function () { onYes(); });
  }

  function field(label, control, hint) {
    return '<label class="field"><span>' + label + '</span>' + control + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
  }
  function amountField(amount) {
    return field('Amount (' + esc(store.get().currency) + ')',
      '<input type="text" name="amount" inputmode="decimal" autocomplete="off" autofocus placeholder="0.00" value="' + (amount ? (amount / 100).toFixed(2) : '') + '">');
  }
  function dateInput(name, value) {
    return '<input type="date" name="' + name + '" min="' + BB.MIN_DATE + '" max="' + BB.MAX_DATE + '" value="' + (value || '') + '">';
  }

  // Add (no argument) or edit an expense.
  function expenseForm(expense) {
    var prefs = store.prefs();
    var active = function (key, id) { var x = byId(key, id); return x && !x.archived ? id : undefined; };
    var values = expense || { date: BB.today(), categoryId: active('categories', prefs.lastCategory), accountId: active('accounts', prefs.lastAccount), note: '' };
    var body = '<div class="form-grid">'
      + amountField(values.amount)
      + field('Date', dateInput('date', values.date))
      + field('Category', '<select class="fmt" name="category">' + options('categories', values.categoryId) + '</select>')
      + field('Account', '<select class="fmt" name="account">' + options('accounts', values.accountId) + '</select>')
      + '<div class="wide">' + field('Note (optional)', '<input type="text" name="note" maxlength="' + MAX_TEXT + '" value="' + esc(values.note) + '">') + '</div></div>'
      + (expense && expense.recurringId ? '<p class="note">Added by a recurring payment. Changes here affect only this entry.</p>' : '');
    formDialog(expense ? 'Edit expense' : 'Add expense', body, 'Save', function (form, submitter) {
      var f = form.elements;
      var amount = BB.parseAmount(f.amount.value);
      if (!amount) { f.amount.focus(); return 'Enter an amount above zero, for example 12.50.'; }
      if (!BB.isDate(f.date.value)) { f.date.focus(); return 'Enter a valid date.'; }
      var changes = { amount: amount, date: f.date.value, categoryId: f.category.value, accountId: f.account.value, note: f.note.value.trim() };
      var saved = store.update(function (d) {
        var target = expense && d.expenses.find(function (e) { return e.id === expense.id; });
        if (target) Object.assign(target, changes);
        else d.expenses.push(Object.assign({ id: BB.newId() }, changes));
      });
      if (!saved) return 'Not saved: the browser storage is full or blocked.';
      if (!expense) store.setPrefs({ lastCategory: changes.categoryId, lastAccount: changes.accountId });
      toast('Saved ' + money(amount) + ' in ' + nameOf('categories', changes.categoryId) + '.');
      if (submitter && submitter.name === 'another') expenseForm();
    }, expense ? '' : '<button type="submit" name="another" class="ghost">Save and add another</button>');
  }

  // Removes a row from a list, with undo that puts back only that row.
  function removeRow(key, row, message) {
    store.update(function (d) { d[key] = d[key].filter(function (x) { return x.id !== row.id; }); });
    toast(message, function () {
      store.update(function (d) { if (!d[key].some(function (x) { return x.id === row.id; })) d[key].push(row); });
    });
  }

  function expenseTable(list) {
    return '<table class="data"><thead><tr><th>Date</th><th>Category</th><th>Account</th><th>Note</th><th class="num">Amount</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'
      + list.map(function (e) {
        return '<tr><td class="nowrap">' + day(e.date) + '</td><td class="main">' + esc(nameOf('categories', e.categoryId)) + '</td><td>' + esc(nameOf('accounts', e.accountId))
          + '</td><td class="cell-note">' + esc(e.note) + (e.recurringId ? ' <span class="tag">recurring</span>' : '') + '</td><td class="num">' + money(e.amount)
          + '</td><td class="actions"><button class="mini" data-edit-expense="' + esc(e.id) + '" aria-label="Edit expense of ' + esc(money(e.amount) + ', ' + day(e.date)) + '">Edit</button> '
          + '<button class="mini" data-delete-expense="' + esc(e.id) + '" aria-label="Delete expense of ' + esc(money(e.amount) + ', ' + day(e.date)) + '">Delete</button></td></tr>';
      }).join('') + '</tbody></table>';
  }

  document.addEventListener('click', function (event) {
    var b = event.target.closest('[data-add-expense],[data-edit-expense],[data-delete-expense]');
    if (!b) return;
    if (b.hasAttribute('data-add-expense')) return expenseForm();
    var expense = byId('expenses', b.dataset.editExpense || b.dataset.deleteExpense);
    if (!expense) return;
    if (b.dataset.editExpense) expenseForm(expense);
    else removeRow('expenses', expense, 'Deleted ' + money(expense.amount) + '.');
  });

  // Starts a page: adds due recurring payments, then renders now, after each change and on a new day.
  function start(render) {
    store.onChange(render);
    store.postDue();
    render();
    if (store.problem) toast(store.problem);
    var shown = BB.today();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || shown === BB.today()) return;
      shown = BB.today();
      store.postDue();
      render();
    });
  }

  BB.ui = {
    MAX_TEXT: MAX_TEXT, esc: esc, money: money, day: day, month: month, byId: byId, nameOf: nameOf, options: options, toast: toast,
    formDialog: formDialog, confirmDialog: confirmDialog, field: field, amountField: amountField, dateInput: dateInput,
    expenseForm: expenseForm, expenseTable: expenseTable, removeRow: removeRow, start: start
  };
}());
