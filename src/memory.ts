/**
 * The memory: what Same Size saw of each product, kept in `chrome.storage.local` and nowhere else,
 * and what a new visit says against it. A product is known by its shop and the shop's own id for
 * it (Amazon's ASIN, Walmart's item number, Target's TCIN), so a size change on the same listing,
 * which is how shrinkflation happens, is caught.
 */
import type { PackageSize, SizeDimension } from "./size.ts";

/** The storage key of one product's record. */
export function productKey(shop: string, productId: string): string {
  return `product:${shop}:${productId}`;
}

/** The prefix every product's key starts with, to count and forget them. */
export const PRODUCT_KEY_PREFIX = "product:";

/** One visit's reading of a product. */
export interface Sighting {
  readonly seenAtMilliseconds: number;
  readonly dimension: SizeDimension;
  readonly baseQuantity: number;
  readonly shownAs: string;
  /** The price paid in cents, or null when the page showed none. */
  readonly priceCents: number | null;
}

/** What Same Size keeps of one product: its title and address, and each size it was seen at. */
export interface ProductRecord {
  readonly title: string;
  readonly address: string;
  /** The first sighting at each size, oldest first, at most `SIZES_KEPT` of them. */
  readonly sizes: readonly Sighting[];
  /** The latest sighting. */
  readonly latest: Sighting;
}

/** How many sizes a record keeps; a product rarely changes size more than twice. */
const SIZES_KEPT = 6;

/** Two sizes within this share of each other are the same size, written two ways. */
const SAME_SIZE_TOLERANCE = 0.015;

/** A size that changed since the last visit. */
export interface SizeChange {
  readonly kind: "smaller" | "bigger";
  readonly before: Sighting;
  readonly now: Sighting;
  /** How much smaller or bigger, as a share of the size before: -0.094 is 9.4% smaller. */
  readonly changeShare: number;
}

/** What a visit says against the memory. */
export type Verdict =
  | { readonly kind: "first-seen" }
  | { readonly kind: "same-size"; readonly since: Sighting }
  | SizeChange;

/** Say whether two sightings are the same size. */
function isSameSize(first: Sighting, second: Sighting): boolean {
  return (
    first.dimension === second.dimension &&
    Math.abs(first.baseQuantity - second.baseQuantity) <= first.baseQuantity * SAME_SIZE_TOLERANCE
  );
}

/**
 * Make a sighting of a size and price at a moment.
 *
 * @param size - The package size read from the page.
 * @param priceCents - The price paid, in cents, or null.
 * @param seenAtMilliseconds - When.
 * @returns The sighting.
 */
export function sightingOf(
  size: PackageSize,
  priceCents: number | null,
  seenAtMilliseconds: number,
): Sighting {
  return {
    seenAtMilliseconds,
    dimension: size.dimension,
    baseQuantity: size.baseQuantity,
    shownAs: size.shownAs,
    priceCents,
  };
}

/**
 * Compare a visit with what was seen before. The size compared with is the latest one of the
 * same kind (weight with weight), so a listing that changed from "18 oz" to "2 count" says nothing.
 *
 * @param record - The product's record, or null on the first visit.
 * @param now - This visit's sighting.
 * @returns What the visit says.
 */
export function verdictOf(record: ProductRecord | null, now: Sighting): Verdict {
  const sameKind = (record?.sizes ?? []).filter((sighting) => sighting.dimension === now.dimension);
  const before = sameKind.at(-1);
  if (before === undefined) {
    return { kind: "first-seen" };
  }
  if (isSameSize(before, now)) {
    return { kind: "same-size", since: before };
  }
  const changeShare = (now.baseQuantity - before.baseQuantity) / before.baseQuantity;
  return { kind: changeShare < 0 ? "smaller" : "bigger", before, now, changeShare };
}

/**
 * The record after a visit: a new size is added to the sizes, the latest sighting is replaced.
 *
 * @param record - The product's record, or null on the first visit.
 * @param title - The product's title on this visit.
 * @param address - The page's address, without its query.
 * @param now - This visit's sighting.
 * @returns The record to store.
 */
export function recordAfter(
  record: ProductRecord | null,
  title: string,
  address: string,
  now: Sighting,
): ProductRecord {
  const previousSizes = record?.sizes ?? [];
  const latestOfKind = previousSizes
    .filter((sighting) => sighting.dimension === now.dimension)
    .at(-1);
  const isNewSize = latestOfKind === undefined || !isSameSize(latestOfKind, now);
  const sizes = isNewSize ? [...previousSizes, now].slice(-SIZES_KEPT) : previousSizes;
  return { title, address, sizes, latest: now };
}

/** Say whether a value is a sighting, as stored. */
function isSighting(value: unknown): value is Sighting {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const sighting = value as Record<string, unknown>;
  return (
    typeof sighting.seenAtMilliseconds === "number" &&
    (sighting.dimension === "weight" ||
      sighting.dimension === "volume" ||
      sighting.dimension === "count") &&
    typeof sighting.baseQuantity === "number" &&
    sighting.baseQuantity > 0 &&
    typeof sighting.shownAs === "string" &&
    (sighting.priceCents === null || typeof sighting.priceCents === "number")
  );
}

/**
 * Read a stored record back; anything that is not one is treated as never seen.
 *
 * @param storedValue - What storage holds under the product's key.
 * @returns The record, or null.
 */
export function recordFrom(storedValue: unknown): ProductRecord | null {
  if (typeof storedValue !== "object" || storedValue === null) {
    return null;
  }
  const stored = storedValue as Record<string, unknown>;
  const isRecord =
    typeof stored.title === "string" &&
    typeof stored.address === "string" &&
    Array.isArray(stored.sizes) &&
    stored.sizes.every(isSighting) &&
    isSighting(stored.latest);
  return isRecord ? (stored as unknown as ProductRecord) : null;
}

/**
 * The products whose latest size is smaller than an earlier one, newest change first: the
 * popup's list.
 *
 * @param records - Every stored record.
 * @returns Each shrunk product with its verdict.
 */
export function shrunkProducts(
  records: readonly ProductRecord[],
): { readonly record: ProductRecord; readonly verdict: SizeChange }[] {
  const shrunk = records.flatMap((record) => {
    const latestSize = record.sizes.at(-1);
    const earlierRecord: ProductRecord | null =
      latestSize === undefined ? null : { ...record, sizes: record.sizes.slice(0, -1) };
    const verdict = latestSize === undefined ? null : verdictOf(earlierRecord, latestSize);
    return verdict?.kind === "smaller" ? [{ record, verdict }] : [];
  });
  return shrunk.sort(
    (first, second) => second.verdict.now.seenAtMilliseconds - first.verdict.now.seenAtMilliseconds,
  );
}
