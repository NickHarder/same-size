/**
 * The content script, on Amazon, Walmart and Target. On a product page it reads the product, its
 * size and its price (`product-page.ts`), compares them with what it saw before (`memory.ts`),
 * remembers this visit and shows one short notice under the title (`notice-view.ts`). Walmart and
 * Target change product without loading a page, so it reads again when the address changes.
 *
 * It keeps what it reads in `chrome.storage.local` and sends nothing anywhere.
 */
import { productKey, recordAfter, recordFrom, sightingOf, verdictOf } from "./memory.ts";
import { type NoticeView, noticeView } from "./notice-view.ts";
import { noticeAnchorOf, packageSizeOfReading, readProductPage } from "./product-page.ts";
import { isOnFrom, SWITCH_KEY } from "./settings.ts";

/** The notice's own element name, so the page's styles never reach inside it. */
const NOTICE_TAG = "same-size-notice";

/** How long to wait after the page settles before reading it: prices are often drawn late. */
const SETTLE_MILLISECONDS = 600;

/** How often to look whether the address changed, on shops that change product without a load. */
const ADDRESS_CHECK_MILLISECONDS = 1000;

/**
 * The notice's look, in the family's tokens, Same Size's blue its accent. Light only: it sits on
 * the shop's own white page, which stays white when the computer is in dark mode, so dark-mode
 * colours would put pale grey text on white.
 */
const NOTICE_STYLE = `
:host { all: initial; display: block; margin: 6px 0 10px; }
.notice {
  --ink: #1f2430; --muted: #666a76; --accent: #1f5c8a; --wash: #e8f0f7;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--muted);
  display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap;
}
.mark { font-weight: 700; color: var(--accent); letter-spacing: 0.02em; }
.notice.shrunk {
  color: var(--ink); background: var(--wash); border-left: 3px solid var(--accent);
  padding: 8px 10px; border-radius: 4px; display: block;
}
.notice.shrunk .headline { font-weight: 700; color: var(--accent); }
.detail { display: block; }
.notice.quiet .detail { display: inline; }
`;

/** Draw the notice after the title, replacing any notice already there. */
function drawNotice(view: NoticeView, anchor: Element): void {
  for (const oldNotice of document.querySelectorAll(NOTICE_TAG)) {
    oldNotice.remove();
  }
  const host = document.createElement(NOTICE_TAG);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = NOTICE_STYLE;
  const notice = document.createElement("div");
  notice.className = `notice ${view.tone}`;
  notice.setAttribute("role", view.tone === "shrunk" ? "status" : "note");
  const mark = document.createElement("span");
  mark.className = "mark";
  mark.textContent = "Same Size";
  const headline = document.createElement("span");
  headline.className = "headline";
  headline.textContent = view.headline;
  notice.append(mark, " ", headline);
  if (view.detail !== null) {
    const detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent = view.detail;
    notice.append(" ", detail);
  }
  shadow.append(style, notice);
  anchor.after(host);
}

/** Read this page, compare, remember and show the notice; nothing on a page it cannot read. */
async function readThisPage(): Promise<void> {
  const stored = await chrome.storage.local.get(SWITCH_KEY);
  if (!isOnFrom(stored[SWITCH_KEY])) {
    return;
  }
  const reading = readProductPage(document, location.href);
  if (reading === null) {
    return;
  }
  const size = packageSizeOfReading(reading);
  const anchor = noticeAnchorOf(document, reading.shop);
  if (size === null || anchor === null) {
    return;
  }
  const key = productKey(reading.shop, reading.productId);
  const storedRecord = await chrome.storage.local.get(key);
  const record = recordFrom(storedRecord[key]);
  const nowMilliseconds = Date.now();
  const sighting = sightingOf(size, reading.priceCents, nowMilliseconds);
  const verdict = verdictOf(record, sighting);
  await chrome.storage.local.set({
    [key]: recordAfter(record, reading.title, reading.address, sighting),
  });
  drawNotice(noticeView(verdict, size, reading.priceCents, nowMilliseconds), anchor);
}

/** Read the page once it has settled, logging rather than breaking the shop's page on failure. */
function readSoon(): void {
  setTimeout(() => {
    readThisPage().catch((error: unknown) => {
      console.error("Same Size could not read this page:", error);
    });
  }, SETTLE_MILLISECONDS);
}

/** Read again whenever the address changes without a page load. */
function followAddressChanges(): void {
  let lastAddress = location.href;
  setInterval(() => {
    if (location.href !== lastAddress) {
      lastAddress = location.href;
      readSoon();
    }
  }, ADDRESS_CHECK_MILLISECONDS);
}

if (document.readyState === "complete") {
  readSoon();
} else {
  window.addEventListener("load", readSoon, { once: true });
}
followAddressChanges();
