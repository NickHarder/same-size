/**
 * Package sizes read from a product's own words ("Cheerios Cereal, 18 oz", "Pack of 6, 12 fl oz
 * cans", "12 Double Rolls"), turned into one number in a base unit so two visits can be compared:
 * grams for weight, millilitres for volume, items for counts.
 *
 * It fails quiet: words that name two different sizes of one kind, with nothing to explain them,
 * give no size, and Same Size then says nothing rather than something wrong.
 */

/** What a size measures. */
export type SizeDimension = "weight" | "volume" | "count";

/** A package size, in a base unit, with the words it was read from. */
export interface PackageSize {
  readonly dimension: SizeDimension;
  /** Grams, millilitres or items. */
  readonly baseQuantity: number;
  /**
   * A count written beside the size, or null. "1 oz, 18 Count" is eighteen bags of 1 oz, but
   * "12 oz, 12 Count" is twelve treats in 12 oz: the words don't say which, so the count is kept
   * apart, and no unit price is worked out.
   */
  readonly countBeside: number | null;
  /**
   * What the price pays for, in the same base unit, or null when the words leave it open. The
   * shop's own unit price settles it where the page prints one (`settledByShelf`).
   */
  readonly pricedQuantity: number | null;
  /** The size as the shop wrote it, for the notice: "18 oz", "6 x 12 fl oz", "1 oz, 18 Count". */
  readonly shownAs: string;
}

/** One unit the shops write, what it measures and how many base units it is. */
interface UnitWord {
  readonly pattern: string;
  readonly dimension: SizeDimension;
  readonly baseUnitsEach: number;
}

/** Grams in an ounce, and millilitres in a US fluid ounce: the shops are US shops. */
const GRAMS_PER_OUNCE = 28.3495;
const MILLILITRES_PER_FLUID_OUNCE = 29.5735;

/**
 * The units, longest spelling first so "fl oz" is read before "oz". Milligrams are left out: on a
 * package they are a strength ("200 mg, 300 tablets"), never its size. So are cups and pieces,
 * which describe a coffee maker or a dinner set far more often than a package.
 */
const UNIT_WORDS: readonly UnitWord[] = [
  {
    pattern: "fl\\.? ?oz\\.?|fluid ounces?",
    dimension: "volume",
    baseUnitsEach: MILLILITRES_PER_FLUID_OUNCE,
  },
  { pattern: "oz\\.?|ounces?", dimension: "weight", baseUnitsEach: GRAMS_PER_OUNCE },
  { pattern: "lbs?\\.?|pounds?", dimension: "weight", baseUnitsEach: 453.592 },
  { pattern: "kg|kilograms?", dimension: "weight", baseUnitsEach: 1000 },
  { pattern: "g|grams?|gr", dimension: "weight", baseUnitsEach: 1 },
  { pattern: "ml|millilit(?:er|re)s?", dimension: "volume", baseUnitsEach: 1 },
  { pattern: "l|lit(?:er|re)s?|ltr", dimension: "volume", baseUnitsEach: 1000 },
  { pattern: "gal(?:lon)?s?", dimension: "volume", baseUnitsEach: 3785.41 },
  { pattern: "qts?|quarts?", dimension: "volume", baseUnitsEach: 946.353 },
  { pattern: "pt|pints?", dimension: "volume", baseUnitsEach: 473.176 },
  {
    // Eggs: "1dz", "1.5 dz", "1 Dozen".
    pattern: "dz|dozen",
    dimension: "count",
    baseUnitsEach: 12,
  },
  {
    pattern:
      "ct|count|sheets?|(?:[a-z]+ ){0,2}rolls?|pods?|pacs|tablets?|capsules?|caplets?|softgels?|gummies|bags?|wipes?|diapers?|bars?|sticks?|treats?|k-cups?|pouches|tabs?|refills?",
    dimension: "count",
    baseUnitsEach: 1,
  },
];

/** The unit words alone, each matched whole, to find which one a written unit is. */
const WHOLE_UNIT_WORDS = UNIT_WORDS.map((unitWord) => ({
  unitWord,
  whole: new RegExp(`^(?:${unitWord.pattern})$`, "i"),
}));

