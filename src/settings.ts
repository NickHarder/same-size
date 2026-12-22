/**
 * The switches: whether Same Size works at all, and on which shops. Kept in `chrome.storage.local`;
 * read by the content script, written by the popup. Off, it neither shows a notice nor remembers a
 * size.
 */
import { SHOPS, type Shop } from "./product-page.ts";

/** The key the main switch is kept under. */
export const SWITCH_KEY = "sameSizeIsOn";

/** The key the list of shops turned off is kept under. */
export const SHOPS_OFF_KEY = "sameSizeShopsOff";

/** The switches, as read. */
export interface Settings {
  readonly isOn: boolean;
  readonly shopsOff: readonly Shop[];
}

/**
 * Read the stored switches: everything is on unless it was turned off.
 *
 * @param stored - What storage holds, by key.
 * @returns The switches.
 */
export function settingsFrom(stored: Readonly<Record<string, unknown>>): Settings {
  const storedShopsOff = stored[SHOPS_OFF_KEY];
  return {
    isOn: stored[SWITCH_KEY] !== false,
    shopsOff: Array.isArray(storedShopsOff)
      ? SHOPS.filter((shop) => storedShopsOff.includes(shop))
      : [],
  };
}

/** Say whether Same Size works on a shop. */
export function isOnAt(settings: Settings, shop: Shop): boolean {
  return settings.isOn && !settings.shopsOff.includes(shop);
}
