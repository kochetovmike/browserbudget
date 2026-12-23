// Budget files (.json). Where the browser has the File System Access API (Chrome, Edge) the last used file is
// remembered in IndexedDB and can be saved again in place; elsewhere saving is a download and opening a file input.
(function () {
  'use strict';
  var PICKER = 'showSaveFilePicker' in window;
  var TYPES = [{ description: 'BrowserBudget file', accept: { 'application/json': ['.json'] } }];

  function handles(mode, action) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open('browserbudget', 1);
      open.onupgradeneeded = function () { open.result.createObjectStore('handles'); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        var tx = open.result.transaction('handles', mode);
        var req = action(tx.objectStore('handles'));
        tx.oncomplete = function () { open.result.close(); resolve(req.result); };
        tx.onabort = function () { open.result.close(); reject(tx.error); };
      };
    });
  }
  function getHandle() { return handles('readonly', function (s) { return s.get('last'); }).catch(function () { return undefined; }); }
  function setHandle(h) {
    return handles('readwrite', function (s) { return h ? s.put(h, 'last') : s.delete('last'); })
      .catch(function (err) { console.warn('Could not remember the file:', err); });
  }

  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // `updatedAt` identifies the version in the file, to notice changes on either side.
  function remember(name, data) {
    BB.store.setPrefs({ lastFile: { name: name, at: new Date().toISOString(), updatedAt: data.updatedAt } });
  }
  function text(data) { return JSON.stringify(data, null, 1) + '\n'; }

  async function write(handle) {
    var data = BB.store.get();
    var stream = await handle.createWritable();
    await stream.write(text(data));
    await stream.close();
    remember(handle.name, data);
  }

  BB.files = {
    // The byte order mark makes Excel read the file as UTF-8.
    downloadCsv: function (label, list) {
      download('browserbudget-' + label + '.csv', '\uFEFF' + BB.toCsv(BB.store.get(), list), 'text/csv');
    },
    canSaveAgain: async function () { return PICKER && !!(await getHandle()); },
    // Resolves to false if the file holds changes this browser has not seen; pass force to overwrite them.
    save: async function (force) {
      var handle = await getHandle();
      if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('The browser did not allow writing to the file.');
      if (!force) {
        var known = (BB.store.prefs().lastFile || {}).updatedAt;
        var current;
        try { current = JSON.parse(await (await handle.getFile()).text()).updatedAt; } catch (err) {
          if (err.name === 'NotFoundError') throw new Error('The file was moved or deleted. Use Save as.');
          return false;
        }
        if (current !== known) return false;
      }
      await write(handle);
      return true;
    },
    saveAs: async function () {
      var name = 'browserbudget-' + BB.today() + '.json';
      if (!PICKER) {
        download(name, text(BB.store.get()), 'application/json');
        remember(name, BB.store.get());
        return;
      }
      var handle = await window.showSaveFilePicker({ suggestedName: name, types: TYPES });
      await write(handle);
      await setHandle(handle);
    },
    // Resolves to { data, accept }; call accept() once the user has agreed to replace the current data.
    open: async function () {
      var file, handle;
      if (PICKER) {
        handle = (await window.showOpenFilePicker({ types: TYPES }))[0];
        file = await handle.getFile();
      } else {
        file = await new Promise(function (resolve, reject) {
          var input = document.createElement('input');
          input.type = 'file';
          input.accept = '.json,application/json';
          input.onchange = function () { resolve(input.files[0]); };
          input.oncancel = function () { reject(new DOMException('', 'AbortError')); };
          input.click();
        });
      }
      var raw;
      try { raw = JSON.parse(await file.text()); } catch (err) { throw new Error('This is not a BrowserBudget file.'); }
      var data = BB.normalize(raw);
      return {
        name: file.name, data: data,
        accept: function () { remember(file.name, data); return setHandle(handle); }
      };
    },
    forget: function () { BB.store.setPrefs({ lastFile: null }); return setHandle(null); }
  };
}());
