/**
 * The toolbar popup: the switches, how many products Same Size remembers, the ones that got
 * smaller, and ways to forget one or all, each of which can be undone while the popup is open.
 * What it says comes from `popup-view.ts`.
 */
import { PRODUCT_KEY_PREFIX, recordFrom } from "./memory.ts";
import { popupView, type ShrunkLine, type StoredProduct } from "./popup-view.ts";
import { SHOPS } from "./product-page.ts";
import { type Settings, SHOPS_OFF_KEY, SWITCH_KEY, settingsFrom } from "./settings.ts";

/** Thrown when the popup's page lacks an element its script draws into. */
class PopupElementMissingError extends Error {
  override readonly name = "PopupElementMissingError";
}

/** Return the popup's element with this id, of the expected kind. */
function popupElement<ElementKind extends HTMLElement>(
  elementId: string,
  elementKind: new () => ElementKind,
): ElementKind {
  const element = document.getElementById(elementId);
  if (!(element instanceof elementKind)) {
    throw new PopupElementMissingError(`popup.html has no #${elementId}: rebuild the extension.`);
  }
  return element;
}

const mainSwitch = popupElement("switch", HTMLButtonElement);
const shopSwitches = SHOPS.map((shop) => ({
  shop,
  control: popupElement(`shop-${shop}`, HTMLInputElement),
}));
const countLine = popupElement("count", HTMLParagraphElement);
const shrunkSection = popupElement("shrunk-section", HTMLElement);
const shrunkList = popupElement("shrunk-list", HTMLUListElement);
const moreLine = popupElement("more", HTMLParagraphElement);
const forgetSection = popupElement("forget-section", HTMLElement);
const forgetButton = popupElement("forget", HTMLButtonElement);
const saidLine = popupElement("said", HTMLSpanElement);
const undoButton = popupElement("undo", HTMLButtonElement);

/** What was last forgotten, as storage held it, until the popup closes. */
let forgotten: Record<string, unknown> = {};

/** Everything the popup shows, read from storage. */
interface Stored {
  readonly settings: Settings;
  readonly products: readonly StoredProduct[];
}

/** Read the switches and every record from storage. */
async function readStored(): Promise<Stored> {
  const everything = await chrome.storage.local.get(null);
  const products = Object.entries(everything).flatMap(([key, value]): StoredProduct[] => {
    const record = key.startsWith(PRODUCT_KEY_PREFIX) ? recordFrom(value) : null;
    return record === null ? [] : [{ ...record, key }];
  });
  return { settings: settingsFrom(everything), products };
}

/** Draw one shrunk product: its title, a link to it, how it changed, and a way to forget it. */
function shrunkItem(line: ShrunkLine): HTMLLIElement {
  const link = document.createElement("a");
  link.href = line.address;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = line.title;
  const change = document.createElement("span");
  change.className = "change";
  change.textContent = line.change;
  const words = document.createElement("div");
  words.append(link, change);
  const forgetOne = document.createElement("button");
  forgetOne.type = "button";
  forgetOne.className = "quiet";
  forgetOne.textContent = "Forget";
  forgetOne.setAttribute("aria-label", `Forget ${line.title}`);
  forgetOne.addEventListener("click", () => run(() => forget([line.key], "Forgotten.")));
  const item = document.createElement("li");
  item.append(words, forgetOne);
  return item;
}

/** Read storage and draw the popup. */
async function draw(): Promise<void> {
  const { settings, products } = await readStored();
  const view = popupView(settings, products);
  mainSwitch.textContent = settings.isOn ? "On" : "Off";
  mainSwitch.setAttribute("aria-checked", String(settings.isOn));
  for (const { shop, control } of shopSwitches) {
    control.checked = !settings.shopsOff.includes(shop);
    control.disabled = !settings.isOn;
  }
  countLine.textContent = view.countText;
  shrunkList.replaceChildren(...view.shrunkLines.map(shrunkItem));
  shrunkSection.hidden = view.shrunkLines.length === 0;
  moreLine.textContent = view.moreText;
  moreLine.hidden = view.moreText === "";
  const canUndo = Object.keys(forgotten).length > 0;
  forgetButton.hidden = products.length === 0;
  undoButton.hidden = !canUndo;
  forgetSection.hidden = products.length === 0 && !canUndo;
}

/** Do something the shopper asked for, and say so when it can't be done. */
function run(action: () => Promise<void>): void {
  action().catch((error: unknown) => {
    console.error("Same Size could not reach its memory:", error);
    countLine.textContent = "Couldn’t reach what Same Size remembers. Close this and try again.";
  });
}

/** Forget some products, keeping them at hand for "Undo". */
async function forget(keys: string[], said: string): Promise<void> {
  forgotten = await chrome.storage.local.get(keys);
  await chrome.storage.local.remove(keys);
  await draw();
  saidLine.textContent = said;
  undoButton.focus();
}

mainSwitch.addEventListener("click", () =>
  run(async () => {
    const turnOn = mainSwitch.getAttribute("aria-checked") !== "true";
    await chrome.storage.local.set({ [SWITCH_KEY]: turnOn });
    await draw();
  }),
);

for (const { control } of shopSwitches) {
  control.addEventListener("change", () =>
    run(async () => {
      const shopsOff = shopSwitches
        .filter((shopSwitch) => !shopSwitch.control.checked)
        .map(({ shop }) => shop);
      await chrome.storage.local.set({ [SHOPS_OFF_KEY]: shopsOff });
      await draw();
    }),
  );
}

forgetButton.addEventListener("click", () =>
  run(async () => {
    const { products } = await readStored();
    await forget(
      products.map((product) => product.key),
      "Every size is forgotten.",
    );
  }),
);

undoButton.addEventListener("click", () =>
  run(async () => {
    await chrome.storage.local.set(forgotten);
    forgotten = {};
    await draw();
    saidLine.textContent = "Remembered again.";
    forgetButton.focus();
  }),
);

run(draw);
