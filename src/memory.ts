/**
 * The memory: what Same Size saw of each product, kept in `chrome.storage.local` and nowhere else,
 * and what a new visit says against it. A product is known by its shop and the shop's own id for
 * it (Amazon's ASIN, Walmart's item number, Target's TCIN), so a size change on the same listing,
 * which is how shrinkflation happens, is caught.
 */
import type { SizeSource } from "./product-page.ts";
import type { PackageSize } from "./size.ts";

/** The storage key of one product's record. */
export function productKey(shop: string, productId: string): string {
  return `${PRODUCT_KEY_PREFIX}${shop}:${productId}`;
}

/** The prefix every product's key starts with, to count and forget them. */
export const PRODUCT_KEY_PREFIX = "product:";

/** One size a product was seen at, from the first day to the last. */
export interface SeenSize extends PackageSize {
  readonly sizeSource: SizeSource;
  readonly firstSeenAt: number;
  readonly lastSeenAt: number;
  /** The price paid on the last of those days, in cents, or null when the page showed none. */
  readonly priceCents: number | null;
}

/** What Same Size keeps of one product: its title and address, and each size it was seen at. */
export interface ProductRecord {
  readonly title: string;
  readonly address: string;
  /** Each size in the order it was seen, at most `SIZES_KEPT` of them. */
  readonly sizes: readonly SeenSize[];
}

/** How many sizes a record keeps; a product rarely changes size more than twice. */
const SIZES_KEPT = 6;

/** Two sizes within this share of each other are the same size, written two ways. */
const SAME_SIZE_TOLERANCE = 0.015;

/**
 * From this share on the listing sells a different package (a pack of two become a single), not a
 * product that shrank.
 */
const DIFFERENT_PACKAGE_SHARE = 0.5;

/** How long a change keeps being pointed out on the product's page. */
const CHANGE_SHOWN_MILLISECONDS = 90 * 24 * 60 * 60 * 1000;

/** A size that changed. */
export interface SizeChange {
  readonly kind: "smaller" | "bigger" | "different-package";
  readonly before: SeenSize;
  readonly now: SeenSize;
  /** Whether what changed is how many the package holds, rather than its weight or volume. */
  readonly isCount: boolean;
  /** How much smaller or bigger, as a share of the size before: -0.094 is 9.4% smaller. */
  readonly changeShare: number;
}

/** What a visit says against the memory. */
export type Verdict =
  | { readonly kind: "first-seen" }
  | { readonly kind: "same-size"; readonly since: number }
  | SizeChange;

/** Say how far one quantity is from another, as a share; 0 when they are the same, rounded. */
function changeShareOf(before: number, now: number): number {
  const share = (now - before) / before;
  return Math.abs(share) <= SAME_SIZE_TOLERANCE ? 0 : share;
}

/** What changed between two sizes, or null when nothing that can be compared did. */
function changeBetween(before: SeenSize, now: SeenSize): SizeChange | null {
  const sizeShare = changeShareOf(before.baseQuantity, now.baseQuantity);
  const countShare =
    before.countBeside === null || now.countBeside === null
      ? 0
      : changeShareOf(before.countBeside, now.countBeside);
  const changeShare = sizeShare === 0 ? countShare : sizeShare;
  if (changeShare === 0) {
    return null;
  }
  const isFarOff =
    changeShare <= SAME_SIZE_TOLERANCE - DIFFERENT_PACKAGE_SHARE ||
    changeShare >= 1 / DIFFERENT_PACKAGE_SHARE - 1 - SAME_SIZE_TOLERANCE;
  return {
    kind: isFarOff ? "different-package" : changeShare < 0 ? "smaller" : "bigger",
    before,
    now,
    isCount: sizeShare === 0 || now.dimension === "count",
    changeShare,
  };
}

/** Say whether two sizes can be compared: one kind (weight with weight), read from one place. */
function isComparable(first: SeenSize, second: SeenSize): boolean {
  return first.dimension === second.dimension && first.sizeSource === second.sizeSource;
}

/**
 * The record after a visit: a new size is added, a size seen again is seen until now.
 *
 * @param record - The product's record, or null on the first visit.
 * @param title - The product's title on this visit.
 * @param address - The product's address.
 * @param now - The size, seen now.
 * @returns The record to store.
 */
