# Same Size: Chrome Web Store listing

## Name

Same Size

## Summary (113 characters; the manifest's description)

Remembers package sizes on Amazon, Walmart and Target and tells you when one shrank. Nothing leaves your browser.

## Description

Same price. Less inside. Now you’ll know.

The box looks the same and costs the same, but there are 16.3 ounces in it where there were 18. Same Size remembers the size of the products you open, and tells you when one got smaller.

- When a package shrank: "9% smaller than when you last saw it", with both sizes, the day you saw the old one, and the price per ounce then and now.
- From your first visit: the size and the price per ounce, fluid ounce or item, right under the name.
- In the toolbar: a list of everything you’ve opened that got smaller.
- Turn it off on any shop, forget one product, or forget them all.

It works on food, household, health, beauty, baby and pet products on amazon.com, walmart.com and target.com.

What it can’t do: it compares a product with the last time you opened it, so it can’t know about one you haven’t opened before. When a listing doesn’t state its size clearly, Same Size says nothing rather than guess.

No account, no server and no network requests. The sizes stay in this browser. Nothing leaves your browser.

## Category

Shopping.

## Single purpose

Remembers the package size of products the person opens on Amazon, Walmart and Target, and tells
them on the product's page when that size has changed.

## Permission justifications

- **storage**: keeps, on the person's computer, the size and price each opened product was seen at,
  which is what a later visit is compared with, and the on and off switches.
- **Host access through content scripts** on www.amazon.com product pages, www.walmart.com and
  www.target.com: to read the product's name, size, price and department from its page and draw one
  notice under its name. Walmart and Target open products without loading a new page, so the script
  has to be there before a product is opened; on any page that isn’t a product’s it reads the
  address and nothing more. No other site is read.

## Remote code

No. Every script is in the package.

## Data usage (privacy practices tab)

Chrome asks for data that is only kept in the browser to be disclosed too. Tick these two, and no
others:

- **Website content**: the name, size, price and department of an opened product are read from its
  page; the name, sizes and prices are kept.
- **Web history**: the address of each opened product with a readable size is kept, with the first
  and last day it was seen at each size.

None of it is sent anywhere. It stays in the browser's extension storage, for the person alone, and
the popup deletes it. The privacy policy says the same.

- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used for creditworthiness or lending.

## Privacy policy URL

https://nickharder.github.io/plot-armor-site/same-size/privacy.html (the same text as
`src/privacy.html`).

## Notes for the reviewer

Open any food product on amazon.com, walmart.com or target.com: a line starting "Same Size:" appears under its
name within a few seconds. The shrunk notice needs a product whose size changed between two visits,
so the welcome page, opened on install, shows an example.

## Images and video

Made from the built extension on a made-up shop's page (`tools/demo-shop.ts`), in the family's
frames, by `node tools/make-store-images.ts` and `node tools/make-promo-videos.ts` after
`npm run build`. Make them again whenever the notice or the popup changes.

| File | What it shows |
|---|---|
| `store/images/screenshot-1-effect.png` | "Know when a package shrinks." The notice under a made-up cereal's name. |
| `store/images/screenshot-2-before-after.png` | "See what the shop doesn’t say." The listing without and with the notice. |
| `store/images/screenshot-3-unit-price.png` | "See the price per ounce, too." The line on a first visit. |
| `store/images/screenshot-4-list.png` | "Find everything that shrank in one list." The popup. |
| `store/images/screenshot-5-privacy.png` | "Nothing leaves your browser." Four short facts. |
| `store/images/promo-tile-440x280.png` | Small promo tile: icon and name, full bleed in blue. |
| `store/images/marquee-tile-1400x560.png` | Marquee tile: icon, name, "An extension by Nick Harder" and the notice. |
| `store/promo-trailer.mp4` | 30 seconds, 1920x1080, with music, for the listing's YouTube video: the cereal box shrinks while its price holds still, the blade cuts the bare listing and the one with the notice flies in, the price per ounce, the list, the shops, the end card. |
| `store/promo-video.mp4` | 15 seconds, 1280x720, for X and LinkedIn. |
| `store/promo-short.mp4` | 15 seconds, 1080x1920, for Shorts, Reels and TikTok. |
