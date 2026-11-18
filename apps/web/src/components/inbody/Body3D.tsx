import { MUSCLE_VI, SITE_VI } from "@forge/content";
import { INBODY_SEGMENTS, type InBodySegment, type Muscle } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Segmented, SegmentedButton } from "konsta/react";
import {
  type CSSProperties,
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { bodyQueryOptions } from "../../data/body.ts";
import { shown } from "../../lib/hideNumbers.ts";
import { lang, locale, t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { profileQueryOptions } from "../../lib/onboarding.ts";
import { weekQueryOptions } from "../../routes/_app.tuan-nay.tsx";
// The fit's helpers are plain TypeScript; the scene is types only: a value import would pull
// three.js into the InBody screen's bundle.
import {
  type Body3DPart,
  type BodyNumbers,
  latestGirths,
  type PartKind,
  RING_SITES,
  type RingSite,
} from "./body3dFit.ts";
import { POSES, type PoseName } from "./body3dPose.ts";
import type { Body3DScene, Pick, SceneColours } from "./body3dScene.ts";
import { fatHighOf, gradeLook, siteGrades } from "./standards.ts";
import { edgeScales, weekShares } from "./week3d.ts";

/**
 * A scan's segments on the owner's own body: the anatomical model (body3dScene.ts) sized to his
 * profile height, his latest tape girths and the scan's segments, turned with a finger, pinched
 * closer, each arm, leg and the trunk coloured by the sheet's own band, its kg, % and band word
 * beside it. A tap names the muscle under it, or the girth of the tape ring beside it. A tape under
 * its standard has a faint ring round it where the standard begins, and "Tuần này" shows the same
 * muscles by the week's training instead (week3d.ts): both display only, no advice. three.js
 * and the model load only here, after the first paint; without WebGL 2, or when either fails, a
 * plain figure is drawn flat. Front on, as when facing someone: the person's left is on the
 * screen's right (the InBody sheet prints its figure the other way round, so every label names its
 * side).
 */

/** One reading per segment, as the sheet prints it: kg, and the % of the normal amount. */
export type SegmentReadings = Record<InBodySegment, { kg: number; pct: number }>;
export type Band = "under" | "normal" | "over";
type Mode = "lean" | "fat";
/** What the 3D body shows: its muscles (with the scan's view on them), or its skeleton. */
export type Layer = "muscle" | "skeleton";
type Stage = "loading" | "3d" | "flat";

/** The sheet's normal band: lean mass 90–110 % of the device's standard, fat 80–160 % of normal. */
const NORMAL: Record<Mode, readonly [low: number, high: number]> = {
  lean: [90, 110],
  fat: [80, 160],
};

/** The sheet's own word for a segment's %: Under, Normal or Over. */
export const bandOf = (mode: Mode, pct: number): Band =>
  pct < NORMAL[mode][0] ? "under" : pct > NORMAL[mode][1] ? "over" : "normal";

/**
 * A colour of the figure: literal classes (so Tailwind finds them), the token behind them, and the
 * token's share in a tint with white (1: the token itself).
 */
type Shade = { fill: string; dot: string; token: string; tint: number };
const SHADES: Record<Mode, Record<Band, Shade>> = {
  // Muscle against the ideal: short in the low zone's yellow, within it green, above it in the body
  // teal (more muscle than the ideal is good news, not a warning).
  lean: {
    under: { fill: "fill-zone-low", dot: "bg-zone-low", token: "--color-zone-low", tint: 1 },
    normal: { fill: "fill-zone-ok", dot: "bg-zone-ok", token: "--color-zone-ok", tint: 1 },
    over: { fill: "fill-body", dot: "bg-body", token: "--color-body", tint: 1 },
  },
  // Fat: little in neutral grey (a lean build's Under is no warning), within the band in the
  // body scale's light green (fine, as the owner ruled), above it in the watch orange. Three
  // distinct colours: shades of one orange could not be told apart on the body.
  fat: {
    under: { fill: "fill-tile-gray", dot: "bg-tile-gray", token: "--color-tile-gray", tint: 1 },
    normal: {
      fill: "fill-zone-lowish",
      dot: "bg-zone-lowish",
      token: "--color-zone-lowish",
      tint: 1,
    },
    over: { fill: "fill-zone-watch", dot: "bg-zone-watch", token: "--color-zone-watch", tint: 1 },
  },
};
const LEVEL: Record<Band, 0 | 1 | 2> = { under: 0, normal: 1, over: 2 };
/**
 * Head and neck, and the whole figure while three.js loads or when the scan has no segments: the
 * label colour at 15 % on the card, laid as one layer so overlapping pieces never darken.
 */
const NEUTRAL = { fill: "fill-text", layer: "opacity-15", token: "--color-text", alpha: 0.15 };

const shadesOf = (mode: Mode, readings: SegmentReadings) =>
  Object.fromEntries(
    INBODY_SEGMENTS.map((s) => [s, SHADES[mode][bandOf(mode, readings[s].pct)]]),
  ) as Record<InBodySegment, Shade>;

/** The light tokens, for a page without the stylesheet (tests). */
const TOKEN_DEFAULT: Readonly<Record<string, string>> = {
  "--color-card": "#ffffff",
  "--color-text": "#000000",
  "--color-zone-low": "#ffcc00",
  "--color-zone-ok": "#34c759",
  "--color-zone-lowish": "#a8d84c",
  "--color-zone-watch": "#ff8d28",
  "--color-tile-gray": "#8e8e93",
  "--color-body": "#0098a8",
  "--color-training": "#0088ff",
};

/**
 * "#rgb" or "#rrggbb" as [r, g, b], else null: the build writes the tokens short where it can
 * ("#fff", "#fc0"). ponytail: a token in any other syntax falls back to its light value; read it
 * through a probe element's computed colour if the tokens ever leave hex.
 */
function rgb(css: string): number[] | null {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(css)?.[1];
  const full = hex?.length === 3 ? hex.replace(/./g, "$&$&") : hex;
  return full ? [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) : null;
}

/** A colour token of the current light or dark as "#rrggbb" (its light value where unreadable). */
function tokenHex(token: string): string {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const channels = rgb(css) ?? rgb(TOKEN_DEFAULT[token] ?? "") ?? [128, 128, 128];
  return `#${channels.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

/** A tape site's standard and where the tape sits against it, in words and a colour. */
type SiteStanding = {
  lowCm: number | null;
  highCm: number;
  word: string;
  dot: string;
  token: string;
};

/** "Chuẩn 87,7–93,9 cm", or the waist's "Chuẩn dưới 86 cm". */
export const standardText = (s: { lowCm: number | null; highCm: number }, hidden: boolean) =>
  s.lowCm === null
    ? t("Chuẩn dưới {cm}", {
        cm: shown(`${numberVi(Math.round((s.highCm + 0.1) * 10) / 10)} cm`, hidden),
      })
    : t("Chuẩn {range}", {
        range: shown(`${numberVi(s.lowCm)}–${numberVi(s.highCm)} cm`, hidden),
      });

/**
 * The figure's colours as the solid colours they show on the card, from the tokens of the current
 * light or dark, and each segment's band (null readings: all neutral).
 */
function solidColours(mode: Mode, readings: SegmentReadings | null): SceneColours {
  const shades = readings && shadesOf(mode, readings);
  const style = getComputedStyle(document.documentElement);
  const read = (token: string) =>
    rgb(style.getPropertyValue(token).trim()) ?? rgb(TOKEN_DEFAULT[token] ?? "") ?? [128, 128, 128];
  const hex = (channels: number[]) =>
    `#${channels.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
  const card = read("--color-card");
  const neutral = hex(
    read(NEUTRAL.token).map((c, i) => (card[i] ?? 0) * (1 - NEUTRAL.alpha) + c * NEUTRAL.alpha),
  );
  // A fat shade is its token tinted with white, as the classes' color-mix does.
  const solid = ({ token, tint }: Shade) =>
    hex(read(token).map((c) => c * tint + 255 * (1 - tint)));
  return {
    segments: Object.fromEntries(
      INBODY_SEGMENTS.map((s) => [s, shades ? solid(shades[s]) : neutral]),
    ) as Record<InBodySegment, string>,
    neutral,
    levels: readings
      ? (Object.fromEntries(
          INBODY_SEGMENTS.map((s) => [s, LEVEL[bandOf(mode, readings[s].pct)]]),
        ) as Record<InBodySegment, 0 | 1 | 2>)
      : null,
  };
}

/** A point in metres: x to the screen's right (the person's left, facing us), y up, z toward us. */
export type Vec3 = [x: number, y: number, z: number];
/** A rounded limb from a to b, ra thick at a and rb at b, in its segment's colour (null: neutral). */
export interface Piece {
  segment: InBodySegment | null;
  a: Vec3;
  b: Vec3;
  ra: number;
  rb: number;
}
/** The figure both views draw: the 3D scene turns it, the flat view draws it front on. */
export interface Figure {
  /** What the camera frames, metres: the height at the centre and the visible height. */
  view: { y: number; height: number };
  /** The head's centre height and radius; it is drawn 15 % taller than wide. */
  head: { y: number; r: number };
  /** The trunk's outline from crotch to neck as [half width, height]: a lathe in 3D. */
  torso: Array<[r: number, y: number]>;
  /** The trunk's depth against its width. */
  depth: number;
  pieces: Piece[];
  /** Where each segment's label sits, front on. */
  anchors: Record<InBodySegment, [x: number, y: number]>;
}

// The person's left side (x > 0); the right mirrors it. A slim 172 cm man in a relaxed A pose.
const LIMBS: Array<Omit<Piece, "segment"> & { part: "arm" | "leg" }> = [
  { part: "arm", a: [0.185, 1.395, 0], b: [0.235, 1.12, 0], ra: 0.048, rb: 0.04 },
  { part: "arm", a: [0.235, 1.12, 0], b: [0.265, 0.875, 0], ra: 0.04, rb: 0.03 },
  { part: "arm", a: [0.268, 0.86, 0.005], b: [0.278, 0.765, 0.012], ra: 0.03, rb: 0.025 },
  { part: "leg", a: [0.092, 0.86, 0], b: [0.1, 0.475, 0], ra: 0.074, rb: 0.054 },
  { part: "leg", a: [0.1, 0.475, 0], b: [0.104, 0.085, 0], ra: 0.052, rb: 0.035 },
  // Toes toward the viewer: the cue that the figure faces us.
  { part: "leg", a: [0.104, 0.035, -0.035], b: [0.11, 0.03, 0.115], ra: 0.035, rb: 0.028 },
];
const SIDES = { arm: ["leftArm", "rightArm"], leg: ["leftLeg", "rightLeg"] } as const;

export const FIGURE: Figure = {
  view: { y: 0.87, height: 1.93 },
  head: { y: 1.615, r: 0.1 },
  torso: [
    [0, 0.785],
    [0.07, 0.79],
    [0.12, 0.81],
    [0.15, 0.845],
    [0.163, 0.885],
    [0.165, 0.925],
    [0.158, 0.97],
    [0.145, 1.02],
    [0.137, 1.07],
    [0.139, 1.12],
    [0.148, 1.18],
    [0.16, 1.24],
    [0.169, 1.3],
    [0.173, 1.35],
    [0.17, 1.39],
    [0.152, 1.425],
    [0.12, 1.448],
    [0.08, 1.462],
    [0.04, 1.47],
    [0, 1.472],
  ],
  depth: 0.62,
  pieces: [
    { segment: null, a: [0, 1.43, 0], b: [0, 1.545, 0], ra: 0.046, rb: 0.044 },
    ...LIMBS.flatMap(({ part, a, b, ra, rb }): Piece[] => [
      { segment: SIDES[part][0], a, b, ra, rb },
      { segment: SIDES[part][1], a: [-a[0], a[1], a[2]], b: [-b[0], b[1], b[2]], ra, rb },
    ]),
  ],
  anchors: {
    rightArm: [-0.56, 1.12],
    leftArm: [0.56, 1.12],
    // Beside the shoulders, not on the belly: the anatomical body's abs are worth seeing.
    trunk: [-0.56, 1.52],
    rightLeg: [-0.42, 0.42],
    leftLeg: [0.42, 0.42],
  },
};

const BOX_PX = 448; // the figure's height (h-112)
const PX_PER_M = BOX_PX / FIGURE.view.height; // as the 3D camera frames the figure's plane

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

/** A piece's outline front on (SVG, y down): its two round ends joined by straight sides. */
function capsule({ a, b, ra, rb }: Piece): string {
  const [ax, ay, bx, by] = [a[0], -a[1], b[0], -b[1]];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [(ay - by) / length, (bx - ax) / length];
  const at = (x: number, y: number) => `${r4(x)} ${r4(y)}`;
  return [
    `M${at(ax + nx * ra, ay + ny * ra)}`,
    `L${at(bx + nx * rb, by + ny * rb)}`,
    `A${rb} ${rb} 0 0 0 ${at(bx - nx * rb, by - ny * rb)}`,
    `L${at(ax - nx * ra, ay - ny * ra)}`,
    `A${ra} ${ra} 0 0 0 ${at(ax + nx * ra, ay + ny * ra)}Z`,
  ].join("");
}

const TORSO_PATH = `M${[
  ...FIGURE.torso.map(([r, y]) => `${r} ${-y}`),
  ...[...FIGURE.torso].reverse().map(([r, y]) => `${-r} ${-y}`),
].join("L")}Z`;

const PARTS: Array<{ id: string; segment: InBodySegment | null; d: string }> = [
  { id: "trunk", segment: "trunk", d: TORSO_PATH },
  ...FIGURE.pieces.map((piece, i) => ({
    id: `piece-${i}`,
    segment: piece.segment,
    d: capsule(piece),
  })),
];

/**
 * The figure front on: the fallback without WebGL 2, and (shades null: all neutral) the stand-in
 * while three.js loads. The neutral pieces lie underneath, so the trunk covers the neck's foot.
 */
function FlatBody({ shades }: { shades: Record<InBodySegment, Shade> | null }) {
  const { view, head } = FIGURE;
  const piece = (id: string, segment: InBodySegment | null, d: string, fill: string) => (
    <path key={id} d={d} data-segment={segment ?? "neutral"} className={fill} />
  );
  return (
    <svg
      aria-hidden="true"
      viewBox={`${-2 * view.height} ${-(view.y + view.height / 2)} ${4 * view.height} ${view.height}`}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full"
    >
      <g className={NEUTRAL.layer}>
        {PARTS.filter((p) => !(p.segment && shades)).map(({ id, segment, d }) =>
          piece(id, segment, d, NEUTRAL.fill),
        )}
        <ellipse
          cx={0}
          cy={-head.y}
          rx={head.r}
          ry={head.r * 1.15}
          data-segment="neutral"
          className={NEUTRAL.fill}
        />
      </g>
      {shades &&
        PARTS.map(({ id, segment, d }) => segment && piece(id, segment, d, shades[segment].fill))}
    </svg>
  );
}

const NAME: Record<InBodySegment, string> = {
  rightArm: "Tay phải",
  leftArm: "Tay trái",
  trunk: "Thân",
  rightLeg: "Chân phải",
  leftLeg: "Chân trái",
};
const BAND_WORD: Record<Band, string> = {
  under: "Dưới chuẩn",
  normal: "Chuẩn",
  over: "Trên chuẩn",
};
const BAND_SAID: Record<Band, string> = {
  under: "dưới chuẩn",
  normal: "chuẩn",
  over: "trên chuẩn",
};
const BANDS: Band[] = ["under", "normal", "over"];

/** A segment's kg as the sheet prints it, to two decimals ("2,71"); numberVi stops at one. */
const KG = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });

