/**
 * The toolbar popup: the switch, how many products Same Size remembers, the ones that got smaller,
 * and a way to forget every size. What it says comes from `popup-view.ts`.
 */
import { PRODUCT_KEY_PREFIX, type ProductRecord, recordFrom } from "./memory.ts";
import { popupView } from "./popup-view.ts";
import { isOnFrom, SWITCH_KEY } from "./settings.ts";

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

const switchControl = popupElement("switch", HTMLButtonElement);
const countLine = popupElement("count", HTMLParagraphElement);
const shrunkSection = popupElement("shrunk-section", HTMLElement);
const shrunkList = popupElement("shrunk-list", HTMLUListElement);
const forgetSection = popupElement("forget-section", HTMLElement);
const forgetButton = popupElement("forget", HTMLButtonElement);
const forgetConfirmButton = popupElement("forget-confirm", HTMLButtonElement);
const saidLine = popupElement("said", HTMLParagraphElement);

/** Read the switch and every record from storage. */
async function readStored(): Promise<{ isOn: boolean; records: ProductRecord[] }> {
  const everything = await chrome.storage.local.get(null);
  const records = Object.entries(everything)
    .filter(([key]) => key.startsWith(PRODUCT_KEY_PREFIX))
    .map(([, value]) => recordFrom(value))
    .filter((record): record is ProductRecord => record !== null);
  return { isOn: isOnFrom(everything[SWITCH_KEY]), records };
}

/** Read storage and draw the popup. */
async function draw(): Promise<void> {
  const { isOn, records } = await readStored();
  const view = popupView(isOn, records);
  switchControl.textContent = view.switchText;
  switchControl.setAttribute("aria-checked", view.isOn ? "true" : "false");
  countLine.textContent = view.countText;
  shrunkList.replaceChildren(
    ...view.shrunkLines.map((line) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = line.address;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = line.title;
      const change = document.createElement("span");
      change.className = "change";
      change.textContent = line.change;
      item.append(link, change);
      return item;
    }),
  );
  shrunkSection.hidden = view.shrunkLines.length === 0;
  forgetSection.hidden = !view.hasMemory && saidLine.textContent === "";
}

switchControl.addEventListener("click", () => {
  const turnOn = switchControl.getAttribute("aria-checked") !== "true";
  void chrome.storage.local.set({ [SWITCH_KEY]: turnOn }).then(draw);
});

forgetButton.addEventListener("click", () => {
  forgetConfirmButton.hidden = false;
  forgetConfirmButton.focus();
});

forgetConfirmButton.addEventListener("click", () => {
  void (async () => {
    const everything = await chrome.storage.local.get(null);
    const productKeys = Object.keys(everything).filter((key) => key.startsWith(PRODUCT_KEY_PREFIX));
    await chrome.storage.local.remove(productKeys);
    forgetConfirmButton.hidden = true;
    saidLine.textContent = "Every size is forgotten.";
    await draw();
  })();
});

draw().catch((error: unknown) => {
  console.error("Same Size could not read its memory:", error);
  countLine.textContent = "Couldn't read what Same Size remembers. Try reopening.";
});
