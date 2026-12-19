/**
 * The memory (`src/memory.ts`): a first visit is remembered, the same size again says so, a smaller
 * size is caught with how much smaller, and a stored record that is not one is never trusted.
 */
import { describe, expect, it } from "vitest";

import {
  type ProductRecord,
  recordAfter,
  recordFrom,
  type Sighting,
  shrunkProducts,
  verdictOf,
} from "../src/memory.ts";

const MARCH_3 = Date.UTC(2026, 2, 3);
const DECEMBER_19 = Date.UTC(2026, 11, 19);

/** A weight sighting in ounces. */
function ounces(quantity: number, seenAtMilliseconds: number, priceCents = 499): Sighting {
  return {
    seenAtMilliseconds,
    dimension: "weight",
    baseQuantity: quantity * 28.3495,
    shownAs: `${quantity} oz`,
    priceCents,
  };
}

/** A record of a cereal seen once at 18 oz in March. */
function cerealSeenInMarch(): ProductRecord {
  return recordAfter(null, "Cereal", "https://www.amazon.com/dp/B000", ounces(18, MARCH_3));
}

describe("the memory", () => {
  it("says first-seen on a first visit", () => {
    expect(verdictOf(null, ounces(18, MARCH_3))).toEqual({ kind: "first-seen" });
  });

  it("says same-size, since the first time, when the size has not changed", () => {
    const verdict = verdictOf(cerealSeenInMarch(), ounces(18, DECEMBER_19));
    expect(verdict.kind).toBe("same-size");
    expect(verdict.kind === "same-size" && verdict.since.seenAtMilliseconds).toBe(MARCH_3);
  });

  it("catches a smaller size, with how much smaller", () => {
    const verdict = verdictOf(cerealSeenInMarch(), ounces(16.3, DECEMBER_19));
    expect(verdict.kind).toBe("smaller");
    if (verdict.kind === "smaller") {
      expect(verdict.before.shownAs).toBe("18 oz");
      expect(verdict.changeShare).toBeCloseTo(-0.094, 3);
    }
  });

  it("treats a rounding difference as the same size", () => {
    expect(verdictOf(cerealSeenInMarch(), ounces(18.1, DECEMBER_19)).kind).toBe("same-size");
  });

  it("compares only sizes of the same kind", () => {
    const countSighting: Sighting = {
      seenAtMilliseconds: DECEMBER_19,
      dimension: "count",
      baseQuantity: 2,
      shownAs: "2 count",
      priceCents: 899,
    };
    expect(verdictOf(cerealSeenInMarch(), countSighting).kind).toBe("first-seen");
  });

  it("keeps each new size and the latest sighting, and lists the shrunk product", () => {
    const afterShrink = recordAfter(
      cerealSeenInMarch(),
      "Cereal",
      "https://www.amazon.com/dp/B000",
      ounces(16.3, DECEMBER_19),
    );
    expect(afterShrink.sizes.map((sighting) => sighting.shownAs)).toEqual(["18 oz", "16.3 oz"]);
    const afterRevisit = recordAfter(
      afterShrink,
      "Cereal",
      "https://www.amazon.com/dp/B000",
      ounces(16.3, DECEMBER_19 + 1000),
    );
    expect(afterRevisit.sizes).toHaveLength(2);
    expect(afterRevisit.latest.seenAtMilliseconds).toBe(DECEMBER_19 + 1000);
    expect(shrunkProducts([afterRevisit, cerealSeenInMarch()])).toHaveLength(1);
  });

  it("never trusts a stored value that is not a record", () => {
    expect(recordFrom(undefined)).toBeNull();
    expect(recordFrom({ title: "x" })).toBeNull();
    expect(recordFrom({ ...cerealSeenInMarch(), sizes: [{ baseQuantity: -1 }] })).toBeNull();
    expect(recordFrom(JSON.parse(JSON.stringify(cerealSeenInMarch())))).toEqual(
      cerealSeenInMarch(),
    );
  });
});