/** What the figure shows, in words: the role="img" name, and what the labels say. */
function describe(mode: Mode, readings: SegmentReadings | null, hidden: boolean): string {
  // The same words as the sheet's groups and the Từng vùng card under the figure.
  const title = mode === "lean" ? t("Cơ từng vùng") : t("Mỡ từng vùng");
  if (!readings) return `${title}. ${t("Lần đo này không có số từng vùng.")}`;
  const lines = INBODY_SEGMENTS.map((s) => {
    const { kg, pct } = readings[s];
    const band = t(BAND_SAID[bandOf(mode, pct)]);
    return hidden
      ? `${t(NAME[s])}: ${band}`
      : `${t(NAME[s])}: ${KG.format(kg)} kg, ${numberVi(pct)}%, ${band}`;
  });
  return `${title}. ${lines.join(". ")}.`;
}

/** A label's place on the flat figure: its anchor at the same scale as the 3D camera's. */
const flatAt = ([x, y]: [number, number]): CSSProperties => ({
  left: "50%",
  marginLeft: x * PX_PER_M,
  top: BOX_PX / 2 - (y - FIGURE.view.y) * PX_PER_M,
  transform: "translate(-50%, -50%)",
});

/**
 * A segment's reading as the sheet prints it under each part: name, kg, % and the band in words,
 * so the colour is never the only cue (with Ẩn số on, the word stays: it is not the owner's
 * number). No plate: it stands in the gutter beside the body, on the card (the scene places it),
 * and a plate would hide muscle if it ever strayed.
 */
