/**
 * Make Same Size's promo videos into `store/`, to the family's promo plan: one idea, *Same price.
 * Less inside. Now you'll know.*, opened on the viewer's own problem rather than the logo, with
 * the family's brand codes (the icon in the corner from the first frame, the subtract blade that
 * cuts the old thing in two, the shared end card):
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`, in F major),
 *   for the listing's YouTube video: a cereal box shrinks and its ounces tick down while its price
 *   holds still; the blade cuts the bare listing and the one with the notice flies in; the price
 *   per ounce; the popup's list; the shops; the end card.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the shrinking box, the
 *   subtract, the end card.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * The listings and the popup are pictures of the real, built extension on a made-up shop's page
 * (`tools/promo-shots.ts`); the shrinking box is drawn. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves two stills of every scene of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { cerealBoxSvg, DEMO_NAME, DEMO_PRICE } from "./demo-shop.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { takeShots } from "./promo-shots.ts";
import {
  cameraMovedIn,
  cornerIconHtml,
  cornerIconShown,
  easings,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  flownIn,
  poppedIn,
  type StageAnimation,
  sceneShown,
  shownOnCut,
  slammedIn,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool, and where the videos go. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");
const STORE_FOLDER = join(REPOSITORY_ROOT, "store");

/** Where `--stills` asks the stills to go, if it does. */
const STILLS_ARGUMENT_INDEX = process.argv.indexOf("--stills");
const STILLS_FOLDER =
  STILLS_ARGUMENT_INDEX >= 0 ? process.argv[STILLS_ARGUMENT_INDEX + 1] : undefined;

/** Same Size's blue and sky (`src/icons/icon.svg`). */
const ACCENT_COLOR = "#1f5c8a";
const BRIGHT_ACCENT_COLOR = "#9cc7ea";

/** A PNG or SVG as a data address, for an `<img>`. */
function dataAddressOf(bytes: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

/** A PNG's height in CSS pixels. */
function cssHeightOf(png: Buffer): number {
  return png.readUInt32BE(20) / 2;
}

const BRAND: FamilyBrand = {
  name: "Same Size",
  iconAddress: dataAddressOf(
    readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")),
    "image/svg+xml",
  ),
  deepAccent: ACCENT_COLOR,
  brightAccent: BRIGHT_ACCENT_COLOR,
  tagline: "Same price. Less inside. Now you\u2019ll know.",
  detail: "On Amazon, Walmart and Target.",
};

/** The ounces as they tick down, from the size it was to the size it became. */
const OUNCES = ["18", "17.7", "17.3", "17", "16.7", "16.3"] as const;

/** How small the drawn box gets: more than the 9% it lost, so the eye catches it. */
const SHRUNK_SCALE = 0.84;

/** The shops, as the shops scene's pills. */
const PLACES = ["Amazon", "Walmart", "Target"] as const;

/** The scenes, in order; a cut plays some of them. */
const SCENE_NAMES = ["shrink", "swap", "price", "list", "shops", "close"] as const;
type SceneName = (typeof SCENE_NAMES)[number];

/** A cut of the video: when each scene starts and ends, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly scale: number;
  /** Each scene's start and end, in seconds; a scene a cut leaves out is absent. */
  readonly sceneSeconds: Partial<Record<SceneName, readonly [number, number]>>;
}

/** The trailer: the plan's beat sheet. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  sceneSeconds: {
    shrink: [0, 5],
    swap: [5, 12],
    price: [12, 17],
    list: [17, 21.5],
    shops: [21.5, 25],
    close: [25, 30],
  },
};

/** The 15-second cuts: the shrinking box, the swap, the end card. */
const SHORT_SCENES = { shrink: [0, 4], swap: [4, 10], close: [10, 15] } as const;
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  scale: 1,
  sceneSeconds: SHORT_SCENES,
};
const UPRIGHT_CUT: Cut = {
  fileName: "promo-short.mp4",
  totalSeconds: 15,
  upright: true,
  scale: 1.5,
  sceneSeconds: SHORT_SCENES,
};

