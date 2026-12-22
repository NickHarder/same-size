# Same Size

A Chrome extension that remembers the package size of every product you open on Amazon, Walmart
and Target, and tells you when one got smaller since you last saw it. Nothing leaves your browser.

Part of the same family as No Sale, Plainlink, Plot Armor and Stand-In: one quiet change to the
page, made in your browser.

## What it does

- Under the title of a food, household, health, beauty, baby or pet product, one quiet line: its
  size and unit price (`18 oz · 27.7¢/oz`).
- When the same listing is smaller than the last time you opened it, the line stands out for ninety
  days: `9% smaller than when you last saw it. 18 oz on Mar 3, 16.3 oz now. Unit price: 27.7¢/oz
  then, 30.6¢/oz now.`
- The toolbar popup counts the products it remembers, lists the ones that got smaller, turns it off
  everywhere or on one shop, and forgets one or all, with Undo.

It compares a listing with itself, by the shop's own id for the size on show (Amazon's ASIN,
Walmart's item number, Target's TCIN), so it only knows products you have opened before.

It would rather say nothing than something wrong. Words that name two sizes give no size; a size
read from the title is never compared with one read from the size choice; a listing that halves or
doubles is called a different package; a unit price that disagrees with the one Amazon prints is
left out; and while a shop changes from one product or size to another, nothing is read until the
page shows only the new one (Walmart was measured taking three seconds; Amazon shows the new size
beside the old product for one).

## Build and try it

```bash
npm ci
npm run build       # dist/: load it at chrome://extensions with Developer mode, "Load unpacked"
npm run typecheck && npm run lint && npm test
npm run e2e         # build, then the extension in Chromium on made-up product pages
npm run package     # same-size-<version>.zip for the Chrome Web Store
node tools/make-icons.ts   # redraw the PNG icons from src/icons/*.svg
node tools/make-store-images.ts   # after a build: store/images/
node tools/make-promo-videos.ts   # after a build, with ffmpeg: store/promo-*.mp4
```

## Layout

| Path | What it is |
|---|---|
| `src/size.ts` | Reads a package size from a product's words into grams, millilitres or items; packs multiply; two sizes and no pack give no size. |
| `src/product-page.ts` | Reads a product page: the shop's id for the size on show, title, size, price paid and department, from the shop's markup. |
| `src/memory.ts` | The records kept in `chrome.storage.local`, and what a visit says against them. |
| `src/notice-view.ts` | The notice's words. |
| `src/settings.ts` | The main switch and each shop's. |
| `src/content-script.ts` | Watches a visit until the page settles; compares, remembers and draws the notice under the title. |
| `tests/shop-titles.json` | Titles and shelf prices as Walmart and Target wrote them, which the reader is checked against. |
| `docs/store/listing.md`, `store/` | The Chrome Web Store listing, its images and videos. |
| `tools/demo-shop.ts`, `tools/promo-shots.ts` | The made-up shop's page the store pictures are taken on. |
| `src/popup.*`, `src/welcome.html`, `src/privacy.html` | The family's popup, welcome page and privacy page. |

## Not built yet

- A reviewed community list of products known to have shrunk, shipped as a signed daily file the
  way Plot Armor's trending file is, so products you have never opened can be flagged too.
- Instacart, Kroger and Costco.