function Label({
  segment,
  reading,
  shade,
  band,
  hidden,
  style,
  ref,
}: {
  segment: InBodySegment;
  reading: { kg: number; pct: number };
  shade: Shade;
  band: Band;
  hidden: boolean;
  style?: CSSProperties;
  ref?: Ref<HTMLSpanElement>;
}) {
  return (
    <span
      ref={ref}
      style={style}
      data-label={segment}
      className="pointer-events-none absolute top-0 left-0 flex flex-col items-center whitespace-nowrap px-1.5 py-0.5"
    >
      <span className="flex items-center gap-1 t-cap2 text-text-2">
        <span className={`size-1.5 rounded-full ring-1 ring-text-2/40 ${shade.dot}`} />
        {t(NAME[segment])}
      </span>
      <span className="t-foot font-semibold num text-body-text">
        {shown(`${KG.format(reading.kg)} kg`, hidden)}
      </span>
      {!hidden && <span className="t-cap2 num text-text-2">{numberVi(reading.pct)}%</span>}
      <span className="t-cap2 text-text-2">{t(BAND_WORD[band])}</span>
    </span>
  );
}

function Legend({ mode }: { mode: Mode }) {
  const [low, high] = NORMAL[mode];
  return (
    <div className="mt-3 text-center">
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 t-cap text-text-2">
        {BANDS.map((band) => (
          <li key={band} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ring-1 ring-text-2/40 ${SHADES[mode][band].dot}`}
            />
            {t(BAND_WORD[band])}
          </li>
        ))}
      </ul>
      <p className="mt-1 t-cap2 text-text-2">
        {mode === "lean"
          ? t("Chuẩn là {low}–{high}% mức chuẩn của máy.", { low, high })
          : t("Chuẩn là {low}–{high}% lượng mỡ bình thường.", { low, high })}
      </p>
    </div>
  );
}

/** A week's volume rows, as Tuần này reads them. */
type WeekVolume = ReadonlyArray<{ muscle: Muscle; done: number; planned: number }>;

/** The week layer in words, for the role="img" name: each group's sets done of its week's. */
function describeWeek(volume: WeekVolume): string {
  const sets = (x: number) => numberVi(Math.round(x));
  const lines = volume
    .filter((v) => v.done + v.planned > 0)
    .map(
      (v) =>
        `${capitalised(t(MUSCLE_VI[v.muscle]))}: ${t("đã tập {done} trên {total} hiệp", {
          done: sets(v.done),
          total: sets(v.done + v.planned),
        })}`,
    );
  return [t("Cơ tô màu theo các buổi tập của tuần này"), ...lines].join(". ").concat(".");
}

/** What the week layer's colours mean. It says what was trained, and nothing about what to do. */
function WeekLegend() {
  // The middle dot as the body shows it: the training colour over the grey of an untrained muscle.
  const dots = [
    ["bg-tile-gray", "Chưa tập"],
    ["bg-[color-mix(in_srgb,var(--color-training)_45%,#c7c7cc)]", "Đã tập một phần"],
    ["bg-training", "Đã tập đủ"],
  ] as const;
  return (
    <div className="mt-3 text-center">
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 t-cap text-text-2">
        {dots.map(([dot, word]) => (
          <li key={word} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ring-1 ring-text-2/40 ${dot}`}
            />
            {t(word)}
          </li>
        ))}
      </ul>
      <p className="mt-1 t-cap2 text-text-2">
        {t("Màu theo số hiệp đã tập trên số hiệp của cả tuần. Gân và xương để xám.")}
      </p>
    </div>
  );
}

