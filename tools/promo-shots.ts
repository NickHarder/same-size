/**
 * The pictures Same Size's store images and promo videos are made of, taken from the real, built
 * extension in Chromium on a made-up shop's page (`tools/demo-shop.ts`): the shrunk cereal's
 * listing without and with the notice, wide and narrow, the notice on a first visit, and the popup
 * with products that got smaller.
 */
import { join } from "node:path";

import type { Page } from "playwright";

import type { ProductRecord, SeenSize } from "../src/memory.ts";
import { packageSizeOf } from "../src/size.ts";
import { launchWithExtension, noticeOn } from "../tests/chrome-extension.ts";
import {
  DEMO_NAME,
  DEMO_PRICE,
  DEMO_SIZE_BEFORE,
  DEMO_SIZE_NOW,
  type DemoProduct,
  demoProductPage,
} from "./demo-shop.ts";
import { familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the made-up page is served: the address of no real product. */
const DEMO_ADDRESS = "https://www.walmart.com/ip/10001";
const DEMO_KEY = "product:walmart:10001";

/** The windows the listing is taken in: wide for the wide pictures, narrow for the upright ones. */
const WIDE_WINDOW = { width: 640, height: 420 } as const;
const NARROW_WINDOW = { width: 340, height: 620 } as const;

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/** Every picture the store images and videos use, at two device pixels to a CSS pixel. */
export interface Shots {
  readonly listingBefore: Buffer;
  readonly listingAfter: Buffer;
  /** The listing's name, notice, price and button, without the box. */
  readonly wordsBefore: Buffer;
  readonly wordsAfter: Buffer;
  readonly narrowBefore: Buffer;
  readonly narrowAfter: Buffer;
  readonly listingFirstVisit: Buffer;
  readonly popup: Buffer;
}

/** A size seen some days ago, read by the extension's own reader. */
function seenSize(words: string, priceCents: number, firstDaysAgo: number, lastDaysAgo: number) {
  const size = packageSizeOf(words);
  if (size === null) {
    throw new Error(`no size in ${words}`);
  }
  const now = Date.now();
  return {
    ...size,
    sizeSource: "title",
    firstSeenAt: now - firstDaysAgo * DAY_MILLISECONDS,
    lastSeenAt: now - lastDaysAgo * DAY_MILLISECONDS,
    priceCents,
  } satisfies SeenSize;
}

/** A made-up product that shrank a while ago, for the popup's list. */
function shrunkRecord(name: string, before: string, now: string, daysAgo: number): ProductRecord {
  return {
    title: `${name}, ${now}`,
    address: "https://www.walmart.com/ip/10001",
    sizes: [
      seenSize(before, 499, daysAgo + 120, daysAgo + 60),
      seenSize(now, 499, daysAgo, daysAgo),
    ],
  };
}

/** Take a picture of the listing alone. */
function pictureOfListing(page: Page): Promise<Buffer> {
  return page.locator(".listing").screenshot();
}

/** The part of the wide window with the listing's words. */
const WORDS_CLIP = { x: 230, y: 16, width: 410, height: 272 } as const;

/** Take the pictures from the built extension in `dist/`. */
export async function takeShots(): Promise<Shots> {
  const { context, extensionId } = await launchWithExtension({ deviceScaleFactor: 2 });
  try {
    const fontFaceCss = familyFontFaceCss(REPOSITORY_ROOT);
    let served: DemoProduct = { name: DEMO_NAME, size: DEMO_SIZE_BEFORE, price: DEMO_PRICE };
    await context.route("https://www.walmart.com/**", (route) =>
      route.fulfill({ contentType: "text/html", body: demoProductPage(served, fontFaceCss) }),
    );
    const worker = context.serviceWorkers()[0];
    const store = (values: Record<string, unknown>) =>
      worker?.evaluate((toStore) => chrome.storage.local.set(toStore), values);

    const page = await context.newPage();
    await page.setViewportSize(WIDE_WINDOW);
    await page.goto(DEMO_ADDRESS);
    await noticeOn(page);
    const listingFirstVisit = await pictureOfListing(page);

    // The same product, months later: the memory holds the size it was.
    served = { ...served, size: DEMO_SIZE_NOW };
    await store({
      [DEMO_KEY]: {
        title: DEMO_NAME,
        address: DEMO_ADDRESS,
        sizes: [seenSize(DEMO_SIZE_BEFORE, 499, 290, 294)],
      },
    });
    await page.goto(DEMO_ADDRESS);
    const notice = await noticeOn(page);
    if (!notice.classes.includes("shrunk")) {
      throw new Error(`the made-up page's notice says: ${notice.words}`);
    }
    const listingAfter = await pictureOfListing(page);
    const wordsAfter = await page.screenshot({ clip: WORDS_CLIP });
    await page.setViewportSize(NARROW_WINDOW);
    const narrowAfter = await pictureOfListing(page);
    await store({ sameSizeIsOn: false });
    await page.locator("same-size-notice").waitFor({ state: "detached" });
    const narrowBefore = await pictureOfListing(page);
    await page.setViewportSize(WIDE_WINDOW);
    const listingBefore = await pictureOfListing(page);
    const wordsBefore = await page.screenshot({ clip: WORDS_CLIP });

    const quiet = Object.fromEntries(
      Array.from({ length: 37 }, (_unused, index) => [
        `product:target:${20000 + index}`,
        {
          title: "Example",
          address: "https://www.target.com/",
          sizes: [seenSize("12 oz", 399, 9, 2)],
        },
      ]),
    );
    await store({
      ...quiet,
      sameSizeIsOn: true,
      "product:target:30001": shrunkRecord("Cloudline Paper Towels", "8 Rolls", "6 Rolls", 12),
      "product:amazon:B000000001": shrunkRecord("Harbor Roast Coffee", "12 oz", "10.5 oz", 40),
    });
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 200 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.locator("#shrunk-list li").first().waitFor();
    const popup = await popupPage.locator("body").screenshot();
    return {
      listingBefore,
      listingAfter,
      wordsBefore,
      wordsAfter,
      narrowBefore,
      narrowAfter,
      listingFirstVisit,
      popup,
    };
  } finally {
    await context.close();
  }
}
