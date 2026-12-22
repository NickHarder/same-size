/**
 * The memory (`src/memory.ts`): a first visit is remembered, the same size again says so, a smaller
 * size is caught with how much smaller, and a stored record that is not one is never trusted.
 */
import { describe, expect, it } from "vitest";

import {
  type ProductRecord,
  recordAfter,
  recordFrom,
  type SeenSize,
  shrunkProducts,
  verdictOf,
} from "../src/memory.ts";

const DAY = 24 * 60 * 60 * 1000;
const MARCH_3 = Date.UTC(2026, 2, 3);
const DECEMBER_19 = Date.UTC(2026, 11, 19);

/** A weight in ounces, seen on one day. */
function ounces(quantity: number, seenAt: number, more: Partial<SeenSize> = {}): SeenSize {
  return {
    dimension: "weight",
    baseQuantity: quantity * 28.3495,
    countBeside: null,
    pricedQuantity: quantity * 28.3495,
    shownAs: `${quantity} oz`,
    sizeSource: "title",
    firstSeenAt: seenAt,
    lastSeenAt: seenAt,
    priceCents: 499,
    ...more,
  };
}

/** The record after visits that saw these sizes, in order. */
function visited(...seen: SeenSize[]): ProductRecord {
  const record = seen.reduce<ProductRecord | null>(
    (before, now) =>
      recordAfter(before, `Cereal, ${now.shownAs}`, "https://www.amazon.com/dp/B000", now),
    null,
  );
  if (record === null) {
    throw new TypeError("a test needs a visit");
  }
  return record;
}

/** What the last of some visits says. */
function verdictAfter(...seen: SeenSize[]) {
  return verdictOf(visited(...seen), seen.at(-1)?.lastSeenAt ?? 0);
}

