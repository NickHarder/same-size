/**
 * Reading a product page: which product it is, its title and chosen size, its price paid and the
 * department it is in, from the shop's own markup. A page it cannot read gives null, and Same Size
 * says nothing there.
 */
import { type PackageSize, packageSizeOf, settledByShelf } from "./size.ts";

/** The shops Same Size reads. */
export type Shop = "amazon" | "walmart" | "target";

/** Every shop, in the order the popup and the store listing name them. */
export const SHOPS: readonly Shop[] = ["amazon", "walmart", "target"];

/** Where a size was read from. Two visits are compared only when both read the same place. */
export type SizeSource = "size-choice" | "title";

/** What Same Size reads from one product page. */
export interface ProductReading {
  readonly shop: Shop;
  readonly productId: string;
  readonly title: string;
  readonly size: PackageSize | null;
  readonly sizeSource: SizeSource;
  readonly priceCents: number | null;
  /** The product's own address, with nothing of how the shopper came to it. */
  readonly address: string;
}

/** How each shop names its product in the address. */
const PRODUCT_ID_PATTERNS: Readonly<Record<Shop, RegExp>> = {
  amazon: /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/|$)/,
  walmart: /\/ip\/(?:[^/]+\/)?(\d{5,})(?:\/|$)/,
  target: /\/A-(\d{5,})(?:\/|$)/,
};

/** Each shop's address for a product. */
const PRODUCT_ADDRESSES: Readonly<Record<Shop, string>> = {
  amazon: "https://www.amazon.com/dp/",
  walmart: "https://www.walmart.com/ip/",
  target: "https://www.target.com/p/-/A-",
};

/** Where each shop writes its title and its price paid, the likeliest place first. */
const SHOP_SELECTORS: Readonly<
  Record<Shop, { readonly title: string; readonly prices: readonly string[] }>
> = {
  amazon: {
    title: "#productTitle",
    prices: [
      "#corePriceDisplay_desktop_feature_div .priceToPay",
      "#corePrice_feature_div .a-price",
      ".priceToPay",
    ],
  },
  walmart: { title: "h1#main-title, h1[itemprop='name']", prices: ["[itemprop='price']"] },
  target: { title: "h1[data-test='product-title']", prices: ["[data-test='product-price']"] },
};

/**
 * Where Amazon writes the chosen size, the likeliest place first. A title there can keep a size
 * the listing has since changed; Walmart and Target write each size's own title.
 */
const AMAZON_SIZE_CHOICES: readonly string[] = [
  "#variation_size_name .selection",
  "#inline-twister-expanded-dimension-text-size_name",
  "#productOverview_feature_div tr.po-net_content_volume td:last-child",
  "#productOverview_feature_div tr.po-unit_count td:last-child",
];

/** Amazon's own unit price, "($0.24 / ounce)", beside the price paid. */
const AMAZON_SHELF_PRICE = "#corePriceDisplay_desktop_feature_div .pricePerUnit";

/** Amazon's own mark of the size on show, when the address names the whole family of sizes. */
const AMAZON_SHOWN_PRODUCT = "input#ASIN";

/** Amazon's buttons for its sizes; each names its product, and the chosen one is marked. */
const AMAZON_SIZE_BUTTONS = "#inline-twister-row-size_name li[data-asin]";
const AMAZON_CHOSEN_BUTTON = ".a-button-selected";

/** Target's chosen option, whose address names the size on show. */
const TARGET_CHOSEN_OPTION = "[data-test*='ariation'] [aria-label$=', selected'][href]";

/** The trail of departments above a product. */
const DEPARTMENT_TRAILS: Readonly<Record<Shop, string>> = {
  amazon: "#wayfinding-breadcrumbs_feature_div",
  walmart: "nav[aria-label*='readcrumb' i]",
  target: "nav[aria-label*='readcrumb' i]",
};

/** The sizes already read, by their words: a page is read again and again while it settles. */
const sizesRead = new Map<string, PackageSize | null>();

/** How many of them are kept; a visit has a handful. */
const SIZES_READ_KEPT = 50;

/** Read a size once for the same words. */
function sizeOnce(words: string): PackageSize | null {
  const known = sizesRead.get(words);
  if (known !== undefined) {
    return known;
  }
  const size = packageSizeOf(words);
  if (sizesRead.size >= SIZES_READ_KEPT) {
    sizesRead.clear();
  }
  sizesRead.set(words, size);
  return size;
}

/** Departments whose packages get used up: elsewhere "20 oz" is a tumbler, not what is in it. */
const PACKAGED_GOODS =
  /\b(?:food|grocer(?:y|ies)|beverages?|household|health|beauty|personal care|baby|pets?)\b/i;

/** Return the shop of a host, or null for a host Same Size does not read. */
export function shopOfHost(host: string): Shop | null {
  return SHOPS.find((shop) => host === `www.${shop}.com`) ?? null;
}

/**
 * Read a price paid as cents from a shop's words: "$4.98", "Now $134.00", "current price $5".
 *
 * @param priceWords - The words around the price.
 * @returns Cents, or null when they hold no dollar amount, or a range of them.
 */
export function priceCentsOf(priceWords: string): number | null {
  if (/\$[\d.,]+\s?(?:-|–|to)\s?\$/.test(priceWords)) {
    return null;
  }
  const priceMatch = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/.exec(priceWords);
  if (priceMatch?.[1] === undefined) {
    return null;
  }
  const dollars = Number(priceMatch[1].replaceAll(",", ""));
  const cents = Number((priceMatch[2] ?? "0").padEnd(2, "0"));
  return dollars * 100 + cents || null;
}

