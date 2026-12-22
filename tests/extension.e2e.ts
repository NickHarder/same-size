/**
 * Same Size end to end: the built extension in Chromium, on made-up product pages served in place
 * of the shops'. They use the shops' markup and change product the way the shops were seen to in
 * December 2026: the address first, the title and price up to three seconds later.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import type { BrowserContext, Page } from "playwright";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  type ExtensionBrowser,
  launchWithExtension,
  noticeOn,
  noticesOn,
} from "./chrome-extension.ts";

const AXE_SOURCE = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

const CEREAL = "https://www.amazon.com/Example-Oat/dp/B00I8G7PVK";
const SUGAR = "https://www.walmart.com/ip/Example-Sugar/10315012";
const SUGAR_PACK = "https://www.walmart.com/ip/Example-Sugar/15399405063";

/** The size and price the made-up Amazon page shows; changed between visits. */
let servedSize = "18 Ounce (Pack of 1)";
let servedStyle = "";

/** A made-up product page in Amazon's markup, never Amazon's look or a real listing. */
function amazonPage(): string {
  return `<!doctype html><html lang="en"><head><title>Cereal</title><style>${servedStyle}</style></head><body>
    <span id="productTitle">Example Oat Cereal</span>
    <div id="variation_size_name"><span class="selection">${servedSize}</span></div>
    <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay"><span class="a-offscreen"> </span><span aria-hidden="true">$4.99</span></span></div>
  </body></html>`;
}

/** A made-up family of two sizes, in Amazon's markup of December 2026. */
const LARGE_ID = "B0EXAMPL18";
const SMALL_ID = "B0EXAMPL16";
const LARGE = `https://www.amazon.com/dp/${LARGE_ID}`;

/** The family's page, showing the large size. */
function amazonFamilyPage(): string {
  const button = (id: string, state: string): string =>
    `<li data-asin="${id}"><span class="a-button ${state}">Size</span></li>`;
  return `<!doctype html><html lang="en"><body>
    <span id="productTitle">Example Oat Cereal, 18.8 oz</span>
    <div id="inline-twister-row-size_name">
      <span id="inline-twister-expanded-dimension-text-size_name">18.8 Ounce (Pack of 1)</span>
      <ul>${button(LARGE_ID, "a-button-selected")}${button(SMALL_ID, "")}</ul></div>
    <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay">$4.47</span></div>
    <input type="hidden" id="ASIN" value="${LARGE_ID}"></body></html>`;
}

/** A made-up page in Walmart's markup, showing the single or the pack. */
function walmartPage(isPack: boolean): string {
  return `<!doctype html><html lang="en"><body>
    <h1 id="main-title">${isPack ? "(4 pack) " : ""}Example Sugar, 32 oz</h1>
    <span itemprop="price">${isPack ? "$8.32" : "$2.08"}</span></body></html>`;
}

let browser: ExtensionBrowser;
let context: BrowserContext;

beforeAll(async () => {
  browser = await launchWithExtension();
  context = browser.context;
  await context.route(/^https:\/\/www\.(amazon|walmart|target)\.com\//, (route) => {
    const address = route.request().url();
    const body = address.startsWith(LARGE)
      ? amazonFamilyPage()
      : address.includes("amazon")
        ? amazonPage()
        : walmartPage(address === SUGAR_PACK);
    return route.fulfill({ contentType: "text/html", body });
  });
});

afterAll(async () => {
  await context.close();
});

beforeEach(async () => {
  servedSize = "18 Ounce (Pack of 1)";
  servedStyle = "";
  const [worker] = context.serviceWorkers();
  await worker?.evaluate(() => chrome.storage.local.clear());
});

/** Open an address in a new tab. */
async function open(address: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(address);
  return page;
}

/** Open the popup as a tab. */
function openPopup(): Promise<Page> {
  return open(`chrome-extension://${browser.extensionId}/popup.html`);
}

/** Open the cereal, read its notice and close it. */
async function noticeOnVisit(): Promise<{ classes: string; words: string }> {
  const page = await open(CEREAL);
  const notice = await noticeOn(page);
  await page.close();
  return notice;
}

/** Open the cereal at 18 ounces, then at 16.3. */
async function shrinkCereal(): Promise<{ classes: string; words: string }> {
  await noticeOnVisit();
  servedSize = "16.3 Ounce (Pack of 1)";
  return noticeOnVisit();
}

