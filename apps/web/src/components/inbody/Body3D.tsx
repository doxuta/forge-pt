import { INBODY_SEGMENTS, type InBodySegment } from "@forge/engine";
import { type CSSProperties, type Ref, useEffect, useLayoutEffect, useRef, useState } from "react";
import { shown } from "../../lib/hideNumbers.ts";
import { locale, t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
// Types only: a value import would pull three.js into the main bundle.
import type { Body3DScene, SceneColours } from "./body3dScene.ts";

/**
 * A scan's segments on a body: a three.js figure the owner turns with a finger, each arm, leg and
 * the trunk coloured by the sheet's own band, its kg, % and band word beside it. three.js loads
 * only here, after the first paint, from body3dScene.ts; without WebGL 2, or when it fails, the
 * same figure is drawn flat. Front on, as when facing someone: the person's left is on the
 * screen's right (the InBody sheet prints its figure the other way round, so every label names its
 * side).
 */

/** One reading per segment, as the sheet prints it: kg, and the % of the normal amount. */
export type SegmentReadings = Record<InBodySegment, { kg: number; pct: number }>;
export type Band = "under" | "normal" | "over";
type Mode = "lean" | "fat";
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
  // Fat by amount, one hue from pale to deep: a lean build's Under reads as little fat, not as a
  // warning. Tinted with white rather than faded into the card, which turns it brown in the dark.
  fat: {
    under: {
      fill: "fill-[color-mix(in_srgb,var(--color-zone-watch)_35%,white)]",
      dot: "bg-[color-mix(in_srgb,var(--color-zone-watch)_35%,white)]",
      token: "--color-zone-watch",
      tint: 0.35,
    },
    normal: {
      fill: "fill-[color-mix(in_srgb,var(--color-zone-watch)_65%,white)]",
      dot: "bg-[color-mix(in_srgb,var(--color-zone-watch)_65%,white)]",
      token: "--color-zone-watch",
      tint: 0.65,
    },
    over: { fill: "fill-zone-watch", dot: "bg-zone-watch", token: "--color-zone-watch", tint: 1 },
  },
};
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
  "--color-zone-watch": "#ff8d28",
  "--color-body": "#0098a8",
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

/**
 * The figure's colours as the solid colours they show on the card, from the tokens of the current
 * light or dark (null shades: no segment readings, all neutral).
 */
function solidColours(shades: Record<InBodySegment, Shade> | null): SceneColours {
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
    trunk: [0, 1.06],
    rightLeg: [-0.42, 0.42],
    leftLeg: [0.42, 0.42],
  },
};

const BOX_PX = 320; // the figure's height (h-80)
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
 * number). The chip is the card's solid colour: the trunk's sits on the body, and a see-through
 * one would let the segment's colour under the text, below 4.5:1 in light mode.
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
      className="pointer-events-none absolute top-0 left-0 flex flex-col items-center whitespace-nowrap rounded-lg bg-card px-1.5 py-0.5"
    >
      <span className="flex items-center gap-1 t-cap2 text-text-2">
        <span className={`size-1.5 rounded-full ${shade.dot}`} />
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
            <span aria-hidden="true" className={`size-2 rounded-full ${SHADES[mode][band].dot}`} />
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

/** three.js's context: none on a software renderer, where the flat figure is kinder to the battery. */
const GL_OPTIONS: WebGLContextAttributes = {
  alpha: true,
  antialias: true,
  depth: true,
  stencil: false,
  premultipliedAlpha: true,
  powerPreference: "low-power",
  failIfMajorPerformanceCaveat: true,
};

export function Body3D({
  lean,
  fat,
  mode,
  hidden,
}: {
  lean: SegmentReadings | null;
  fat: SegmentReadings | null;
  mode: Mode;
  hidden: boolean;
}) {
  const readings = mode === "lean" ? lean : fat;
  const shades = readings && shadesOf(mode, readings);
  const [stage, setStage] = useState<Stage>(() =>
    typeof WebGL2RenderingContext === "undefined" ? "flat" : "loading",
  );
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<Body3DScene | null>(null);
  const labels = useRef<Partial<Record<InBodySegment, HTMLSpanElement | null>>>({});

  // Once: a WebGL 2 context on a canvas of our own, then three.js, fetched now and only here. A
  // late import after unmount (StrictMode mounts twice) is dropped, and its context let go: iOS
  // allows only a few at a time.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof WebGL2RenderingContext === "undefined") return;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", GL_OPTIONS);
    if (!gl) {
      setStage("flat");
      return;
    }
    let live: Body3DScene | null = null;
    let cancelled = false;
    const stop = () => {
      if (live) live.dispose();
      else gl.getExtension("WEBGL_lose_context")?.loseContext();
      live = null;
      scene.current = null;
    };
    const fallBack = () => {
      stop();
      setStage("flat");
    };
    import("./body3dScene.ts")
      .then(({ mountBody }) => {
        if (cancelled) return;
        live = mountBody({
          canvas,
          gl,
          box: el,
          figure: FIGURE,
          label: (s) => labels.current[s] ?? null,
          onLost: fallBack,
        });
        scene.current = live;
        setStage("3d");
      })
      .catch(() => {
        if (!cancelled) fallBack();
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  // Colours from the tokens now, and again when the page turns light or dark (.dark on <html>,
  // which index.html follows from prefers-color-scheme). Each paint also places the labels.
  useLayoutEffect(() => {
    const live = scene.current;
    if (stage !== "3d" || !live) return;
    const paint = () => live.update(solidColours(readings && shadesOf(mode, readings)));
    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => theme.disconnect();
  }, [stage, mode, readings]);

  const flat = stage === "flat";
  return (
    <div>
      <div
        ref={box}
        role="img"
        aria-label={describe(mode, readings, hidden)}
        className={`relative h-80 touch-pan-y select-none overflow-hidden ${stage === "3d" ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        {stage !== "3d" && <FlatBody shades={flat ? shades : null} />}
        {readings &&
          shades &&
          stage !== "loading" &&
          INBODY_SEGMENTS.map((s) => (
            <Label
              // A new label per stage: the scene's inline placing never carries over.
              key={`${stage}-${s}`}
              segment={s}
              reading={readings[s]}
              shade={shades[s]}
              band={bandOf(mode, readings[s].pct)}
              hidden={hidden}
              style={flat ? flatAt(FIGURE.anchors[s]) : undefined}
              ref={
                flat
                  ? undefined
                  : (node) => {
                      labels.current[s] = node;
                    }
              }
            />
          ))}
      </div>
      {readings ? (
        <Legend mode={mode} />
      ) : (
        <p className="mt-2 text-center t-foot text-text-2">
          {t("Lần đo này không có số từng vùng.")}
        </p>
      )}
    </div>
  );
}
