/**
 * What the notice on a product page says, from what the memory said of the visit. It is quiet
 * unless a product got smaller: then it is the one line that stands out, in the family's accent.
 */
import type { SeenSize, SizeChange, Verdict } from "./memory.ts";
import { type UnitPrice, unitPriceOf } from "./size.ts";

/** The notice, as the content script draws it. */
export interface NoticeView {
  /** "shrunk" stands out; "quiet" is a muted line. */
  readonly tone: "shrunk" | "quiet";
  readonly headline: string;
  readonly detail: string;
}

/**
 * Write a unit price as a shelf label does: "27.7¢/oz", "$1.23/fl oz", "4.5¢ each", "24.0¢ per 100".
 *
 * @param unitPrice - The unit price.
 * @returns The words.
 */
export function unitPriceWords(unitPrice: UnitPrice): string {
  if (unitPrice.unitName === "item" && unitPrice.centsPerUnit < 1) {
    // Sheets and swabs: "0.2¢ each" would round a shrunk package's price back to the same.
    return `${(unitPrice.centsPerUnit * 100).toFixed(1)}¢ per 100`;
  }
  const unitSuffix = unitPrice.unitName === "item" ? " each" : `/${unitPrice.unitName}`;
  const tenthsOfCents = unitPrice.centsPerUnit.toFixed(1);
  return Number(tenthsOfCents) < 100
    ? `${tenthsOfCents}¢${unitSuffix}`
    : `$${(unitPrice.centsPerUnit / 100).toFixed(2)}${unitSuffix}`;
}

/** The months as the notice writes them: Chrome takes milliseconds to load its own date words. */
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** Write a day as "Mar 3", with the year when it is not this year's: "Mar 3, 2025". */
function dayWords(milliseconds: number, nowMilliseconds: number): string {
  const day = new Date(milliseconds);
  const monthAndDay = `${MONTHS[day.getMonth()]} ${day.getDate()}`;
  return day.getFullYear() === new Date(nowMilliseconds).getFullYear()
    ? monthAndDay
    : `${monthAndDay}, ${day.getFullYear()}`;
}

/** The unit price of a size, or null when its price was not on the page. */
function unitPriceOfSeen(seen: SeenSize): UnitPrice | null {
  return seen.priceCents === null ? null : unitPriceOf(seen.priceCents, seen);
}

/** Write a share as a whole percentage, never "0%": 0.094 is "9%". */
export function percentWords(share: number): string {
  return `${Math.max(1, Math.round(Math.abs(share) * 100))}%`;
}

/** Say how a size changed: "9% smaller", or "10% fewer" when what changed is a count. */
function changeWords(change: SizeChange): string {
  const direction =
    change.changeShare < 0
      ? change.isCount
        ? "fewer"
        : "smaller"
      : change.isCount
        ? "more"
        : "bigger";
  return `${percentWords(change.changeShare)} ${direction}`;
}

/**
 * Say what the notice shows for a visit.
 *
 * @param verdict - What the memory said.
 * @param size - This visit's size and price.
 * @param nowMilliseconds - Now.
 * @returns The notice.
 */
export function noticeView(verdict: Verdict, size: SeenSize, nowMilliseconds: number): NoticeView {
  const unitPriceNow = unitPriceOfSeen(size);
  const sizeLine =
    unitPriceNow === null ? size.shownAs : `${size.shownAs} · ${unitPriceWords(unitPriceNow)}`;
  if (verdict.kind === "first-seen") {
    return {
      tone: "quiet",
      headline: sizeLine,
      detail: "Size saved. You’ll be told if it shrinks.",
    };
  }
  if (verdict.kind === "same-size") {
    return {
      tone: "quiet",
      headline: sizeLine,
      detail: `Same size since ${dayWords(verdict.since, nowMilliseconds)}.`,
    };
  }
  const { before, now } = verdict;
  const isNew = now.firstSeenAt === now.lastSeenAt;
  const nowWords = isNew ? "now" : `since ${dayWords(now.firstSeenAt, nowMilliseconds)}`;
  const sizeChange = `${before.shownAs} on ${dayWords(before.lastSeenAt, nowMilliseconds)}, ${size.shownAs} ${nowWords}.`;
  const unitPriceBefore = unitPriceOfSeen(before);
  const unitPriceChange =
    unitPriceBefore === null || unitPriceNow === null
      ? ""
      : ` Unit price: ${unitPriceWords(unitPriceBefore)} then, ${unitPriceWords(unitPriceNow)} now.`;
  const detail = `${sizeChange}${unitPriceChange}`;
  if (verdict.kind === "different-package") {
    return { tone: "quiet", headline: "A different package than last time", detail };
  }
  return {
    tone: verdict.kind === "smaller" ? "shrunk" : "quiet",
    headline: `${changeWords(verdict)} than ${isNew ? "when you last saw it" : "it was"}`,
    detail,
  };
}