/** A number as shops write one, not running on from another number or a word: "18", "1.5", ".5". */
const NUMBER = "(?<![\\d.a-z$])(\\d+(?:\\.\\d+)?|\\.\\d+)";

/** Every unit, as one alternative. */
const ANY_UNIT = UNIT_WORDS.map((unitWord) => unitWord.pattern).join("|");

/** "18 oz", "1.5-lb", "12 fl. oz": a number and a unit, the unit not running into a word. */
const MEASURE_PATTERN = new RegExp(`${NUMBER}\\s?-?\\s?(${ANY_UNIT})(?![a-z])`, "gi");

/**
 * Words that hold a number and a unit but aren't the package's size, taken out before reading:
 * the weight a diaper fits ("22-37 lbs", "27+ lbs", "up to 50 lb"), what a serving holds ("20g
 * protein"), what a roll is said to be worth ("= 24 Regular Rolls"), and mobile networks ("5G").
 */
const NOT_THE_SIZE: readonly RegExp[] = [
  /(?<!size )(?<![\d.a-z])\d+(?:\.\d+)?\s?(?:lbs?\.?|pounds?|kg)?\s?(?:-|–|to)\s?\d+(?:\.\d+)?\s?(?:lbs?\.?|pounds?|kg)(?![a-z])/gi,
  /\d+(?:\.\d+)?\s?(?:\+|and up)\s?(?:lbs?\.?|pounds?|kg)(?![a-z])/gi,
  /\d+(?:\.\d+)?\s?(?:lbs?\.?|pounds?|kg)\s?(?:\+|and up|and over|capacity)/gi,
  /\b(?:up to|over|under|for|holds|supports)\s\d+(?:\.\d+)?\s?(?:lbs?\.?|pounds?|kg)(?![a-z])/gi,
  /(?<![\d.])[1-6]?\d\s?g\s(?:[a-z-]+\s){0,3}protein\b/gi,
  /\d+(?:\.\d+)?\s?(?:g|grams?)\s(?:of\s)?(?:plant\s|whey\s|net\s|total\s|added\s)?(?:protein|fib(?:er|re)|sugars?|carbs?|collagen|whole grains?|fat)\b/gi,
  /=\s?\d+\s(?:[a-z]+\s){0,2}rolls?\b/gi,
  /(?<![\d.])[2-6]G\b/g,
];

/** A range of any unit, "12-15 ct": no one size. */
const RANGE_OF_UNITS = new RegExp(
  `(?<![\\d.a-z])\\d+(?:\\.\\d+)?(?:-|–| to )\\d+(?:\\.\\d+)?\\s?(?:${ANY_UNIT})(?![a-z])`,
  "gi",
);

/** What any range has. Chrome compiles a pattern on first use, and the ones with units are slow. */
const MAYBE_A_RANGE = /\d(?:-|–| to )\d/i;

/** Bags sold by the bag: the gallons they hold are not what is in the package. */
const BAGS_BY_VOLUME =
  /\b(?:trash|garbage|kitchen|storage|freezer|lawn|leaf|contractor|drawstring|waste)\b.*\bbags?\b/i;

/** "Pack of 6", "Case of 24", "6-Pack", "12pk", "24 Bottles", "12 x 12 fl oz". */
const PACK_PATTERNS: readonly { readonly hint?: RegExp; readonly pattern: RegExp }[] = [
  {
    hint: /(?:pack|case|box|set|bundle) of \d/i,
    pattern: new RegExp(
      `\\b(?:pack|case|box|set|bundle) of (\\d+)(?![\\d.]|\\s?-?\\s?(?:${ANY_UNIT})(?![a-z]))`,
      "i",
    ),
  },
  { pattern: /(?<![\d.])(\d+)[ -]?(?:pack|pk|packs)\b/i },
  { pattern: /(?<![\d.])(\d+) (?:cans|bottles)\b/i },
  {
    hint: /\d\s?[x×]\s?[\d.]/i,
    pattern: new RegExp(
      `(?<![\\d.])(\\d+)\\s?[x×]\\s?(?=[\\d.]+\\s?-?\\s?(?:${ANY_UNIT})(?![a-z]))`,
      "i",
    ),
  },
];

