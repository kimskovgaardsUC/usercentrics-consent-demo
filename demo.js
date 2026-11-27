// Shared demo logic: shop buttons, consent status, and a live log of every request to Meta.
(function () {
  var META = /facebook\.(com|net)|fbcdn\.net/;
  var seen = {};

  function host(u) {
    try { var x = new URL(u); return x.host + x.pathname; } catch (e) { return u; }
  }
  function evName(u) {
    try { return new URL(u).searchParams.get('ev') || ''; } catch (e) { return ''; }
  }
  function time() {
    var d = new Date();
    return d.toTimeString().slice(0, 8);
  }
  function addRow(kind, text, detail) {
    var list = document.getElementById('meta-log');
    if (!list) return;
    var empty = document.getElementById('meta-log-empty');
    if (empty) empty.remove();
    var li = document.createElement('li');
    li.className = 'row ' + kind;
    li.innerHTML = '<span class="t">' + time() + '</span><span class="k">' + kind + '</span><span class="x"></span>';
    li.querySelector('.x').textContent = text + (detail ? '  ' + detail : '');
    list.appendChild(li);
  }

  // Every network request the browser makes to Meta, as it happens.
  if ('PerformanceObserver' in window) {
    var po = new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) {
        if (!META.test(e.name) || seen[e.name + e.startTime]) return;
        seen[e.name + e.startTime] = 1;
        var ev = evName(e.name);
        if (/fbevents\.js/.test(e.name)) addRow('script', 'Meta script loaded', host(e.name));
        else if (/signals\/config/.test(e.name)) addRow('config', 'Pixel config loaded', host(e.name));
        else if (ev) addRow('event', 'Event sent to Meta: ' + ev, host(e.name));
        else addRow('other', 'Request to Meta', host(e.name));
      });
    });
    po.observe({ type: 'resource', buffered: true });
  }

  // Shop buttons call the Pixel the way a real store would.
  window.demoTrack = function (name, params) {
    if (typeof window.fbq === 'function') {
      window.fbq('track', name, params || {});
      addRow('call', 'fbq track ' + name, 'called on the page');
    } else {
      addRow('call', 'fbq track ' + name, 'Pixel not on the page, nothing sent');
    }
  };

  // Consent status for the Meta Pixel service, read from the Usercentrics CMP.
  function readConsent() {
    var el = document.getElementById('consent-state');
    if (!el || !window.__ucCmp || !window.__ucCmp.getConsentDetails) return;
    window.__ucCmp.getConsentDetails().then(function (d) {
      var services = (d && d.services) || {};
      var state = 'Meta Pixel service not found in this CMP setting';
      Object.keys(services).forEach(function (id) {
        var s = services[id];
        if (s && /facebook|meta/i.test(s.name || '')) {
          state = s.consent && s.consent.given ? 'granted' : 'denied';
        }
      });
      el.textContent = state;
      el.className = 'state ' + state.split(' ')[0];
      window.demoMetaConsent = state;
    }).catch(function () {});
  }
  setInterval(readConsent, 700);

  window.demoResetConsent = function () {
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    document.cookie.split(';').forEach(function (c) {
      document.cookie = c.split('=')[0].trim() + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    });
    location.reload();
  };
})();
