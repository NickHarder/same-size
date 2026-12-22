/**
 * The built extension in Chromium, for the end-to-end test and the store images: launching it,
 * and reading its notice, whose closed shadow root the page (and Playwright) can't reach.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";

/** The built extension. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** A browser with the extension in it. */
export interface ExtensionBrowser {
  readonly context: BrowserContext;
  readonly extensionId: string;
}

/** Launch Chromium with the built extension and a new, empty profile. */
export async function launchWithExtension(
  options: { readonly deviceScaleFactor?: number } = {},
): Promise<ExtensionBrowser> {
  const context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "same-size-profile-")),
    {
      channel: "chromium",
      locale: "en-US",
      colorScheme: "light",
      ...options,
      args: [
        `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
        `--load-extension=${BUILT_EXTENSION_FOLDER}`,
      ],
    },
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  return { context, extensionId: new URL(worker.url()).host };
}

/** A node of the DevTools protocol's document. */
interface DomNode {
  readonly nodeName: string;
  readonly nodeValue?: string;
  readonly attributes?: readonly string[];
  readonly children?: readonly DomNode[];
  readonly shadowRoots?: readonly DomNode[];
}

/** Every node under a node, shadow roots included. */
function nodesUnder(node: DomNode): DomNode[] {
  return [node, ...[...(node.children ?? []), ...(node.shadowRoots ?? [])].flatMap(nodesUnder)];
}

/** The words of a node, a space between its parts, a stylesheet's left out. */
function wordsUnder(node: DomNode): string {
  if (node.nodeName === "STYLE") {
    return "";
  }
  return node.nodeName === "#text"
    ? (node.nodeValue ?? "")
    : [...(node.children ?? []), ...(node.shadowRoots ?? [])].map(wordsUnder).join(" ");
}

/** Read every notice on a page: its classes and its words. */
export async function noticesOn(page: Page): Promise<{ classes: string; words: string }[]> {
  const session = await page.context().newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    return nodesUnder(root)
      .filter((node) => node.nodeName === "SAME-SIZE-NOTICE")
      .map((host) => {
        const notice = nodesUnder(host).find((node) => node.attributes?.[1]?.startsWith("notice"));
        return {
          classes: notice?.attributes?.[1] ?? "",
          words: wordsUnder(host).replace(/\s+/g, " ").trim(),
        };
      });
  } finally {
    await session.detach();
  }
}

/** Wait for a page's notice and read it. */
export async function noticeOn(page: Page): Promise<{ classes: string; words: string }> {
  await page.locator("same-size-notice").waitFor({ timeout: 10_000 });
  const [notice] = await noticesOn(page);
  if (notice === undefined) {
    throw new Error("the notice left the page while it was being read");
  }
  return notice;
}
