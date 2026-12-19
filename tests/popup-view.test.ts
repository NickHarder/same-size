/**
 * The popup's words (`src/popup-view.ts`): an empty memory says what to do; a full one counts the
 * products and lists the ones that got smaller.
 */
import { describe, expect, it } from "vitest";

import { recordAfter, sightingOf } from "../src/memory.ts";
import { popupView } from "../src/popup-view.ts";
import { packageSizeOf } from "../src/size.ts";

/** A record of a product seen at one size and then another. */
function seenAt(title: string, firstSize: string, laterSize: string) {
  const first = packageSizeOf(firstSize);
  const later = packageSizeOf(laterSize);
  if (first === null || later === null) {
    throw new TypeError("a test size could not be read");
  }
  const record = recordAfter(
    null,
    title,
    "https://www.amazon.com/dp/B000",
    sightingOf(first, 499, 1),
  );
  return recordAfter(record, title, "https://www.amazon.com/dp/B000", sightingOf(later, 499, 2));
}

describe("the popup", () => {
  it("says what to do when it remembers nothing", () => {
    const view = popupView(true, []);
    expect(view.countText).toMatch(/^Open a product on Amazon, Walmart or Target/);
    expect(view.hasMemory).toBe(false);
    expect(view.shrunkLines).toEqual([]);
  });

  it("counts the products and lists the ones that got smaller", () => {
    const view = popupView(true, [
      seenAt("Oat Cereal", "18 oz", "16.3 oz"),
      seenAt("Peanut Butter", "40 oz", "40 oz"),
    ]);
    expect(view.countText).toBe("Remembering 2 products. 1 got smaller.");
    expect(view.shrunkLines).toEqual([
      {
        title: "Oat Cereal",
        address: "https://www.amazon.com/dp/B000",
        change: "18 oz → 16.3 oz (9% less)",
      },
    ]);
  });

  it("shows the switch off", () => {
    expect(popupView(false, []).switchText).toBe("Off");
  });
});
