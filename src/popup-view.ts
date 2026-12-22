/**
 * What the popup says, from the switches and the stored records: how many products Same Size
 * remembers, and the ones that got smaller, newest first.
 */
import { type ProductRecord, shrunkProducts } from "./memory.ts";
import { percentWords } from "./notice-view.ts";
import type { Settings } from "./settings.ts";

/** A record with the key it is stored under, to forget it by. */
export interface StoredProduct extends ProductRecord {
  readonly key: string;
}

/** One shrunk product, as the popup lists it. */
export interface ShrunkLine {
  readonly key: string;
  readonly title: string;
  readonly address: string;
  readonly change: string;
}

/** The popup, as its script draws it. */
export interface PopupView {
  readonly countText: string;
  readonly shrunkLines: readonly ShrunkLine[];
  /** How many more got smaller than are listed, or "" when all are. */
  readonly moreText: string;
}

/** How many shrunk products the popup lists. */
const SHRUNK_LINES_SHOWN = 20;

/** Shorten a title to what fits on two lines of the popup. */
function shortTitle(title: string): string {
  return title.length > 70 ? `${title.slice(0, 67).trimEnd()}…` : title;
}

/** Say how many products are remembered, or what to do when there are none. */
function countTextOf(settings: Settings, products: number, shrunk: number): string {
  if (products === 0) {
    return settings.isOn
      ? "Open a food or household product on Amazon, Walmart or Target. Same Size remembers its size."
      : "Off. Same Size reads and saves nothing.";
  }
  const productWord = products === 1 ? "product" : "products";
  const remembered = `${products.toLocaleString("en-US")} ${productWord}`;
  return settings.isOn
    ? `Remembering ${remembered}. ${shrunk === 0 ? "None" : shrunk} got smaller.`
    : `Off. Still remembering ${remembered}.`;
}

/**
 * Say what the popup shows.
 *
 * @param settings - The switches.
 * @param products - Every stored product.
 * @returns The popup's view.
 */
export function popupView(settings: Settings, products: readonly StoredProduct[]): PopupView {
  const shrunk = shrunkProducts(products);
  const unlisted = shrunk.length - SHRUNK_LINES_SHOWN;
  return {
    countText: countTextOf(settings, products.length, shrunk.length),
    moreText: unlisted > 0 ? `And ${unlisted} more.` : "",
    shrunkLines: shrunk.slice(0, SHRUNK_LINES_SHOWN).map(({ record, change }) => ({
      key: record.key,
      title: shortTitle(record.title),
      address: record.address,
      change: `${change.before.shownAs} → ${change.now.shownAs} (${percentWords(change.changeShare)} less)`,
    })),
  };
}
