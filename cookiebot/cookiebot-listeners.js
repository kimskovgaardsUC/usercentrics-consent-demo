// Listener for the Cookiebot pages. Standalone on purpose: consent-listeners.js is tied to the Usercentrics CMP and stays untouched.
// Set window.CL_PLATFORM = 'meta' | 'google' | 'microsoft' | 'amazon' before loading. Load AFTER the Cookiebot script.
// Source is always "CMP only": this script never sends a consent signal itself. It only observes what Cookiebot sends.
// Cookiebot runs first in the head, so its first consent commands are already queued: they are replayed from window.dataLayer / window.uetq at init.
//
// API names checked 30 Nov 2026 against https://www.cookiebot.com/en/developer/ :
//   Cookiebot.consent.necessary / preferences / statistics / marketing / method, Cookiebot.consented / declined / hasResponse (properties),
//   Cookiebot.show() hide() renew() withdraw() runScripts() submitCustomConsent(preferences, statistics, marketing),
//   events CookiebotOnConsentReady, CookiebotOnLoad, CookiebotOnAccept, CookiebotOnDecline, CookiebotOnDialogDisplay.
// UNVERIFIED (not found on Cookiebot's pages): Cookiebot sending uetq consent and the Amazon consent signal from the Marketing category,
//   Google Consent Mode being on by default, gcs and gcd value decoding (Google documents no format), raw asc value and amazonConsentString on live requests.
(function () {
  'use strict';
  var P = window.CL_PLATFORM || 'meta';
  var CL = window.CL = { platform: P, state: {}, pre: [] };
  function $(id) { return document.getElementById(id); }
  function time() { return new Date().toTimeString().slice(0, 8); }

  // ---------- log ----------
  function render(kind, text, lines) {
    var ul = $('cl-log'); if (!ul) return;
    var empty = $('cl-log-empty'); if (empty) empty.remove();
    var li = document.createElement('li'); li.className = 'row ' + kind;
    var t = document.createElement('span'); t.className = 't'; t.textContent = time();
    var k = document.createElement('span'); k.className = 'k'; k.textContent = kind;
    var x = document.createElement('span'); x.className = 'x';
    var h = document.createElement('div'); h.textContent = text; x.appendChild(h);
    (lines || []).forEach(function (l) { var d = document.createElement('div'); d.className = 'sub'; d.textContent = l; x.appendChild(d); });
    li.appendChild(t); li.appendChild(k); li.appendChild(x); ul.appendChild(li);
  }
  // kinds: api (consent API call seen), net (request to the platform), cmp (Cookiebot event), page (page script action)
  CL.log = function (kind, text, lines) { if (!$('cl-log')) { CL.pre.push([kind, text, lines]); return; } render(kind, text, lines); };

  // ---------- consent signal state (what Cookiebot sent) ----------
  function setState(key, value, via) { CL.state[key] = { value: value, via: via }; renderState(); }
  function renderState() {
    var el = $('cl-state'); if (!el) return;
    var keys = Object.keys(CL.state);
    var table = document.createElement('table');
    var hr = table.insertRow(); ['Signal', 'Value', 'Last set by'].forEach(function (h) { var th = document.createElement('th'); th.textContent = h; hr.appendChild(th); });
    if (!keys.length) { var r0 = table.insertRow(); var c0 = r0.insertCell(); c0.colSpan = 3; c0.className = 'muted'; c0.textContent = 'No consent command seen yet.'; }
    keys.forEach(function (k) {
      var s = CL.state[k], r = table.insertRow();
      r.insertCell().textContent = k;
      var sp = document.createElement('span'); sp.className = 'state ' + (/^(granted|true)$/i.test(s.value) ? 'granted' : 'denied'); sp.textContent = s.value;
      r.insertCell().appendChild(sp);
      r.insertCell().textContent = s.via;
    });
    el.innerHTML = ''; el.appendChild(table);
  }

  // ---------- Cookiebot readout ----------
  function readCookiebot() {
    var el = $('cl-cb'); if (!el) return;
    var cb = window.Cookiebot;
    if (!cb) { el.textContent = 'window.Cookiebot not available. Placeholder CBID, blocked script or not loaded yet.'; return; }
    var c = cb.consent || {};
    var rows = [
      ['consent.necessary', c.necessary], ['consent.preferences', c.preferences], ['consent.statistics', c.statistics],
      ['consent.marketing', c.marketing], ['consent.method', c.method],
      ['hasResponse', cb.hasResponse], ['consented', cb.consented], ['declined', cb.declined],
      ['regulations.gdprApplies', cb.regulations && cb.regulations.gdprApplies]
    ];
    var table = document.createElement('table');
    var hr = table.insertRow(); ['Cookiebot.', 'Value'].forEach(function (h) { var th = document.createElement('th'); th.textContent = h; hr.appendChild(th); });
    rows.forEach(function (r) {
      var tr = table.insertRow(); tr.insertCell().textContent = r[0];
      var v = r[1]; var sp = document.createElement('span');
      sp.className = 'state ' + (v === true ? 'granted' : v === false ? 'denied' : '');
      sp.textContent = (v === undefined || v === null) ? 'n/a' : String(v);
      tr.insertCell().appendChild(sp);
    });
    el.innerHTML = ''; el.appendChild(table);
  }
  setInterval(readCookiebot, 700);

  // Cookiebot events (documented names)
  ['CookiebotOnConsentReady', 'CookiebotOnLoad', 'CookiebotOnAccept', 'CookiebotOnDecline', 'CookiebotOnDialogDisplay'].forEach(function (n) {
    window.addEventListener(n, function () {
      var c = (window.Cookiebot && window.Cookiebot.consent) || {};
      CL.log('cmp', n + ' event from Cookiebot', n === 'CookiebotOnDialogDisplay' ? [] :
        ['preferences=' + c.preferences + ', statistics=' + c.statistics + ', marketing=' + c.marketing + ', method=' + c.method]);
      readCookiebot();
    });
  });

  // ---------- consent API hooks ----------
  function inspectConsentArgs(a) {
    if (a && typeof a === 'object' && typeof a.length === 'number' && a[0] === 'consent' && (a[1] === 'default' || a[1] === 'update')) {
      var vals = a[2] || {};
      CL.log('api', "gtag('consent', '" + a[1] + "', " + JSON.stringify(vals) + ')', Object.keys(vals).map(function (k) { return k + ' = ' + (k === 'region' ? JSON.stringify(vals[k]) : vals[k]); }));
      Object.keys(vals).forEach(function (k) { if (k !== 'wait_for_update' && k !== 'region') setState(k, vals[k], a[1] + ' (seen on dataLayer)'); });
    }
  }
  function hookDataLayer() {
    var dl = window.dataLayer = window.dataLayer || [];
    for (var i = 0; i < dl.length; i++) { try { inspectConsentArgs(dl[i]); } catch (e) {} } // replay what Cookiebot pushed before this script
    var orig = dl.push;
    dl.push = function () {
      for (var i = 0; i < arguments.length; i++) { try { inspectConsentArgs(arguments[i]); } catch (e) {} }
      return orig.apply(dl, arguments);
    };
  }
  function inspectUet(args) {
    if (args[0] === 'consent' && (args[1] === 'default' || args[1] === 'update')) {
      var vals = args[2] || {};
      CL.log('api', "uetq.push('consent', '" + args[1] + "', " + JSON.stringify(vals) + ')', Object.keys(vals).map(function (k) { return k + ' = ' + vals[k]; }));
      Object.keys(vals).forEach(function (k) { setState(k, vals[k], args[1] + ' (seen on uetq)'); });
    }
  }
  function wrapUet() {
    var q = window.uetq;
    if (!q || typeof q.push !== 'function' || q.__clWrapped) return;
    if (Array.isArray(q)) for (var i = 0; i < q.length; i++) { try { inspectUet(q[i]); } catch (e) {} } // replay
    var orig = q.push;
    var w = function () { try { inspectUet(arguments); } catch (e) {} return orig.apply(this, arguments); };
    w.__clWrapped = true; q.push = w; q.__clWrapped = true;
  }
  function hookUet() {
    wrapUet();
    setInterval(function () {
      wrapUet();
      try { var c = window.uetq && window.uetq.uetConfig && window.uetq.uetConfig.consent; if (c && typeof c.adStorageAllowed === 'boolean') setState('UET adStorageAllowed', String(c.adStorageAllowed), 'read from UET object'); } catch (e) {}
    }, 400);
  }
  // Amazon: cookie amzn_consent, same shape as on the Usercentrics pages (verified from Amazon's script 30 Nov). Whether Cookiebot writes it is UNVERIFIED.
  var lastAmzn = null;
  function pollAmzn() {
    var m = document.cookie.split('; ').filter(function (r) { return r.indexOf('amzn_consent=') === 0; })[0];
    var s = m ? m.slice(13) : 'none'; if (s === lastAmzn) return; lastAmzn = s; if (!m) return;
    var c; try { c = JSON.parse(decodeURIComponent(s)); } catch (e) { CL.log('api', 'amzn_consent cookie changed (raw)', [s]); return; }
    CL.log('api', 'amzn_consent cookie changed', [JSON.stringify(c)]);
    var f = c.amazonConsentFormat || {};
    if (f.amznAdStorage) setState('amznAdStorage', f.amznAdStorage, 'amzn_consent cookie');
    if (f.amznUserData) setState('amznUserData', f.amznUserData, 'amzn_consent cookie');
  }
  window.addEventListener('amznConsentChange', function (e) { var d = e && e.detail && e.detail.consent; CL.log('api', 'amznConsentChange event', [d ? JSON.stringify(d) : 'detail.consent empty']); });

  // ---------- network ----------
  function yn(b) { return b === '1' ? 'granted' : 'denied'; }
  function classify(u) {
    var url; try { url = new URL(u, location.href); } catch (e) { return null; }
    var h = url.hostname, p = url.pathname;
    if (/(^|\.)(facebook\.com|facebook\.net|fbcdn\.net)$/.test(h)) return { who: 'meta', url: url };
    if (/(^|\.)(googletagmanager\.com|google-analytics\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com)$/.test(h) ||
        (/(^|\.)(google\.com|analytics\.google\.com)$/.test(h) && /^\/(pagead|ccm|g\/collect|ads\/)/.test(p))) return { who: 'google', url: url };
    if (/(^|\.)bat\.bing\.(com|net)$/.test(h)) return { who: 'microsoft', url: url };
    if (/(^|\.)amazon-adsystem\.com$/.test(h)) return { who: 'amazon', url: url };
    return null;
  }
  function describeMeta(url) {
    var q = url.searchParams, l = [];
    if (/fbevents\.js/.test(url.pathname)) l.push('Meta Pixel script loaded');
    else if (/signals\/config/.test(url.pathname)) l.push('Pixel config loaded');
    else if (q.get('ev')) l.push('Event sent to Meta: ' + q.get('ev') + (q.get('id') ? ', pixel ' + q.get('id') : ''));
    return l;
  }
  function describeGoogle(url) {
    var q = url.searchParams, l = [], p = url.pathname;
    if (/\/gtag\/js$/.test(p)) l.push('Google tag (gtag.js) loaded: ' + (q.get('id') || ''));
    else if (/\/gtm\.js$/.test(p)) l.push('Google Tag Manager container loaded: ' + (q.get('id') || ''));
    else if (/\/g\/collect$/.test(p)) l.push('GA4 hit' + (q.get('en') ? ', event: ' + q.get('en') : ''));
    else if (/\/(pagead|ccm)\//.test(p)) l.push('Google Ads hit');
    var gcs = q.get('gcs');
    if (gcs) {
      // UNVERIFIED: gcs format G1<ad_storage><analytics_storage> comes from community and CMP vendor docs, not from Google.
      var m = /^G1([01])([01])$/.exec(gcs);
      l.push(m ? 'gcs=' + gcs + ' means ad_storage ' + yn(m[1]) + ', analytics_storage ' + yn(m[2]) : 'gcs=' + gcs + ' (format not recognised)');
    } else if (/\/(g\/collect|pagead|ccm)/.test(p)) l.push('No gcs parameter: this hit carries no consent state.');
    if (q.get('gcd')) l.push('gcd=' + q.get('gcd') + ' (encoded consent state per type, letter codes not officially documented, shown raw)');
    if (q.get('npa') !== null) l.push('npa=' + q.get('npa'));
    return l;
  }
  function describeMicrosoft(url) {
    var q = url.searchParams, l = [];
    if (/bat\.js$/.test(url.pathname)) return ['UET script loaded'];
    if (q.get('ti')) l.push('UET tag id: ' + q.get('ti'));
    if (q.get('ea')) l.push('event action: ' + q.get('ea'));
    var asc = q.get('asc'); // asc G or D per Microsoft UET consent FAQ, raw live value not captured by us
    l.push(asc !== null ? 'asc=' + asc + (asc === 'G' ? ' (ad_storage granted, per Microsoft FAQ)' : asc === 'D' ? ' (ad_storage denied, per Microsoft FAQ)' : ' (raw)') : 'No asc parameter on this request.');
    return l;
  }
  function describeAmazon(url) {
    var l = [], hits = [], q = url.searchParams;
    q.forEach(function (v, k) { if (/consent|gdpr|gpp|tcf|amzn|ad_storage|user_data|geo|country/i.test(k)) hits.push(k + '=' + v); });
    if (/\.js$/.test(url.pathname)) l.push('Amazon script loaded');
    if (q.get('pid')) l.push('Amazon tag id (pid): ' + q.get('pid') + ', event: ' + (q.get('event') || ''));
    if (hits.length) l.push('Consent-like parameters (raw): ' + hits.join('  '));
    else if (q.get('pid')) l.push('No consent-like parameter on this event hit.');
    return l;
  }
  var seen = {};
  function onEntry(e) {
    var key = e.name + '|' + e.startTime; if (seen[key]) return; seen[key] = 1;
    var c = classify(e.name); if (!c) return;
    var lines = c.who === 'meta' ? describeMeta(c.url) : c.who === 'google' ? describeGoogle(c.url) : c.who === 'microsoft' ? describeMicrosoft(c.url) : describeAmazon(c.url);
    CL.log('net', c.who + ' request: ' + c.url.host + c.url.pathname, lines.concat(['full URL: ' + c.url.href]));
  }
  if ('PerformanceObserver' in window) {
    var po = new PerformanceObserver(function (l) { l.getEntries().forEach(onEntry); });
    po.observe({ type: 'resource', buffered: true });
  }

  // ---------- actions, all through Cookiebot's own API ----------
  function cb(fn, label) {
    if (window.Cookiebot && typeof window.Cookiebot[fn] === 'function') return true;
    CL.log('cmp', 'Cookiebot.' + fn + ' not available (' + label + ')', ['Placeholder CBID, script blocked or not loaded yet.']);
    return false;
  }
  CL.reset = function () {
    try { if (window.Cookiebot && window.Cookiebot.withdraw) window.Cookiebot.withdraw(); } catch (e) {}
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    document.cookie.split(';').forEach(function (c) { document.cookie = c.split('=')[0].trim() + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'; });
    location.reload();
  };
  CL.shop = function (name, params) {
    params = params || {};
    if (P === 'meta') {
      var ev = name === 'add_to_cart' ? 'AddToCart' : name === 'purchase' ? 'Purchase' : name;
      if (typeof window.fbq === 'function') { window.fbq('track', ev, params); CL.log('page', 'fbq track ' + ev, [JSON.stringify(params)]); }
      else CL.log('page', 'fbq track ' + ev + ' not sent', ['Pixel not on the page: held back by Cookiebot or blocked.']);
    } else if (P === 'google') {
      window.gtag('event', name, params); CL.log('page', 'gtag event ' + name, [JSON.stringify(params)]);
    } else if (P === 'microsoft') {
      window.uetq = window.uetq || []; window.uetq.push('event', name, { revenue_value: params.value, currency: params.currency });
      CL.log('page', 'uetq event ' + name, [JSON.stringify(params)]);
    } else {
      var n = name === 'add_to_cart' ? 'AddToShoppingCart' : name === 'purchase' ? 'Off-AmazonPurchases' : name;
      if (typeof window.amznTrack === 'function' && window.amznTrack(n, { value: params.value, currencyCode: params.currency })) CL.log('page', 'amzn trackEvent ' + n, [JSON.stringify(params)]);
      else CL.log('page', 'amzn trackEvent ' + n + ' queued or not sent', ['Placeholder tag id, or the tag is held back until consent.']);
    }
  };

  function mount() {
    var root = $('cl-root'); if (!root) return;
    root.innerHTML =
      '<div class="cl-controls">' +
      '<button class="primary" id="cl-renew">Change consent</button>' +
      '<button class="ghost" id="cl-show">Show banner</button>' +
      '<button class="ghost" id="cl-accept">Simulate accept</button>' +
      '<button class="ghost" id="cl-deny">Simulate deny</button>' +
      '<button class="ghost" id="cl-reset">Reset consent</button></div>' +
      '<p class="muted"><strong>Consent source: CMP only.</strong> This page never sends a consent signal. Everything below is what Cookiebot does. Simulate accept and deny call <code>Cookiebot.submitCustomConsent</code>, so Cookiebot stays the source.</p>' +
      '<h3>Cookiebot state (window.Cookiebot)</h3><div id="cl-cb"></div>' +
      '<h3>Consent signals Cookiebot sent</h3><div id="cl-state"></div>' +
      '<h3>Listener log</h3><ul id="cl-log"><li id="cl-log-empty" class="muted">Nothing yet.</li></ul>';
    $('cl-renew').onclick = function () { if (cb('renew', 'renew')) window.Cookiebot.renew(); };
    $('cl-show').onclick = function () { if (cb('show', 'show')) window.Cookiebot.show(); };
    // submitCustomConsent(optinPreferences, optinStatistics, optinMarketing) per Cookiebot developer page
    $('cl-accept').onclick = function () { if (cb('submitCustomConsent', 'accept')) { CL.log('page', 'Cookiebot.submitCustomConsent(true, true, true)', []); window.Cookiebot.submitCustomConsent(true, true, true); } };
    $('cl-deny').onclick = function () { if (cb('submitCustomConsent', 'deny')) { CL.log('page', 'Cookiebot.submitCustomConsent(false, false, false)', []); window.Cookiebot.submitCustomConsent(false, false, false); } };
    $('cl-reset').onclick = CL.reset;
    CL.pre.forEach(function (r) { render(r[0], r[1], r[2]); }); CL.pre = [];
    renderState(); readCookiebot();
  }

  if (P === 'google') hookDataLayer();
  if (P === 'microsoft') hookUet();
  if (P === 'amazon') { pollAmzn(); setInterval(pollAmzn, 500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