/** three.js's context: none on a software renderer, where the flat figure is kinder to the battery. */
const GL_OPTIONS: WebGLContextAttributes = {
  alpha: true,
  antialias: true,
  depth: true,
  stencil: true, // the segment outlines' mask
  premultipliedAlpha: true,
  powerPreference: "low-power",
  failIfMajorPerformanceCaveat: true,
};

/** The model's credit, as its licence asks: title, author, licence and that it was changed, linked to the source. */
const MODEL_URL =
  "https://sketchfab.com/3d-models/male-full-body-ecorche-ab11ebff89224f03bd75efede1164cf6";
const LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
/** The bones the sculpt lacks come from Z-Anatomy, shared alike: credited beside the sculpt. */
const ATLAS_URL = "https://www.z-anatomy.com/";
const ATLAS_LICENCE_URL = "https://creativecommons.org/licenses/by-sa/4.0/";

/** What a part is, when it belongs to no muscle group. */
const KIND_WORD: Partial<Record<PartKind, string>> = {
  tendon: "Gân",
  aponeurosis: "Cân cơ",
  bone: "Xương",
  cartilage: "Sụn",
};

const SOURCE_WORD = {
  tape: "Số đo của bạn",
  inbody: "Chưa đo, ước từ InBody",
  neutral: "Chưa đo, theo cơ thể chuẩn",
  // The shoulder ring without a tape of its own: sized from the chest's.
  estimate: "Chưa đo, ước từ vòng ngực",
} as const;

/**
 * The sculpt's shoulder girdle comes in only so far (the fit's cap): on a lean man the model's ring
 * reads over his tape, and the callout says which of the two is the broader.
 */