export function recordAfter(
  record: ProductRecord | null,
  title: string,
  address: string,
  now: SeenSize,
): ProductRecord {
  const sizes = record?.sizes ?? [];
  const lastIndex = sizes.findLastIndex((seen) => isComparable(seen, now));
  const last = sizes[lastIndex];
  // The very words read before can't have shrunk: an update of Same Size reads them differently.
  const isSameTitle = now.sizeSource === "title" && record?.title === title;
  const isSeenAgain = last !== undefined && (isSameTitle || changeBetween(last, now) === null);
  return {
    title,
    address,
    sizes: isSeenAgain
      ? sizes.map((seen, index) =>
          index === lastIndex
            ? {
                ...now,
                firstSeenAt: seen.firstSeenAt,
                priceCents: now.priceCents ?? seen.priceCents,
              }
            : seen,
        )
      : [...sizes, now].slice(-SIZES_KEPT),
  };
}

/**
 * Say what a record's latest size is against the one before it.
 *
 * @param record - The record, this visit in it.
 * @param nowMilliseconds - Now: a change is pointed out for ninety days, then the size it became
 *   is just its size.
 * @returns What the visit says.
 */
export function verdictOf(record: ProductRecord, nowMilliseconds: number): Verdict {
  const change = latestChangeOf(record);
  const latest = latestSizeOf(record);
  if (change !== null && nowMilliseconds - change.now.firstSeenAt < CHANGE_SHOWN_MILLISECONDS) {
    return change;
  }
  return latest === null || latest.firstSeenAt === latest.lastSeenAt
    ? { kind: "first-seen" }
    : { kind: "same-size", since: latest.firstSeenAt };
}

/** The size a product was last seen at. */
function latestSizeOf(record: ProductRecord): SeenSize | null {
  return record.sizes.reduce<SeenSize | null>(
    (latest, seen) => (latest === null || seen.lastSeenAt >= latest.lastSeenAt ? seen : latest),
    null,
  );
}

/** A record's latest change, or null when it was only ever seen at one size. */
function latestChangeOf(record: ProductRecord): SizeChange | null {
  const latest = latestSizeOf(record);
  if (latest === null) {
    return null;
  }
  const before = record.sizes
    .slice(0, record.sizes.indexOf(latest))
    .findLast((seen) => isComparable(seen, latest));
  return before === undefined ? null : changeBetween(before, latest);
}

/** Say whether a value is a time or an amount storage could hold. */
function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Read one stored size back, or null when it is not one. */
function seenSizeFrom(value: unknown): SeenSize | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const stored = value as Record<string, unknown>;
  const { dimension, baseQuantity, shownAs, priceCents } = stored;
  // Version 0.1.0 kept one day for each size, and neither its source nor a count beside it.
  const firstSeenAt = stored.firstSeenAt ?? stored.seenAtMilliseconds;
  const lastSeenAt = stored.lastSeenAt ?? stored.seenAtMilliseconds;
  const countBeside = stored.countBeside ?? null;
  // Until version 0.1.1 a price paid for the whole size, unless a count stood beside it.
  const pricedQuantity =
    stored.pricedQuantity === undefined && countBeside === null
      ? baseQuantity
      : (stored.pricedQuantity ?? null);
  if (
    !(dimension === "weight" || dimension === "volume" || dimension === "count") ||
    !(isAmount(baseQuantity) && baseQuantity > 0) ||
    typeof shownAs !== "string" ||
    !(priceCents === null || isAmount(priceCents)) ||
    !(countBeside === null || isAmount(countBeside)) ||
    !(pricedQuantity === null || (isAmount(pricedQuantity) && pricedQuantity > 0)) ||
    !isAmount(firstSeenAt) ||
    !isAmount(lastSeenAt)
  ) {
    return null;
  }
  const sizeSource = stored.sizeSource === "size-choice" ? "size-choice" : "title";
  return {
    dimension,
    baseQuantity,
    countBeside,
    pricedQuantity,
    shownAs,
    sizeSource,
    firstSeenAt,
    lastSeenAt,
    priceCents,
  };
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
  const { title, address, sizes } = storedValue as Record<string, unknown>;
  if (typeof title !== "string" || typeof address !== "string" || !Array.isArray(sizes)) {
    return null;
  }
  const seenSizes = sizes.map(seenSizeFrom).filter((seen) => seen !== null);
  return seenSizes.length === sizes.length && seenSizes.length > 0
    ? { title, address, sizes: seenSizes }
    : null;
}

/**
 * The products whose latest size is smaller than the one before it, newest change first: the
 * popup's list.
 *
 * @param records - Every stored record.
 * @returns Each shrunk product with its change.
 */
export function shrunkProducts<Kept extends ProductRecord>(
  records: readonly Kept[],
): { readonly record: Kept; readonly change: SizeChange }[] {
  return records
    .flatMap((record) => {
      const change = latestChangeOf(record);
      return change?.kind === "smaller" ? [{ record, change }] : [];
    })
    .sort((first, second) => second.change.now.firstSeenAt - first.change.now.firstSeenAt);
}
