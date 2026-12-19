/**
 * What the popup says, from the switch and the stored records: how many products Same Size
 * remembers, and the ones that got smaller, newest first.
 */
import { type ProductRecord, shrunkProducts } from "./memory.ts";

/** One shrunk product, as the popup lists it. */
export interface ShrunkLine {
  readonly title: string;
  readonly address: string;
  readonly change: string;
}

/** The popup, as its script draws it. */
export interface PopupView {
  readonly switchText: "On" | "Off";
  readonly isOn: boolean;
  readonly countText: string;
  readonly shrunkLines: readonly ShrunkLine[];
  readonly hasMemory: boolean;
}

/** How many shrunk products the popup lists. */
const SHRUNK_LINES_SHOWN = 5;

/** Shorten a title to what fits on one line of the popup. */
function shortTitle(title: string): string {
  return title.length > 60 ? `${title.slice(0, 57).trimEnd()}…` : title;
}

/**
 * Say what the popup shows.
 *
 * @param isOn - The switch.
 * @param records - Every stored record.
 * @returns The popup's view.
 */
export function popupView(isOn: boolean, records: readonly ProductRecord[]): PopupView {
  const shrunk = shrunkProducts(records);
  const productWord = records.length === 1 ? "product" : "products";
  const countText =
    records.length === 0
      ? "Open a product on Amazon, Walmart or Target and Same Size remembers its size."
      : `Remembering ${records.length} ${productWord}. ${shrunk.length === 0 ? "None" : shrunk.length} got smaller.`;
  return {
    switchText: isOn ? "On" : "Off",
    isOn,
    countText,
    hasMemory: records.length > 0,
    shrunkLines: shrunk.slice(0, SHRUNK_LINES_SHOWN).map(({ record, verdict }) => ({
      title: shortTitle(record.title),
      address: record.address,
      change: `${verdict.before.shownAs} → ${verdict.now.shownAs} (${Math.round(Math.abs(verdict.changeShare) * 100)}% less)`,
    })),
  };
}