const broaderShoulders = (pick: Pick) =>
  pick.kind === "site" && pick.site === "shoulder" && pick.cm - pick.target.skinCm > 1;

const capitalised = (s: string) => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);

/** A tap's find in words: a title and up to two lines under it. */
function pickLines(
  pick: Pick,
  hidden: boolean,
  standing: SiteStanding | null = null,
): [title: string, ...lines: string[]] {
  if (pick.kind === "site") {
    const { target, cm } = pick;
    return [
      `${t(SITE_VI[pick.site])}: ${shown(`${numberVi(target.skinCm)} cm`, hidden)}`,
      ...(standing ? [`${standardText(standing, hidden)}: ${t(standing.word)}`] : []),
      t(SOURCE_WORD[target.source]),
      t("Trên mô hình: {cm}", { cm: shown(`${numberVi(cm)} cm`, hidden) }),
      // The tape is taken flexed; the sculpt's arm hangs relaxed, sized to that number.
      ...(pick.site === "arm" ? [t("Tay mô hình thả lỏng, to bằng số đo khi gồng")] : []),
      ...(broaderShoulders(pick) ? [t("Khung vai mô hình rộng hơn số đo")] : []),
    ];
  }
  const { part } = pick;
  const en = lang() === "en";
  const title = en ? part.en : part.vi;
  const second = en ? part.la : part.en;
  const group = part.group
    ? t("Nhóm {group}", { group: t(MUSCLE_VI[part.group]) })
    : KIND_WORD[part.kind] && t(KIND_WORD[part.kind] ?? "");
  // Some parts are named the same in English and Latin ("Trachea"): once is enough.
  return [title, ...(second !== title ? [second] : []), ...(group ? [capitalised(group)] : [])];
}

const CALLOUT_PX = 120; // w-30: beside the head or the shins there is room for this, not 140
const GUTTER_PX = 6;
const CLEAR_PX = 4; // the callout's least gap to the body

/**
 * Where a callout goes: the side the find is on (of the figure's middle), or the other if that one
 * has no room, at the height nearest the find where the figure leaves room beside it (the figure
 * is widest at the hands; beside the head and the shins there is room). With no room anywhere (a
 * close-in view fills the box), where it covers least.
 */
function placeCallout(pick: Pick, width: number, height: number, tall: number) {
  const free = (side: "left" | "right", top: number) => {
    const { body } = pick;
    if (!body) return Number.POSITIVE_INFINITY;
    let room = width;
    const lo = Math.floor((top - tall / 2) / body.rowPx);
    const hi = Math.ceil((top + tall / 2) / body.rowPx);
    for (let r = lo; r <= hi; r++) {
      const row = body.rows[r];
      if (row) room = Math.min(room, side === "left" ? row[0] : width - row[1]);
    }
    return room;
  };
  const need = GUTTER_PX + CALLOUT_PX + CLEAR_PX;
  const margin = Math.min(tall / 2 + GUTTER_PX, height / 2);
  const clamp = (y: number) => Math.min(Math.max(y, margin), height - margin);
  const near = (side: "left" | "right") => {
    let best: number | null = null;
    for (let top = margin; top <= height - margin; top += 4)
      if (
        free(side, top) >= need &&
        (best === null || Math.abs(top - pick.y) < Math.abs(best - pick.y))
      )
        best = top;
    return best;
  };
  const home: "left" | "right" = pick.x < width / 2 ? "left" : "right";
  const away: "left" | "right" = home === "left" ? "right" : "left";
  const [topHome, topAway] = [near(home), near(away)];
  // A ring round the trunk has an edge on either side: the nearer room wins.
  const ends = pick.kind === "site" ? pick.ends : undefined;
  const either = ends && ends.left[0] < width / 2 && ends.right[0] > width / 2;
  const off = (top: number | null) => (top === null ? Infinity : Math.abs(top - pick.y));
  let side =
    topHome === null
      ? topAway === null
        ? home
        : away
      : either && off(topAway) < off(topHome)
        ? away
        : home;
  let top = side === home ? topHome : topAway;
  // Nowhere fits (a close-in view, a tall callout): where it covers least.
  if (top === null) {
    let room = -1;
    for (const s of [home, away])
      for (let y = margin; y <= height - margin; y += 4)
        // The far side only for clearly more room: its hairline must cross the figure.
        if (free(s, y) > room + (s === home ? 0 : 12)) {
          room = free(s, y);
          [side, top] = [s, y];
        }
  }
  // A ring's hairline ends at its own edge on that side.
  const [x, y] = pick.kind === "site" && pick.ends ? pick.ends[side] : [pick.x, pick.y];
  const at = top ?? clamp(pick.y);
  const edge = side === "right" ? width - GUTTER_PX - CALLOUT_PX : GUTTER_PX + CALLOUT_PX;
  // The hairline: straight from the box's side when the find is level with the box; else down (or
  // up) the room outside the figure, from the box's foot (or head), then across to the find.
  let path = `${edge},${at} ${x},${y}`;
  if (pick.body && Math.abs(y - at) > tall / 2) {
    const [from, to] = at < y ? [at + tall / 2, y] : [y, at - tall / 2];
    let reach = x;
    for (let r = Math.floor(from / pick.body.rowPx); r <= Math.ceil(to / pick.body.rowPx); r++) {
      const row = pick.body.rows[r];
      if (row) reach = side === "right" ? Math.max(reach, row[1]) : Math.min(reach, row[0]);
    }
    const run = side === "right" ? reach + 6 : reach - 6;
    path = `${run},${at < y ? at + tall / 2 : at - tall / 2} ${run},${y} ${x},${y}`;
  }
  return { side, top: at, x, y, path };
}

