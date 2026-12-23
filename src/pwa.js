// Makes the site an installable, offline-capable app (PWA):
// 1. registers sw.js, and checks for a new deploy whenever the app comes back to the foreground
//    (an installed app can stay open for days; the new version is used from the next launch);
// 2. adds a small "Install as app" note at the top right of the page. Where the browser supports it
//    (Chrome, Edge, Samsung Internet...), its Install button opens the browser's own install dialog;
//    elsewhere it explains the menu command. Hidden when already running as the installed app.
(function () {
  var root = (document.querySelector('meta[name="base-href"]') || {}).content || './';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(root + 'sw.js', { scope: root })
        .then(function (reg) {
          document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') reg.update().catch(function () {});
          });
        })
        .catch(function (err) {
          // Unsupported context (e.g. some private modes): the site still works online.
          console.warn('Service worker registration failed:', err);
        });
    });
  }

  var standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: window-controls-overlay)').matches
    || navigator.standalone === true;
  var content = document.querySelector('.content');
  if (standalone || !content) return;

  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var safari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|CriOS\/|FxiOS\/|EdgiOS\//.test(ua);
  var firefox = /Firefox\/|FxiOS\//.test(ua);

  // The command for this browser; the full list below covers the rest.
  var hint = ios ? 'In Safari, tap Share \u2192 Add to Home Screen.'
    : android ? 'Open the browser menu \u22EE and choose Install app (or Add to Home screen).'
    : safari ? 'In Safari, choose File \u2192 Add to Dock.'
    : firefox ? 'Firefox on desktop can\u2019t install web apps: open this page in Chrome, Edge or Safari.'
    : 'Click the install icon at the right end of the address bar, or open the browser menu and choose Install.';

  var note = document.createElement('div');
  note.className = 'install-note';
  note.innerHTML =
    '<details class="install-details">'
    + '<summary><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" '
    + 'stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5M5 7l3 3 3-3M3 12.5h10"/></svg>'
    + 'Install as app</summary>'
    + '<div class="install-pop">'
    + '<p>BrowserBudget can be installed as an app (PWA): it gets its own window and icon, and works offline.</p>'
    + '<button type="button" class="install-btn" hidden>Install now</button>'
    + '<p class="install-hint">' + hint + '</p>'
    + '<ul>'
    + '<li><b>Chrome, Edge</b> (Windows, macOS, Linux): install icon in the address bar, or menu \u2192 Install.</li>'
    + '<li><b>Android</b>: Chrome menu \u22EE \u2192 Install app.</li>'
    + '<li><b>iPhone, iPad</b>: Safari Share \u2192 Add to Home Screen.</li>'
    + '<li><b>Safari on Mac</b>: File \u2192 Add to Dock.</li>'
    + '</ul>'
    + '</div></details>';
  content.insertBefore(note, content.firstChild);

  var details = note.querySelector('details');
  var btn = note.querySelector('.install-btn');
  var deferred = null;

  // Chromium browsers fire this when the site is installable; keep it to open their dialog on click.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(function () { deferred = null; btn.hidden = true; });
  });
  window.addEventListener('appinstalled', function () { note.remove(); });

  // Close the popover on Escape or a click elsewhere.
  document.addEventListener('click', function (e) {
    if (details.open && !note.contains(e.target)) details.open = false;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && details.open) { details.open = false; details.querySelector('summary').focus(); }
  });
}());
