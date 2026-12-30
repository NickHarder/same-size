# Privacy Policy — Same Size

**Nothing leaves your browser.**

Same Size is a local-only Chrome extension that remembers product package sizes on supported shopping sites so it can alert you when a package shrinks.

## Data Stored Locally

Same Size stores the following information exclusively on your device using Chrome's local extension storage (`chrome.storage.local`, not synced):

- **Remembered product sizes:** For food, household, health, beauty, baby, or pet products you open on supported shops, Same Size records the shop's product identifier (Amazon ASIN, Walmart item number, or Target TCIN), product name, product page URL, observed package sizes, first and last dates each size was seen, and observed prices.
- **Extension settings:** Your global on/off toggle and per-shop toggles.

## Permissions & Page Access

Same Size requests only the permissions defined in `src/manifest.json`:

- **`storage`:** Used solely to save remembered product sizes and your extension toggles in `chrome.storage.local`.
- **Content script host access:** Runs only on product pages at `https://www.amazon.com` (`/dp/*`, `/*/dp/*`, `/gp/product/*`, `/gp/aw/d/*`), `https://www.walmart.com/*`, and `https://www.target.com/*`. On those pages, Same Size reads the product's title, package size, price, and department to display unit prices and detect package size reductions. It does not read what you type, your account details, your shopping cart, or your orders.

## Data Collection, Sharing & Network Activity

- **Zero accounts:** Same Size does not require or support user accounts.
- **Zero analytics or telemetry:** Same Size collects no usage statistics, crash reports, or tracking data.
- **Zero network transmission or sale:** Same Size makes no network requests and never transmits, shares, sells, or transfers any personal or browsing data off your device, nor uses it for advertising.
- **Chrome Web Store User Data Policy:** Same Size's handling of data read from supported pages complies with the Chrome Web Store User Data Policy, including its Limited Use requirements.

## Deleting Your Data

You are in full control of your local data at all times:

- Open the Same Size toolbar popup and use **Forget** to remove an individual shrunk product or **Forget every size** to clear all remembered products.
- Uninstalling Same Size from Chrome removes all data stored by the extension.

## Contact

If you have questions about this privacy policy or want to report an issue, contact Nick Harder at [me@nickharder.dev](mailto:me@nickharder.dev) or open an issue at [https://github.com/NickHarder/same-size/issues](https://github.com/NickHarder/same-size/issues).
