/**
 * The notice's words (`src/notice-view.ts`): quiet on a first visit and an unchanged size, the
 * one line that stands out when a product got smaller, with the unit price then and now.
 */
import { describe, expect, it } from "vitest";

import { type ProductRecord, recordAfter, type SeenSize, verdictOf } from "../src/memory.ts";
import { type NoticeView, noticeView, unitPriceWords } from "../src/notice-view.ts";
import { packageSizeOf } from "../src/size.ts";

const MARCH_3 = new Date(2026, 2, 3, 12).getTime();
const DECEMBER_19 = new Date(2026, 11, 19, 12).getTime();

/** A size seen on one day, read from a shop's words. */
function seen(words: string, seenAt: number, priceCents: number | null = 499): SeenSize {
  const size = packageSizeOf(words);
  if (size === null) {
    throw new TypeError(`a test size could not be read: ${words}`);
  }
  return { ...size, sizeSource: "title", firstSeenAt: seenAt, lastSeenAt: seenAt, priceCents };
}

/** What the notice says on the last of some visits. */
function noticeAfter(...visits: readonly [SeenSize, ...SeenSize[]]): NoticeView {
  let record: ProductRecord | null = null;
  let last = visits[0];
  for (const visit of visits) {
    record = recordAfter(record, `Cereal, ${visit.shownAs}`, "x", visit);
    last = visit;
  }
  return noticeView(verdictOf(record as ProductRecord, last.lastSeenAt), last, last.lastSeenAt);
}

describe("the notice", () => {
  it("writes unit prices as shelf labels do", () => {
    expect(unitPriceWords({ centsPerUnit: 27.72, unitName: "oz" })).toBe("27.7¢/oz");
    expect(unitPriceWords({ centsPerUnit: 123.4, unitName: "fl oz" })).toBe("$1.23/fl oz");
    expect(unitPriceWords({ centsPerUnit: 200, unitName: "item" })).toBe("$2.00 each");
    expect(unitPriceWords({ centsPerUnit: 4.5, unitName: "item" })).toBe("4.5¢ each");
    expect(unitPriceWords({ centsPerUnit: 24.6, unitName: "100 sheets" })).toBe("24.6¢/100 sheets");
    expect(unitPriceWords({ centsPerUnit: 99.96, unitName: "oz" })).toBe("$1.00/oz");
  });

  it("prices what costs under a cent by the hundred, as Amazon does toilet paper", () => {
    expect(noticeAfter(seen("2100 Count (Pack of 5)", MARCH_3, 2521)).headline).toBe(
      "5 x 2100 Count · 24.0¢ per 100",
    );
  });

  it("is quiet on a first visit, and says the size is saved", () => {
    expect(noticeAfter(seen("18 oz", MARCH_3))).toEqual({
      tone: "quiet",
      headline: "18 oz · 27.7¢/oz",
      detail: "Size saved. You’ll be told if it shrinks.",
    });
  });

  it("says since when the size is unchanged", () => {
    const view = noticeAfter(seen("18 oz", MARCH_3), seen("18 oz", DECEMBER_19));
    expect(view).toMatchObject({ tone: "quiet", detail: "Same size since Mar 3." });
  });

  it("stands out when the product got smaller, with the unit price then and now", () => {
    expect(noticeAfter(seen("18 oz", MARCH_3), seen("16.3 oz", DECEMBER_19))).toEqual({
      tone: "shrunk",
      headline: "9% smaller than when you last saw it",
      detail: "18 oz on Mar 3, 16.3 oz now. Unit price: 27.7¢/oz then, 30.6¢/oz now.",
    });
  });

  it("says when it shrank on the visits after", () => {
    const view = noticeAfter(
      seen("18 oz", MARCH_3),
      seen("16.3 oz", DECEMBER_19),
      seen("16.3 oz", DECEMBER_19 + 1000),
    );
    expect(view.tone).toBe("shrunk");
    expect(view.headline).toBe("9% smaller than it was");
    expect(view.detail).toContain("18 oz on Mar 3, 16.3 oz since Dec 19.");
  });

  it("says fewer and more of counts, bigger of weights", () => {
    expect(noticeAfter(seen("40 Count", MARCH_3), seen("36 Count", DECEMBER_19)).headline).toBe(
      "10% fewer than when you last saw it",
    );
    expect(noticeAfter(seen("36 Count", MARCH_3), seen("40 Count", DECEMBER_19)).headline).toBe(
      "11% more than when you last saw it",
    );
    expect(noticeAfter(seen("16 oz", MARCH_3), seen("18 oz", DECEMBER_19))).toMatchObject({
      tone: "quiet",
      headline: "13% bigger than when you last saw it",
    });
  });

  it("stays quiet about a different package", () => {
    expect(
      noticeAfter(seen("16 oz (Pack of 6)", MARCH_3, null), seen("16 oz", DECEMBER_19, null)),
    ).toEqual({
      tone: "quiet",
      headline: "A different package than last time",
      detail: "6 x 16 oz on Mar 3, 16 oz now.",
    });
  });

  it("names the year of a day in another year", () => {
    const lastYear = new Date(2025, 5, 1, 12).getTime();
    const view = noticeAfter(seen("18 oz", lastYear, null), seen("16 oz", DECEMBER_19, null));
    expect(view.detail).toBe("18 oz on Jun 1, 2025, 16 oz now.");
  });
});
