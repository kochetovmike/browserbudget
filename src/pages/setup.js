// Categories and accounts. One that is in use can only be archived, so old entries keep their names.
(function () {
  'use strict';
  var ui = BB.ui, esc = ui.esc, store = BB.store;
  var LABEL = { categories: 'category', accounts: 'account' };
  var REF = { categories: 'categoryId', accounts: 'accountId' };

  function uses(key, id) {
    var d = store.get();
    return d.expenses.concat(d.recurring).filter(function (x) { return x[REF[key]] === id; }).length;
  }

  function table(key) {
    var list = store.get()[key].slice().sort(function (a, b) { return a.archived - b.archived; });
    return '<table class="data"><thead><tr><th>Name</th><th>' + (key === 'accounts' ? 'Type' : 'Monthly limit') + '</th><th>Entries</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'
      + list.map(function (x) {
        var count = uses(key, x.id), attrs = 'data-key="' + key + '" data-id="' + esc(x.id) + '"';
        var button = function (action, text) { return '<button class="mini" ' + attrs + ' data-action="' + action + '" aria-label="' + text + ' ' + esc(x.name) + '">' + text + '</button> '; };
        return '<tr' + (x.archived ? ' class="inactive"' : '') + '><td class="main">' + esc(x.name) + (x.archived ? ' <span class="tag">archived</span>' : '') + '</td><td>'
          + (key === 'accounts' ? BB.ACCOUNT_TYPES[x.type] : x.limit ? ui.money(x.limit) + '<span class="m-only"> limit</span>' : '<span class="muted">No limit</span>')
          + '</td><td>' + count + '<span class="m-only"> ' + (count === 1 ? 'entry' : 'entries') + '</span></td><td class="actions">' + button('edit', 'Edit')
          + (x.archived ? button('restore', 'Restore') : count ? button('archive', 'Archive') : button('delete', 'Delete')) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function render() {
    ['categories', 'accounts'].forEach(function (key) { document.getElementById(key + '-list').innerHTML = table(key); });
  }

  function edit(key, item) {
    var body = '<div class="form-grid"><div class="wide">' + ui.field('Name', '<input type="text" name="name" maxlength="60" autofocus value="' + esc(item ? item.name : '') + '">') + '</div><div class="wide">'
      + (key === 'accounts'
        ? ui.field('Type', '<select class="fmt" name="type">' + Object.keys(BB.ACCOUNT_TYPES).map(function (t) {
          return '<option value="' + t + '"' + (item && item.type === t ? ' selected' : '') + '>' + BB.ACCOUNT_TYPES[t] + '</option>';
        }).join('') + '</select>')
        : ui.field('Monthly limit (optional)', '<input type="text" name="limit" inputmode="decimal" autocomplete="off" value="' + (item && item.limit ? (item.limit / 100).toFixed(2) : '') + '">', 'The Overview shows how much of it is left.'))
      + '</div></div>';
    ui.formDialog((item ? 'Edit ' : 'Add ') + LABEL[key], body, 'Save', function (form) {
      var input = form.querySelector('[name="name"]');
      var name = input.value.trim();
      if (!name) { input.focus(); return 'Enter a name.'; }
      if (store.get()[key].some(function (x) { return (!item || x.id !== item.id) && x.name.toLowerCase() === name.toLowerCase(); })) { input.focus(); return 'This name is already in use.'; }
      var changes = { name: name };
      if (key === 'accounts') changes.type = form.elements.type.value;
      else {
        var text = form.elements.limit.value.trim();
        changes.limit = text ? BB.parseAmount(text) : null;
        if (text && !changes.limit) { form.elements.limit.focus(); return 'Enter a limit above zero, or leave it empty.'; }
      }
      var saved = store.update(function (d) {
        var target = item && d[key].find(function (x) { return x.id === item.id; });
        if (target) Object.assign(target, changes);
        else d[key].push(Object.assign({ id: BB.newId(), archived: false }, key === 'categories' ? { limit: null } : {}, changes));
      });
      if (!saved) return 'Not saved: the browser storage is full or blocked.';
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-key]');
    if (!b) return;
    var key = b.dataset.key, action = b.dataset.action;
    if (action === 'add') return edit(key);
    var item = ui.byId(key, b.dataset.id);
    if (!item) return;
    if (action === 'edit') return edit(key, item);
    if (action !== 'restore' && store.get()[key].filter(function (x) { return !x.archived; }).length === 1) {
      return ui.toast('At least one ' + LABEL[key] + ' has to stay active.');
    }
    if (action === 'delete') return ui.removeRow(key, item, 'Deleted ' + item.name + '.');
    store.update(function (d) { d[key].forEach(function (x) { if (x.id === item.id) x.archived = action === 'archive'; }); });
  });

  ui.start(render);
}());