/**
 * A tap's find beside the figure, in the room it leaves, with a hairline to the point tapped or to
 * the ring's edge: never over the body. The labels it would cover step aside.
 */
function Callout({
  pick,
  standing,
  hidden,
  width,
  height,
  labels,
}: {
  pick: Pick;
  /** The picked site's standard and grade, when it has both a tape and a standard. */
  standing: SiteStanding | null;
  hidden: boolean;
  width: number;
  height: number;
  labels: () => Array<HTMLElement | null | undefined>;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(88);
  useLayoutEffect(() => {
    const el = card.current;
    if (el?.offsetHeight) setTall(el.offsetHeight);
  });
  const { side, top, x, y, path } = placeCallout(pick, width, height, tall);
  // Any label the box would cover steps aside, wherever the scene has it now.
  useLayoutEffect(() => {
    const box = card.current?.getBoundingClientRect();
    if (!box) return;
    const all = labels();
    for (const el of all) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const over =
        r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      el.style.visibility = over ? "hidden" : "";
    }
    return () => {
      for (const el of all) if (el) el.style.visibility = "";
    };
  });
  return (
    <>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        <polyline points={path} fill="none" className="stroke-text-2" strokeWidth={1} />
        <circle cx={x} cy={y} r={2.5} className="fill-text-2" />
      </svg>
      <div
        ref={card}
        aria-hidden="true"
        data-callout={pick.kind}
        data-side={side}
        style={{ [side]: GUTTER_PX, top, transform: "translateY(-50%)" }}
        className="pointer-events-none absolute z-10 w-30 rounded-lg bg-card px-1.5 py-1 text-center ring-1 ring-separator"
      >
        {pick.kind === "site" ? (
          <>
            <p className="t-cap font-semibold text-text">{t(SITE_VI[pick.site])}</p>
            <p className="t-head num text-text">
              {shown(`${numberVi(pick.target.skinCm)} cm`, hidden)}
            </p>
            {standing && (
              <p className="t-cap2 text-text">
                <span className="flex items-center justify-center gap-1 font-semibold">
                  <span className={`size-1.5 rounded-full ring-1 ring-text-2/40 ${standing.dot}`} />
                  {t(standing.word)}
                </span>
                <span className="num whitespace-nowrap text-text-2">
                  {standardText(standing, hidden)}
                </span>
              </p>
            )}
            <p className="t-cap2 text-balance text-text-2">
              {t(SOURCE_WORD[pick.target.source])}
              {" · "}
              <span className="whitespace-nowrap">
                {t("Mô hình {cm}", { cm: shown(`${numberVi(pick.cm)} cm`, hidden) })}
              </span>
            </p>
            {pick.site === "arm" && (
              <p className="t-cap2 text-balance text-text-2">{t("Thả lỏng, to bằng lúc gồng")}</p>
            )}
            {broaderShoulders(pick) && (
              <p className="t-cap2 text-balance text-text-2">
                {t("Khung vai mô hình rộng hơn số đo")}
              </p>
            )}
          </>
        ) : (
          pickLines(pick, hidden).map((line, i) => (
            <p
              key={line}
              className={i === 0 ? "t-cap font-semibold text-text" : "t-cap2 text-text-2"}
            >
              {line}
            </p>
          ))
        )}
      </div>
    </>
  );
}

const POSE_WORD: Record<PoseName, string> = {
  stand: "Đứng",
  biceps: "Gồng tay",
  lats: "Mở xô",
};

/** How long the model may take to load and fit before the flat figure shows instead. */
const READY_MS = 90_000;

/** A query the fit can stop waiting for: answered, failed, or held offline. */
const settled = (q: { status: string; fetchStatus: string }) =>
  q.status !== "pending" || q.fetchStatus === "paused";

/**
 * The numbers the body is sized to: the profile's height and sex, the latest reading of each tape
 * site (Số đo), and the scan's segments. Null until both queries settle, so the body is fitted
 * once, not first to a guess; a failed or offline query leaves its part out (the fit falls back
 * to the InBody segments, then to a standard body).
 */
function useBodyNumbers(
  lean: SegmentReadings | null,
  fat: SegmentReadings | null,
  enabled: boolean,
): BodyNumbers | null {
  const profile = useQuery({ ...profileQueryOptions, enabled });
  const body = useQuery({ ...bodyQueryOptions, enabled });
  const ready = settled(profile) && settled(body);
  const me = profile.data?.profile;
  const series = body.data?.series;
  return useMemo(() => {
    if (!ready) return null;
    const girths = latestGirths(series ?? {});
    return { heightCm: me?.heightCm ?? Number.NaN, sex: me?.sex ?? "male", girths, lean, fat };
  }, [ready, me?.heightCm, me?.sex, series, lean, fat]);
}