/** The swap scene's moments, in seconds from its start in the trailer. */
const SWAP_MOMENTS = { subtract: 0.6, after: 1.2, sub: 2.6, camera: 3.4 } as const;

/** How long `flownIn` and `slammedIn` take to land, in seconds (`tools/promo-stage.ts`). */
const FLY_IN_SECONDS = 0.5;
const SLAM_SECONDS = 0.15;

/** The music: F major, its parts on the trailer's cuts; D minor under the shrinking box. */
function musicPlanOf(cut: Cut): MusicPlan {
  const swap = cut.sceneSeconds.swap ?? [0, 0];
  const close = cut.sceneSeconds.close ?? [cut.totalSeconds, cut.totalSeconds];
  const trailerSwap = TRAILER_CUT.sceneSeconds.swap ?? [0, 7];
  const pace = (swap[1] - swap[0]) / (trailerSwap[1] - trailerSwap[0]);
  const subtractAt = swap[0] + SWAP_MOMENTS.subtract * pace;
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((subtractAt + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: close[0],
    subtractSeconds: subtractAt,
    problemChords: [
      [50, 53, 57],
      [46, 50, 53],
      [50, 53, 57],
      [45, 49, 52],
    ],
    grooveChords: [
      [53, 57, 60],
      [48, 52, 55],
      [50, 53, 57],
      [46, 50, 53],
    ],
    closingChord: [53, 57, 60],
  };
}

const shots = await takeShots();

/** Where things sit on a stage, wide or upright. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly captionTop: number;
  /** The drawn box in the shrink scene: its left, top and width. */
  readonly drawnBox: { left: number; top: number; width: number };
  /** The price and the ounces beside it, or under it. */
  readonly facts: { left: number; top: number; width: number };
  /** The listing in the swap: its pictures, and the top, width and height of its window. */
  readonly listing: { before: Buffer; after: Buffer; top: number; width: number; height: number };
  /** Where the line under the picture goes. */
  readonly subTop: number;
}

const WIDE_LAYOUT: Layout = {
  width: stageSize.width,
  height: stageSize.height,
  captionTop: 60,
  drawnBox: { left: 300, top: 180, width: 310 },
  facts: { left: 690, top: 262, width: 460 },
  listing: {
    before: shots.listingBefore,
    after: shots.listingAfter,
    top: 160,
    width: 900,
    height: 461,
  },
  subTop: 645,
};
const UPRIGHT_LAYOUT: Layout = {
  width: uprightStageSize.width,
  height: uprightStageSize.height,
  captionTop: 150,
  drawnBox: { left: 205, top: 300, width: 330 },
  facts: { left: 60, top: 810, width: 600 },
  listing: {
    before: shots.narrowBefore,
    after: shots.narrowAfter,
    top: 270,
    width: 640,
    height: 800,
  },
  subTop: 1110,
};

/** Where a window onto a picture is, and how much of it shows. */
interface WindowBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A picture in a window that hides what the camera leaves out; the picture is `<id>-page`. */
function windowHtml(id: string, picture: Buffer, box: WindowBox): string {
  const { left, top, width, height } = box;
  return `<div class="at window" id="${id}" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px"><img
    id="${id}-page" src="${dataAddressOf(picture, "image/png")}" alt="" style="display:block;width:100%"></div>`;
}

/** The pictures beside the captions in the wide-only scenes. */
const SIDE_PICTURE_WIDTH = 660;
const SIDE_PICTURE_LEFT = 1280 - 60 - SIDE_PICTURE_WIDTH;

/** Where the camera goes in on the wide listing: its name, the notice and the price. */
const WORDS_FOCUS = { x: 100, y: 13 } as const;

