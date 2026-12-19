/**
 * Same Size end to end: the built extension in Chromium, on a made-up Amazon product page served
 * in place of the real one. A first visit shows the size and its unit price quietly; a later visit
 * after the package shrank says so; the popup lists the product under "Got smaller"; switched off,
 * nothing is shown.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** The built extension. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** The product's address, as a shopper opens it. */
const PRODUCT_ADDRESS = "https://www.amazon.com/Cheerios-Healthy/dp/B00I8G7PVK";

/** The size the made-up page shows; changed between visits. */
let servedSize = "18 Ounce (Pack of 1)";

/** A made-up product page in Amazon's markup, never Amazon's look or a real listing. */
function productPage(): string {
  return `<!doctype html><html><head><title>Cereal</title></head><body>
    <span id="productTitle">Example Oat Cereal</span>
    <div id="variation_size_name"><span class="selection">${servedSize}</span></div>
    <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay"><span class="a-offscreen">$4.99</span></span></div>
  </body></html>`;
}

let context: BrowserContext;
let extensionId: string;

beforeAll(async () => {
  const profileFolder = mkdtempSync(join(tmpdir(), "same-size-profile-"));
  context = await chromium.launchPersistentContext(profileFolder, {
    channel: "chromium",
    locale: "en-US",
    args: [
      `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
      `--load-extension=${BUILT_EXTENSION_FOLDER}`,
    ],
  });
  await context.route("https://www.amazon.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: productPage() }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extensionId = new URL(worker.url()).host;
});

afterAll(async () => {
  await context.close();
});

/** Open the product and return the notice's words. */
async function noticeOnVisit(): Promise<string> {
  const page = await context.newPage();
  await page.goto(PRODUCT_ADDRESS);
  const notice = page.locator("same-size-notice .notice");
  await notice.waitFor({ timeout: 10_000 });
  const words = (await notice.textContent()) ?? "";
  await page.close();
  return words.replace(/\s+/g, " ").trim();
}

describe("Same Size, end to end", () => {
  it("shows the size and unit price on a first visit", async () => {
    expect(await noticeOnVisit()).toBe("Same Size 18 Ounce · 27.7¢/oz");
  });

  it("says the package got smaller on a later visit, and the popup lists it", async () => {
    servedSize = "16.3 Ounce (Pack of 1)";
    const words = await noticeOnVisit();
    expect(words).toContain("9% smaller than when you last saw it");
    expect(words).toContain("18 Ounce on");
    expect(words).toContain("Unit price: 27.7¢/oz then, 30.6¢/oz now.");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect
      .poll(() => popup.locator("#count").textContent())
      .toBe("Remembering 1 product. 1 got smaller.");
    expect(await popup.locator("#shrunk-list").textContent()).toContain("18 Ounce → 16.3 Ounce");
    await popup.close();
  });

  it("shows nothing once switched off", async () => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.locator("#switch").click();
    await expect.poll(() => popup.locator("#switch").getAttribute("aria-checked")).toBe("false");
    await popup.close();
    const page = await context.newPage();
    await page.goto(PRODUCT_ADDRESS);
    await page.waitForTimeout(1500);
    expect(await page.locator("same-size-notice").count()).toBe(0);
    await page.close();
  });
});