export function Body3D({
  lean,
  fat,
  mode,
  layer = "muscle",
  hidden,
  onPart,
  detail,
}: {
  lean: SegmentReadings | null;
  fat: SegmentReadings | null;
  mode: Mode;
  layer?: Layer;
  hidden: boolean;
  /** The muscle or bone tapped just now (null: none, or a tape ring): what the card can say more about. */
  onPart?: (part: Body3DPart | null) => void;
  /** What the card says about it, shown right under the figure. */
  detail?: ReactNode;
}) {
  const bones = layer === "skeleton";
  const [stage, setStage] = useState<Stage>(() =>
    typeof WebGL2RenderingContext === "undefined" ? "flat" : "loading",
  );
  // "Tuần này": the muscles by this week's training, in place of the scan's view. Tuần này's own
  // numbers, and only on the 3D body. Chosen on one of the caller's views, it goes when that changes.
  const volume = useQuery({ ...weekQueryOptions, enabled: stage === "3d" }).data?.volume;
  const shares = useMemo(() => (volume?.length ? weekShares(volume) : null), [volume]);
  const view = `${mode}:${layer}`;
  const [weekFor, setWeekFor] = useState<string | null>(null);
  const weekOn = stage === "3d" && !bones && shares !== null && weekFor === view;
  // The scan's numbers are about muscle and fat: the skeleton and the week show without them.
  const readings = bones || weekOn ? null : mode === "lean" ? lean : fat;
  const shades = readings && shadesOf(mode, readings);
  const [live, setLive] = useState<Body3DScene | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [loaded, setLoaded] = useState(0); // the model's download so far, 0 to 1
  const [pose, setPose] = useState<PoseName>("stand");
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<Partial<Record<InBodySegment, HTMLSpanElement | null>>>({});
  const numbers = useBodyNumbers(lean, fat, stage !== "flat");
  // Each tape against its standard: a graded ring and chip take the grade's colour, and a site
  // under its standard shows where the standard's lower edge lies.
  const { standings, edges } = useMemo(() => {
    const out: Partial<Record<RingSite, SiteStanding>> = {};
    if (!numbers) return { standings: out, edges: {} };
    const grades = siteGrades(numbers, numbers.girths);
    const fatHigh = fatHighOf(grades);
    for (const g of grades)
      if (g.std && g.grade) out[g.site] = { ...g.std, ...gradeLook(g.std.kind, g.grade, fatHigh) };
    return { standings: out, edges: edgeScales(grades) };
  }, [numbers]);

  // Once: a WebGL 2 context on a canvas of our own, then three.js and the model, fetched now and
  // only here. A late import after unmount (StrictMode mounts twice) is dropped, and its context
  // let go: iOS allows only a few at a time.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof WebGL2RenderingContext === "undefined") return;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", GL_OPTIONS);
    if (!gl) {
      setStage("flat");
      return;
    }
    let scene: Body3DScene | null = null;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (scene) scene.dispose();
      else gl.getExtension("WEBGL_lose_context")?.loseContext();
      scene = null;
      setLive(null);
    };
    const fallBack = () => {
      if (cancelled) return;
      stop();
      setPick(null);
      setStage("flat");
    };
    import("./body3dScene.ts")
      .then(({ mountBody }) => {
        if (cancelled) return;
        scene = mountBody({
          canvas,
          gl,
          box: el,
          figure: FIGURE,
          label: (s) => labels.current[s] ?? null,
          onLost: fallBack,
          onPick: setPick,
          onProgress: setLoaded,
        });
        setLive(scene);
        // A download that stalls (a dead connection) gives the flat figure, not a loading line.
        const slow = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("body3d took too long")), READY_MS);
        });
        return Promise.race([scene.ready, slow]).then(() => {
          clearTimeout(timer);
          if (!cancelled) setStage("3d");
        });
      })
      .catch(fallBack);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stop();
    };
  }, []);

  const picked = pick?.kind === "part" && stage === "3d" ? pick.part : null;
  useEffect(() => {
    onPart?.(picked);
  }, [picked, onPart]);

  // The fit, once the numbers are in, and again when they change.
  useEffect(() => {
    if (live && numbers) live.fit(numbers);
  }, [live, numbers]);

  // Colours from the tokens now, and again when the page turns light or dark (.dark on <html>,
  // which index.html follows from prefers-color-scheme). Each paint also places the labels.
  // Again when the stage turns 3d: the labels mount then, and a paint places them.
  useLayoutEffect(() => {
    if (!live || stage === "flat") return;
    const paint = () =>
      live.update({
        mode,
        colours: solidColours(mode, readings),
        dark: document.documentElement.classList.contains("dark"),
        layer: weekOn ? "week" : layer,
        rings: Object.fromEntries(
          Object.entries(standings).map(([site, s]) => [site, tokenHex(s.token)]),
        ),
        edges,
        week: shares ? { shares, colour: tokenHex("--color-training") } : undefined,
      });
    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => theme.disconnect();
  }, [live, mode, readings, stage, layer, standings, edges, weekOn, shares]);

  const flat = stage === "flat";
  const pickedStanding = pick?.kind === "site" ? (standings[pick.site] ?? null) : null;
  const said = pick && pickLines(pick, hidden, pickedStanding).join(". ");
  const width = box.current?.clientWidth ?? 0;
  const pickedSite = pick?.kind === "site" ? pick.site : null;
  // The shoulder ring is drawn when it is pinned: by its own tape, or estimated from the chest's.
  const shoulderRing =
    numbers?.girths.shoulder !== undefined || numbers?.girths.chest !== undefined;
  // The faint rings are drawn with the tapes: standing, on the scan's view.
  const edgeShown =
    stage === "3d" && pose === "stand" && !bones && !weekOn && Object.keys(edges).length > 0;
  return (
    <div>
      <div
        ref={box}
        role="img"
        aria-label={
          bones
            ? t("Bộ xương của mô hình: cơ mờ đi, xương và sụn hiện rõ.")
            : weekOn && volume
              ? describeWeek(volume)
              : describe(mode, readings, hidden)
        }
        className={`relative h-112 touch-pan-y select-none overflow-hidden ${stage === "3d" ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        {flat && <FlatBody shades={shades} />}
        {stage === "loading" && (
          <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center t-foot text-text-2">
            {loaded > 0 && loaded < 1
              ? t("Đang tải mô hình… {percent}%", { percent: Math.round(loaded * 100) })
              : t("Đang tải mô hình…")}
          </p>
        )}
        {readings &&
          shades &&
          INBODY_SEGMENTS.map((s) => (
            <Label
              // A new label per stage: the scene's inline placing never carries over. While the
              // model loads they stand where the flat figure puts them, so the numbers show.
              key={`${stage}-${s}`}
              segment={s}
              reading={readings[s]}
              shade={shades[s]}
              band={bandOf(mode, readings[s].pct)}
              hidden={hidden}
              style={stage === "3d" ? undefined : flatAt(FIGURE.anchors[s])}
              ref={
                stage === "3d"
                  ? (node) => {
                      labels.current[s] = node;
                    }
                  : undefined
              }
            />
          ))}
        {pick && stage === "3d" && (
          <Callout
            pick={pick}
            standing={pickedStanding}
            hidden={hidden}
            width={width}
            height={box.current?.clientHeight ?? 0}
            labels={() => INBODY_SEGMENTS.map((s) => labels.current[s])}
          />
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {stage === "3d" && said}
      </p>
      {detail}
      {bones ? null : weekOn ? (
        <WeekLegend />
      ) : readings ? (
        <Legend mode={mode} />
      ) : (
        <p className="mt-2 text-center t-foot text-text-2">
          {t("Lần đo này không có số từng vùng.")}
        </p>
      )}
      {edgeShown && (
        <p className="mt-1 text-center t-cap2 text-text-2">{t("Vòng mờ: mép dưới của chuẩn.")}</p>
      )}
      {stage === "3d" && (
        <>
          {/* What the muscles' colours tell: the scan, or this week's training (when there is a
              programme to read it from). */}
          {!bones && shares && (
            <fieldset aria-label={t("Màu trên cơ")} className="mt-3 min-w-0 border-0 p-0">
              <Segmented strong>
                {([false, true] as const).map((on) => (
                  <SegmentedButton
                    key={String(on)}
                    type="button"
                    className="min-h-11"
                    active={weekOn === on}
                    aria-pressed={weekOn === on}
                    onClick={() => setWeekFor(on ? view : null)}
                  >
                    {on ? t("Tuần này") : t("Lần đo")}
                  </SegmentedButton>
                ))}
              </Segmented>
            </fieldset>
          )}
          <fieldset aria-label={t("Tư thế")} className="mt-3 min-w-0 border-0 p-0">
            <Segmented strong>
              {POSES.map((name) => (
                <SegmentedButton
                  key={name}
                  type="button"
                  className="min-h-11"
                  active={pose === name}
                  aria-pressed={pose === name}
                  onClick={() => {
                    setPose(name);
                    live?.setPose(name);
                  }}
                >
                  {t(POSE_WORD[name])}
                </SegmentedButton>
              ))}
            </Segmented>
          </fieldset>
          <p className="mt-2 text-center t-cap2 text-text-2">
            {bones
              ? t("Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một xương để xem tên.")
              : weekOn
                ? t("Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ để xem.")
                : pose === "stand"
                  ? t(
                      "Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ hay một vòng đo để xem.",
                    )
                  : `${t("Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ để xem.")} ${
                      mode === "fat"
                        ? t("Vòng đo và lớp mỡ chỉ hiện khi đứng.")
                        : t("Vòng đo chỉ hiện khi đứng.")
                    }`}
          </p>
          {/* The 10 tapes as buttons: a ring is a thin target, and VoiceOver or a keyboard
              cannot reach one. Each opens the same callout as a tap on its ring. */}
          {pose === "stand" && !bones && !weekOn && (
            <fieldset
              aria-label={t("Vòng đo")}
              className="mt-2 flex min-w-0 flex-wrap justify-center gap-1.5 border-0 p-0"
            >
              {RING_SITES.filter((site) => site !== "shoulder" || shoulderRing).map(
                (site: RingSite) => (
                  <button
                    key={site}
                    type="button"
                    aria-pressed={pickedSite === site}
                    // The grade's colour in words, beside the name (which stays the site's own).
                    aria-description={standings[site] && t(standings[site].word)}
                    onClick={() => live?.selectSite(pickedSite === site ? null : site)}
                    className={`press-dim flex min-h-11 items-center gap-1.5 rounded-full px-3 t-cap ${pickedSite === site ? "bg-tint text-white" : "bg-fill-3 text-text"}`}
                  >
                    {standings[site] && (
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ring-1 ring-text-2/40 ${standings[site].dot}`}
                      />
                    )}
                    {t(SITE_VI[site])}
                  </button>
                ),
              )}
            </fieldset>
          )}
          <p className="mt-1 flex flex-wrap items-center justify-center text-center t-cap2 text-text-2">
            <a
              className="press-dim flex min-h-11 items-center px-1 text-ink"
              href={MODEL_URL}
              target="_blank"
              rel="noreferrer"
            >
              {t(
                "Mô hình giải phẫu “Male Full Body Ecorche” của Diego Luján García (diegoluga), đã chỉnh sửa",
              )}
            </a>
            <a
              className="press-dim flex min-h-11 items-center px-1 text-ink"
              href={LICENCE_URL}
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>
          </p>
          <p className="flex flex-wrap items-center justify-center text-center t-cap2 text-text-2">
            <a
              className="press-dim flex min-h-11 items-center px-1 text-ink"
              href={ATLAS_URL}
              target="_blank"
              rel="noreferrer"
            >
              {t("Xương sườn, cột sống, xương cánh tay và xương đùi từ Z-Anatomy, đã chỉnh sửa")}
            </a>
            <a
              className="press-dim flex min-h-11 items-center px-1 text-ink"
              href={ATLAS_LICENCE_URL}
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
          </p>
        </>
      )}
    </div>
  );
}