/** The first visit's listing, whole. */
const PRICE_WINDOW: WindowBox = {
  left: SIDE_PICTURE_LEFT,
  top: 180,
  width: SIDE_PICTURE_WIDTH,
  height:
    (cssHeightOf(shots.listingFirstVisit) * SIDE_PICTURE_WIDTH) /
    cssWidthOf(shots.listingFirstVisit),
};

/** The popup, larger than its window: the camera goes down it to what got smaller. */
const LIST_WINDOW: WindowBox = {
  left: SIDE_PICTURE_LEFT,
  top: 80,
  width: SIDE_PICTURE_WIDTH,
  height: 560,
};
const LIST_PAN = "translateY(-37%)";

/** Moves a picture in its window, from its top to the part that matters. */
function pannedTo(
  selector: string,
  startSeconds: number,
  endSeconds: number,
  transform: string,
): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: startSeconds, transform: "translateY(0%) scale(1)", easing: easings.glide },
      { at: endSeconds, transform },
    ],
  };
}

/** The stage for a layout: every scene, the corner icon. */
function stageHtmlOf(layout: Layout, upright: boolean): string {
  const caption = (id: string, text: string): string =>
    `<div class="at centered caption pop" id="${id}" style="top:${layout.captionTop}px">${text}</div>`;
  const sideWords = (id: string, captionText: string, subText: string): string =>
    `<div class="at" style="left:80px;top:220px;width:${SIDE_PICTURE_LEFT - 130}px">
      <div class="caption pop" id="${id}-caption" style="padding:0">${captionText}</div>
      <div class="sub pop" id="${id}-sub" style="padding:0;margin-top:28px">${subText}</div></div>`;
  const { before, after } = layout.listing;
  const strokeBox = {
    left: (layout.width - layout.listing.width) / 2,
    top: layout.listing.top,
    width: layout.listing.width,
    height: layout.listing.height,
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(layout.width, layout.height)}
  #drawn-box { transform-origin: 50% 96%; }
  #drawn-box svg { display: block; width: 100%; filter: drop-shadow(0 24px 34px rgba(40, 36, 28, .28)); }
  .net-weight { display: none; }
  .outline { border: 4px dashed ${ACCENT_COLOR}; border-radius: 12px; }
  .facts { ${upright ? "text-align: center;" : ""} }
  .fact-name { font-size: 30px; font-weight: 600; color: #666a76; }
  .fact-price { font-size: 96px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.1; }
  .fact-size { position: relative; height: 92px; margin-top: 10px; font-size: 76px; font-weight: 800; letter-spacing: -0.03em; line-height: 92px; color: ${ACCENT_COLOR}; }
  .fact-size span { position: absolute; left: 0; ${upright ? "right: 0;" : ""} }
</style></head><body>
  ${cornerIconHtml(BRAND)}

  <div class="scene" id="shrink">
    ${caption("shrink-question", "Same price.")}
    ${caption("shrink-answer", "Less inside.")}
    <div class="at outline pop" id="shrink-outline" style="left:${layout.drawnBox.left}px;top:${layout.drawnBox.top}px;width:${layout.drawnBox.width}px;height:${layout.drawnBox.width * 1.4}px"></div>
    <div class="at" id="drawn-box" style="left:${layout.drawnBox.left}px;top:${layout.drawnBox.top}px;width:${layout.drawnBox.width}px">${cerealBoxSvg("")}</div>
    <div class="at facts" style="left:${layout.facts.left}px;top:${layout.facts.top}px;width:${layout.facts.width}px">
      <div class="fact-name">${DEMO_NAME}</div>
      <div class="fact-price">${DEMO_PRICE}</div>
      <div class="fact-size" id="fact-size">${OUNCES.map((ounces, tickIndex) => `<span id="tick-${tickIndex}">${ounces} oz</span>`).join("")}</div>
    </div>
  </div>

  <div class="scene" id="swap">
    ${windowHtml("swap-before", before, strokeBox)}
    ${windowHtml("swap-after", after, strokeBox)}
    ${subtractStrokeHtml("swap-stroke", BRAND, strokeBox)}
    ${caption("swap-caption", "Now you\u2019ll know.")}
    <div class="at centered sub pop" id="swap-sub" style="top:${layout.subTop}px">It remembers the size from last time.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="price">
    ${sideWords("price", "See the price per ounce.", "From your first visit, right under the name.")}
    ${windowHtml("price-picture", shots.listingFirstVisit, PRICE_WINDOW)}
  </div>

  <div class="scene" id="list">
    ${sideWords("list", "Everything that shrank, in one list.", "Forget any of it with one click.")}
    ${windowHtml("list-picture", shots.popup, LIST_WINDOW)}
  </div>

  <div class="scene" id="shops">
    ${caption("shops-caption", "Where you already shop.")}
    <div class="at centered" style="top:270px;padding:0 90px">
      ${PLACES.map((name, placeIndex) => `<span class="place pop" id="place-${placeIndex}" style="font-size:52px;padding:24px 44px">${name}</span>`).join("")}
    </div>
    <div class="at centered sub pop" id="shops-sub" style="top:460px">Turn any shop off from the toolbar.</div>
  </div>`
  }

  ${endCardHtml(BRAND, upright)}

  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Shows an element at once from one time and hides it at once at another. */
function shownUntil(selector: string, startSeconds: number, endSeconds: number): StageAnimation {
  return {
    selector,
    keyframes: [
      ...(startSeconds > 0 ? [{ at: startSeconds - 0.001, opacity: 0 }] : []),
      { at: startSeconds, opacity: 1 },
      { at: endSeconds - 0.001, opacity: 1 },
      { at: endSeconds, opacity: 0 },
    ],
  };
}

/** Every animation of a cut. A scene's moments are seconds from its start in the trailer. */
function animationsOf(cut: Cut): StageAnimation[] {
  const animations: StageAnimation[] = [];
  const closeStart = cut.sceneSeconds.close?.[0] ?? cut.totalSeconds;
  animations.push(cornerIconShown(closeStart));
  for (const sceneName of SCENE_NAMES) {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) continue;
    const [startSeconds, endSeconds] = sceneTimes;
    const trailerTimes = TRAILER_CUT.sceneSeconds[sceneName] ?? sceneTimes;
    // A shorter cut plays a scene's moments closer together, in the same proportions.
    const pace = (endSeconds - startSeconds) / (trailerTimes[1] - trailerTimes[0]);
    const at = (trailerOffsetSeconds: number): number => startSeconds + trailerOffsetSeconds * pace;
    animations.push(sceneShown(`#${sceneName}`, startSeconds, endSeconds, cut.totalSeconds));
    if (sceneName === "shrink") {
      const tickAt = (tickIndex: number): number => at(0.7 + (tickIndex - 1) * 0.42);
      const answerAt = tickAt(OUNCES.length - 1) + 0.3 * pace;
      animations.push(shownUntil("#shrink-question", startSeconds, answerAt));
      OUNCES.forEach((_ounces, tickIndex) => {
        const from = tickIndex === 0 ? startSeconds : tickAt(tickIndex);
        const until = tickIndex === OUNCES.length - 1 ? endSeconds : tickAt(tickIndex + 1);
        animations.push(shownUntil(`#tick-${tickIndex}`, from, until));
      });
      animations.push({
        selector: "#drawn-box",
        keyframes: [
          { at: at(0.6), transform: "scale(1)", easing: "cubic-bezier(.45,0,.3,1)" },
          { at: tickAt(OUNCES.length - 1), transform: `scale(${SHRUNK_SCALE})` },
        ],
      });
      animations.push(slammedIn("#shrink-answer", answerAt));
      // The size it was, drawn around what is left of it.
      animations.push(shownOnCut("#shrink-outline", answerAt));
      animations.push({
        selector: "#fact-size",
        keyframes: [
          { at: answerAt, transform: "scale(1)" },
          { at: answerAt + 0.15, transform: "scale(1.16)" },
          { at: answerAt + 0.4, transform: "scale(1)" },
        ],
      });
    }
    if (sceneName === "swap") {
      animations.push(
        ...subtractAnimations("swap-stroke", at(SWAP_MOMENTS.subtract), ["#swap-before"]),
      );
      animations.push(flownIn("#swap-after", at(SWAP_MOMENTS.after)));
      // The caption slams down in the frame the new listing lands.
      const landsAt = at(SWAP_MOMENTS.after) + FLY_IN_SECONDS;
      animations.push(slammedIn("#swap-caption", landsAt - SLAM_SECONDS));
      animations.push(poppedIn("#swap-sub", at(SWAP_MOMENTS.sub)));
      // Then the camera goes in on the notice itself, so its words can be read.
      const cameraStarts = at(SWAP_MOMENTS.camera);
      animations.push(
        cut.upright
          ? pannedTo(
              "#swap-after-page",
              cameraStarts,
              cameraStarts + 1.2,
              "translateY(-14%) scale(1.08)",
            )
          : cameraMovedIn("#swap-after-page", cameraStarts, cameraStarts + 1.6, WORDS_FOCUS, 1.5),
      );
    }
    if (sceneName === "price") {
      animations.push(shownOnCut("#price-caption", startSeconds));
      animations.push(poppedIn("#price-picture", at(0.4), "translateY(60px) scale(.94)"));
      animations.push(poppedIn("#price-sub", at(1.4)));
      animations.push(cameraMovedIn("#price-picture-page", at(1.6), at(3.2), WORDS_FOCUS, 1.5));
    }
    if (sceneName === "list") {
      animations.push(shownOnCut("#list-caption", startSeconds));
      animations.push(poppedIn("#list-picture", at(0.4), "translateY(60px) scale(.94)"));
      animations.push(poppedIn("#list-sub", at(1.4)));
      animations.push(pannedTo("#list-picture-page", at(1.1), at(2.3), LIST_PAN));
    }
    if (sceneName === "shops") {
      animations.push(shownOnCut("#shops-caption", startSeconds));
      PLACES.forEach((_name, placeIndex) => {
        animations.push(poppedIn(`#place-${placeIndex}`, at(0.4 + placeIndex * 0.3)));
      });
      animations.push(poppedIn("#shops-sub", at(1.6)));
    }
    if (sceneName === "close") {
      animations.push(...endCardAnimations(startSeconds, BRAND.detail !== null));
    }
  }
  return animations;
}

/** Save two stills of every scene of a cut. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const moments = SCENE_NAMES.flatMap((sceneName) => {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) return [];
    const [startSeconds, endSeconds] = sceneTimes;
    return [
      { name: `${sceneName}-a`, seconds: startSeconds + (endSeconds - startSeconds) * 0.3 },
      { name: `${sceneName}-b`, seconds: endSeconds - 0.3 },
    ];
  });
  const pictures = await stills(
    filming,
    moments.map((moment) => moment.seconds),
  );
  pictures.forEach((picture, pictureIndex) => {
    const moment = moments[pictureIndex];
    if (moment !== undefined) {
      writeFileSync(join(stillsFolder, `${cut.fileName}-${moment.name}.png`), picture);
    }
  });
}

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  const layout = cut.upright ? UPRIGHT_LAYOUT : WIDE_LAYOUT;
  const filming: Filming = {
    stageHtml: stageHtmlOf(layout, cut.upright),
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.upright ? { stage: uprightStageSize } : {}),
    ...(STILLS_FOLDER === undefined ? { musicWav: promoMusicWav(musicPlanOf(cut)) } : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    await saveStills(cut, filming, STILLS_FOLDER);
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
