/**
 * Package sizes (`src/size.ts`): the sizes shops write are read into one base unit, packs
 * multiply, and words that name two sizes give no size rather than a wrong one. The titles and
 * shelf prices in `shop-titles.json` are as Walmart and Target wrote them in December 2026.
 */
import { describe, expect, it } from "vitest";

import { type PackageSize, packageSizeOf, settledByShelf, unitPriceOf } from "../src/size.ts";
import shopTitles from "./shop-titles.json" with { type: "json" };

/** Read a size, failing the test when there is none. */
function sizeOf(words: string): PackageSize {
  const size = packageSizeOf(words);
  expect(size, words).not.toBeNull();
  return size as PackageSize;
}

describe("package sizes", () => {
  it("reads weight in ounces, pounds, grams and kilograms", () => {
    expect(sizeOf("Cheerios Heart Healthy Cereal, 18 oz").baseQuantity).toBeCloseTo(510.3, 0);
    expect(sizeOf("Folgers Classic Roast Ground Coffee, 1.5-lb Canister").baseQuantity).toBeCloseTo(
      680.4,
      0,
    );
    expect(sizeOf("Barilla Spaghetti Pasta 454g").baseQuantity).toBe(454);
    expect(sizeOf("Basmati Rice 2 kg bag").baseQuantity).toBe(2000);
  });

  it("reads fluid ounces as volume, never as weight", () => {
    const size = sizeOf("Tropicana Pure Premium Orange Juice, 52 fl oz");
    expect(size.dimension).toBe("volume");
    expect(size.baseQuantity).toBeCloseTo(1537.8, 0);
    expect(sizeOf("Olive Oil 500 ml").dimension).toBe("volume");
    expect(sizeOf("Milk, 1 gal").baseQuantity).toBeCloseTo(3785.4, 0);
  });

  it("reads counts when no weight or volume is named", () => {
    expect(sizeOf("Bounty Select-A-Size Paper Towels, 12 Double Rolls")).toEqual({
      dimension: "count",
      baseQuantity: 12,
      countBeside: null,
      pricedQuantity: 12,
      shownAs: "12 Double Rolls",
    });
    expect(sizeOf("Tide PODS Laundry Detergent, 81 Count").baseQuantity).toBe(81);
    expect(sizeOf("Sparkling Lemonade, 24 Pack Cans").shownAs).toBe("24 Pack");
  });

  it("multiplies a pack", () => {
    const size = sizeOf("Coca-Cola Soda, 12 fl oz, 12 Pack");
    expect(size.shownAs).toBe("12 x 12 fl oz");
    expect(size.baseQuantity).toBeCloseTo(12 * 354.88, 0);
    expect(sizeOf("Pack of 6, 16 oz each").baseQuantity).toBeCloseTo(6 * 453.6, 0);
    expect(sizeOf("La Croix Sparkling Water 8 x 12 fl oz cans").baseQuantity).toBeCloseTo(
      8 * 354.88,
      0,
    );
    expect(sizeOf("Water, 24 Bottles, 16.9 fl oz").shownAs).toBe("24 x 16.9 fl oz");
  });

  it("multiplies a pack of counts, which used to be read as one box", () => {
    expect(sizeOf("100 Count (Pack of 3)").baseQuantity).toBe(300);
    expect(sizeOf("Bars, 12 Count, Pack of 12").baseQuantity).toBe(12);
  });

  it("does not multiply a pack written after the whole package", () => {
    expect(sizeOf("Protein Bars - 7.76oz/4pk").baseQuantity).toBeCloseTo(220, 0);
    const wipes = sizeOf("Baby Wipes - 378ct - 9pk");
    expect(wipes).toMatchObject({ baseQuantity: 378, countBeside: 9 });
    expect(unitPriceOf(1889, wipes)).toBeNull();
    expect(sizeOf("Coffee Pods, 60 Count (6 Packs of 10)").baseQuantity).toBe(60);
  });

  it("reads the ways shops write how many", () => {
    expect(sizeOf("Friskies Wet Cat Food, (24) 5.5 oz. Cans").shownAs).toBe("24 x 5.5 oz.");
    expect(sizeOf("SKIPPY Creamy Peanut Butter, 16.3oz x8").shownAs).toBe("8 x 16.3oz");
    expect(sizeOf("Coconut Oil Shampoo 16.9oz*2").shownAs).toBe("2 x 16.9oz");
    expect(sizeOf("Crest Pro-Health Toothpaste (4.3oz) Triple Pack").shownAs).toBe("3 x 4.3oz");
    expect(sizeOf("Vitamin C Gummies - 2x63ct Bottles (126 Gummies)").shownAs).toBe("2 x 63ct");
    expect(sizeOf("Black Tea Bags, 600 Count (100 Count 6-Pack)").baseQuantity).toBe(600);
    expect(sizeOf("Paper Plates, 880 Count (4 Pack of 220)").baseQuantity).toBe(880);
    expect(sizeOf("Zest 8-Bar Soap, 4 Ounce per bar, 8 bars, 32 Ounce").shownAs).toBe(
      "8 x 4 Ounce",
    );
  });

  it("does not multiply the whole count of a box by the packs it comes in", () => {
    for (const words of ["Baby Wipes, 11 Packs, 704 Wipes", "Baby Wipes, 11-Pack (704 Wipes)"]) {
      const wipes = sizeOf(words);
      expect(wipes).toMatchObject({ baseQuantity: 704, shownAs: "704 Wipes, 11 pack" });
      expect(unitPriceOf(1697, wipes)).toBeNull();
    }
  });

  it("counts eggs by the dozen", () => {
    expect(sizeOf("Large Eggs - 1.5 dz").baseQuantity).toBe(18);
    expect(sizeOf("Large Eggs, 1 Dozen").baseQuantity).toBe(12);
  });

  it("reads the whole and the part of a pack once", () => {
    expect(sizeOf("6 Pack, 12 oz (72 oz total)").shownAs).toBe("6 x 12 oz");
    expect(sizeOf("72 oz total, 6 Pack of 12 oz bags").baseQuantity).toBeCloseTo(6 * 340.2, 0);
  });

  it("keeps a count written beside a weight apart, and works out no unit price from the two", () => {
    const eachBag = sizeOf("Potato Chips Variety Pack, 1 oz Bags, 18 Count");
    expect(eachBag).toMatchObject({ countBeside: 18, shownAs: "1 oz, 18 Count" });
    expect(unitPriceOf(1048, eachBag)).toBeNull();
    const oneCount = sizeOf("Dental Dog Treats, 12 oz Pack, 12 Count");
    expect(unitPriceOf(1798, oneCount)).toBeNull();
  });

  it("counts the sheets on rolls, where paper shrinks", () => {
    const size = sizeOf("Scott 1000 Toilet Paper, 12 Rolls, 1,000 Sheets per Roll");
    expect(size.baseQuantity).toBe(12_000);
    expect(unitPriceOf(1200, size)).toEqual({ centsPerUnit: 10, unitName: "100 sheets" });
    expect(sizeOf("Paper Towels, 6 Triple Rolls, 129 Sheets").countBeside).toBe(129);
    expect(sizeOf("Bounty, 12 Double Rolls = 24 Regular Rolls").baseQuantity).toBe(12);
  });

  it("reads thousands, fractions and pounds with ounces", () => {
    expect(sizeOf("Water, 1,200 ml").baseQuantity).toBe(1200);
    expect(sizeOf("Whole Milk, 1/2 gal").baseQuantity).toBeCloseTo(1892.7, 0);
    expect(sizeOf("Whole Milk, Half Gallon").baseQuantity).toBeCloseTo(1892.7, 0);
    expect(sizeOf("Bacon, 1 1/2 lb").baseQuantity).toBeCloseTo(680.4, 0);
    expect(sizeOf("Butter, 1 lb 4 oz").baseQuantity).toBeCloseTo(567, 0);
  });

  it("never reads what a product fits, holds or contains as its size", () => {
    expect(sizeOf("Baby Diapers, Size 4 (22-37 lbs), 116 Count").shownAs).toBe("116 Count");
    expect(sizeOf("Overnight Diapers, Size 5 (27+ lbs), 44 Ct").shownAs).toBe("44 Ct");
    expect(sizeOf("Pain Reliever 200 mg, 300 Tablets").shownAs).toBe("300 Tablets");
    expect(sizeOf("Protein Bar, 20g Protein, 2.1 oz").shownAs).toBe("2.1 oz");
    expect(packageSizeOf("Premier Protein 30g High Protein Powder, 17 Servings")).toBeNull();
    expect(sizeOf("Whey Protein Powder, 500 g").shownAs).toBe("500 g");
    expect(sizeOf("Tall Kitchen Trash Bags, 13 Gallon, 40 Bags").shownAs).toBe("40 Bags");
    expect(packageSizeOf("Phone, 5G, Black")).toBeNull();
    expect(packageSizeOf("12-Cup Coffee Maker")).toBeNull();
  });

  it("gives no size when the words name two sizes, or a range", () => {
    expect(packageSizeOf("Fits 12 oz and 16 oz cups")).toBeNull();
    expect(packageSizeOf("Chicken Breast, 2.5-3.5 lb")).toBeNull();
    expect(packageSizeOf("Sweet Potato Dog Treats, 12-15 ct Packet")).toBeNull();
    expect(packageSizeOf("Stainless Steel Kitchen Scale")).toBeNull();
    expect(packageSizeOf("")).toBeNull();
  });

  it("does not read a unit inside a word, or a pan's measurements as a pack", () => {
    expect(packageSizeOf("Model 3 Golden Retriever plush")).toBeNull();
    expect(packageSizeOf("Galaxy 5 Gloves")).toBeNull();
    expect(sizeOf("9 x 13 in Cake in a Pan, 2 lb").shownAs).toBe("2 lb");
  });

  it("reads a hostile page's endless title quickly", () => {
    const startedAt = performance.now();
    packageSizeOf("1".repeat(200_000));
    packageSizeOf("1 oz ".repeat(50_000));
    packageSizeOf("12 a b ".repeat(50_000));
    expect(performance.now() - startedAt).toBeLessThan(200);
  });

  it("lets the shop's own unit price settle what the words leave open", () => {
    const chips = sizeOf("Ruffles Variety Pack 1oz Bags, 40 Count");
    const eachBag = settledByShelf(chips, 2379, "($0.59 / ounce)");
    expect(unitPriceOf(2379, eachBag)?.centsPerUnit).toBeCloseTo(59.5, 1);
    expect(eachBag).toEqual({ ...chips, pricedQuantity: eachBag.pricedQuantity });
    const cookies = sizeOf("Mini Soft Baked Cookies, 10 ct, 10 oz");
    const wholeBox = settledByShelf(cookies, 573, "($0.57 / ounce)");
    expect(unitPriceOf(573, wholeBox)?.centsPerUnit).toBeCloseTo(57.3, 1);
    const rolls = sizeOf("Bath Tissue, 48 rolls, 500 sheets");
    expect(unitPriceOf(5594, settledByShelf(rolls, 5594, "($0.23 / 100 Sheets)"))).toMatchObject({
      unitName: "100 sheets",
    });
  });

  it("shows no unit price that contradicts the shop's", () => {
    const wholeWeight = sizeOf("Spice & Herb Set, 24 Pack - 105.3 oz");
    expect(unitPriceOf(10900, settledByShelf(wholeWeight, 10900, "($1.03 / ounce)"))).toBeNull();
  });

  it("keeps its own unit price where the shop's says nothing of the size", () => {
    const rolls = sizeOf("Toilet Paper, 12 Triple Rolls");
    const chips = sizeOf("Variety Pack, 18 Count");
    for (const [size, priceCents, shelfWords] of [
      [rolls, 568, "($0.20 / 100 Sheets)"],
      [chips, 999, "($9.99 / count)"],
      [chips, 110, "($1.10 / count)"],
      [chips, 999, "($0.31 / load)"],
      [chips, 999, "($ / count)"],
      [chips, 999, ""],
    ] as const) {
      expect(settledByShelf(size, priceCents, shelfWords)).toBe(size);
    }
  });

  it("works out the price per ounce, fluid ounce or item", () => {
    const perOunce = unitPriceOf(499, sizeOf("Cereal, 18 oz"));
    expect(perOunce?.unitName).toBe("oz");
    expect(perOunce?.centsPerUnit).toBeCloseTo(27.7, 1);
    expect(unitPriceOf(2400, sizeOf("Paper towels, 12 rolls"))).toEqual({
      centsPerUnit: 200,
      unitName: "item",
    });
  });
});

describe("the shops' own titles", () => {
  it.each(shopTitles)("reads $title", ({ title, shownAs, priceCents, shelfCents }) => {
    const size = packageSizeOf(title);
    expect(size?.shownAs ?? null).toBe(shownAs);
    if (size !== null && priceCents !== undefined && shelfCents !== undefined) {
      const unitPrice = unitPriceOf(priceCents, size);
      // The shelf label is rounded to a whole cent.
      expect(Math.abs((unitPrice?.centsPerUnit ?? 0) - shelfCents)).toBeLessThanOrEqual(0.55);
    }
  });
});