describe("Same Size, end to end", () => {
  it("shows the size and unit price on a first visit", async () => {
    expect(await noticeOnVisit()).toEqual({
      classes: "notice quiet",
      words: "Same Size: 18 Ounce · 27.7¢/oz · Size saved. You’ll be told if it shrinks.",
    });
  });

  it("says the package got smaller, and still says so when the page is opened again", async () => {
    const first = await shrinkCereal();
    expect(first.classes).toBe("notice shrunk");
    expect(first.words).toContain("9% smaller than when you last saw it");
    expect(first.words).toContain("Unit price: 27.7¢/oz then, 30.6¢/oz now.");
    expect((await noticeOnVisit()).words).toContain("9% smaller than it was 18 Ounce on");
  });

  it("follows a new size chosen on Amazon, which changes its page before its address", async () => {
    const page = await open(LARGE);
    expect((await noticeOn(page)).words).toContain("18.8 Ounce · 23.8¢/oz");
    // The size's words come first, beside the old product, for longer than two readings.
    await page.evaluate((smallId) => {
      document.querySelector(".a-button-selected")?.classList.remove("a-button-selected");
      const sizeWords = document.querySelector(
        "#inline-twister-expanded-dimension-text-size_name",
      ) as HTMLElement;
      sizeWords.textContent = "16.8 Ounce (Pack of 1)";
      document
        .querySelector(`li[data-asin="${smallId}"] .a-button`)
        ?.classList.add("a-button-selected");
    }, SMALL_ID);
    const saidWhileChanging: string[] = [];
    for (let reading = 0; reading < 15; reading += 1) {
      saidWhileChanging.push(...(await noticesOn(page)).map(({ words }) => words));
      await page.waitForTimeout(200);
    }
    expect(saidWhileChanging.filter((words) => words.includes("smaller"))).toEqual([]);
    await page.evaluate((smallId) => {
      (document.querySelector("#productTitle") as HTMLElement).textContent =
        "Example Oat Cereal, 16.8 oz";
      (document.querySelector(".priceToPay") as HTMLElement).textContent = "$3.99";
      document.querySelector("#ASIN")?.setAttribute("value", smallId);
    }, SMALL_ID);
    await page.waitForTimeout(400);
    await page.evaluate((smallId) => history.pushState({}, "", `/dp/${smallId}?th=1`), SMALL_ID);
    await expect
      .poll(async () => (await noticesOn(page)).map(({ words }) => words), { timeout: 5000 })
      .toEqual(["Same Size: 16.8 Ounce · 23.8¢/oz · Size saved. You’ll be told if it shrinks."]);
    await page.close();
    // The large size was not remembered as a smaller one.
    const large = await open(LARGE);
    expect((await noticeOn(large)).words).toContain("18.8 Ounce · 23.8¢/oz · Same size since");
    await large.close();
  });

  it("lines up with a title set in from the column's edge, as Target's is", async () => {
    servedStyle = "#productTitle { display: block; margin: 0 24px; padding-left: 4px; }";
    const page = await open(CEREAL);
    await noticeOn(page);
    const [titleLeft, noticeLeft] = await page.evaluate(() => {
      const words = document.createRange();
      words.selectNodeContents(document.querySelector("#productTitle") as Element);
      const notice = document.querySelector("same-size-notice") as Element;
      return [words.getBoundingClientRect().left, notice.getBoundingClientRect().left];
    });
    expect(noticeLeft).toBe(titleLeft);
    await page.close();
  });

  it("lists it in the popup, forgets it when asked, and remembers it again on Undo", async () => {
    await shrinkCereal();
    const popup = await openPopup();
    const count = popup.locator("#count");
    await expect.poll(() => count.textContent()).toBe("Remembering 1 product. 1 got smaller.");
    expect(await popup.locator("#shrunk-list").textContent()).toContain("18 Ounce → 16.3 Ounce");
    await popup.getByRole("button", { name: "Forget Example Oat Cereal" }).click();
    await expect.poll(() => count.textContent()).toMatch(/^Open a food/);
    await popup.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => count.textContent()).toBe("Remembering 1 product. 1 got smaller.");
    await popup.getByRole("button", { name: "Forget every size" }).click();
    await expect.poll(() => popup.locator("#said").textContent()).toBe("Every size is forgotten.");
    await popup.close();
  });

  it("goes and comes back at once, everywhere, with the main switch and a shop's", async () => {
    const page = await open(CEREAL);
    await noticeOn(page);
    const popup = await openPopup();
    const notices = () => page.locator("same-size-notice").count();
    await popup.getByRole("switch").click();
    await expect.poll(notices).toBe(0);
    await popup.getByRole("switch").click();
    await expect.poll(notices, { timeout: 5000 }).toBe(1);
    await popup.getByLabel("Amazon").uncheck();
    await expect.poll(notices).toBe(0);
    await popup.close();
    await page.reload();
    await page.waitForTimeout(1200);
    expect(await notices()).toBe(0);
    await page.close();
  });

  it("never takes the product before for the one the address already names", async () => {
    const page = await open(SUGAR);
    expect((await noticeOn(page)).words).toContain("32 oz · 6.5¢/oz");
    await page.evaluate((packAddress) => {
      history.pushState({}, "", packAddress);
      setTimeout(() => {
        const title = document.querySelector("#main-title");
        const price = document.querySelector("[itemprop='price']");
        if (title && price) {
          title.textContent = "(4 pack) Example Sugar, 32 oz";
          price.textContent = "$8.32";
        }
      }, 2800);
    }, SUGAR_PACK);
    await page.waitForTimeout(2000);
    // The old title is still there under the new address: nothing is said, and nothing saved.
    expect(await noticesOn(page)).toEqual([]);
    expect((await noticeOn(page)).words).toContain("4 x 32 oz · 6.5¢/oz · Size saved.");
    await page.goto(SUGAR_PACK);
    expect((await noticeOn(page)).words).toContain("Same size since");
    await page.goto(SUGAR);
    expect((await noticeOn(page)).words).toContain("Same size since");
    await page.close();
  });

  it("corrects itself when the price is drawn late, and puts back a notice the page dropped", async () => {
    const page = await open(SUGAR);
    await noticeOn(page);
    await page.evaluate(() => {
      const price = document.querySelector("[itemprop='price']");
      if (price) price.textContent = "$3.20";
    });
    await expect
      .poll(async () => (await noticesOn(page))[0]?.words, { timeout: 5000 })
      .toContain("10.0¢/oz · Size saved.");
    await page.evaluate(() => document.querySelector("same-size-notice")?.remove());
    await expect.poll(() => page.locator("same-size-notice").count(), { timeout: 5000 }).toBe(1);
    await page.close();
  });

  it("keeps what it says from the shop's page", async () => {
    const page = await open(CEREAL);
    await noticeOn(page);
    expect(
      await page.evaluate(() => {
        const notice = document.querySelector("same-size-notice");
        return [notice?.shadowRoot ?? null, notice?.textContent, notice?.attributes.length];
      }),
    ).toEqual([null, "", 0]);
    await page.close();
  });

  it("follows the page's own colours, not the computer's", async () => {
    servedStyle = "body { background: #111; color: #eee }";
    expect((await noticeOnVisit()).classes).toBe("notice quiet on-dark");
  });

  it("makes no request of its own", async () => {
    const requested: string[] = [];
    const page = await context.newPage();
    page.on("request", (request) => requested.push(request.url()));
    await page.goto(CEREAL);
    await noticeOn(page);
    expect(requested.filter((address) => address !== CEREAL)).toEqual([]);
    await page.close();
  });

  it.each(["light", "dark"] as const)("passes axe on its own pages, %s", async (colorScheme) => {
    await shrinkCereal();
    for (const pageName of ["popup", "welcome", "privacy"]) {
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme });
      await page.goto(`chrome-extension://${browser.extensionId}/${pageName}.html`);
      await page.waitForTimeout(200);
      await page.evaluate(AXE_SOURCE);
      const violations = await page.evaluate(async () => {
        const { axe } = globalThis as unknown as {
          axe: { run: () => Promise<{ violations: { id: string }[] }> };
        };
        return (await axe.run()).violations.map((violation) => violation.id);
      });
      expect(violations, pageName).toEqual([]);
      await page.close();
    }
  });
});
