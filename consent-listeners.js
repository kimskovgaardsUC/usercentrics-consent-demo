// Consent listeners for the "Other platforms' consent modes" pages.
// Load this BEFORE the platform tag and before gtag('consent','default'), so the hooks see every call.
// Set window.CL_PLATFORM = 'google' | 'gtm' | 'microsoft' | 'amazon' before loading.
//
// What it does:
//   a. logs every consent API call (gtag/dataLayer consent commands, uetq consent, Amazon consent cookie)
//   b. logs every network request to the platform and decodes the consent parameters in the URL
//   c. shows a consent state readout
//   d. "manual mode": listens to the Usercentrics UC_CONSENT event and sends the platform update from
//      the page script (clearly labelled as page script, not the CMP). Plus Simulate accept / deny.
//
// UNVERIFIED items are marked "UNVERIFIED" in comments and are also shown on the pages.
(function () {
  'use strict';
  var P = window.CL_PLATFORM || 'google';
  var CL = window.CL = { platform: P, state: {}, pre: [] };
  var LS = {
    get: function (k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  function $(id) { return document.getElementById(id); }
  function time() { return new Date().toTimeString().slice(0, 8); }

  // ---------- log panel ----------
  function render(kind, text, lines) {
    var ul = $('cl-log');
    var empty = $('cl-log-empty');
    if (empty) empty.remove();
    var li = document.createElement('li');
    li.className = 'row ' + kind;
    var t = document.createElement('span'); t.className = 't'; t.textContent = time();
    var k = document.createElement('span'); k.className = 'k'; k.textContent = kind;
    var x = document.createElement('span'); x.className = 'x';
    var h = document.createElement('div'); h.textContent = text; x.appendChild(h);
    (lines || []).forEach(function (l) {
      var d = document.createElement('div'); d.className = 'sub'; d.textContent = l; x.appendChild(d);
    });
    li.appendChild(t); li.appendChild(k); li.appendChild(x);
    ul.appendChild(li);
  }
  // kinds: api (consent API call), net (request to the platform), cmp (Usercentrics event), page (page script action)
  CL.log = function (kind, text, lines) {
    if (!$('cl-log')) { CL.pre.push([kind, text, lines]); return; }
    render(kind, text, lines);
  };

  // ---------- consent state ----------
  function setState(key, value, via) {
    CL.state[key] = { value: value, via: via };
    renderState();
  }
  function renderState() {
    var el = $('cl-state');
    if (!el) return;
    var keys = Object.keys(CL.state);
    var html = '<table><tr><th>Signal</th><th>Value</th><th>Last set by</th></tr>';
    if (!keys.length) html += '<tr><td colspan="3" class="muted">No consent command seen yet.</td></tr>';
    keys.forEach(function (k) {
      var s = CL.state[k];
      var cls = /^(granted|true)$/i.test(s.value) ? 'granted' : 'denied';
      html += '<tr><td></td><td><span class="state ' + cls + '"></span></td><td></td></tr>';
    });
    html += '</table>';
    el.innerHTML = html;
    var rows = el.querySelectorAll('tr');
    keys.forEach(function (k, i) {
      var tds = rows[i + 1].children;
      tds[0].textContent = k;
      tds[1].firstChild.textContent = CL.state[k].value;
      tds[2].textContent = CL.state[k].via;
    });
  }

  // ---------- (a) consent API hooks ----------
  function describeGoogleValues(v) {
    return Object.keys(v).map(function (k) {
      if (k === 'wait_for_update') return k + ' = ' + v[k] + ' (ms the tags wait for a consent update from the CMP)';
      if (k === 'region') return k + ' = ' + JSON.stringify(v[k]);
      return k + ' = ' + v[k];
    });
  }
  function inspectDataLayer(a) {
    if (a && typeof a === 'object' && typeof a.length === 'number' && typeof a !== 'string') {
      if (a[0] === 'consent' && (a[1] === 'default' || a[1] === 'update')) {
        var vals = a[2] || {};
        CL.log('api', "gtag('consent', '" + a[1] + "', " + JSON.stringify(vals) + ')', describeGoogleValues(vals));
        Object.keys(vals).forEach(function (k) {
          if (k === 'wait_for_update' || k === 'region') return;
          setState(k, vals[k], a[1]);
        });
        return;
      }
      if (a[0] === 'set' && (a[1] === 'ads_data_redaction' || a[1] === 'url_passthrough')) {
        CL.log('api', "gtag('set', '" + a[1] + "', " + a[2] + ')', []);
        return;
      }
    } else if (a && typeof a === 'object' && typeof a.event === 'string' && /consent|^uc_|cmp/i.test(a.event)) {
      CL.log('api', 'dataLayer.push event: ' + a.event, [JSON.stringify(a)]);
    }
  }
  function hookDataLayer() {
    var dl = window.dataLayer = window.dataLayer || [];
    var orig = dl.push;
    dl.push = function () {
      for (var i = 0; i < arguments.length; i++) { try { inspectDataLayer(arguments[i]); } catch (e) {} }
      return orig.apply(dl, arguments);
    };
  }

  function inspectUet(args) {
    if (args[0] === 'consent' && (args[1] === 'default' || args[1] === 'update')) {
      var vals = args[2] || {};
      CL.log('api', "uetq.push('consent', '" + args[1] + "', " + JSON.stringify(vals) + ')',
        Object.keys(vals).map(function (k) { return k + ' = ' + vals[k]; }));
      Object.keys(vals).forEach(function (k) { setState(k, vals[k], args[1]); });
    }
  }
  function wrapUetPush() {
    var q = window.uetq;
    if (!q || typeof q.push !== 'function' || q.__clWrapped) return;
    var orig = q.push;
    var wrapped = function () {
      try { inspectUet(arguments); } catch (e) {}
      return orig.apply(this, arguments);
    };
    wrapped.__clWrapped = true;
    q.push = wrapped;
    q.__clWrapped = true;
  }
  function hookUet() {
    window.uetq = window.uetq || [];
    wrapUetPush();
    // bat.js replaces window.uetq with a UET object. Re-wrap whenever the object changes.
    setInterval(function () {
      if (window.uetq && !window.uetq.__clWrapped) wrapUetPush();
      // Per a Microsoft Q&A thread: window.uetq.uetConfig.consent.adStorageAllowed (UNVERIFIED in official docs).
      try {
        var c = window.uetq && window.uetq.uetConfig && window.uetq.uetConfig.consent;
        if (c && typeof c.adStorageAllowed === 'boolean') setState('UET adStorageAllowed', String(c.adStorageAllowed), 'read from UET object');
      } catch (e) {}
    }, 400);
  }

  // Amazon: UNVERIFIED mechanism. Usercentrics and third-party guides describe a first-party cookie "amzn_consent"
  // holding JSON {amzn_user_data, amzn_ad_storage, geo, timestamp}. Exact key names for geo/timestamp are not confirmed.
  function readAmznCookie() {
    var m = document.cookie.split('; ').filter(function (r) { return r.indexOf('amzn_consent=') === 0; })[0];
    if (!m) return null;
    var raw = m.slice('amzn_consent='.length);
    try { return JSON.parse(decodeURIComponent(raw)); } catch (e) { return { raw: raw }; }
  }
  var lastAmzn = null;
  function pollAmznCookie() {
    var c = readAmznCookie();
    var s = c ? JSON.stringify(c) : 'none';
    if (s === lastAmzn) return;
    lastAmzn = s;
    if (!c) return;
    CL.log('api', 'amzn_consent cookie changed', [s]);
    if (c.amzn_ad_storage) setState('amzn_ad_storage', c.amzn_ad_storage, 'amzn_consent cookie');
    if (c.amzn_user_data) setState('amzn_user_data', c.amzn_user_data, 'amzn_consent cookie');
  }
  function hookAmazon() {
    pollAmznCookie();
    setInterval(pollAmznCookie, 500);
  }

  // ---------- (b) network requests and consent parameter decoding ----------
  function yn(bit) { return bit === '1' ? 'granted' : 'denied'; }
  function classify(u) {
    var url;
    try { url = new URL(u, location.href); } catch (e) { return null; }
    var h = url.hostname, p = url.pathname;
    if (/(^|\.)(googletagmanager\.com|google-analytics\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com)$/.test(h) ||
        (/(^|\.)(google\.com|analytics\.google\.com)$/.test(h) && /^\/(pagead|ccm|g\/collect|ads\/)/.test(p))) return { who: 'google', url: url };
    if (/(^|\.)bat\.bing\.(com|net)$/.test(h)) return { who: 'microsoft', url: url };
    if (/(^|\.)amazon-adsystem\.com$/.test(h)) return { who: 'amazon', url: url };
    return null;
  }
  function short(url) { return url.host + url.pathname; }

  function describeGoogle(url) {
    var q = url.searchParams, lines = [], p = url.pathname;
    if (/\/gtm\.js$/.test(p)) lines.push('Google Tag Manager container loaded: ' + (q.get('id') || ''));
    else if (/\/gtag\/js$/.test(p)) lines.push('Google tag (gtag.js) loaded: ' + (q.get('id') || ''));
    else if (/\/g\/collect$/.test(p)) lines.push('GA4 hit' + (q.get('en') ? ', event: ' + q.get('en') : ''));
    else if (/\/(pagead|ccm)\//.test(p)) lines.push('Google Ads hit');
    var gcs = q.get('gcs');
    if (gcs) {
      // gcs format G1<ad_storage><analytics_storage>, 1 = granted, 0 = denied.
      // UNVERIFIED in Google's own developer docs: documented by the community (for example Simo Ahava), not on the Google pages fetched.
      var m = /^G1([01])([01])$/.exec(gcs);
      if (m) lines.push('gcs=' + gcs + ' means ad_storage ' + yn(m[1]) + ', analytics_storage ' + yn(m[2]));
      else lines.push('gcs=' + gcs + ' (format not recognised)');
      if (m && m[1] === '0' && m[2] === '0' && /\/(g\/collect|pagead|ccm)/.test(p)) lines.push('Both denied and a hit was sent: this is a cookieless ping (advanced mode).');
    } else if (/\/(g\/collect|pagead|ccm)/.test(p)) {
      lines.push('No gcs parameter: this hit carries no consent state.');
    }
    var gcd = q.get('gcd');
    // gcd is a longer encoded string with one letter code per consent type. Letter meanings are not in Google's docs. Raw only.
    if (gcd) lines.push('gcd=' + gcd + ' (encoded default and update state per consent type, letter codes not officially documented, shown raw)');
    if (q.get('npa') !== null) lines.push('npa=' + q.get('npa') + (q.get('npa') === '1' ? ' (non-personalised ads)' : ''));
    if (q.get('dma') !== null) lines.push('dma=' + q.get('dma') + ' (raw, Digital Markets Act flag)');
    if (q.get('dma_cps') !== null) lines.push('dma_cps=' + q.get('dma_cps') + ' (raw)');
    return lines;
  }
  function describeMicrosoft(url) {
    var q = url.searchParams, lines = [];
    if (/bat\.js$/.test(url.pathname)) { lines.push('UET script loaded'); return lines; }
    if (q.get('ti')) lines.push('UET tag id: ' + q.get('ti'));
    if (q.get('ea')) lines.push('event action: ' + q.get('ea'));
    var asc = q.get('asc');
    // UNVERIFIED: asc is not in any Microsoft or Usercentrics doc retrieved. G = granted, D = denied is a common observation only.
    if (asc !== null) lines.push('asc=' + asc + (asc === 'G' ? ' (read as ad_storage granted, UNVERIFIED)' : asc === 'D' ? ' (read as ad_storage denied, UNVERIFIED)' : ' (meaning unknown, raw)'));
    else lines.push('No asc parameter on this request.');
    return lines;
  }
  function describeAmazon(url) {
    var lines = [], hits = [];
    url.searchParams.forEach(function (v, k) {
      if (/consent|gdpr|gpp|tcf|amzn|ad_storage|user_data|geo|country/i.test(k)) hits.push(k + '=' + v);
    });
    if (/\.js$/.test(url.pathname)) lines.push('Amazon script loaded');
    // UNVERIFIED: which parameters Amazon's tag sends for consent is not documented in anything retrieved. Matching names shown raw.
    if (hits.length) lines.push('Possible consent parameters (raw, UNVERIFIED meaning): ' + hits.join('  '));
    else lines.push('No consent-like parameters in the URL (UNVERIFIED how Amazon\'s tag carries consent, it may use the amzn_consent cookie).');
    return lines;
  }
  var seen = {};
  function onEntry(e) {
    var key = e.name + '|' + e.startTime;
    if (seen[key]) return;
    seen[key] = 1;
    var c = classify(e.name);
    if (!c) return;
    var lines = c.who === 'google' ? describeGoogle(c.url) : c.who === 'microsoft' ? describeMicrosoft(c.url) : describeAmazon(c.url);
    CL.log('net', c.who + ' request: ' + short(c.url), lines.concat(['full URL: ' + c.url.href]));
  }
  function observeNetwork() {
    if (!('PerformanceObserver' in window)) return;
    var po = new PerformanceObserver(function (l) { l.getEntries().forEach(onEntry); });
    po.observe({ type: 'resource', buffered: true });
  }

  // ---------- (d) sending updates from the page script ----------
  CL.source = function () { return LS.get('cl-source', 'manual'); };
  CL.gmode = function () { return LS.get('cl-gmode', 'advanced'); };

  CL.send = function (v, origin) {
    // v = { ad: bool, analytics: bool }
    var label = 'page script, not the CMP';
    CL.log('page', 'Sending consent update (' + label + '), trigger: ' + origin, [JSON.stringify(v)]);
    var g = function (b) { return b ? 'granted' : 'denied'; };
    if (P === 'google' || P === 'gtm') {
      window.gtag('consent', 'update', {
        ad_storage: g(v.ad), ad_user_data: g(v.ad), ad_personalization: g(v.ad), analytics_storage: g(v.analytics)
      });
      if (P === 'google' && CL.gmode() === 'basic' && (v.ad || v.analytics) && typeof window.loadGoogleTag === 'function') window.loadGoogleTag();
    } else if (P === 'microsoft') {
      window.uetq = window.uetq || [];
      window.uetq.push('consent', 'update', { ad_storage: g(v.ad) });
    } else if (P === 'amazon') {
      // UNVERIFIED: writes the amzn_consent cookie shape described by Usercentrics and third-party guides.
      // The real cookie is written by the CMP (or Amazon's consent library). This is a demo stand-in.
      var obj = { amzn_user_data: v.ad ? 'GRANTED' : 'DENIED', amzn_ad_storage: v.ad ? 'GRANTED' : 'DENIED', geo: 'DE', timestamp: new Date().toISOString() };
      document.cookie = 'amzn_consent=' + encodeURIComponent(JSON.stringify(obj)) + '; path=/; max-age=31536000; SameSite=Lax';
      pollAmznCookie();
      if (typeof window.loadAmazonTag === 'function' && v.ad) window.loadAmazonTag();
    }
  };

  // Mapping Usercentrics categories to signals. This is a demo choice, change it to match your CMP setting.
  // Usercentrics v3 categories: essential, functional, marketing. Granted only when the category state is ALL_ACCEPTED.
  CL.applyFromCmp = function (d) {
    var cats = d.categories || {};
    var ok = function (n) { return !!(cats[n] && cats[n].state === 'ALL_ACCEPTED'); };
    CL.send({ ad: ok('marketing'), analytics: ok('functional') }, 'UC_CONSENT event');
  };

  // UC_CONSENT is a window event (Usercentrics CMP v3 docs). event.detail = { consent, services, categories }.
  // It fires on every applied consent state, also once at init with the stored state (consent.fromUserAction false).
  window.addEventListener('UC_CONSENT', function (e) {
    var d = e.detail || {}, c = d.consent || {}, cats = d.categories || {};
    CL.log('cmp', 'UC_CONSENT event from the Usercentrics CMP', [
      'status ' + c.status + ', type ' + c.type + ', fromUserAction ' + c.fromUserAction,
      'categories: ' + Object.keys(cats).map(function (k) { return k + '=' + cats[k].state; }).join(', ')
    ]);
    if (CL.source() === 'manual' && c.type === 'EXPLICIT') CL.applyFromCmp(d);
  });

  // ---------- UI ----------
  CL.reset = function () {
    var keep = {};
    ['cl-source', 'cl-gmode'].forEach(function (k) { keep[k] = LS.get(k, ''); });
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    Object.keys(keep).forEach(function (k) { if (keep[k]) LS.set(k, keep[k]); });
    document.cookie.split(';').forEach(function (c) {
      document.cookie = c.split('=')[0].trim() + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    });
    location.reload();
  };

  function mount() {
    var root = $('cl-root');
    if (!root) return;
    var html = '';
    html += '<div class="cl-controls">';
    html += '<button class="primary" id="cl-accept">Simulate accept</button>';
    html += '<button class="ghost" id="cl-deny">Simulate deny</button>';
    html += '<button class="ghost" id="cl-privacy">Privacy settings</button>';
    html += '<button class="ghost" id="cl-reset">Reset consent</button>';
    html += '</div>';
    html += '<p class="muted"><strong>Consent source.</strong> ' +
      '<label><input type="radio" name="cl-src" value="manual"> Manual mode: page script listens to UC_CONSENT and sends the update</label> ' +
      '<label><input type="radio" name="cl-src" value="cmp"> CMP only: page script stays silent, the CMP must send it</label></p>';
    if (P === 'google') {
      html += '<p class="muted"><strong>Google mode.</strong> ' +
        '<label><input type="radio" name="cl-gm" value="advanced"> Advanced: tag loads before consent and sends cookieless pings</label> ' +
        '<label><input type="radio" name="cl-gm" value="basic"> Basic: tag blocked until consent</label></p>';
    }
    html += '<h3>Consent state readout</h3><div id="cl-state"></div>';
    html += '<h3>Listener log</h3><ul id="cl-log"><li id="cl-log-empty" class="muted">Nothing yet.</li></ul>';
    root.innerHTML = html;

    var src = CL.source();
    Array.prototype.forEach.call(document.getElementsByName('cl-src'), function (r) {
      r.checked = r.value === src;
      r.onchange = function () { LS.set('cl-source', r.value); CL.log('page', 'Consent source set to ' + r.value, []); };
    });
    Array.prototype.forEach.call(document.getElementsByName('cl-gm'), function (r) {
      r.checked = r.value === CL.gmode();
      r.onchange = function () { LS.set('cl-gmode', r.value); location.reload(); };
    });
    $('cl-accept').onclick = function () { CL.send({ ad: true, analytics: true }, 'Simulate accept button'); };
    $('cl-deny').onclick = function () { CL.send({ ad: false, analytics: false }, 'Simulate deny button'); };
    $('cl-privacy').onclick = function () { if (window.__ucCmp && window.__ucCmp.showSecondLayer) window.__ucCmp.showSecondLayer(); else CL.log('cmp', 'CMP not loaded (SETTINGS_ID_TBC is a placeholder)', []); };
    $('cl-reset').onclick = CL.reset;

    CL.pre.forEach(function (r) { render(r[0], r[1], r[2]); });
    CL.pre = [];
    renderState();
  }

  // Shop buttons: page-specific event call, logged on the page.
  CL.shop = function (name, params) {
    params = params || {};
    if (P === 'google' || P === 'gtm') {
      if (P === 'google') window.gtag('event', name, params); else window.dataLayer.push({ event: name, value: params.value, currency: params.currency });
      CL.log('page', 'Shop event ' + name + ' sent to ' + (P === 'google' ? 'gtag' : 'dataLayer'), [JSON.stringify(params)]);
    } else if (P === 'microsoft') {
      window.uetq = window.uetq || [];
      window.uetq.push('event', name, { revenue_value: params.value, currency: params.currency });
      CL.log('page', 'Shop event ' + name + ' sent to uetq', [JSON.stringify(params)]);
    } else {
      CL.log('page', 'Shop event ' + name + ' (Amazon event call not implemented, UNVERIFIED API)', []);
    }
  };

  // ---------- init ----------
  if (P === 'google' || P === 'gtm') hookDataLayer();
  if (P === 'microsoft') hookUet();
  if (P === 'amazon') hookAmazon();
  observeNetwork();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
