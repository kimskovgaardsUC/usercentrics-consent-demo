# Nordlys Coffee consent demo store

Fake store with the Usercentrics CMP, for demonstrating what reaches ad platforms with and without consent. Plain HTML, CSS and JS, no build step, served from GitHub Pages. Every page has product buttons, a consent readout and a live log.

## Scenarios

Meta Pixel (log in `demo.js`, filters requests to facebook.com, facebook.net, fbcdn.net):

- `blocked.html`, scenario 1: Pixel code held back by the CMP until consent.
- `revoked.html`, scenario 2: Pixel loaded with `fbq consent revoke`, granted on consent.
- `gtm.html`, scenario 3: Pixel as a tag in GTM container GTM-TB6B82X2.
- `server.html`, scenarios 4 and 5: server side, explanation only.
- `broken.html`, scenario 6: Pixel fires regardless of the banner.

Other platforms' consent modes (listener in `consent-listeners.js`):

- `google.html`: Google Consent Mode v2 with gtag.js. Default denied before the tag. Switch between advanced (tag loads first, cookieless pings) and basic (tag blocked until consent). Default is advanced.
- `google-gtm.html`: Google Consent Mode through GTM, with notes on what the container needs.
- `microsoft.html`: Microsoft UET, `uetq` consent default denied, update on consent.
- `amazon.html`: Amazon Ads tag with Amazon Consent Signal.
- `server-consent.html`: how each signal would travel through server-side GTM. No live server.

## The listener (`consent-listeners.js`)

- Logs every consent API call: `gtag('consent', ...)` and consent commands pushed to `dataLayer`, `uetq.push('consent', ...)`, and the `amzn_consent` cookie for Amazon.
- Logs every request to the platform (googletagmanager.com, google-analytics.com, googleadservices.com, doubleclick.net, bat.bing.com, amazon-adsystem.com) and decodes consent parameters: Google `gcs`, `gcd`, `npa`, `dma`, Microsoft `asc`, Amazon any consent-like parameter.
- Shows a consent state readout per platform.
- Consent source toggle. "Manual mode" (default): the page script listens to the Usercentrics `UC_CONSENT` window event and sends the platform update, labelled "page script, not the CMP". "CMP only": the page stays silent and the CMP must send the signal.
- "Simulate accept" and "Simulate deny" send the update directly, no CMP setting needed.
- Test without editing files: `google.html?id=G-XXXX`, `google-gtm.html?gtm=GTM-XXXX` (and `&pagedefault=off`), `microsoft.html?ti=12345678`, `amazon.html?tag=...`.

Manual mode is a demo shortcut, not how the CMP maps consent. The real CMP maps by service (data processing service template): Google ad services set ad_storage, ad_user_data and ad_personalization together, GA and GA4 set analytics_storage, and Microsoft UET is granted only when all listed Microsoft services in use are consented. Manual mode instead maps Usercentrics categories to signals: `marketing` to ad_storage, ad_user_data, ad_personalization (Microsoft ad_storage, Amazon both values), `functional` to analytics_storage. A category counts as granted only when its state is `ALL_ACCEPTED`. Change it in `CL.applyFromCmp`.

## Placeholders to fill

