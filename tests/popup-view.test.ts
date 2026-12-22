/**
 * The popup's words (`src/popup-view.ts`) and the switches it sets (`src/settings.ts`).
 */
import { describe, expect, it } from "vitest";

import { recordAfter } from "../src/memory.ts";
import { popupView, type StoredProduct } from "../src/popup-view.ts";
import { isOnAt, settingsFrom } from "../src/settings.ts";
import { packageSizeOf } from "../src/size.ts";

const ADDRESS = "https://www.amazon.com/dp/B000";
const ON = settingsFrom({});
const OFF = settingsFrom({ sameSizeIsOn: false });

/** A product seen at one size and then another. */
function seenAt(title: string, ...sizes: string[]): StoredProduct {
  const record = sizes.reduce<ReturnType<typeof recordAfter> | null>((before, words, index) => {
    const size = packageSizeOf(words);
    if (size === null) {
      throw new TypeError("a test size could not be read");
    }
    const day = { firstSeenAt: index + 1, lastSeenAt: index + 1 };
    return recordAfter(before, title, ADDRESS, {
      ...size,
      ...day,
      sizeSource: "size-choice",
      priceCents: 499,
    });
  }, null);
  if (record === null) {
    throw new TypeError("a test product needs a size");
  }
  return { ...record, key: `product:amazon:${title}` };
}

describe("the popup", () => {
  it("says what to do when it remembers nothing", () => {
    const view = popupView(ON, []);
    expect(view.countText).toMatch(/^Open a food or household product on Amazon/);
    expect(view.shrunkLines).toEqual([]);
  });

  it("counts the products and lists the ones that got smaller", () => {
    const view = popupView(ON, [
      seenAt("Oat Cereal", "18 oz", "16.3 oz"),
      seenAt("Peanut Butter", "40 oz", "40 oz"),
    ]);
    expect(view.countText).toBe("Remembering 2 products. 1 got smaller.");
    expect(view.moreText).toBe("");
    expect(view.shrunkLines).toEqual([
      {
        key: "product:amazon:Oat Cereal",
        title: "Oat Cereal",
        address: ADDRESS,
        change: "18 oz → 16.3 oz (9% less)",
      },
    ]);
  });

  it("says how many more shrank than it lists", () => {
    const many = Array.from({ length: 23 }, (_, index) => seenAt(`P${index}`, "18 oz", "16 oz"));
    const view = popupView(ON, many);
    expect(view.shrunkLines).toHaveLength(20);
    expect(view.moreText).toBe("And 3 more.");
  });

  it("never says it is remembering while it is off", () => {
    expect(popupView(OFF, []).countText).toBe("Off. Same Size reads and saves nothing.");
    expect(popupView(OFF, [seenAt("Oat Cereal", "18 oz")]).countText).toBe(
      "Off. Still remembering 1 product.",
    );
  });
});

describe("the switches", () => {
  it("are on until turned off, for everything or for one shop", () => {
    expect(isOnAt(ON, "amazon")).toBe(true);
    expect(isOnAt(OFF, "amazon")).toBe(false);
    const noTarget = settingsFrom({ sameSizeShopsOff: ["target", "elsewhere"] });
    expect(noTarget.shopsOff).toEqual(["target"]);
    expect(isOnAt(noTarget, "target")).toBe(false);
    expect(isOnAt(noTarget, "walmart")).toBe(true);
    expect(settingsFrom({ sameSizeShopsOff: "target" }).shopsOff).toEqual([]);
  });
});
