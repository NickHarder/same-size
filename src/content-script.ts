/**
 * The content script, on Amazon, Walmart and Target. On a product page it reads the product, its
 * size and its price (`product-page.ts`), compares them with what it saw before (`memory.ts`),
 * remembers this visit and shows one short notice under the title (`notice-view.ts`).
 *
 * The shops draw prices late, and change product without loading a page: for seconds after the
 * address changes, Walmart and Target still show the product before. So each visit is watched for a while.
 * Nothing is said until two readings in a row agree and differ from the product before, and a
 * later reading corrects an earlier one, against the memory as it was when the visit began.
 *
 * It keeps what it reads in `chrome.storage.local` and sends nothing anywhere.
 */
import {
  PRODUCT_KEY_PREFIX,
  type ProductRecord,
  productKey,
  recordAfter,
  recordFrom,
  type SeenSize,
  verdictOf,
} from "./memory.ts";
import { type NoticeView, noticeView } from "./notice-view.ts";
import {
  addressedProductId,
  isShowingAddressed,
  noticeAnchorOf,
  type ProductReading,
  readProductPage,
  shopOfHost,
} from "./product-page.ts";
import { isOnAt, SHOPS_OFF_KEY, SWITCH_KEY, settingsFrom } from "./settings.ts";

/** The notice's own element name, so the page's styles never reach inside it. */
const NOTICE_TAG = "same-size-notice";

/** How long between two readings of a page that is still changing. */
const READING_GAP_MILLISECONDS = 400;

/** How much longer each wait gets once a page stops changing, and the longest wait. */
const GAP_GROWTH = 2.2;
const LONGEST_GAP_MILLISECONDS = 3000;

/** How long a visit is watched. Walmart was seen to take three seconds to change product. */
const WATCH_MILLISECONDS = 12_000;

/** How many of the longest-unseen products are forgotten when the browser's storage is full. */
const FORGOTTEN_WHEN_FULL = 500;

/** How light a title's colour must be, of 255, for the page behind it to be a dark one. */
const LIGHT_TEXT_LUMINANCE = 160;

/**
 * The notice's look, in the family's tokens, Same Size's blue its accent, with a ground of its own
 * so no page can make it unreadable. It follows the shop's page and not the computer: a shop stays
 * white when the computer is in dark mode.
 */
const NOTICE_STYLE = `
:host { all: initial; display: block; margin: 6px 0 10px; }
.notice {
  --ink: #1f2430; --muted: #666a76; --accent: #1f5c8a; --ground: #fff; --wash: #e8f0f7;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--muted); background: var(--ground); text-align: left;
}
.notice.on-dark { --ink: #f5f1e8; --muted: #a9adb8; --accent: #9cc7ea;
  --ground: #141a28; --wash: #1d2a3d; padding: 6px 10px; border-radius: 4px; }
.mark { font-weight: 700; color: var(--accent); letter-spacing: 0.02em; }
.shrunk {
  color: var(--ink); background: var(--wash); border-left: 3px solid var(--accent);
  padding: 8px 10px; border-radius: 4px;
}
.shrunk .headline { font-weight: 700; color: var(--accent); }
.shrunk .detail { display: block; }
`;

/** The notice on the page, or null. */
let shownNotice: HTMLElement | null = null;

/** Take the notice off the page. */
function removeNotice(): void {
  shownNotice?.remove();
  shownNotice = null;
}

/** Say whether words of a colour are light, so the page behind them is dark. */
function isOnDarkPage(color: string): boolean {
  const [red = 0, green = 0, blue = 0] = color.match(/[\d.]+/g)?.map(Number) ?? [];
  return 0.299 * red + 0.587 * green + 0.114 * blue > LIGHT_TEXT_LUMINANCE;
}

/** Make a span of the notice. */
function noticeSpan(className: string, words: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = words;
  return span;
}

/** Draw the notice after the title, in a closed root: the shop can't read what it says. */
function drawNotice(view: NoticeView, anchor: Element): void {
  removeNotice();
  const host = document.createElement(NOTICE_TAG);
  const style = document.createElement("style");
  const titleStyle = getComputedStyle(anchor);
  // Target sets its title in from the column's edges: the notice lines up with the title's words.
  style.textContent = `${NOTICE_STYLE}:host {
    margin-left: calc(${titleStyle.marginLeft} + ${titleStyle.paddingLeft});
    margin-right: calc(${titleStyle.marginRight} + ${titleStyle.paddingRight});
  }`;
  const notice = document.createElement("div");
  notice.className = `notice ${view.tone}${isOnDarkPage(titleStyle.color) ? " on-dark" : ""}`;
  notice.lang = "en";
  notice.setAttribute("role", view.tone === "shrunk" ? "status" : "note");
  notice.append(
    noticeSpan("mark", "Same Size:"),
    " ",
    noticeSpan("headline", view.headline),
    view.tone === "shrunk" ? " " : " · ",
    noticeSpan("detail", view.detail),
  );
  host.attachShadow({ mode: "closed" }).append(style, notice);
  anchor.after(host);
  shownNotice = host;
}

/** Keep a record; when storage is full, forget the products unseen the longest and try again. */
async function keepRecord(key: string, record: ProductRecord): Promise<void> {
  try {
    await chrome.storage.local.set({ [key]: record });
  } catch {
    const everything = await chrome.storage.local.get(null);
    const lastSeenAt = (value: unknown): number => recordFrom(value)?.sizes.at(-1)?.lastSeenAt ?? 0;
    const longestUnseen = Object.keys(everything)
      .filter((storedKey) => storedKey.startsWith(PRODUCT_KEY_PREFIX))
      .sort((first, second) => lastSeenAt(everything[first]) - lastSeenAt(everything[second]))
      .slice(0, FORGOTTEN_WHEN_FULL);
    await chrome.storage.local.remove(longestUnseen);
    await chrome.storage.local.set({ [key]: record });
  }
}

