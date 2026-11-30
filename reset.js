// Shared "Start over" for every page. Resets the visitor to a fresh first visit, then reloads without query string.
// Usercentrics: window.__ucCmp.clearUserSession() (Usercentrics Browser UI API, "Control Functionality": clears the CMP localStorage entries, returns Promise<void>).
// Cookiebot: Cookiebot.withdraw() (Cookiebot developer page: "Withdraw my consent for this website").
// Then storage and all cookies the page can reach are cleared. Cookies of third-party domains (facebook.com, bing.com ...) cannot be cleared from the page.
(function () {
  'use strict';
  // Demo settings (not visitor state) that survive a start over.
  var KEEP = ['cl-source', 'cl-gmode'];

  function clearCookies() {
    var host = location.hostname;
    var domains = [null, host, '.' + host];
    // Path variants: "/" plus every directory prefix of the current page (cookies without a path attribute default to the page directory).
    var parts = location.pathname.split('/').filter(Boolean);
    var paths = ['/'];
    var acc = '';
    parts.forEach(function (p, i) {
      acc += '/' + p;
      if (i < parts.length - 1) paths.push(acc, acc + '/'); // directories, not the file itself
    });
    if (location.pathname.slice(-1) === '/') paths.push(location.pathname);
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!name) return;
      domains.forEach(function (d) {
        paths.forEach(function (p) {
          document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=' + p + (d ? '; domain=' + d : '');
        });
      });
    });
  }

  function clearStorage() {
    var keep = {};
    try { KEEP.forEach(function (k) { var v = localStorage.getItem(k); if (v) keep[k] = v; }); } catch (e) {}
    try { localStorage.clear(); } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
    try { Object.keys(keep).forEach(function (k) { localStorage.setItem(k, keep[k]); }); } catch (e) {}
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  window.demoStartOver = function () {
    var btn = document.getElementById('start-over');
    if (btn) { btn.disabled = true; btn.textContent = 'Resetting...'; }
    var steps = [];
    try {
      if (window.__ucCmp && typeof window.__ucCmp.clearUserSession === 'function') {
        steps.push(Promise.race([Promise.resolve(window.__ucCmp.clearUserSession()), wait(2000)]));
      }
    } catch (e) {}
    try {
      if (window.Cookiebot && typeof window.Cookiebot.withdraw === 'function') {
        window.Cookiebot.withdraw();
        steps.push(wait(400)); // withdraw may write its cookie asynchronously, clear after it
      }
    } catch (e) {}
    Promise.all(steps.map(function (p) { return p.catch(function () {}); })).then(function () {
      clearStorage();
      clearCookies();
      clearCookies();
      location.replace(location.pathname);
    });
  };
})();
