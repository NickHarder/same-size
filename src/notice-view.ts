/**
 * What the notice on a product page says, from what the memory said of the visit. It is quiet
 * unless a product got smaller: then it is the one line that stands out, in the family's accent.
 */
import type { Sighting, Verdict } from "./memory.ts";
import { type PackageSize, type UnitPrice, unitPriceOf } from "./size.ts";

/** The notice, as the content script draws it. */
export interface NoticeView {
  /** "shrunk" stands out; "quiet" is a muted line. */
  readonly tone: "shrunk" | "quiet";
  readonly headline: string;
  readonly detail: string | null;
}

/**
 * Write a unit price as a shelf label does: "27.7¢/oz", "$1.23/fl oz", "$2.00 each".
 *
 * @param unitPrice - The unit price.
 * @returns The words.
 */
export function unitPriceWords(unitPrice: UnitPrice): string {
  const unitSuffix = unitPrice.unitName === "item" ? " each" : `/${unitPrice.unitName}`;
  if (unitPrice.unitName !== "item" && unitPrice.centsPerUnit < 100) {
    return `${unitPrice.centsPerUnit.toFixed(1)}¢${unitSuffix}`;
  }
  return `$${(unitPrice.centsPerUnit / 100).toFixed(2)}${unitSuffix}`;
}

/** Write a day as "Mar 3", with the year when it is not this year's. */
function dayWords(milliseconds: number, nowMilliseconds: number): string {
  const day = new Date(milliseconds);
  const isThisYear = day.getFullYear() === new Date(nowMilliseconds).getFullYear();
  return day.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(isThisYear ? {} : { year: "numeric" }),
  });
}

/** The unit price of a sighting, or null when its price was not on the page. */
function unitPriceOfSighting(sighting: Sighting): UnitPrice | null {
  if (sighting.priceCents === null) {
    return null;
  }
  return unitPriceOf(sighting.priceCents, sighting);
}

/** Write a share as a whole percentage: 0.094 is "9%". */
function percentWords(share: number): string {
  return `${Math.round(Math.abs(share) * 100)}%`;
}

/**
 * Say what the notice shows for a visit.
 *
 * @param verdict - What the memory said.
 * @param size - This visit's size.
 * @param priceCents - This visit's price paid, or null.
 * @param nowMilliseconds - Now.
 * @returns The notice.
 */
export function noticeView(
  verdict: Verdict,
  size: PackageSize,
  priceCents: number | null,
  nowMilliseconds: number,
): NoticeView {
  const unitPriceNow = priceCents === null ? null : unitPriceOf(priceCents, size);
  const unitPriceLine = unitPriceNow === null ? "" : ` · ${unitPriceWords(unitPriceNow)}`;
  if (verdict.kind === "first-seen") {
    return { tone: "quiet", headline: `${size.shownAs}${unitPriceLine}`, detail: null };
  }
  if (verdict.kind === "same-size") {
    return {
      tone: "quiet",
      headline: `${size.shownAs}${unitPriceLine}`,
      detail: `Same size since ${dayWords(verdict.since.seenAtMilliseconds, nowMilliseconds)}.`,
    };
  }
  const beforeDay = dayWords(verdict.before.seenAtMilliseconds, nowMilliseconds);
  const sizeChange = `${verdict.before.shownAs} on ${beforeDay}, ${size.shownAs} now`;
  const unitPriceBefore = unitPriceOfSighting(verdict.before);
  const unitPriceChange =
    unitPriceBefore === null || unitPriceNow === null
      ? ""
      : ` Unit price: ${unitPriceWords(unitPriceBefore)} then, ${unitPriceWords(unitPriceNow)} now.`;
  if (verdict.kind === "smaller") {
    return {
      tone: "shrunk",
      headline: `${percentWords(verdict.changeShare)} smaller than when you last saw it`,
      detail: `${sizeChange}.${unitPriceChange}`,
    };
  }
  return {
    tone: "quiet",
    headline: `${percentWords(verdict.changeShare)} bigger than when you last saw it`,
    detail: `${sizeChange}.${unitPriceChange}`,
  };
}