/** Fold an element's words: spaces folded, ends trimmed; "" when it is missing. */
function wordsOf(element: Element | null): string {
  return (element?.textContent ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Read which product an address names, with the size Target adds to a family's address.
 *
 * @param pageAddress - A page's address.
 * @returns The shop's id for it, or null when the address is not a product's.
 */
export function addressedProductId(pageAddress: string): string | null {
  const address = new URL(pageAddress);
  const shop = shopOfHost(address.hostname);
  const pathId = shop === null ? null : PRODUCT_ID_PATTERNS[shop].exec(address.pathname)?.[1];
  if (shop !== "target" || !pathId) {
    return pathId ?? null;
  }
  return /^\d{5,}$/.exec(address.searchParams.get("preselect") ?? "")?.[0] ?? pathId;
}

/** The product Amazon says is on show, or null when it does not say. */
function amazonShownId(page: Document): string | null {
  const shownId = page.querySelector(AMAZON_SHOWN_PRODUCT)?.getAttribute("value") ?? "";
  return /^[A-Z0-9]{10}$/.test(shownId) ? shownId : null;
}

/**
 * Say whether the page itself says it shows the product its address names. Amazon does, and was
 * seen to change its page first and its address after.
 */
export function isShowingAddressed(page: Document, pageAddress: string): boolean {
  return (
    shopOfHost(new URL(pageAddress).hostname) === "amazon" &&
    amazonShownId(page) === addressedProductId(pageAddress)
  );
}

/**
 * Say whether Amazon is between two sizes. For a second after a size is clicked, the page has the
 * new size's words beside the old product: read then, a smaller size would look like a shrunk one.
 */
function isBetweenSizes(page: Document, productId: string): boolean {
  const button = [...page.querySelectorAll(AMAZON_SIZE_BUTTONS)].find(
    (sizeButton) => sizeButton.getAttribute("data-asin") === productId,
  );
  return button !== undefined && button.querySelector(AMAZON_CHOSEN_BUTTON) === null;
}

/** The product on show: the size chosen, where the address names a family of sizes. */
function shownProductId(page: Document, shop: Shop, pageAddress: string): string | null {
  const addressId = addressedProductId(pageAddress);
  if (addressId === null) {
    return null;
  }
  if (shop === "amazon") {
    return amazonShownId(page) ?? addressId;
  }
  if (shop === "target") {
    const chosenAddress = page.querySelector(TARGET_CHOSEN_OPTION)?.getAttribute("href") ?? "";
    return PRODUCT_ID_PATTERNS.target.exec(chosenAddress)?.[1] ?? addressId;
  }
  return addressId;
}

/** Say whether the product is in a department of packaged goods, or in none the page names. */
function isPackagedGoods(page: Document, shop: Shop): boolean {
  const departments = [
    ...(page.querySelector(DEPARTMENT_TRAILS[shop])?.querySelectorAll("a") ?? []),
  ]
    .slice(0, 3)
    .map(wordsOf)
    .filter((department) => department !== "");
  return departments.length === 0 || departments.some((name) => PACKAGED_GOODS.test(name));
}

/**
 * Read a product page.
 *
 * @param page - The page.
 * @param pageAddress - Its address.
 * @returns What it says of its product, or null when it is not a page of packaged goods, or
 *   is changing from one size to another.
 */
export function readProductPage(page: Document, pageAddress: string): ProductReading | null {
  const shop = shopOfHost(new URL(pageAddress).hostname);
  if (shop === null) {
    return null;
  }
  const productId = shownProductId(page, shop, pageAddress);
  const title = wordsOf(noticeAnchorOf(page, shop));
  if (productId === null || title === "" || !isPackagedGoods(page, shop)) {
    return null;
  }
  if (shop === "amazon" && isBetweenSizes(page, productId)) {
    return null;
  }
  const sizeChoices = shop === "amazon" ? AMAZON_SIZE_CHOICES : [];
  const chosenSize = firstRead(page, sizeChoices, sizeOnce);
  const size = chosenSize ?? sizeOnce(title);
  const priceCents = firstRead(page, SHOP_SELECTORS[shop].prices, priceCentsOf);
  const shelfWords = shop === "amazon" ? wordsOf(page.querySelector(AMAZON_SHELF_PRICE)) : "";
  return {
    shop,
    productId,
    title,
    size:
      size === null || priceCents === null ? size : settledByShelf(size, priceCents, shelfWords),
    sizeSource: chosenSize === null ? "title" : "size-choice",
    priceCents,
    address: `${PRODUCT_ADDRESSES[shop]}${productId}`,
  };
}

/** Read the first of some places whose words say something. */
function firstRead<Value>(
  page: Document,
  selectors: readonly string[],
  read: (words: string) => Value | null,
): Value | null {
  for (const selector of selectors) {
    for (const element of page.querySelectorAll(selector)) {
      const value = read(wordsOf(element));
      if (value !== null) {
        return value;
      }
    }
  }
  return null;
}

/**
 * The element the notice goes after: the product's title, where a shopper reads first.
 *
 * @param page - The page.
 * @param shop - Its shop.
 * @returns The title element, or null when the page has none the notice can follow.
 */
export function noticeAnchorOf(page: Document, shop: Shop): Element | null {
  return page.querySelector(SHOP_SELECTORS[shop].title);
}
