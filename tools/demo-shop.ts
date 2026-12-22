/**
 * A made-up shop's product page, for the store images and the promo videos: an invented shop and
 * an invented cereal, never a real shop's look or listing. Only the names of its title, price and
 * department trail are Walmart's, so the real extension reads it when it is served at a Walmart
 * address.
 */

/** A size the made-up cereal is sold at. */
export interface DemoProduct {
  readonly name: string;
  readonly size: string;
  readonly price: string;
}

/** The invented cereal, at the size it was and the size it became, for one price. */
export const DEMO_NAME = "Morning Acre Oat Rings";
export const DEMO_PRICE = "$4.99";
export const DEMO_SIZE_BEFORE = "18 oz";
export const DEMO_SIZE_NOW = "16.3 oz";

/**
 * The invented cereal's box, drawn as vectors.
 *
 * @param sizeWords - The size printed on its front.
 * @returns An SVG, 200 by 280.
 */
export function cerealBoxSvg(sizeWords: string): string {
  const rings = [
    [62, 178],
    [96, 166],
    [132, 176],
    [78, 204],
    [116, 200],
    [148, 206],
    [98, 228],
    [60, 226],
    [134, 230],
  ]
    .map(
      ([x, y]) =>
        `<circle cx="${Number(x) - 12}" cy="${Number(y) - 12}" r="11" fill="none" stroke="#d99a3d" stroke-width="8"/>`,
    )
    .join("");
  return `<svg viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cereal box">
    <path d="M12 14h152v256H12z" fill="#e8b84b"/>
    <path d="M164 14l24 12v232l-24 12z" fill="#b98a26"/>
    <path d="M12 14l24-10h150l2 22-24-12z" fill="#f3d078"/>
    <path d="M12 60h152v62H12z" fill="#7a3b1d"/>
    <text x="88" y="87" font-size="21" font-weight="800" fill="#fff" text-anchor="middle">Morning Acre</text>
    <text x="88" y="111" font-size="18" font-weight="700" fill="#f3d078" text-anchor="middle">OAT RINGS</text>
    <ellipse cx="88" cy="190" rx="66" ry="50" fill="#fff6df"/>
    ${rings}
    <text x="24" y="260" font-size="13" font-weight="700" fill="#4c2410" class="net-weight">NET WT ${sizeWords.toUpperCase()}</text>
  </svg>`;
}

/**
 * The product page: wide with the box beside its words, or stacked on a narrow window.
 *
 * @param product - What it sells.
 * @param fontFaceCss - The family's pinned font, so the page looks the same on every computer.
 * @returns The page's HTML.
 */
export function demoProductPage(product: DemoProduct, fontFaceCss: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${product.name}</title><style>
    ${fontFaceCss}
    * { box-sizing: border-box; }
    body { margin: 0; background: #fff; color: #20242c; font: 15px/1.45 "Family Inter", sans-serif; }
    .listing { display: grid; grid-template-columns: 200px 1fr; gap: 26px; padding: 24px; height: 328px; align-content: start; }
    .picture svg { display: block; width: 100%; }
    nav { font-size: 12px; margin-bottom: 8px; }
    nav a { color: #5d6470; text-decoration: none; }
    h1 { margin: 0; font-size: 22px; line-height: 1.25; }
    .price { display: block; margin: 12px 0; font-size: 30px; font-weight: 800; }
    button { font: inherit; font-weight: 700; color: #fff; background: #2f6b4a; border: 0; border-radius: 999px; padding: 11px 26px; }
    @media (max-width: 480px) {
      .listing { grid-template-columns: 1fr; gap: 14px; height: 532px; padding: 20px; }
      .picture { width: 172px; margin: 0 auto; }
    }
  </style></head><body><main class="listing">
    <div class="picture">${cerealBoxSvg(product.size)}</div>
    <div><nav aria-label="breadcrumb"><a href="#">Food</a> / <a href="#">Breakfast</a> / <a href="#">Cereal</a></nav>
      <h1 id="main-title">${product.name}, ${product.size}</h1>
      <span class="price" itemprop="price">${product.price}</span>
      <button type="button">Add to cart</button></div>
  </main></body></html>`;
}
