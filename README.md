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
| `GOOGLE_TAG_ID_TBC` | `google.html`, comment in `server-consent.html` | Google tag ID, `G-` (GA4) or `AW-` (Google Ads) |
| `GTM_CONTAINER_TBC` | `google-gtm.html` | A new GTM container for this scenario (not GTM-TB6B82X2, that is the Meta scenario) |
| `UET_TAG_ID_TBC` | `microsoft.html` | Microsoft Advertising UET tag ID |
| `AMAZON_TAG_ID_TBC` | `amazon.html` | Amazon Ads tag ID, and the tag snippet from the Amazon Ads account (the page uses a queue stub rebuilt from Amazon's GTM template, the console snippet was not seen) |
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
