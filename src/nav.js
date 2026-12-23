// Builds the side navigation (same structure and look as BrowserTools and rigvet.com) into <aside id="sidebar">.
(function () {
  var ROOT = (document.querySelector('meta[name="base-href"]') || {}).content || './';
  var PAGE = document.body.dataset.page || '';
  var SOURCE = 'https://github.com/kochetovmike/browserbudget';

  // 16×16 line icons, drawn with currentColor.
  var I = {
    overview:  '<path d="M2.5 13.5h11M4.5 11V8M8 11V3.5M11.5 11V6"/>',
    expenses:  '<path d="M3.5 2.5h9v11l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1zM6 5.5h4M6 8.5h4"/>',
    recurring: '<path d="M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5a5.2 5.2 0 0 0 9.4 1.5M3.5 2.5V5H6M12.5 13.5V11H10"/>',
    setup:     '<path d="M2.5 4h1M6 4h7.5M2.5 8h1M6 8h7.5M2.5 12h1M6 12h7.5"/>',
    settings:  '<path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6"/><circle cx="10" cy="5" r="1.5"/><circle cx="6" cy="11" r="1.5"/>',
    source:    '<path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4"/>'
  };

  var SECTIONS = [
    { id: 'overview',  path: '',           label: 'Overview',  icon: 'overview' },
    { id: 'expenses',  path: 'expenses/',  label: 'Expenses',  icon: 'expenses' },
    { id: 'recurring', path: 'recurring/', label: 'Recurring', icon: 'recurring' }
  ];

  var GROUPS = [
    {
      label: 'Manage',
      items: [
        { id: 'setup',    path: 'setup/',    label: 'Categories &amp; accounts', icon: 'setup' },
        { id: 'settings', path: 'settings/', label: 'Settings &amp; data',       icon: 'settings' },
        { id: 'src',      href: SOURCE,      label: 'Source',                    icon: 'source', external: true }
      ]
    }
  ];

  function icon(name) {
    return '<svg class="nav-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" '
      + 'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' + I[name] + '</svg>';
  }
  function link(item) {
    var href = item.href || ROOT + item.path;
    var attrs = item.external ? ' target="_blank" rel="noopener"' : '';
    if (item.id === PAGE) attrs += ' aria-current="page"';
    return '<li><a href="' + href + '"' + attrs + '>' + icon(item.icon) + item.label + '</a></li>';
  }

  var wide = window.matchMedia('(min-width: 760px)').matches;
  var html = '<a class="brand" href="' + ROOT + '" aria-label="BrowserBudget home">'
    + '<img src="' + ROOT + 'src/favicon.svg" alt="" width="24" height="24">'
    + '<span>Browser<span class="brand-accent">Budget</span></span></a>'
    + '<nav aria-label="Sections">'
    + '<p class="nav-caption" aria-hidden="true">Sections</p>'
    + '<ul class="nav-list">' + SECTIONS.map(link).join('') + '</ul>';

  GROUPS.forEach(function (g) {
    var current = g.items.some(function (it) { return it.id === PAGE; });
    // On narrow screens only the group holding the current page starts open, to keep the top bar short.
    html += '<details class="nav-group"' + (wide || current ? ' open' : '') + '>'
      + '<summary><svg class="chev" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 6.5 5 3 8.5" fill="none" '
      + 'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' + g.label + '</summary>'
      + '<ul class="nav-list">' + g.items.map(link).join('') + '</ul></details>';
  });
  html += '</nav>';

  var sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.innerHTML = html;
}());
