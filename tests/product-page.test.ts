// @vitest-environment happy-dom
/**
 * Reading product pages (`src/product-page.ts`): each shop's id, title, size and price paid, from
 * markup as the shops wrote it in December 2026; a page that is not one of packaged goods gives
 * nothing.
 */
import { describe, expect, it } from "vitest";

import {
  addressedProductId,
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

/** Target's trail of departments. */
function trailOf(...departments: string[]): string {
  const links = departments.map((name) => `<a href="/c">${name}</a>`).join("");
  return `<nav aria-label="Breadcrumbs">${links}</nav>`;
}

describe("product pages", () => {
  it("knows its three shops by host", () => {
    expect(shopOfHost("www.amazon.com")).toBe("amazon");
    expect(shopOfHost("www.walmart.com")).toBe("walmart");
    expect(shopOfHost("www.target.com")).toBe("target");
    expect(shopOfHost("www.amazon.co.uk")).toBeNull();
    expect(shopOfHost("www.amazon.com.example.com")).toBeNull();
  });

  it("reads prices as shops write them, and no price from a range", () => {
    expect(priceCentsOf("$4.98")).toBe(498);
    expect(priceCentsOf("Now $1,134.00")).toBe(113400);
    expect(priceCentsOf("$1134.00")).toBe(113400);
    expect(priceCentsOf("current price $5")).toBe(500);
    expect(priceCentsOf("$3.29 - $6.19")).toBeNull();
    expect(priceCentsOf("$0.00")).toBeNull();
    expect(priceCentsOf("See price in cart")).toBeNull();
  });

  it("reads an Amazon product page, the chosen size before the title", () => {
    const page = pageOf(`
      <span id="productTitle"> Cheerios Heart Healthy Cereal, 18 oz </span>
      <div id="variation_size_name"><span class="selection">16.3 Ounce (Pack of 1)</span></div>
      <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay"><span class="a-offscreen">$4.99</span></span></div>`);
    expect(
      readProductPage(
        page,
        "https://www.amazon.com/Cheerios-Healthy/dp/B00I8G7PVK/ref=sr_1_1?keywords=cheerios",
      ),
    ).toMatchObject({
      shop: "amazon",
      productId: "B00I8G7PVK",
      title: "Cheerios Heart Healthy Cereal, 18 oz",
      size: { shownAs: "16.3 Ounce" },
      sizeSource: "size-choice",
      priceCents: 499,
      address: "https://www.amazon.com/dp/B00I8G7PVK",
    });
  });

  it("reads Amazon's price when its screen-reader copy is empty, as it now is", () => {
    const page = pageOf(`<span id="productTitle">Oat Cereal, 18 oz</span>
      <div id="corePriceDisplay_desktop_feature_div"><span class="a-price priceToPay"><span class="a-offscreen"> </span><span aria-hidden="true"><span class="a-price-symbol">$</span><span class="a-price-whole">19<span class="a-price-decimal">.</span></span><span class="a-price-fraction">97</span></span></span></div>`);
    expect(readProductPage(page, "https://www.amazon.com/dp/B00I8G7PVK")?.priceCents).toBe(1997);
  });

  it("names the Amazon size on show when the address names the family of sizes", () => {
    const page = pageOf(`<span id="productTitle">Oat Cereal, 18 oz</span>
      <input type="hidden" id="ASIN" value="B0CHILD001">`);
    expect(readProductPage(page, "https://www.amazon.com/dp/B0PARENT01")).toMatchObject({
      productId: "B0CHILD001",
      address: "https://www.amazon.com/dp/B0CHILD001",
    });
  });

  it("settles the unit price by the one Amazon prints", () => {
    const page =
      pageOf(`<span id="productTitle">Potato Chips Variety Pack, 1 oz Bags, 40 Count</span>
      <div id="corePriceDisplay_desktop_feature_div"><span class="priceToPay">$23.79</span>
        <span class="pricePerUnit">(<span class="a-price"><span class="a-offscreen">$0.59</span><span aria-hidden="true">$0.59</span></span> / ounce)</span></div>`);
    const size = readProductPage(page, "https://www.amazon.com/dp/B00I8G7PVK")?.size;
    expect(size?.pricedQuantity).toBeCloseTo(1134, 0);
  });

  it("says nothing while Amazon is between two sizes", () => {
    const pageWith = (chosen: string) =>
      pageOf(`<span id="productTitle">Oat Cereal, 18 oz</span>
      <div id="inline-twister-row-size_name">
        <span id="inline-twister-expanded-dimension-text-size_name">16 Ounce (Pack of 1)</span>
        <li data-asin="B0EXAMPL18"><span class="a-button ${chosen}"></span></li></div>
      <input type="hidden" id="ASIN" value="B0EXAMPL18">`);
    const address = "https://www.amazon.com/dp/B0EXAMPL18";
    expect(readProductPage(pageWith(""), address)).toBeNull();
    expect(readProductPage(pageWith("a-button-selected"), address)?.size?.shownAs).toBe("16 Ounce");
  });

  it("reads a Walmart page", () => {
    const page = pageOf(`
      <nav aria-label="breadcrumb"><a>Food</a>/<a>Baking</a></nav>
      <h1 id="main-title" itemprop="name">(4 pack) Light Brown Sugar, 32 oz</h1>
      <span itemprop="price">Now $8.32</span>`);
    expect(
      readProductPage(page, "https://www.walmart.com/ip/Light-Brown-Sugar/15399405063"),
    ).toMatchObject({
      shop: "walmart",
      productId: "15399405063",
      size: { shownAs: "4 x 32 oz" },
      priceCents: 832,
      address: "https://www.walmart.com/ip/15399405063",
    });
  });

  it("tells apart the sizes and flavours Target keeps at one address", () => {
    const family = "https://www.target.com/p/cheerios-breakfast-cereal/-/A-94740943";
    const honeyNut = pageOf(`${trailOf("Target", "Grocery", "Cereal")}
      <h1 data-test="product-title">Honey Nut Cheerios - 18.8oz: Gluten-Free</h1>
      <span data-test="product-price">$5.29</span>`);
    expect(readProductPage(honeyNut, `${family}?preselect=81875234`)).toMatchObject({
      productId: "81875234",
      size: { shownAs: "18.8oz" },
      address: "https://www.target.com/p/-/A-81875234",
    });
    const chosen = pageOf(`<h1 data-test="product-title">Apple Cinnamon Cheerios - 19oz</h1>
      <div data-test="@web/ExpandedVariationComponent">
        <button aria-label="Flavor, Apple Cinnamon, selected" href="/p/-/-/A-81877852"></button>
        <button aria-label="Flavor, Chocolate" href="/p/-/-/A-81878152"></button></div>`);
    expect(readProductPage(chosen, family)?.productId).toBe("81877852");
    expect(addressedProductId(`${family}?preselect=81875234`)).toBe("81875234");
    expect(addressedProductId(`${family}?preselect=<b>`)).toBe("94740943");
  });

  it("says nothing of things that aren't used up", () => {
    const tumbler = pageOf(`${trailOf("Target", "Kitchen & Dining", "Tumblers")}
      <h1 data-test="product-title">Stainless Steel Tumbler 30 oz</h1>`);
    expect(readProductPage(tumbler, "https://www.target.com/p/x/-/A-90551302")).toBeNull();
    const diapers = pageOf(`${trailOf("Target", "Baby", "Diapers")}
      <h1 data-test="product-title">Active Fit Diapers - Size 6 - 84ct</h1>`);
    expect(readProductPage(diapers, "https://www.target.com/p/x/-/A-82984217")?.size?.shownAs).toBe(
      "84ct",
    );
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
