/**
 * The switch: whether Same Size reads product pages at all. Kept in `chrome.storage.local`; read by
 * the content script, written by the popup. Off, it neither shows a notice nor remembers a size.
 */

/** The key the switch is kept under. */
export const SWITCH_KEY = "sameSizeIsOn";

/**
 * Read the stored switch: on unless it was turned off.
 *
 * @param storedValue - What storage holds under the switch's key.
 * @returns Whether Same Size is on.
 */
export function isOnFrom(storedValue: unknown): boolean {
  return storedValue !== false;
}
