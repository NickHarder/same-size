/**
 * The notice's words (`src/notice-view.ts`): quiet on a first visit and an unchanged size, the
 * one line that stands out when a product got smaller, with the unit price then and now.
 */
import { describe, expect, it } from "vitest";

import { recordAfter, sightingOf, verdictOf } from "../src/memory.ts";
import { noticeView, unitPriceWords } from "../src/notice-view.ts";
import { packageSizeOf } from "../src/size.ts";

const MARCH_3 = new Date(2026, 2, 3, 12).getTime();
const DECEMBER_19 = new Date(2026, 11, 19, 12).getTime();

/** Read a size, failing when there is none. */
function size(words: string): NonNullable<ReturnType<typeof packageSizeOf>> {
  const read = packageSizeOf(words);
  expect(read).not.toBeNull();
  return read as NonNullable<typeof read>;
}

describe("the notice", () => {
  it("writes unit prices as shelf labels do", () => {
    expect(unitPriceWords({ centsPerUnit: 27.72, unitName: "oz" })).toBe("27.7¢/oz");
    expect(unitPriceWords({ centsPerUnit: 123.4, unitName: "fl oz" })).toBe("$1.23/fl oz");
    expect(unitPriceWords({ centsPerUnit: 200, unitName: "item" })).toBe("$2.00 each");
  });

  it("is quiet on a first visit: the size and its unit price", () => {
    const view = noticeView({ kind: "first-seen" }, size("18 oz"), 499, MARCH_3);
    expect(view).toEqual({ tone: "quiet", headline: "18 oz · 27.7¢/oz", detail: null });
  });

  it("says since when the size is unchanged", () => {
    const record = recordAfter(null, "Cereal", "x", sightingOf(size("18 oz"), 499, MARCH_3));
    const now = sightingOf(size("18 oz"), 499, DECEMBER_19);
    const view = noticeView(verdictOf(record, now), size("18 oz"), 499, DECEMBER_19);
    expect(view.tone).toBe("quiet");
    expect(view.detail).toBe("Same size since Mar 3.");
  });

  it("stands out when the product got smaller, with the unit price then and now", () => {
    const record = recordAfter(null, "Cereal", "x", sightingOf(size("18 oz"), 499, MARCH_3));
    const now = sightingOf(size("16.3 oz"), 499, DECEMBER_19);
    const view = noticeView(verdictOf(record, now), size("16.3 oz"), 499, DECEMBER_19);
    expect(view).toEqual({
      tone: "shrunk",
      headline: "9% smaller than when you last saw it",
      detail: "18 oz on Mar 3, 16.3 oz now. Unit price: 27.7¢/oz then, 30.6¢/oz now.",
    });
  });

  it("names the year of a sighting from another year", () => {
    const lastYear = new Date(2025, 5, 1, 12).getTime();
    const record = recordAfter(null, "Cereal", "x", sightingOf(size("18 oz"), null, lastYear));
    const now = sightingOf(size("16 oz"), null, DECEMBER_19);
    const view = noticeView(verdictOf(record, now), size("16 oz"), null, DECEMBER_19);
    expect(view.detail).toBe("18 oz on Jun 1, 2025, 16 oz now.");
  });
});