/** "7.76oz/4pk": Target writes the whole package first, so the four are already in the weight. */
const PACK_AFTER_WHOLE = /(?<=\d\s?(?:oz|lbs?|g|ml|l)\s?\/\s?)(\d+)\s?(?:pk|pack)\b/gi;

/** "378ct - 9pk": the shops write this for the whole and for each pack, so it is not multiplied. */
const PACK_AFTER_COUNT = /\d\s?ct\s?(?:-|\/|,)?\s?\d+\s?pk\b/i;

/** "60 Count (6 Packs of 10)": the packs and what each holds. */
const PACKS_OF_COUNT = /(?<![\d.])(\d+) packs? of (\d+)(?![\d.])/i;

/**
 * "11 Packs, 704 Wipes" and "8-Pack (640 Count)": the shops write the whole count beside the packs
 * it comes in far more often than what each holds, and nothing says which.
 */
const PACKS_BESIDE_COUNT =
  /(?<![\d.])\d+(?: packs\b(?! of)|[ -]?(?:pack|pk) ?\(\d+ (?:ct|count|wipes?)\b)/i;

/** "(24) 5.5 oz Cans": how many, in brackets before the size of one. */
const PACK_IN_BRACKETS = /\((\d{1,3})\)\s?(?=[\d.]+\s?-?\s?(?:fl|oz|ounce|lb|g|ml)\b)/gi;

/** "40oz x2", "16.9oz*2": how many, after the size of one. */
const PACK_AFTER_SIZE =
  /(?<=\d\s?-?\s?(?:oz|ounces?|lbs?|g|ml|l)\.?\s?)[x×*]\s?(\d{1,3})(?![\d.]|\s?-?\s?(?:fl|oz|ounce|lb|g|ml)\b)/gi;

/** The most a title can say, in letters: a shop's title is shorter, and a hostile page's is cut. */
const LONGEST_WORDS = 600;

/** Two quantities within this share of each other are one, written two ways ("18 oz (510 g)"). */
const SAME_QUANTITY_TOLERANCE = 0.02;

/** Say whether two quantities are one, rounded. */
function isSameQuantity(first: number, second: number): boolean {
  return Math.abs(first - second) <= first * SAME_QUANTITY_TOLERANCE;
}

/** Put a title's numbers in one form: "1,000" is 1000, "1/2 gal" and "half gallon" are 0.5 gal. */
function plainWords(productWords: string): string {
  return productWords
    .slice(0, LONGEST_WORDS)
    .replace(/[\s\u200b]+/g, " ")
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(
      /(?<![\d/.])(?:(\d+)[ -])?([1-7])\/([2-8])(?=\s?-?\s?(?:gal|lb|pound|pint|quart|oz|ounce))/gi,
      (written, whole, top, bottom) =>
        Number(top) < Number(bottom)
          ? String(Number(whole ?? 0) + Number(top) / Number(bottom))
          : written,
    )
    .replace(/\bhalf[ -](?=gal)/gi, "0.5 ")
    .replace(PACK_AFTER_WHOLE, "$1ct")
    .replace(PACK_IN_BRACKETS, "$1 x ")
    .replace(PACK_AFTER_SIZE, " (Pack of $1)")
    .replace(/(\d)[x×](?=\d+ ?(?:ct|count)\b)/gi, "$1 x ")
    .replace(/\btwin[ -]pack\b/gi, "2 Pack")
    .replace(/\btriple[ -]pack\b/gi, "3 Pack");
}

/** Read how many packages a pack holds, or 1 when the words name no pack. */
function packCountOf(words: string): number {
  for (const { hint, pattern } of PACK_PATTERNS) {
    const packCount =
      hint === undefined || hint.test(words) ? Number(pattern.exec(words)?.[1]) : Number.NaN;
    if (Number.isInteger(packCount) && packCount > 1 && packCount <= 500) {
      return packCount;
    }
  }
  return 1;
}

/** One measure found in the words. */
interface FoundMeasure {
  readonly dimension: SizeDimension;
  readonly baseQuantity: number;
  readonly written: string;
}

/** Find every measure in the words, a pound-and-ounces pair ("1 lb 4 oz") as one. */
function measuresIn(words: string): FoundMeasure[] {
  const found: FoundMeasure[] = [];
  let previousEnd = -1;
  let previousUnit = "";
  for (const measureMatch of words.matchAll(MEASURE_PATTERN)) {
    const quantity = Number(measureMatch[1]);
    const unit = measureMatch[2] ?? "";
    const unitWord = WHOLE_UNIT_WORDS.find(({ whole }) => whole.test(unit))?.unitWord;
    if (unitWord === undefined || !Number.isFinite(quantity) || quantity <= 0) {
      continue;
    }
    const measure: FoundMeasure = {
      dimension: unitWord.dimension,
      baseQuantity: quantity * unitWord.baseUnitsEach,
      written: measureMatch[0].trim(),
    };
    const between = previousEnd < 0 ? "" : words.slice(previousEnd, measureMatch.index);
    const pounds = found.at(-1);
    if (
      pounds !== undefined &&
      /^(?:lb|pound)/i.test(previousUnit) &&
      /^(?:oz|ounce)/i.test(unit) &&
      quantity < 16 &&
      /^,? ?$/.test(between)
    ) {
      found[found.length - 1] = {
        dimension: "weight",
        baseQuantity: pounds.baseQuantity + measure.baseQuantity,
        written: `${pounds.written} ${measure.written}`,
      };
    } else {
      found.push(measure);
    }
    previousEnd = measureMatch.index + measureMatch[0].length;
    previousUnit = unit;
  }
  return found;
}

/** Say whether measures are one package's size and that of a whole pack of them, and no other. */
function isWholeAndPart(
  measures: readonly FoundMeasure[],
  part: number,
  packCount: number,
): boolean {
  return (
    packCount > 1 &&
    measures.every(
      ({ baseQuantity }) =>
        isSameQuantity(part, baseQuantity) || isSameQuantity(part * packCount, baseQuantity),
    )
  );
}

/** Say whether a count is of rolls, whose sheets are counted apart. */
function isRolls(measure: FoundMeasure): boolean {
  return /rolls?$/i.test(measure.written);
}

/**
 * Read a count: "81 Count", "12 Mega Rolls", or rolls with their sheets, which is where paper
 * shrinks ("12 Rolls, 1000 Sheets per Roll" is 12,000 sheets).
 */
function countSizeOf(counts: readonly FoundMeasure[], words: string): PackageSize | null {
  const rolls = counts.find(isRolls);
  const sheets = counts.find((measure) => /sheets?$/i.test(measure.written));
  if (rolls !== undefined && sheets !== undefined) {
    const isPerRoll = /sheets? ?(?:per|\/|a|each) ?(?:roll)?/i.test(words);
    return {
      dimension: "count",
      baseQuantity: isPerRoll ? rolls.baseQuantity * sheets.baseQuantity : rolls.baseQuantity,
      countBeside: isPerRoll ? null : sheets.baseQuantity,
      pricedQuantity: isPerRoll ? rolls.baseQuantity * sheets.baseQuantity : null,
      shownAs: isPerRoll
        ? `${rolls.written} of ${sheets.written}`
        : `${rolls.written}, ${sheets.written}`,
    };
  }
  const packCount = packCountOf(words);
  const first = counts[0];
  if (first === undefined) {
    // "24 Pack Cans", with no size of a can.
    return packCount > 1
      ? {
          dimension: "count",
          baseQuantity: packCount,
          countBeside: null,
          pricedQuantity: packCount,
          shownAs: `${packCount} Pack`,
        }
      : null;
  }
  if (counts.some((measure) => !isSameQuantity(first.baseQuantity, measure.baseQuantity))) {
    // "600 Count (100 Count 6-Pack)" names the whole and the part.
    const part = counts.reduce((least, one) =>
      one.baseQuantity < least.baseQuantity ? one : least,
    );
    return isWholeAndPart(counts, part.baseQuantity, packCount)
      ? {
          dimension: "count",
          baseQuantity: part.baseQuantity * packCount,
          countBeside: null,
          pricedQuantity: part.baseQuantity * packCount,
          shownAs: `${packCount} x ${part.written}`,
        }
      : null;
  }
  const packsOfCount = PACKS_OF_COUNT.exec(words);
  const isWholeOfPacks =
    packsOfCount !== null &&
    Number(packsOfCount[1]) * Number(packsOfCount[2]) === first.baseQuantity;
  const isPackBeside = PACK_AFTER_COUNT.test(words) || PACKS_BESIDE_COUNT.test(words);
  if (packCount > 1 && !isWholeOfPacks && isPackBeside) {
    return {
      dimension: "count",
      baseQuantity: first.baseQuantity,
      countBeside: packCount,
      pricedQuantity: null,
      shownAs: `${first.written}, ${packCount} pack`,
    };
  }
  // "12 Count Pack" and "12 Bars, Pack of 12" name one number twice.
  const packs = isWholeOfPacks || packCount === first.baseQuantity ? 1 : packCount;
  return {
    dimension: "count",
    baseQuantity: first.baseQuantity * packs,
    countBeside: null,
    pricedQuantity: first.baseQuantity * packs,
    shownAs: packs > 1 ? `${packs} x ${first.written}` : first.written,
  };
}

/**
 * Read the package size from a product's words.
 *
 * Weight and volume win over a count, and a pack multiplies the size of one package. When the
 * words hold two different sizes of the same kind and nothing explains them, the size is unknown.
 *
 * @param productWords - The product's title, or the size chosen on its page.
 * @returns The size, or null when it cannot be read with confidence.
 */
export function packageSizeOf(productWords: string): PackageSize | null {
  const plain = plainWords(productWords);
  if (!/\d/.test(plain)) {
    return null;
  }
  const words = NOT_THE_SIZE.reduce(
    (kept, notTheSize) => kept.replace(notTheSize, " "),
    MAYBE_A_RANGE.test(plain) ? plain.replace(RANGE_OF_UNITS, " ") : plain,
  );
  const found = measuresIn(words);
  const counts = found.filter((measure) => measure.dimension === "count");
  const measured = found.filter((measure) => measure.dimension !== "count");
  const isBags = counts.length > 0 && BAGS_BY_VOLUME.test(words);
  const first = isBags ? undefined : measured[0];
  if (first === undefined) {
    return countSizeOf(counts, words);
  }
  const ofOneKind = measured.filter((measure) => measure.dimension === first.dimension);
  const smallest = Math.min(...ofOneKind.map((measure) => measure.baseQuantity));
  const isOneSize = ofOneKind.every((measure) =>
    isSameQuantity(first.baseQuantity, measure.baseQuantity),
  );
  // "6 Pack, 12 oz (72 oz total)" and "4 oz, 8 bars, 32 oz" name the whole and the part; any other
  // pair is not explained.
  const packCount = isOneSize
    ? packCountOf(words)
    : [packCountOf(words), ...counts.map((count) => count.baseQuantity)].find((packs) =>
        isWholeAndPart(ofOneKind, smallest, packs),
      );
  if (packCount === undefined) {
    return null;
  }
  const part = ofOneKind.find((measure) => isSameQuantity(smallest, measure.baseQuantity)) ?? first;
  const besides = counts.filter((count) => count.baseQuantity !== packCount);
  const beside = besides[0];
  const isOneCount = besides.every((count) => count.baseQuantity === beside?.baseQuantity);
  const packedAs = packCount > 1 ? `${packCount} x ${part.written}` : part.written;
  const hasBeside = beside !== undefined && isOneCount && beside.baseQuantity > 1;
  return {
    dimension: part.dimension,
    baseQuantity: part.baseQuantity * packCount,
    countBeside: hasBeside ? beside.baseQuantity : null,
    pricedQuantity: hasBeside ? null : part.baseQuantity * packCount,
    shownAs: hasBeside ? `${packedAs}, ${beside.written}` : packedAs,
  };
}

/** How a unit price is shown, as US shelves do. */
export interface UnitPrice {
  readonly centsPerUnit: number;
  readonly unitName: "oz" | "fl oz" | "item" | "100 sheets";
}

/** How many base units a unit price is for: an ounce, a fluid ounce, one item. */
const BASE_UNITS_PRICED: Readonly<Record<SizeDimension, number>> = {
  weight: GRAMS_PER_OUNCE,
  volume: MILLILITRES_PER_FLUID_OUNCE,
  count: 1,
};

/** The shop's own units for a unit price: the kind it measures, and ours to one of them. */
const SHELF_UNITS: Readonly<Record<string, readonly [kind: "ounces" | "items", ours: number]>> = {
  ounce: ["ounces", 1],
  "fluid ounce": ["ounces", 1],
  "fl oz": ["ounces", 1],
  oz: ["ounces", 1],
  pound: ["ounces", 16],
  lb: ["ounces", 16],
  count: ["items", 1],
  "100 count": ["items", 100],
  "100 sheets": ["items", 100],
};

/** How far a unit price may be from the shop's, which is rounded to a cent. */
const SHELF_TOLERANCE = 0.06;
const SHELF_ROUNDING_CENTS = 0.6;

/**
 * Check a size against the unit price the shop itself prints, "($0.24 / ounce)". It settles what
 * the words leave open ("1 oz, 40 Count" is 40 oz), and where no reading of the words gives the
 * shop's price, no unit price is shown: Same Size never contradicts the shelf.
 *
 * @param size - The size, as its words were read.
 * @param priceCents - The price paid, in cents.
 * @param shelfWords - The shop's own unit price, or "" when the page has none.
 * @returns The size, with the quantity the price pays for settled.
 */
export function settledByShelf(
  size: PackageSize,
  priceCents: number,
  shelfWords: string,
): PackageSize {
  const [, dollars, unit] = /\$([\d.,]+)[^/]*\/\s?([^)]+)/.exec(shelfWords) ?? [];
  const [kind, unitsEach] = SHELF_UNITS[unit?.trim().toLowerCase() ?? ""] ?? [];
  const shelfCents = Math.round(Number(dollars?.replaceAll(",", "")) * 100);
  const isOneKind =
    size.dimension === "count"
      ? kind === "items" && /sheets/i.test(unit ?? "") === isSheets(size)
      : kind === "ounces";
  // A listing the shop counts as one item says nothing of what is in it.
  const isOneItem = kind === "items" && shelfCents === priceCents;
  if (unitsEach === undefined || !isOneKind || !(shelfCents > 0) || isOneItem) {
    return size;
  }
  const centsOfOne = priceCents * unitsEach * BASE_UNITS_PRICED[size.dimension];
  const tolerance = Math.max(shelfCents * SHELF_TOLERANCE, SHELF_ROUNDING_CENTS);
  const readings = [size.baseQuantity, size.baseQuantity * (size.countBeside ?? 1)];
  return {
    ...size,
    pricedQuantity:
      readings.find((quantity) => Math.abs(centsOfOne / quantity - shelfCents) <= tolerance) ??
      null,
  };
}

/** Say whether a size counts sheets, which are priced by the hundred. */
function isSheets(size: PackageSize): boolean {
  return /sheets?$/i.test(size.shownAs);
}

/**
 * Work out the price per ounce, fluid ounce, item or hundred sheets.
 *
 * @param priceCents - The price paid, in cents.
 * @param size - The package size.
 * @returns The unit price, or null when it is not known what the price pays for.
 */
export function unitPriceOf(priceCents: number, size: PackageSize): UnitPrice | null {
  if (size.pricedQuantity === null) {
    return null;
  }
  const centsPerUnit = (priceCents * BASE_UNITS_PRICED[size.dimension]) / size.pricedQuantity;
  if (size.dimension !== "count") {
    return { centsPerUnit, unitName: size.dimension === "weight" ? "oz" : "fl oz" };
  }
  return isSheets(size)
    ? { centsPerUnit: centsPerUnit * 100, unitName: "100 sheets" }
    : { centsPerUnit, unitName: "item" };
}
