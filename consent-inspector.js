/* Consent inspector: what each ad platform receives, and under which consent state.
 * Paste into the DevTools console on any page, or load it as a script.
 *   CI.print()        console report (consent state per platform + every request, decoded)
 *   CI.overlay(true)  the same as a panel on the page (for screenshots)
 * Reads requests from the browser's resource timing (URL only, no request bodies), so it sees what left the browser.
 * Built by Usercentrics for the Meta workshop demo, 30 Nov 2026.
 */
(function () {
  'use strict';
  if (window.CI && window.CI.print) { window.CI.print(); return; }

  var P = [
    { key: 'google', name: 'Google', color: '#1a73e8',
      re: /google-analytics\.com\/(g\/)?collect|googleadservices\.com\/pagead|doubleclick\.net\/(pagead|ccm)|google\.[a-z.]+\/(pagead|ccm)\//,
      consentParams: ['gcs', 'gcd', 'npa'], idParams: ['cid', 'sid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'uid'], eventParam: 'en' },
    { key: 'microsoft', name: 'Microsoft', color: '#00a4ef',
      re: /bat\.bing\.(com|net)\/actionp?\//,
      consentParams: ['asc'], idParams: ['vid', 'sid', 'msclkid', 'uid'], eventParam: 'evt' },
    { key: 'meta', name: 'Meta', color: '#0866ff',
      re: /facebook\.com\/tr|connect\.facebook\.net\//,
      consentParams: [], idParams: ['fbp', 'fbc', 'eid', 'ud[em]', 'ud[ph]', 'ud[external_id]'], eventParam: 'ev' },
    { key: 'amazon', name: 'Amazon', color: '#ff9900',
      re: /amazon-adsystem\.com\//,
      consentParams: ['gdpr', 'gdpr_consent', 'amzn_consent'], idParams: ['ad_id', 'uid'], eventParam: 'ev' }
  ];
  var t0 = performance.timeOrigin || Date.now();
  var reqs = [];
  var seen = {};

  function decode(p, url) {
    var u; try { u = new URL(url); } catch (e) { return null; }
    var q = u.searchParams, c = {}, ids = [];
    p.consentParams.forEach(function (k) { if (q.has(k)) c[k] = q.get(k); });
    p.idParams.forEach(function (k) { if (q.has(k) && q.get(k)) ids.push(k); });
    var kind = /\.js(\?|$)|fbevents|signals\/config|gtag\/js|bat\.js/.test(u.pathname) ? 'script' : 'hit';
    // Google in a denied state: cid and sid are generated per page load and never stored (no cookie)
    if (p.key === 'google' && /^G1.0/.test(q.get('gcs') || '') && ids.length) ids = [ids.join(', ') + ' (this page load only, no cookie)'];
    if (p.key === 'meta' && kind === 'hit' && q.get('fbp')) ids = ids.map(function (k) { return k === 'fbp' ? 'fbp (browser ID cookie)' : k === 'eid' ? 'eid (event ID)' : k; });
    return { host: u.host, path: u.pathname.slice(0, 40), kind: kind,
      event: q.get(p.eventParam) || (kind === 'script' ? '(script download)' : ''),
      consent: Object.keys(c).map(function (k) { return k + '=' + c[k]; }).join(' ') || (p.key === 'meta' ? 'no consent field exists' : '-'),
      ids: ids.join(', ') || 'none', page: q.get('dl') ? 'yes' : '' };
  }
  function add(e) {
    var name = e.name || e;
    if (seen[name]) return; seen[name] = 1;
    for (var i = 0; i < P.length; i++) {
      if (P[i].re.test(name)) {
        var d = decode(P[i], name); if (!d) return;
        d.platform = P[i].key; d.ms = Math.round(e.startTime || (Date.now() - t0));
        reqs.push(d); if (overlayOn) draw(); return;
      }
    }
  }
  try { performance.getEntriesByType('resource').forEach(add); } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(add); }).observe({ type: 'resource', buffered: true }); } catch (e) {}

  // ---- consent state as each platform's tag sees it ----
  function googleState() {
    var s = {}, dl = window.dataLayer || [];
    for (var i = 0; i < dl.length; i++) {
      var a = dl[i];
      if (a && a[0] === 'consent' && a[2] && typeof a[2] === 'object') {
        Object.keys(a[2]).forEach(function (k) { if (/_storage|ad_user_data|ad_personalization/.test(k)) s[k] = a[2][k]; });
      }
    }
    var keys = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
    if (!Object.keys(s).length) return 'no consent commands found';
    return keys.map(function (k) { return k + ': ' + (s[k] || '-'); }).join(' · ');
  }
  function msState() {
    var c = window.uetq && window.uetq.uetConfig && window.uetq.uetConfig.consent;
    if (!c) return window.uetq ? 'UET queued, not loaded yet' : 'UET not on page';
    return 'ad_storage: ' + (c.adStorageAllowed ? 'granted' : 'denied') + (c.enabled ? '' : ' (consent mode off)');
  }
  function metaState() {
    if (typeof window.fbq !== 'function') return 'Pixel not loaded (held back by the CMP)';
    var hits = reqs.filter(function (r) { return r.platform === 'meta' && r.kind === 'hit'; }).length;
    return 'Pixel loaded · ' + (hits ? hits + ' hit(s) sent, full identifiers' : 'no hits sent (paused or not fired)') + ' · on/off only, no consent field';
  }
  function amzState() {
    var m = document.cookie.match(/amzn_consent=([^;]+)/);
    return m ? 'amzn_consent cookie: ' + decodeURIComponent(m[1]).slice(0, 60) : (window.amzn || window.amznConsent ? 'Amazon tag present' : 'Amazon tag not on page');
  }
  function cmpState() {
    if (window.__ucCmp) return 'Usercentrics CMP';
    if (window.Cookiebot) return 'Cookiebot (marketing: ' + (window.Cookiebot.consent && window.Cookiebot.consent.marketing) + ')';
    if (window.OneTrust) return 'OneTrust'; if (window.Didomi) return 'Didomi';
    return 'CMP not detected';
  }
  var STATE = { google: googleState, microsoft: msState, meta: metaState, amazon: amzState };

  function print(label) {
    var css = 'font:600 13px/1.6 system-ui;padding:2px 6px;border-radius:3px;color:#fff;background:';
    console.log('%cConsent inspector%c ' + (label || '') + '  ·  ' + cmpState() + '  ·  ' + location.host + location.pathname, css + '#000', 'color:#616f80');
    P.forEach(function (p) {
      var rs = reqs.filter(function (r) { return r.platform === p.key; });
      if (!rs.length && p.key === 'amazon') return;
      console.groupCollapsed('%c' + p.name + '%c  ' + STATE[p.key]() + '   (' + rs.length + ' request' + (rs.length === 1 ? '' : 's') + ')', css + p.color, 'color:inherit');
      if (rs.length) console.table(rs.map(function (r) { return { 'ms': r.ms, 'type': r.kind, 'endpoint': r.host + r.path, 'event': r.event, 'consent signal': r.consent, 'identifiers sent': r.ids }; }));
      else console.log('Nothing sent to ' + p.name + '.');
      console.groupEnd();
    });
  }

  // ---- overlay for screenshots ----
  var overlayOn = false, box;
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function draw(label) {
    if (!box) {
      box = document.createElement('div');
      box.id = 'ci-overlay';
      box.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483646;background:#0b0d12;color:#e8eaee;border-radius:10px;padding:14px 16px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 8px 30px rgba(0,0,0,.35);max-height:46vh;overflow:auto';
      document.body.appendChild(box);
    }
    var html = '<div style="font:600 13px system-ui;margin-bottom:8px">What each platform receives' + (label ? ' · <span style="color:#00A2FF">' + esc(label) + '</span>' : '') + '<span style="float:right;color:#92A1B3;font-weight:400">' + esc(cmpState()) + '</span></div>';
    html += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">';
    ['google', 'microsoft', 'meta'].forEach(function (k) {
      var p = P.filter(function (x) { return x.key === k; })[0];
      var rs = reqs.filter(function (r) { return r.platform === k; });
      var hits = rs.filter(function (r) { return r.kind === 'hit'; });
      html += '<div style="background:#161a24;border-radius:8px;padding:10px 12px;border-top:3px solid ' + p.color + '">';
      html += '<div style="font:600 13px system-ui;color:#fff">' + p.name + ' <span style="color:#92A1B3;font-weight:400">' + hits.length + ' hit' + (hits.length === 1 ? '' : 's') + (rs.length - hits.length ? ' + ' + (rs.length - hits.length) + ' script' : '') + '</span></div>';
      html += '<div style="color:#C5CDDA;margin:4px 0 6px">' + esc(STATE[k]()) + '</div>';
      if (!hits.length) html += '<div style="color:#ff8a80">Nothing sent</div>';
      hits.slice(-4).forEach(function (r) {
        html += '<div style="border-top:1px solid #262b38;padding-top:4px;margin-top:4px"><span style="color:#fff">' + esc(r.event || 'hit') + '</span> · ' + esc(r.consent) + '<br><span style="color:#92A1B3">identifiers: </span>' + esc(r.ids) + '</div>';
      });
      html += '</div>';
    });
    box.innerHTML = html + '</div>';
  }
  function overlay(on, label) { overlayOn = on !== false; if (overlayOn) draw(label); else if (box) { box.remove(); box = null; } }

  window.CI = { print: print, overlay: overlay, requests: reqs, label: function (l) { if (overlayOn) draw(l); } };
  print();
})();
