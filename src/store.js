// Keeps everything in localStorage. All sites on the github.io origin share it, hence the key prefix.
// BB.store.update() re-reads the stored data first, so two open tabs never overwrite each other's entries.
(function () {
  'use strict';
  var DATA = 'browserbudget:v1:data';
  var PREFS = 'browserbudget:v1:prefs';
  var BROKEN = 'browserbudget:v1:unreadable';
  var listeners = [];
  var data;

  function load() {
    var text = localStorage.getItem(DATA);
    if (!text) return BB.defaults();
    try {
      return BB.normalize(JSON.parse(text));
    } catch (err) {
      // Never throw user data away: keep the text aside before anything overwrites it.
      localStorage.setItem(BROKEN, text);
      console.error('Stored data is unreadable, a copy is kept in ' + BROKEN, err);
      BB.store.problem = 'The saved data could not be read: ' + err.message + ' A copy was kept in this browser under "' + BROKEN + '".';
      return BB.defaults();
    }
  }
  function notify() { listeners.forEach(function (fn) { fn(); }); }
  function write(next) {
    try {
      localStorage.setItem(DATA, JSON.stringify(next));
    } catch (err) {
      console.error(err);
      BB.ui.toast('Not saved: the browser storage is full or blocked.');
      return false;
    }
    data = next;
    notify();
    return true;
  }

  BB.store = {
    problem: '',
    get: function () { return data; },
    onChange: function (fn) { listeners.push(fn); },
    // fn changes the data in place. Returns false if it could not be saved.
    update: function (fn) {
      var next = load();
      fn(next);
      next.updatedAt = new Date().toISOString();
      return write(next);
    },
    // Replaces everything, e.g. with an opened file or for undo.
    replace: function (next) { return write(next); },
    postDue: function () {
      var day = BB.today();
      var due = data.recurring.some(function (r) { return !r.paused && (!r.postedThrough || r.postedThrough < day) && BB.occurrences(r, r.postedThrough ? BB.addDays(r.postedThrough, 1) : r.start, day).length; });
      if (due) BB.store.update(function (d) { BB.postDue(d, day); });
    },
    prefs: function () {
      try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (err) { return {}; }
    },
    setPrefs: function (changes) {
      try { localStorage.setItem(PREFS, JSON.stringify(Object.assign(BB.store.prefs(), changes))); } catch (err) { console.warn(err); }
    }
  };

  data = load();
  window.addEventListener('storage', function (e) {
    if (e.key === DATA || e.key === null) { data = load(); notify(); }
  });
}());
