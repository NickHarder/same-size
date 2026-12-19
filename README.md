# Same Size

A Chrome extension that remembers the package size of every product you open on Amazon, Walmart
and Target, and tells you when one got smaller since you last saw it. Nothing leaves your browser.

Part of the same family as No Sale, Plainlink, Plot Armor and Stand-In: one quiet change to the
page, made on your device.

## What it does

- Under a product's title, one quiet line: its size and its price per ounce, fluid ounce or item
  (`18 oz · 27.7¢/oz`).
- When the same listing is smaller than the last time you opened it, the line stands out:
  `9% smaller than when you last saw it. 18 oz on Mar 3, 16.3 oz now. Unit price: 27.7¢/oz then,
  30.6¢/oz now.`
- The toolbar popup counts the products it remembers, lists the ones that got smaller, turns it
  off, and forgets every size on request.

It compares a listing with itself, by the shop's own id (Amazon's ASIN, Walmart's item number,
Target's TCIN), so it only knows products you have opened before.

## Build and try it

```bash
npm ci
npm run build       # dist/: load it at chrome://extensions with Developer mode, "Load unpacked"
npm run typecheck && npm run lint && npm test
npm run e2e         # build, then the extension in Chromium on a made-up product page
node tools/make-icons.ts   # redraw the PNG icons from src/icons/*.svg
```

## Layout

| Path | What it is |
|---|---|
| `src/size.ts` | Reads a package size from a product's words into grams, millilitres or items; packs multiply; two sizes and no pack give no size. |
| `src/product-page.ts` | Reads a product page: the shop's id, title, chosen size and price paid, from the shop's markup or its JSON-LD. |
| `src/memory.ts` | The records kept in `chrome.storage.local`, and what a visit says against them. |
| `src/notice-view.ts` | The notice's words. |
| `src/content-script.ts` | Reads, compares, remembers and draws the notice under the title. |
| `src/popup.*`, `src/welcome.html`, `src/privacy.html` | The family's popup, welcome page and privacy page. |

## Not built yet

- A reviewed community list of products known to have shrunk, shipped as a signed daily file the
  way Plot Armor's trending file is, so products you have never opened can be flagged too.
- Instacart, Kroger and Costco.
- Store images, promo videos and the store listing, from the family's shared tools.
