// @vitest-environment happy-dom
/**
 * Reading product pages (`src/product-page.ts`): each shop's id, title, size and price paid, from
 * its markup or its structured data; a page that is not a product page gives nothing.
 */
import { describe, expect, it } from "vitest";

import {
  packageSizeOfReading,
  priceCentsOf,
  readProductPage,
  shopOfHost,
} from "../src/product-page.ts";

/** Parse a page body. */
function pageOf(bodyHtml: string): Document {
  return new DOMParser().parseFromString(
    `<!doctype html><html><body>${bodyHtml}</body></html>`,
    "text/html",
  );
}

describe("product pages", () => {
  it("knows its three shops by host", () => {
    expect(shopOfHost("www.amazon.com")).toBe("amazon");
    expect(shopOfHost("www.walmart.com")).toBe("walmart");
    expect(shopOfHost("www.target.com")).toBe("target");
    expect(shopOfHost("www.amazon.co.uk")).toBeNull();
  });

  it("reads prices as shops write them", () => {
    expect(priceCentsOf("$4.98")).toBe(498);
    expect(priceCentsOf("Now $1,134.00")).toBe(113400);
    expect(priceCentsOf("current price $5")).toBe(500);
    expect(priceCentsOf("See price in cart")).toBeNull();
  });

  it("reads an Amazon product page, the chosen size before the title", () => {
    const page = pageOf(`
      <span id="productTitle"> Cheerios Heart Healthy Cereal, 18 oz </span>
      <div id="variation_size_name"><span class="selection">16.3 Ounce (Pack of 1)</span></div>
      <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay"><span class="a-offscreen">$4.99</span></span></div>`);
    const reading = readProductPage(
      page,
      "https://www.amazon.com/Cheerios-Healthy/dp/B00I8G7PVK/ref=sr_1_1?keywords=cheerios",
    );
    expect(reading).toMatchObject({
      shop: "amazon",
      productId: "B00I8G7PVK",
      title: "Cheerios Heart Healthy Cereal, 18 oz",
      priceCents: 499,
      address: "https://www.amazon.com/Cheerios-Healthy/dp/B00I8G7PVK/ref=sr_1_1",
    });
    const size = reading === null ? null : packageSizeOfReading(reading);
    expect(size?.shownAs).toBe("16.3 Ounce");
  });

  it("reads a Walmart page's price from its content attribute, and its structured data", () => {
    const page = pageOf(`
      <h1 id="main-title">Great Value Peanut Butter, 40 oz</h1>
      <span itemprop="price" content="4.12">Now $4.12</span>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Great Value Peanut Butter, 40 oz","offers":{"@type":"Offer","price":4.12}}</script>`);
    const reading = readProductPage(
      page,
      "https://www.walmart.com/ip/Great-Value-Peanut-Butter/10315012",
    );
    expect(reading).toMatchObject({ shop: "walmart", productId: "10315012", priceCents: 412 });
  });

  it("falls back on structured data when the shop's markup moved", () => {
    const page = pageOf(`
      <script type="application/ld+json">{"@graph":[{"@type":"BreadcrumbList"},{"@type":"Product","name":"Good & Gather Honey Oat Cereal - 14oz","offers":[{"price":"3.19"}]}]}</script>`);
    const reading = readProductPage(page, "https://www.target.com/p/honey-oat/-/A-79436567");
    expect(reading).toMatchObject({
      shop: "target",
      productId: "79436567",
      title: "Good & Gather Honey Oat Cereal - 14oz",
      priceCents: 319,
    });
  });

  it("gives nothing on a search page or another site", () => {
    expect(
      readProductPage(pageOf("<h1>Results</h1>"), "https://www.amazon.com/s?k=cereal"),
    ).toBeNull();
    expect(readProductPage(pageOf(""), "https://www.example.com/dp/B00I8G7PVK")).toBeNull();
    expect(
      readProductPage(
        pageOf(`<span id="x">No title</span>`),
        "https://www.amazon.com/dp/B00I8G7PVK",
      ),
    ).toBeNull();
  });
});
