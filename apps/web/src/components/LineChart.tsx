import { addDays, daysBetween } from "@forge/engine";
import { type PointerEvent, type ReactElement, type ReactNode, useState } from "react";
import { dayShort } from "../lib/today.ts";
import { TONE_TEXT, type Tone } from "./ui.tsx";

export interface ChartPoint {
  x: number;
  y: number;
}

const BOX = { width: 320, height: 160, pad: 8 };
// Small multiples, as the three rows of InBody's history.
const COMPACT_HEIGHT = 96;
// Room under the plot for the date ticks.
const TICK_GUTTER = 18;
// Room before the first day, so its date centres on its own line without leaving the box.
const PLOT_INSET = 12;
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

// Room on the right for Health-style axis numbers ("56,5").
const AXIS_GUTTER = 34;
/** How wide the plot is, in chart units; on a 390 px phone a unit is about a pixel. */
export const PLOT_WIDTH = BOX.width - AXIS_GUTTER - 2 * BOX.pad - PLOT_INSET;
// A date at 12 px is about 6,6 units a character ("Nov 14"); 42 units keep two English ones apart.
const CHAR = 6.6;
const TICK_PITCH = 42;
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];

/**
 * Round gridline values covering [lo, hi], at least `minSpan` apart top to bottom, three to five
 * lines: a 56 kg alone gets 55–57, not a hair-thin axis that blows a 0,1 kg wobble up to full height.
 * `most` caps the steps between lines, for a chart too short for five.
 */
export function niceTicks(lo: number, hi: number, minSpan: number, most = 4): number[] {
  if (hi - lo < minSpan) {
    const mid = (lo + hi) / 2;
    [lo, hi] = [mid - minSpan / 2, mid + minSpan / 2];
  }
  const step = STEPS.find((s) => (hi - lo) / s <= most) ?? STEPS[STEPS.length - 1] ?? 1;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step - 1e-9; v += step)
    out.push(Math.round(v * 100) / 100);
  return out;
}

/**
 * Date ticks at `days`, x counted in days from `origin`. Never a day after today unless a
 * projection band reaches it: the room right of today has no line and no label.
 */
export function dayTicks(
  days: string[],
  origin: string,
  today: string,
  bandEnd?: string,
): Array<{ x: number; label: string }> {
  const limit = bandEnd && bandEnd > today ? bandEnd : today;
  return [...new Set(days)]
    .filter((d) => d <= limit)
    .sort()
    .map((day) => ({ x: daysBetween(origin, day), label: dayShort(day) }));
}

/**
 * Evenly spaced dates for an axis from `origin` to `end`, counted from today so today has its own
 * date: every day on a week's axis, so each point sits on its line, then every 2 days, then whole
 * weeks far enough apart to read on a phone.
 * `plotDays` is how many days the plot's width holds, when that is more than the dates cover.
 */
export function axisTicks({
  origin,
  end,
  today,
  bandEnd,
  plotDays,
}: {
  origin: string;
  end: string;
  today: string;
  bandEnd?: string | undefined;
  plotDays?: number;
}): Array<{ x: number; label: string }> {
  const anchor = end < today ? end : today;
  const last = bandEnd && bandEnd > anchor ? bandEnd : anchor;
  const span = plotDays ?? daysBetween(origin, last > end ? last : end);
  const step =
    span <= 7 ? 1 : span <= 10 ? 2 : 7 * Math.ceil((TICK_PITCH * span) / (PLOT_WIDTH * 7));
  const days: string[] = [];
  for (let d = anchor; d >= origin; d = addDays(d, -step)) days.unshift(d);
  for (let d = addDays(anchor, step); d <= last; d = addDays(d, step)) days.push(d);
  return dayTicks(days, origin, today, bandEnd);
}

/**
 * The line cut where a point says `restart` (a confirmed jump) or `gap` (the first weigh-in after
 * more than a week without one): each piece is drawn on its own.
 */
function segments<T extends ChartPoint & { restart?: boolean; gap?: boolean }>(line: T[]): T[][] {
  const out: T[][] = [];
  for (const p of line) {
    const last = out.at(-1);
    if (!last || p.restart || p.gap) out.push([p]);
    else last.push(p);
  }
  return out;
}