| Placeholder | Where | What Kim must provide |
|---|---|---|
| `xC-jAQcV4UDX8C` (set 30 Nov) | `data-settings-id` on every page | Usercentrics settings ID of a dedicated setting for this demo (not the one used for other tests) |
| `G-RDFMH158CR` (set 30 Nov) | `google.html`, `cookiebot/google.html`, `server-consent.html` | Kim's GA4 test property |
| `GTM-TB6B82X2` | `google-gtm.html` | A new GTM container for this scenario (not GTM-TB6B82X2, that is the Meta scenario) |
| UET tag ID (default dummy `999000123`) | `microsoft.html` | Dummy, no account. Real Microsoft Advertising UET tag ID via `?ti=` or in the file |
| Amazon tag ID (default dummy UUID `6f1c2a7e-3b84-4d59-9a0e-5c7d21b8e4f3`) | `amazon.html` | Dummy, no account. Amazon requires a UUID. Real ID via `?tag=` or in the file, and the tag snippet from the Amazon Ads account (the page uses a queue stub rebuilt from Amazon's GTM template, the console snippet was not seen) |
| `6a4ea0d8-45b1-4607-a98f-8c2c737ecf07` (set 30 Nov) | `data-cbid` on every page in `cookiebot/` | Cookiebot domain group ID (CBID) for kimskovgaardsuc.github.io |
| `SGTM_URL_TBC` | `server-consent.html` | URL of a server-side GTM container on your own subdomain |

CMP admin settings needed (Usercentrics Admin, Configuration, CMP Settings, then publish):

- Google Consent Mode on (google.html, google-gtm.html). For GTM also the Usercentrics CMP template in the container, on Consent Initialization.
- Microsoft UET Consent Mode on. Needs at least one listed Microsoft service in the configuration. Not available with TCF. Remove any `uetConfig` script override.
- Amazon Consent Signal on. Not available with the TCF template.
- The right services in the setting: the Google services (Google Ads, GA4 and so on) for Google Consent Mode, the listed Microsoft services for UET Consent Mode. The CMP maps by service, not by category.
- Amazon Consent Signal: per the Usercentrics script docs it is forwarded automatically and on by default, switched off with `acsConfig`. No Admin toggle or TCF rule is documented, so check it in Admin.

## Verification status (30 Nov 2026)

Verified: Microsoft UET base tag, consent default and update syntax, default if unset, `asc` (G or D per Microsoft FAQ), Amazon `amznConsent` call, `amzn_consent` cookie shape, `amznConsentChange` event, tag script URL and commands, Events API consent object. Sources: Microsoft help source files in github.com/MicrosoftDocs/Advertising, Amazon published scripts and GTM templates.

Still open, marked `UNVERIFIED` in code comments and shown on each page: Google `gcs` and `gcd` value decoding (Google documents no format), raw `asc` value and Amazon `amazonConsentString` on live requests (read from docs and script code, not captured), Amazon console snippet, the GTM template trigger and template names for Usercentrics.

## CMP configuration for the Meta pages

- A service named exactly "Facebook Pixel" in the Usercentrics setting (Marketing). `blocked.html` uses `type="text/plain" data-usercentrics="Facebook Pixel"`, which the CMP only releases when the name matches.
- `gtm.html`: in GTM-TB6B82X2 a Meta Pixel tag for 1873241850360700, fired by a trigger on Usercentrics consent for the Facebook Pixel service, plus event tags for add_to_cart and purchase.
- Usercentrics documents no Meta consent signal and no Meta SDK mediation. Pixel blocking and trigger gating are the only routes today.

## Cookiebot

The `cookiebot/` folder is a Cookiebot version of the store. It loads Cookiebot only, never the Usercentrics CMP. The tags are hard-coded as normal scripts with no `data-cookieconsent` attribute and no consent code. The approach: Cookiebot's scanner detects the tags on the live domain, and auto-blocking (`data-blockingmode="auto"`) holds them until the visitor consents to their category. Link from the main nav: "Cookiebot versions". The listener is `cookiebot/cookiebot-listeners.js`, standalone so the Usercentrics listener is untouched. Style comes from `../style.css`.

Pages:

- `cookiebot/index.html`: overview.
- `cookiebot/meta.html`: Meta Pixel 1873241850360700 hard-coded, PageView on load, AddToCart and Purchase buttons.
- `cookiebot/google.html`: gtag.js hard-coded with G-RDFMH158CR. No consent default in the page, Cookiebot sets Google Consent Mode.
- `cookiebot/microsoft.html`: UET base tag, dummy tag ID `999000123`, `?ti=` override. No consent code.
- `cookiebot/amazon.html`: Amazon tag, dummy UUID tag ID, `?tag=` override. No consent code, `amzn-consent.js` not loaded.

Listener panels, source is always "CMP only":

- Cookiebot state read from `window.Cookiebot`: `consent.necessary/preferences/statistics/marketing/method`, `hasResponse`, `consented`, `declined`, `regulations.gdprApplies`.
- Cookiebot events logged: `CookiebotOnConsentReady`, `CookiebotOnLoad`, `CookiebotOnAccept`, `CookiebotOnDecline`, `CookiebotOnDialogDisplay`.
- Consent API calls seen: `gtag('consent', ...)` on dataLayer (Google), `uetq.push('consent', ...)` (Microsoft), `amzn_consent` cookie and `amznConsentChange` event (Amazon). Calls Cookiebot made before the listener loaded are replayed.
- Decoded requests to Meta, Google, Microsoft and Amazon, same decoding as the Usercentrics pages.
- Buttons: Change consent (`Cookiebot.renew()`), Show banner (`Cookiebot.show()`), Simulate accept and deny (`Cookiebot.submitCustomConsent(...)`, so Cookiebot stays the source), Reset consent (`Cookiebot.withdraw()`, then clears storage and cookies).

Setup Kim must do:

1. Cookiebot account with the domain kimskovgaardsuc.github.io added to a domain group. Copy the CBID and replace `6a4ea0d8-45b1-4607-a98f-8c2c737ecf07` (set 30 Nov) in the five pages in `cookiebot/`.
2. Publish the site to GitHub Pages. Cookiebot scans the live domain, not localhost.
3. Run a scan in Cookiebot after the site is live. Use real tag IDs where possible (`?id=`, `?ti=`, `?tag=` only change the page at runtime, the scanner needs the IDs in the live page, so replace the placeholders in the files for a scan).
4. Check the scan categorised the Meta, Google, Microsoft and Amazon cookies as Marketing or Statistics. Fix categories manually if not.
5. Check auto-blocking is on (the script has `data-blockingmode="auto"`).
6. Check Google Consent Mode is enabled in the Cookiebot admin (not turned off with `data-consentmode="disabled"`).

Limitation: the scanner only finds cookies the tags actually set. Tags with placeholder IDs (Microsoft, Amazon, Google without a real ID) may not set cookies, so they may not be detected or blocked by auto-blocking. Expect the Meta page to be the most reliable one.

Cookiebot verification status (30 Nov 2026):

- Verified on Cookiebot's developer page (cookiebot.com/en/developer): script attributes `data-cbid`, `data-blockingmode`, `data-consentmode` (set to "disabled" to turn off Google Consent Mode), `data-culture`; `Cookiebot.consent.*`, `consented`, `declined`, `hasResponse`, `show`, `hide`, `renew`, `withdraw`, `submitCustomConsent(preferences, statistics, marketing)`; the five events above.
- Unverified: Google Consent Mode on by default (Cookiebot's Consent Mode v2 page only says it recommends activating it), the Marketing category mapping to Google signals, Cookiebot sending Microsoft UET consent (its Microsoft page says it activates automatically, no category named) and the Amazon Consent Signal (named, no mechanism described), whether auto-blocking catches these exact tags, gcs and gcd decoding, the raw `asc` value and Amazon fields on live requests. Cookiebot's support article on Google Consent Mode returned 403 and was not read. All are marked in code comments and on each page.
- Kim's earlier test repo CbGdprGcmTest uses the same script tag and `data-blockingmode="auto"`, but with a manual consent default marked `data-cookieconsent="ignore"`. This demo drops that on purpose.

## How to verify without an account

No Microsoft Advertising or Amazon Ads account is needed. Both pages run with dummy IDs (labelled "Dummy ID, no account" on the pages) and still send real requests to the right endpoints. Checked 30 Nov 2026 by reading bat.js, amzn.js and amzn-consent.js and with curl.

Findings:

- No official test or sample tag ID, sandbox or test mode exists for UET or the Amazon tag. None found in Microsoft's help or Q&A, in bat.js, amzn.js, amzn-consent.js or Amazon's GTM template (github.com/amzn/ads-pao-amznjs-gtm-template). Unverified: Amazon documentation pages return 403 here, so nothing there was read.
- Microsoft: bat.js accepts any `ti` (only strips characters other than word characters and "-"). It loads `https://bat.bing.com/p/action/<ti>.js` and sends hits to `https://bat.bing.com/action/0` and consent pings to `/actionp/0` with `evt=consent`. All answered 200 or 204 for the dummy. `asc` (G or D) is added to each hit when consent mode is on (bat.js code). Dummy ID: `999000123`, nine digits like real IDs, chosen above the range of IDs we know to avoid hitting a real advertiser. Format check only, not a guarantee. Microsoft has debug helpers (`bat_debug` and `bat_dbgff` URL parameters, `_uetdbg` cookie) that serve the UET Tag Helper. Not needed here.
- Amazon: amzn.js only accepts a UUID as tag ID (regex, "Invalid ad tag provided" otherwise). The old text placeholder therefore sent nothing. Dummy: `6f1c2a7e-3b84-4d59-9a0e-5c7d21b8e4f3` (random UUID v4). Events go to `https://aax-eu.amazon-adsystem.com/s/iu3` (region EU, set on the page) with `pid`, `event`, `eventSource=amzn.js`. The endpoint answered 200 for a dummy pid. Consent parameters on the hit (`gdpr`, `gdpr_pd`, `gdpr_consent`, `amazonConsentString` with `amzn_ad_storage` and `amzn_user_data`) are read from code, not yet seen live.

What to check live (DevTools):

- Microsoft: Network, filter `bat.bing.com`, read `asc` on the `evt=pageLoad` hit before and after the choice (expected D then G). Console: `window.uetq.uetConfig.consent.enabled` and `.adStorageAllowed`. UET Tag Helper (Chrome or Edge extension): switch on, reload, read `asc` on the Page Load event (Microsoft Support answer, learn.microsoft.com/en-us/answers/questions/5700812). Unverified: whether Tag Helper accepts the dummy ID. Caveat from bat.js: UET enforces denied itself in EEA time zones, so check the update to granted, not only the start state.
- Amazon: Network, filter `amazon-adsystem.com`, find the `iu3` hit with `pid` after ad storage is granted. Console: the `amzn_consent` cookie and `[AAT]` log lines. Amazon's GTM template documents that no tag fires with ad_storage or ad_user_data denied, and that the consent library starts at DENIED. The pages do the same by loading the tag only after GRANTED.
- The listener panel decodes these requests live ("what the platform would receive"), so it can be shown next to DevTools.
- Not possible without an account: the Consent Signal column in Microsoft Advertising, anything in the Amazon Ads console.
- Cookiebot scanner: it can now see requests and cookies from both tags without real IDs. Whether it categorises them is untested (CBID is a placeholder).
