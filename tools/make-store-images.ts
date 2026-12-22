/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`) and in the brand guide's order: (1) the effect,
 * the notice under a shrunk product's name; (2) the listing without and with it; (3) the price per
 * ounce on a first visit; (4) the popup's list; (5) privacy. Then the 440x280 small promo tile and
 * the 1400x560 marquee tile. The shop and its products are made up (`tools/demo-shop.ts`).
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import { takeShots } from "./promo-shots.ts";
import {
  beforeAfterPictures,
  croppedPicture,
  type FamilyMember,
  familyClosingLine,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
  privacyFactsPicture,
  screenshotPage,
  screenshotSizeInPixels,
  smallTilePage,
  smallTileSizeInPixels,
} from "./store-frames.ts";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the images go. */
const STORE_IMAGES_FOLDER = join(REPOSITORY_ROOT, "store", "images");

/** Same Size's deep accent, as in `src/icons/icon.svg`. */
const ACCENT_COLOR = "#1f5c8a";

/** A PNG as a data address. */
function dataAddressOf(png: Buffer): string {
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** Draw one page of HTML at a size and return it as a PNG, once its pinned font has loaded. */
async function drawImage(
  page: Page,
  size: { width: number; height: number },
  pageHtml: string,
): Promise<Buffer> {
  await page.setViewportSize(size);
  await page.setContent(pageHtml);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot();
}

/** Write one image into `store/images/`. */
function writeStoreImage(fileName: string, image: Buffer): void {
  writeFileSync(join(STORE_IMAGES_FOLDER, fileName), image);
  console.log(`store/images/${fileName}`);
}

/** The listing's size in the wide window, in CSS pixels (`tools/demo-shop.ts`). */
const LISTING_WIDTH = 640;
const LISTING_HEIGHT = 328;

/** The listing's name, notice and price, without its picture. */
const LISTING_WORDS = { x: 236, y: 43, width: 404, height: 206 } as const;

/** The same, ending above the button: the marquee's card is as tall as what it shows. */
const LISTING_NOTICE = { x: 236, y: 40, width: 404, height: 180 } as const;

/** The popup's width in CSS pixels, and its part with the shops and what got smaller. */
const POPUP_WIDTH = 320;
const POPUP_LIST = { x: 0, y: 110, width: POPUP_WIDTH, height: 262 } as const;

/** Draw every store image. */
async function main(): Promise<void> {
  mkdirSync(STORE_IMAGES_FOLDER, { recursive: true });
  const shots = await takeShots();
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const iconSvg = readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg"), "utf8");
  const sameSize: FamilyMember = {
    name: "Same Size",
    deepAccent: ACCENT_COLOR,
    iconDataUrl: `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`,
  };
  const fontFaceCss = familyFontFaceCss(REPOSITORY_ROOT);
  const screenshot = (
    headline: string,
    subline: string | null,
    pictureHtml: string,
  ): Promise<Buffer> =>
    drawImage(
      page,
      screenshotSizeInPixels,
      screenshotPage(fontFaceCss, headline, subline, pictureHtml),
    );
  try {
    writeStoreImage(
      "screenshot-1-effect.png",
      await screenshot(
        "Know when a package shrinks.",
        "Same price. Less inside. Now you\u2019ll know.",
        croppedPicture(
          dataAddressOf(shots.listingAfter),
          LISTING_WIDTH,
          { x: 0, y: 0, width: LISTING_WIDTH, height: LISTING_HEIGHT },
          1.6,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-2-before-after.png",
      await screenshot(
        "See what the shop doesn\u2019t say.",
        "It remembers the size from the last time you looked.",
        beforeAfterPictures(
          sameSize,
          dataAddressOf(shots.wordsBefore),
          dataAddressOf(shots.wordsAfter),
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-3-unit-price.png",
      await screenshot(
        "See the price per ounce, too.",
        "On the first visit, before anything has shrunk.",
        croppedPicture(dataAddressOf(shots.listingFirstVisit), LISTING_WIDTH, LISTING_WORDS, 2.4),
      ),
    );
    writeStoreImage(
      "screenshot-4-list.png",
      await screenshot(
        "Find everything that shrank in one list.",
        "Turn off a shop, or forget what it remembers.",
        croppedPicture(dataAddressOf(shots.popup), POPUP_WIDTH, POPUP_LIST, 1.9),
      ),
    );
    writeStoreImage(
      "screenshot-5-privacy.png",
      await screenshot(
        familyClosingLine,
        null,
        privacyFactsPicture(sameSize, [
          "No account.",
          "No server and no analytics.",
          "Sizes stay in this browser.",
          "One click forgets them all.",
        ]),
      ),
    );
    writeStoreImage(
      "promo-tile-440x280.png",
      await drawImage(page, smallTileSizeInPixels, smallTilePage(fontFaceCss, sameSize)),
    );
    writeStoreImage(
      "marquee-tile-1400x560.png",
      await drawImage(
        page,
        marqueeTileSizeInPixels,
        marqueeTilePage(
          fontFaceCss,
          sameSize,
          croppedPicture(dataAddressOf(shots.listingAfter), LISTING_WIDTH, LISTING_NOTICE, 1.78),
        ),
      ),
    );
  } finally {
    await browser.close();
  }
}

await main();