/**
 * A line chart in one activity colour, and the only one in the app, so every time series reads
 * alike: `line` as polylines (a new one at each `restart`, whose first point is a ringed marker,
 * the last one labelled `restartLabel`, and at each `gap`, unmarked: nothing was measured between
 * the two; a lone point is a dot), `band` as one shaded polygon, `dots` as circles (`muted` = a
 * weigh-in left out, `solid` = a point of the line itself, not a scatter around it), over dashed
 * gridlines with their numbers on the right and a vertical line over each date of `xTicks`. Null
 * when there is nothing to draw.
 */
export function LineChart({
  label,
  line,
  restartLabel,
  dots = [],
  band = [],
  xTicks = [],
  xDomain,
  yAxis,
  tone = "weight",
  readouts = [],
  compact = false,
  behind,
}: {
  label: string;
  line: Array<ChartPoint & { restart?: boolean; gap?: boolean }>;
  restartLabel?: string | false | undefined;
  dots?: Array<ChartPoint & { muted?: boolean; solid?: boolean }>;
  band?: Array<{ x: number; low: number; high: number }>;
  xTicks?: Array<{ x: number; label: string }>;
  /** The time window to show, wider than the data (a lone weigh-in still sits in its month). */
  xDomain?: [number, number];
  /**
   * Health-style axis: round gridlines with their numbers on the right. `lines` and `range` replace
   * the round ones where other values carry the meaning (BMI's cut-offs).
   */
  yAxis: {
    minSpan: number;
    format: (v: number) => string;
    lines?: number[];
    range?: [number, number];
  };
  tone?: Tone;
  /**
   * Points a finger can land on, as in Health: touching or dragging across the chart picks the
   * nearest by date and shows its `text` ("T4 04/11 · 56,2 kg") over a cursor line.
   */
  readouts?: Array<ChartPoint & { text: string }>;
  /** A shorter plot, for small multiples. */
  compact?: boolean;
  /** Drawn under the grid and the data, on the chart's own y scale and plot edges. */
  behind?: (plot: { y: (v: number) => number; left: number; right: number }) => ReactNode;
}): ReactElement | null {
  const [picked, setPicked] = useState<number | null>(null);
  const xs = [...line, ...dots, ...band].map((p) => p.x);
  if (xs.length === 0) return null;
  const ys = [...line, ...dots].map((p) => p.y).concat(band.flatMap((b) => [b.low, b.high]));
  const [ylo, yhi] = extent(ys);
  const grid = yAxis.lines ?? niceTicks(ylo, yhi, yAxis.minSpan, compact ? 3 : 4);
  const domain = {
    x: xDomain ?? extent(xs),
    y: yAxis.range ?? (grid.length > 1 ? ([grid[0], grid.at(-1)] as [number, number]) : extent(ys)),
  };
  const below = xTicks.length > 0 ? TICK_GUTTER : 0;
  // The plot keeps its height; the date ticks get their own strip under it.
  const box = {
    ...BOX,
    width: BOX.width - AXIS_GUTTER,
    height: compact ? COMPACT_HEIGHT : BOX.height,
    left: PLOT_INSET,
  };
  const at = (points: ChartPoint[]) => chartPoints(points, box, domain);
  const xy = (p: ChartPoint) => at([p]).split(",").map(Number) as [number, number];
  const shown = picked === null ? null : (readouts[picked] ?? null);
  // The nearest readout by date to where the finger is, in the chart's own units.
  function pick(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const sx = ((e.clientX - rect.left) / rect.width) * BOX.width;
    let best = 0;
    for (const [i, r] of readouts.entries())
      if (Math.abs(xy(r)[0] - sx) < Math.abs(xy(readouts[best] as ChartPoint)[0] - sx)) best = i;
    setPicked(best);
  }
  const left = box.pad;
  const right = box.width - box.pad;
  // Newest first, each date only where it clears the one kept after it, so none ever overlap.
  const dates: typeof xTicks = [];
  for (const tick of [...xTicks].reverse()) {
    const kept = dates[0];
    const room = ((tick.label.length + (kept?.label.length ?? 0)) * CHAR) / 2 + 2;
    if (
      !kept ||
      xy({ x: kept.x, y: domain.y[0] })[0] - xy({ x: tick.x, y: domain.y[0] })[0] >= room
    )
      dates.unshift(tick);
  }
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
      viewBox={`0 0 ${BOX.width} ${box.height + below}`}
      className={`h-auto w-full ${TONE_TEXT[tone]} ${readouts.length ? "touch-pan-y" : ""}`}
      onPointerDown={readouts.length ? pick : undefined}
      onPointerMove={readouts.length ? (e) => e.buttons && pick(e) : undefined}
      onPointerLeave={readouts.length ? () => setPicked(null) : undefined}
    >
      {behind?.({ y: (v) => xy({ x: domain.x[0], y: v })[1], left, right })}
      {grid.map((v) => {
        const [, gy] = xy({ x: domain.x[0], y: v });
        return (
          <g key={`grid:${v}`}>
            <line
              x1={left}
              x2={right}
              y1={gy}
              y2={gy}
              strokeDasharray="2 3"
              className="stroke-separator"
            />
            <text
              x={BOX.width - 2}
              y={gy + 4}
              fontSize={11}
              textAnchor="end"
              className="fill-text-2"
            >
              {yAxis.format(v)}
            </text>
          </g>
        );
      })}
      {dates.map((t) => {
        const [tx] = xy({ x: t.x, y: domain.y[0] });
        return (
          <line
            key={`vgrid:${t.x}`}
            x1={tx}
            x2={tx}
            y1={box.pad}
            y2={box.height - box.pad}
            className="stroke-separator"
          />
        );
      })}
      {band.length > 0 && (
        <polygon points={at(bandPoints)} fill="currentColor" fillOpacity={0.15} stroke="none" />
      )}
      {segments(line).map((piece) => {
        const [first] = piece;
        // A lone point is no line at all: a dot keeps it on the chart (a restart has its ring).
        if (first && !first.restart && piece.length === 1) {
          const [cx, cy] = xy(first);
          return <circle key={first.x} cx={cx} cy={cy} r={2.5} fill="currentColor" />;
        }
        return (
          <polyline
            key={first?.x}
            points={at(piece)}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
      {dots.map((d) => {
        const [cx, cy] = at([d]).split(",");
        return (
          <circle
            key={`${d.x}:${d.y}`}
            cx={cx}
            cy={cy}
            r={d.solid ? 3 : line.length === 0 ? 4 : 2.5}
            fill="currentColor"
            fillOpacity={d.solid ? 1 : d.muted ? 0.25 : line.length === 0 ? 0.9 : 0.55}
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
      {dates.map((t) => {
        const [tx] = xy({ x: t.x, y: domain.y[0] });
        // Centred on its line; only a date that would leave the box is nudged back in.
        const half = (t.label.length * CHAR) / 2;
        return (
          <text
            key={t.label}
            x={Math.min(Math.max(tx, half), BOX.width - half)}
            y={box.height + below - 3}
            fontSize={12}
            textAnchor="middle"
            className="fill-text-2"
          >
            {t.label}
          </text>
        );
      })}
      {shown &&
        (() => {
          const [cx, cy] = xy(shown);
          // The readout sits at the top, kept inside the box, as Health's floating label.
          const w = Math.min(box.width - 2 * box.pad, 7 * shown.text.length + 16);
          const lx = Math.max(box.pad, Math.min(cx - w / 2, box.width - box.pad - w));
          return (
            <g data-readout>
              <line
                x1={cx}
                x2={cx}
                y1={box.pad + 22}
                y2={box.height - box.pad}
                stroke="currentColor"
                strokeWidth={1.5}
              />
              <circle
                cx={cx}
                cy={cy}
                r={5}
                fill="currentColor"
                strokeWidth={2}
                className="stroke-card"
              />
              <rect x={lx} y={0} width={w} height={22} rx={11} className="fill-fill-3" />
              <text
                x={lx + w / 2}
                y={15}
                fontSize={12}
                fontWeight={600}
                textAnchor="middle"
                className="fill-text"
              >
                {shown.text}
              </text>
            </g>
          );
        })()}
      {shown && <desc aria-live="polite">{shown.text}</desc>}
    </svg>
  );
}
