/**
 * Package sizes (`src/size.ts`): the sizes shops write are read into one base unit, packs
 * multiply, and words that name two sizes give no size rather than a wrong one.
 */
import { describe, expect, it } from "vitest";

import { type PackageSize, packageSizeOf, unitPriceOf } from "../src/size.ts";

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
    const size = sizeOf("Bounty Select-A-Size Paper Towels, 12 Double Rolls");
    expect(size).toEqual({ dimension: "count", baseQuantity: 12, shownAs: "12 Double Rolls" });
    expect(sizeOf("Tide PODS Laundry Detergent, 81 Count").baseQuantity).toBe(81);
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
  });

  it("prefers weight over a count: 18 oz, 2 count is two 18 oz boxes", () => {
    const size = sizeOf("Cheerios, 18 oz, 2 Count");
    expect(size.dimension).toBe("weight");
  });

  it("gives no size when the words name two sizes and no pack", () => {
    expect(packageSizeOf("Fits 12 oz and 16 oz cups")).toBeNull();
    expect(packageSizeOf("Stainless Steel Kitchen Scale")).toBeNull();
    expect(packageSizeOf("")).toBeNull();
  });

  it("does not read a unit inside a word", () => {
    expect(packageSizeOf("Model 3 Golden Retriever plush")).toBeNull();
    expect(packageSizeOf("Galaxy 5 Gloves")).toBeNull();
  });

  it("works out the price per ounce, fluid ounce or item", () => {
    const perOunce = unitPriceOf(499, sizeOf("Cereal, 18 oz"));
    expect(perOunce.unitName).toBe("oz");
    expect(perOunce.centsPerUnit).toBeCloseTo(27.7, 1);
    expect(unitPriceOf(2400, sizeOf("Paper towels, 12 rolls"))).toEqual({
      centsPerUnit: 200,
      unitName: "item",
    });
  });
});
