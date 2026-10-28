import type { ReactElement } from "react";

export interface ChartPoint {
  x: number;
  y: number;
}

const BOX = { width: 320, height: 160, pad: 8 };
// Room on the left for the y labels, so they never sit on the oldest points.
const LABEL_GUTTER = 44;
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

/**
 * A small line chart: `line` as a polyline, `band` as one shaded polygon, `dots` as circles
 * (`muted` = a weigh-in left out). `yLabels` are [bottom, top]. Null when there is nothing to draw.
 */
export function LineChart({
  label,
  line,
  dots = [],
  band = [],
  yLabels,
}: {
  label: string;
  line: ChartPoint[];
  dots?: Array<ChartPoint & { muted?: boolean }>;
  band?: Array<{ x: number; low: number; high: number }>;
  yLabels?: [string, string];
}): ReactElement | null {
  const xs = [...line, ...dots, ...band].map((p) => p.x);
  if (xs.length === 0) return null;
  const ys = [...line, ...dots].map((p) => p.y).concat(band.flatMap((b) => [b.low, b.high]));
  const domain = { x: extent(xs), y: extent(ys) };
  const box = { ...BOX, left: yLabels ? LABEL_GUTTER : 0 };
  const at = (points: ChartPoint[]) => chartPoints(points, box, domain);
  // Highs left to right, then lows back, so the polygon closes on itself.
  const bandPoints = [
    ...band.map((b) => ({ x: b.x, y: b.high })),
    ...[...band].reverse().map((b) => ({ x: b.x, y: b.low })),
  ];
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${BOX.width} ${BOX.height}`}
      className="h-auto w-full text-accent"
    >
      {band.length > 0 && (
        <polygon points={at(bandPoints)} fill="currentColor" fillOpacity={0.15} stroke="none" />
      )}
      {line.length > 0 && (
        <polyline points={at(line)} fill="none" stroke="currentColor" strokeWidth={2} />
      )}
      {dots.map((d) => {
        const [cx, cy] = at([d]).split(",");
        return (
          <circle
            key={`${d.x}:${d.y}`}
            cx={cx}
            cy={cy}
            r={2.5}
            fill="currentColor"
            fillOpacity={d.muted ? 0.25 : 0.6}
          />
        );
      })}
      {yLabels && (
        <>
          <text x={BOX.pad} y={BOX.height - 2} fontSize={10} fill="currentColor">
            {yLabels[0]}
          </text>
          <text x={BOX.pad} y={BOX.pad + 4} fontSize={10} fill="currentColor">
            {yLabels[1]}
          </text>
        </>
      )}
    </svg>
  );
}
