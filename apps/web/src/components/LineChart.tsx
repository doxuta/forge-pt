import type { ReactElement } from "react";
import { TONE_TEXT, type Tone } from "./ui.tsx";

export interface ChartPoint {
  x: number;
  y: number;
}

const BOX = { width: 320, height: 160, pad: 8 };
// Room on the left for the y labels ("70,3 kg" at 12 px), so they never sit on the oldest points.
const LABEL_GUTTER = 60;
// Room under the plot for the date ticks.
const TICK_GUTTER = 18;
const round1 = (v: number) => Math.round(v * 10) / 10;
// A flat axis is widened so a lone value sits in the middle instead of dividing by zero.
const widen = ([lo, hi]: [number, number], by: number): [number, number] =>
  lo === hi ? [lo - by, hi + by] : [lo, hi];

/**
 * SVG "x,y x,y" coordinates (1 decimal) of `points` inside the padded box; y grows down.
 * `box.left` (default 0) is extra room before the plot, for the y labels.
 */
export function chartPoints(
  points: ChartPoint[],
  box: { width: number; height: number; pad: number; left?: number },
  domain: { x: [number, number]; y: [number, number] },
): string {
  const [x0, x1] = widen(domain.x, 1);
  const [y0, y1] = widen(domain.y, 0.5);
  const x = box.pad + (box.left ?? 0);
  const w = box.width - box.pad - x;
  const h = box.height - 2 * box.pad;
  return points
    .map(
      (p) =>
        `${round1(x + ((p.x - x0) / (x1 - x0)) * w)},${round1(box.pad + ((y1 - p.y) / (y1 - y0)) * h)}`,
    )
    .join(" ");
}

const extent = (values: number[]): [number, number] => [Math.min(...values), Math.max(...values)];

/** The line cut where a point says `restart` (a confirmed jump): each piece is drawn on its own. */
function segments<T extends ChartPoint & { restart?: boolean }>(line: T[]): T[][] {
  const out: T[][] = [];
  for (const p of line) {
    const last = out.at(-1);
    if (!last || p.restart) out.push([p]);
    else last.push(p);
  }
  return out;
}

/**
 * A small line chart in one activity colour: `line` as polylines (a new one at each `restart`,
 * whose first point is a ringed marker, the last one labelled `restartLabel`), `band` as one
 * shaded polygon, `dots` as circles (`muted` = a weigh-in left out). `yLabels` are [bottom, top]
 * in a gutter of their own, `xTicks` dates under the plot, both in the secondary text colour.
 * Null when there is nothing to draw.
 */
export function LineChart({
  label,
  line,
  restartLabel,
  dots = [],
  band = [],
  yLabels,
  xTicks = [],
  tone = "weight",
}: {
  label: string;
  line: Array<ChartPoint & { restart?: boolean }>;
  restartLabel?: string | false | undefined;
  dots?: Array<ChartPoint & { muted?: boolean }>;
  band?: Array<{ x: number; low: number; high: number }>;
  yLabels?: [string, string];
  xTicks?: Array<{ x: number; label: string }>;
  tone?: Tone;
}): ReactElement | null {
  const xs = [...line, ...dots, ...band].map((p) => p.x);
  if (xs.length === 0) return null;
  const ys = [...line, ...dots].map((p) => p.y).concat(band.flatMap((b) => [b.low, b.high]));
  const domain = { x: extent(xs), y: extent(ys) };
  const below = xTicks.length > 0 ? TICK_GUTTER : 0;
  // The plot keeps its 160 height; the date ticks get their own strip under it.
  const box = { ...BOX, left: yLabels ? LABEL_GUTTER : 0 };
  const at = (points: ChartPoint[]) => chartPoints(points, box, domain);
  const xy = (p: ChartPoint) => at([p]).split(",").map(Number) as [number, number];
  const restarts = line.filter((p) => p.restart);
  const lastRestart = restarts.at(-1);
  // Highs left to right, then lows back, so the polygon closes on itself.
  const bandPoints = [
    ...band.map((b) => ({ x: b.x, y: b.high })),
    ...[...band].reverse().map((b) => ({ x: b.x, y: b.low })),
  ];
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${BOX.width} ${BOX.height + below}`}
      className={`h-auto w-full ${TONE_TEXT[tone]}`}
    >
      {band.length > 0 && (
        <polygon points={at(bandPoints)} fill="currentColor" fillOpacity={0.15} stroke="none" />
      )}
      {segments(line).map((piece) => (
        <polyline
          key={piece[0]?.x}
          points={at(piece)}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {dots.map((d) => {
        const [cx, cy] = at([d]).split(",");
        return (
          <circle
            key={`${d.x}:${d.y}`}
            cx={cx}
            cy={cy}
            r={2.5}
            fill="currentColor"
            fillOpacity={d.muted ? 0.25 : 0.55}
          />
        );
      })}
      {restarts.map((p) => {
        const [cx, cy] = xy(p);
        return (
          <circle
            key={`restart:${p.x}`}
            data-restart
            cx={cx}
            cy={cy}
            r={5}
            strokeWidth={2.5}
            stroke="currentColor"
            className="fill-card"
          />
        );
      })}
      {lastRestart &&
        restartLabel &&
        (() => {
          const [cx, cy] = xy(lastRestart);
          // Left of the marker near the right edge, above it unless it sits at the top.
          const right = cx > BOX.width / 2;
          return (
            <text
              x={right ? cx - 9 : cx + 9}
              y={cy < 24 ? cy + 18 : cy - 9}
              fontSize={12}
              fontWeight={600}
              textAnchor={right ? "end" : "start"}
              className="fill-text"
            >
              {restartLabel}
            </text>
          );
        })()}
      {yLabels && (
        <>
          {/* A flat stretch (one weigh-in after a restart) has one value: say it once, mid-height
              where the line sits. */}
          {yLabels[0] === yLabels[1] ? (
            <text x={BOX.pad} y={BOX.height / 2 + 4} fontSize={12} className="fill-text-2">
              {yLabels[0]}
            </text>
          ) : (
            <>
              <text x={BOX.pad} y={BOX.height - BOX.pad + 4} fontSize={12} className="fill-text-2">
                {yLabels[0]}
              </text>
              <text x={BOX.pad} y={BOX.pad + 4} fontSize={12} className="fill-text-2">
                {yLabels[1]}
              </text>
            </>
          )}
        </>
      )}
      {xTicks.map((t, i) => {
        const [tx] = xy({ x: t.x, y: domain.y[0] });
        return (
          <text
            key={t.label}
            x={tx}
            y={BOX.height + below - 3}
            fontSize={12}
            textAnchor={i === 0 ? "start" : "end"}
            className="fill-text-2"
          >
            {t.label}
          </text>
        );
      })}
    </svg>
  );
}