describe("the memory", () => {
  it("says first-seen on a first visit", () => {
    expect(verdictAfter(ounces(18, MARCH_3))).toEqual({ kind: "first-seen" });
  });

  it("says same-size, since the first time, when the size has not changed", () => {
    expect(verdictAfter(ounces(18, MARCH_3), ounces(18, DECEMBER_19))).toEqual({
      kind: "same-size",
      since: MARCH_3,
    });
  });

  it("catches a smaller size, with how much smaller", () => {
    const verdict = verdictAfter(ounces(18, MARCH_3), ounces(16.3, DECEMBER_19));
    expect(verdict).toMatchObject({
      kind: "smaller",
      isCount: false,
      before: { shownAs: "18 oz" },
    });
    expect("changeShare" in verdict && verdict.changeShare).toBeCloseTo(-0.094, 3);
  });

  it("raises no alarm when an update reads the very same title differently", () => {
    const title = "Protein Bars - 7.76oz/4pk";
    const address = "https://www.target.com/p/-/A-1";
    const before = recordAfter(null, title, address, ounces(31.04, MARCH_3));
    const after = recordAfter(before, title, address, ounces(24, DECEMBER_19));
    expect(after.sizes).toHaveLength(1);
    expect(verdictOf(after, DECEMBER_19)).toEqual({ kind: "same-size", since: MARCH_3 });
  });

  it("dates the size before by the day it was last seen, with that day's price", () => {
    const verdict = verdictAfter(
      ounces(18, MARCH_3, { priceCents: 399 }),
      ounces(18, DECEMBER_19 - 7 * DAY, { priceCents: 499 }),
      ounces(16.3, DECEMBER_19),
    );
    expect(verdict).toMatchObject({
      before: { firstSeenAt: MARCH_3, lastSeenAt: DECEMBER_19 - 7 * DAY, priceCents: 499 },
    });
  });

  it("goes on saying a product shrank after the page is opened again, for ninety days", () => {
    const shrunk = [ounces(18, MARCH_3), ounces(16.3, DECEMBER_19)] as const;
    expect(verdictAfter(...shrunk, ounces(16.3, DECEMBER_19 + 1000)).kind).toBe("smaller");
    expect(verdictAfter(...shrunk, ounces(16.3, DECEMBER_19 + 89 * DAY)).kind).toBe("smaller");
    expect(verdictAfter(...shrunk, ounces(16.3, DECEMBER_19 + 91 * DAY))).toEqual({
      kind: "same-size",
      since: DECEMBER_19,
    });
  });

  it("treats a rounding difference as the same size", () => {
    expect(verdictAfter(ounces(18, MARCH_3), ounces(18.1, DECEMBER_19)).kind).toBe("same-size");
  });

  it("compares only sizes of one kind, read from one place", () => {
    const count = ounces(2, DECEMBER_19, { dimension: "count", baseQuantity: 2 });
    expect(verdictAfter(ounces(18, MARCH_3), count).kind).toBe("first-seen");
    const chosen = ounces(16.3, DECEMBER_19, { sizeSource: "size-choice" });
    expect(verdictAfter(ounces(18, MARCH_3), chosen).kind).toBe("first-seen");
  });

  it("catches fewer in the package when each stays the same", () => {
    const verdict = verdictAfter(
      ounces(1, MARCH_3, { countBeside: 40, shownAs: "1 oz, 40 Count" }),
      ounces(1, DECEMBER_19, { countBeside: 36, shownAs: "1 oz, 36 Count" }),
    );
    expect(verdict).toMatchObject({ kind: "smaller", isCount: true });
    expect("changeShare" in verdict && verdict.changeShare).toBeCloseTo(-0.1, 5);
  });

  it("calls a pack of two become a single a different package: exactly half did not shrink", () => {
    const single = ounces(16, DECEMBER_19);
    expect(verdictAfter(ounces(32, MARCH_3), single).kind).toBe("different-package");
    expect(verdictAfter(single, ounces(32, DECEMBER_19 + DAY)).kind).toBe("different-package");
  });

  it("calls a six-pack become a single a different package, not a smaller product", () => {
    const sixPack = ounces(96, MARCH_3);
    const single = ounces(16, DECEMBER_19);
    expect(verdictAfter(sixPack, single).kind).toBe("different-package");
    expect(verdictAfter(single, ounces(96, DECEMBER_19 + DAY)).kind).toBe("different-package");
    expect(shrunkProducts([visited(sixPack, single)])).toEqual([]);
  });

  it("lists the products that shrank, newest change first, and keeps six sizes at most", () => {
    const older = visited(ounces(18, MARCH_3), ounces(17, MARCH_3 + DAY));
    const newer = visited(ounces(18, MARCH_3), ounces(16.3, DECEMBER_19));
    const same = visited(ounces(18, MARCH_3));
    expect(shrunkProducts([older, same, newer]).map(({ record }) => record)).toEqual([
      newer,
      older,
    ]);
    const many = Array.from({ length: 9 }, (_, index) => ounces(30 - index, MARCH_3 + index));
    expect(visited(...many).sizes).toHaveLength(6);
  });

  it("never trusts a stored value that is not a record", () => {
    const record = visited(ounces(18, MARCH_3));
    for (const wrong of [
      undefined,
      null,
      "x",
      { title: "x" },
      { ...record, sizes: [] },
      { ...record, sizes: [{ baseQuantity: -1 }] },
      { ...record, sizes: [{ ...ounces(18, MARCH_3), countBeside: "12" }] },
    ]) {
      expect(recordFrom(wrong)).toBeNull();
    }
    expect(recordFrom(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it("reads what version 0.1.0 kept", () => {
    const sighting = {
      seenAtMilliseconds: MARCH_3,
      dimension: "weight",
      baseQuantity: 510.291,
      shownAs: "18 oz",
      priceCents: 499,
    };
    const kept = recordFrom({ title: "Cereal", address: "x", sizes: [sighting], latest: sighting });
    expect(kept?.sizes).toEqual([
      { ...ounces(18, MARCH_3), baseQuantity: 510.291, pricedQuantity: 510.291 },
    ]);
  });

  it("reads what version 0.1.1 kept, with no unit price where a count stood beside the size", () => {
    const { pricedQuantity, ...kept } = ounces(1, MARCH_3, { countBeside: 40 });
    const record = recordFrom({ title: "Chips", address: "x", sizes: [kept] });
    expect(record?.sizes[0]?.pricedQuantity).toBeNull();
    expect(pricedQuantity).not.toBeNull();
  });
});