/** Say what a reading shows, to tell one from another. */
function signatureOf(reading: ProductReading | null): string {
  return reading === null
    ? ""
    : JSON.stringify([reading.productId, reading.title, reading.size, reading.priceCents]);
}

/** Say what a page shows of its product, leaving out which product the address names. */
function contentOf(reading: ProductReading | null): string {
  return reading === null ? "" : JSON.stringify([reading.title, reading.size, reading.priceCents]);
}

/** One visit to one address. */
class Visit {
  readonly #startedAt = Date.now();
  /** What the page showed of the product before, when it changed product without loading. */
  readonly #staleContent: string;
  /** The memory of each product as it was when this visit began. */
  readonly #recordsBefore = new Map<string, ProductRecord | null>();
  #lastSignature = "";
  #handledSignature = "";
  /** How many readings in a row had nothing new. */
  #unchangedReadings = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #isOver = false;

  constructor(staleContent: string) {
    this.#staleContent = staleContent;
  }

  /** Read the page now and again until the visit has been watched long enough. */
  watch(): void {
    this.#readOnce()
      .catch((error: unknown) => {
        // The shop's page must never break; once the extension is updated, storage is gone too.
        this.end();
        if (chrome.runtime?.id !== undefined) {
          console.error("Same Size could not read this page:", error);
        }
      })
      .finally(() => {
        if (!this.#isOver && Date.now() - this.#startedAt < WATCH_MILLISECONDS) {
          this.#timer = setTimeout(
            () => this.watch(),
            Math.min(
              READING_GAP_MILLISECONDS * GAP_GROWTH ** this.#unchangedReadings,
              LONGEST_GAP_MILLISECONDS,
            ),
          );
        }
      });
  }

  /** Stop watching: the shopper went on to another product, or turned Same Size off. */
  end(): void {
    this.#isOver = true;
    clearTimeout(this.#timer);
  }

  /** Read the page once, and act when it has settled on something new. */
  async #readOnce(): Promise<void> {
    const reading = readProductPage(document, location.href);
    const signature = signatureOf(reading);
    const isSettled = signature === this.#lastSignature;
    this.#lastSignature = signature;
    this.#unchangedReadings =
      signature === this.#handledSignature ? this.#unchangedReadings + 1 : 0;
    const isStale = this.#staleContent !== "" && contentOf(reading) === this.#staleContent;
    const isNoticeGone = shownNotice !== null && !shownNotice.isConnected;
    if (!isSettled || isStale || (signature === this.#handledSignature && !isNoticeGone)) {
      return;
    }
    this.#handledSignature = signature;
    if (reading === null || reading.size === null) {
      removeNotice();
      return;
    }
    await this.#compare(reading, reading.size);
  }

  /** Compare a reading with the memory, remember it and say what it shows. */
  async #compare(reading: ProductReading, size: NonNullable<ProductReading["size"]>) {
    const key = productKey(reading.shop, reading.productId);
    if (!this.#recordsBefore.has(key)) {
      const stored = await chrome.storage.local.get(key);
      this.#recordsBefore.set(key, recordFrom(stored[key]));
    }
    const seen: SeenSize = {
      ...size,
      sizeSource: reading.sizeSource,
      firstSeenAt: this.#startedAt,
      lastSeenAt: this.#startedAt,
      priceCents: reading.priceCents,
    };
    const record = recordAfter(
      this.#recordsBefore.get(key) ?? null,
      reading.title,
      reading.address,
      seen,
    );
    await keepRecord(key, record);
    const anchor = noticeAnchorOf(document, reading.shop);
    if (!this.#isOver && anchor !== null) {
      drawNotice(noticeView(verdictOf(record, this.#startedAt), seen, this.#startedAt), anchor);
    }
  }
}

/** The visit being watched, or the last one watched; null while Same Size is off. */
let visit: Visit | null = null;

/** Begin a visit, if Same Size is on for this shop. */
async function beginVisit(staleContent: string): Promise<void> {
  const shop = shopOfHost(location.hostname);
  const settings = settingsFrom(await chrome.storage.local.get([SWITCH_KEY, SHOPS_OFF_KEY]));
  visit?.end();
  visit = null;
  if (shop === null || !isOnAt(settings, shop)) {
    removeNotice();
    return;
  }
  // A search or a cart is not read at all: the shopper's next product begins a visit.
  if (addressedProductId(location.href) !== null) {
    visit = new Visit(staleContent);
    visit.watch();
  }
}

/** The product the address named when the visit began. */
let visitedId = addressedProductId(location.href);

// Walmart and Target change product, and Amazon size, without loading a page.
navigation.addEventListener("currententrychange", () => {
  const addressedId = addressedProductId(location.href);
  if (addressedId === visitedId) {
    return;
  }
  visitedId = addressedId;
  removeNotice();
  // What the page shows at this moment is still the product before, unless the page says it is not.
  void beginVisit(
    isShowingAddressed(document, location.href)
      ? ""
      : contentOf(readProductPage(document, location.href)),
  );
});

chrome.storage.onChanged.addListener((changes) => {
  if (SWITCH_KEY in changes || SHOPS_OFF_KEY in changes) {
    void beginVisit("");
  }
});

void beginVisit("");
