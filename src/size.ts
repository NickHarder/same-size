/**
 * Package sizes read from a product's own words ("Cheerios Cereal, 18 oz", "Pack of 6, 12 fl oz
 * cans", "Bounty Paper Towels, 12 Double Rolls"), turned into one number in a base unit so two
 * visits can be compared: grams for weight, millilitres for volume, items for counts.
 *
 * It fails quiet: a title that names two different sizes of one kind, with no pack to explain
 * them, gives no size, and Same Size then says nothing rather than something wrong.
 */

/** What a size measures. */
export type SizeDimension = "weight" | "volume" | "count";

/** A package size, in a base unit, with the words it was read from. */
export interface PackageSize {
  readonly dimension: SizeDimension;
  /** Grams, millilitres or items. */
  readonly baseQuantity: number;
  /** The size as the shop wrote it, for the notice: "18 oz", "6 x 12 fl oz". */
  readonly shownAs: string;
}

/** One unit the shops write, what it measures and how many base units it is. */
interface UnitWord {
  readonly pattern: string;
  readonly dimension: SizeDimension;
  readonly baseUnitsEach: number;
}

/**
 * The units, longest spelling first so "fl oz" is read before "oz". Fluid ounces are US fluid
 * ounces, since the shops are US shops.
 */
const UNIT_WORDS: readonly UnitWord[] = [
  { pattern: "fl\\.? ?oz\\.?|fluid ounces?", dimension: "volume", baseUnitsEach: 29.5735 },
  { pattern: "oz\\.?|ounces?", dimension: "weight", baseUnitsEach: 28.3495 },
  { pattern: "lbs?\\.?|pounds?", dimension: "weight", baseUnitsEach: 453.592 },
  { pattern: "kg|kilograms?", dimension: "weight", baseUnitsEach: 1000 },
  { pattern: "mg|milligrams?", dimension: "weight", baseUnitsEach: 0.001 },
  { pattern: "g|grams?|gr", dimension: "weight", baseUnitsEach: 1 },
  { pattern: "ml|millilit(?:er|re)s?", dimension: "volume", baseUnitsEach: 1 },
  { pattern: "l|lit(?:er|re)s?|ltr", dimension: "volume", baseUnitsEach: 1000 },
  { pattern: "gal(?:lon)?s?", dimension: "volume", baseUnitsEach: 3785.41 },
  { pattern: "qt|quarts?", dimension: "volume", baseUnitsEach: 946.353 },
  { pattern: "pt|pints?", dimension: "volume", baseUnitsEach: 473.176 },
  {
    pattern:
      "ct|count|pcs|pieces?|sheets?|rolls?|double rolls?|mega rolls?|pods?|tablets?|capsules?|bags?|wipes?|diapers?|bars?|sticks?|k-cups?|cups?",
    dimension: "count",
    baseUnitsEach: 1,
  },
];

/** A number as shops write one: "18", "1.5", "12,5" is not used by US shops. */
const NUMBER = "(\\d+(?:\\.\\d+)?|\\.\\d+)";

/** "18 oz", "1.5-lb", "12 fl. oz": a number and a unit, the unit not running into a word. */
const MEASURE_PATTERN = new RegExp(
  `${NUMBER}\\s?-?\\s?(${UNIT_WORDS.map((unitWord) => unitWord.pattern).join("|")})(?![a-z])`,
  "gi",
);

/** "Pack of 6", "6-Pack", "6 Pack", "Case of 24", "12 x 12 fl oz", "6/12 oz". */
const PACK_PATTERNS: readonly RegExp[] = [
  /\b(?:pack|case|box|set|bundle) of (\d+)\b/i,
  /\b(\d+)[ -]?(?:pack|pk|ct pack|count pack)\b/i,
  /\b(\d+)\s?(?:x|×|\/)\s?(?=\d)/i,
];

/** Find the unit word a unit as written belongs to. */
function unitWordOf(writtenUnit: string): UnitWord | undefined {
  return UNIT_WORDS.find((unitWord) =>
    new RegExp(`^(?:${unitWord.pattern})$`, "i").test(writtenUnit),
  );
}

/** Read how many packages a pack holds, or 1 when the words name no pack. */
function packCountOf(words: string): number {
  for (const packPattern of PACK_PATTERNS) {
    const packMatch = packPattern.exec(words);
    const packCount = packMatch?.[1] === undefined ? Number.NaN : Number(packMatch[1]);
    if (Number.isInteger(packCount) && packCount > 1 && packCount <= 500) {
      return packCount;
    }
  }
  return 1;
}

/** One measure found in the words. */
interface FoundMeasure {
  readonly unitWord: UnitWord;
  readonly baseQuantity: number;
  readonly written: string;
}

/**
 * Read the package size from a product's words.
 *
 * Weight and volume win over a count ("18 oz, 2 count" is 18 oz a box, sold two together), and a
 * pack multiplies the size of one package. When the words hold two different sizes of the same
 * kind and no pack, the size is unknown.
 *
 * @param productWords - The product's title, with its chosen size if the page names one.
 * @returns The size, or null when it cannot be read with confidence.
 */
export function packageSizeOf(productWords: string): PackageSize | null {
  const words = productWords.replace(/\s+/g, " ");
  const foundMeasures: FoundMeasure[] = [];
  for (const measureMatch of words.matchAll(MEASURE_PATTERN)) {
    const quantity = Number(measureMatch[1]);
    const unitWord = unitWordOf(measureMatch[2] ?? "");
    if (unitWord !== undefined && Number.isFinite(quantity) && quantity > 0) {
      foundMeasures.push({
        unitWord,
        baseQuantity: quantity * unitWord.baseUnitsEach,
        written: measureMatch[0].trim(),
      });
    }
  }
  const measuredOnes = foundMeasures.filter((found) => found.unitWord.dimension !== "count");
  const chosenKind = measuredOnes.length > 0 ? measuredOnes : foundMeasures;
  const firstFound = chosenKind[0];
  if (firstFound === undefined) {
    return null;
  }
  const sameKind = chosenKind.filter(
    (found) => found.unitWord.dimension === firstFound.unitWord.dimension,
  );
  const hasDifferentSizes = sameKind.some(
    (found) =>
      Math.abs(found.baseQuantity - firstFound.baseQuantity) > firstFound.baseQuantity * 0.02,
  );
  const packCount = firstFound.unitWord.dimension === "count" ? 1 : packCountOf(words);
  if (hasDifferentSizes && packCount === 1) {
    return null;
  }
  const size: PackageSize = {
    dimension: firstFound.unitWord.dimension,
    baseQuantity: firstFound.baseQuantity * packCount,
    shownAs: packCount > 1 ? `${packCount} x ${firstFound.written}` : firstFound.written,
  };
  return size;
}

/** How a unit price is shown: per ounce or fluid ounce, as US shelves do, or per item. */
export interface UnitPrice {
  readonly centsPerUnit: number;
  readonly unitName: "oz" | "fl oz" | "item";
}

/**
 * Work out the price per ounce, fluid ounce or item.
 *
 * @param priceCents - The price paid, in cents.
 * @param size - The package size.
 * @returns The unit price, in cents.
 */
export function unitPriceOf(priceCents: number, size: PackageSize): UnitPrice {
  const unitsInPackage =
    size.dimension === "weight"
      ? size.baseQuantity / 28.3495
      : size.dimension === "volume"
        ? size.baseQuantity / 29.5735
        : size.baseQuantity;
  const unitName =
    size.dimension === "weight" ? "oz" : size.dimension === "volume" ? "fl oz" : "item";
  return { centsPerUnit: priceCents / unitsInPackage, unitName };
}
