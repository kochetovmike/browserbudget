// Settings: currency, budget file, CSV export, delete everything.
(function () {
  'use strict';
  var ui = BB.ui, store = BB.store, files = BB.files;
  var CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'AUD', 'BGN', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'GEL', 'HKD', 'HUF', 'ILS', 'INR', 'JPY', 'KRW', 'KZT', 'MXN',
    'NOK', 'NZD', 'PLN', 'RON', 'RSD', 'RUB', 'SEK', 'SGD', 'THB', 'TRY', 'UAH', 'ZAR'];
  var currency = document.getElementById('currency');
  var status = document.getElementById('file-status');
  var saveButton = document.getElementById('file-save');

  function render() {
    var data = store.get();
    var codes = CURRENCIES.indexOf(data.currency) < 0 ? CURRENCIES.concat(data.currency) : CURRENCIES;
    var names = new Intl.DisplayNames(['en'], { type: 'currency' });
    currency.innerHTML = codes.map(function (c) { return '<option value="' + c + '"' + (c === data.currency ? ' selected' : '') + '>' + c + ' \u2013 ' + ui.esc(names.of(c)) + '</option>'; }).join('');
    var last = store.prefs().lastFile;
    status.textContent = last
      ? 'Last file: ' + last.name + ', ' + new Date(last.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + '. ' + (last.updatedAt === data.updatedAt ? 'No changes since.' : 'There are changes that are not in the file.')
      : 'No file saved yet.';
    files.canSaveAgain().then(function (can) { saveButton.hidden = !can; });
    document.getElementById('counts').textContent = data.expenses.length + ' expenses and ' + data.recurring.length + ' recurring payments are stored in this browser.';
  }

  // Runs a file action; closing the file picker is not an error.
  function run(action) {
    return function () {
      action().catch(function (err) {
        if (err.name === 'AbortError') return;
        console.error(err);
        ui.toast(err.message || 'The file could not be used.');
      });
    };
  }
  function saved() { render(); ui.toast('File saved.'); }

  currency.addEventListener('change', function () { store.update(function (d) { d.currency = currency.value; }); });
  saveButton.addEventListener('click', run(async function () {
    if (await files.save(false)) return saved();
    ui.confirmDialog('Overwrite the file?', 'The file was changed elsewhere since this browser last used it. Saving replaces its content with the data shown here.', 'Overwrite',
      run(async function () { await files.save(true); saved(); }));
  }));
  document.getElementById('file-save-as').addEventListener('click', run(async function () { await files.saveAs(); saved(); }));
  document.getElementById('file-open').addEventListener('click', run(async function () {
    var opened = await files.open();
    var load = function () {
      var before = store.get();
      var prefsBefore = store.prefs().lastFile || null;
      if (!store.replace(opened.data)) return;
      opened.accept().then(function () {
        store.postDue();
        render();
        ui.toast('Opened ' + opened.name + '.', function () {
          store.replace(before);
          // The remembered file is now the opened one, so "Save" must not write the old data into it unasked.
          files.forget().then(function () { store.setPrefs({ lastFile: prefsBefore }); render(); });
        });
      });
    };
    var current = store.get();
    if (!current.expenses.length && !current.recurring.length) return load();
    ui.confirmDialog('Replace the current data?', opened.name + ' has ' + opened.data.expenses.length + ' expenses and ' + opened.data.recurring.length + ' recurring payments. It replaces the '
      + current.expenses.length + ' expenses and ' + current.recurring.length + ' recurring payments stored here.', 'Replace', load);
  }));
  document.getElementById('csv').addEventListener('click', function () {
    // The byte order mark makes Excel read the file as UTF-8.
    files.download('browserbudget-' + BB.today() + '.csv', '\uFEFF' + BB.toCsv(store.get()), 'text/csv');
  });
  document.getElementById('delete-all').addEventListener('click', function () {
    ui.confirmDialog('Delete all data?', 'All expenses, recurring payments, categories and accounts in this browser are deleted. Saved files are not touched.', 'Delete everything', function () {
      var before = store.get();
      if (store.replace(BB.defaults())) ui.toast('All data deleted.', function () { store.replace(before); });
    });
  });

  ui.start(render);
}());
