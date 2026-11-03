import { useId } from "react";
import { t } from "../lib/i18n.ts";
import { TONE_TEXT, type Tone } from "./ui.tsx";

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * A small line with no axes (spec B.3): a 2 px line over a fill fading from 20 % to nothing, and a
 * 6 px dot with a halo on the last point. `label` says the numbers; null below two points.
 */
export function Sparkline({
  points,
  label,
  tone,
  className = "h-12 w-full",
}: {
  points: Array<{ x: number; y: number }>;
  label: string;
  tone: Tone;
  className?: string;
}) {
  const fadeId = useId();
  if (points.length < 2) return null;
  const W = 160;
  const H = 48;
  const PAD = 6;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  // A flat line sits in the middle; a small change is not blown up to the full height.
  const span = Math.max(y1 - y0, 1);
  const mid = (y0 + y1) / 2;
  [y0, y1] = [mid - span / 2, mid + span / 2];
  const at = (p: { x: number; y: number }) => ({
    x: round1(PAD + ((p.x - x0) / Math.max(x1 - x0, 1)) * (W - 2 * PAD)),
    y: round1(PAD + ((y1 - p.y) / (y1 - y0)) * (H - 2 * PAD)),
  });
  const pts = points.map(at);
  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const first = pts[0] as { x: number; y: number };
  const last = pts.at(-1) as { x: number; y: number };
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={`${className} overflow-visible ${TONE_TEXT[tone]}`}
    >
      <defs>
        <linearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity={0.2} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon points={`${first.x},${H} ${line} ${last.x},${H}`} fill={`url(#${fadeId})`} />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* The dot is drawn as a stroke-only path, so the stretched viewBox keeps it round. */}
      <path
        d={`M${last.x},${last.y}h0`}
        stroke="currentColor"
        strokeOpacity={0.25}
        strokeWidth={12}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={`M${last.x},${last.y}h0`}
        stroke="currentColor"
        strokeWidth={6}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_LONG = ["thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ nhật"];
// Literal class names, so Tailwind finds them.
const BAR: Record<Tone, { fill: string; dim: string; dot: string }> = {
  kcal: { fill: "fill-nutrition", dim: "fill-nutrition/45", dot: "fill-nutrition/25" },
  protein: { fill: "fill-nutrition", dim: "fill-nutrition/45", dot: "fill-nutrition/25" },
  workout: { fill: "fill-training", dim: "fill-training/45", dot: "fill-training/25" },
  weight: { fill: "fill-body", dim: "fill-body/45", dot: "fill-body/25" },
  streak: { fill: "fill-training", dim: "fill-training/45", dot: "fill-training/25" },
};

/**
 * Seven round-topped columns, Monday to Sunday (spec B.3): an empty day is a 4 px dot in the
 * track colour, today's column is full strength and the others lighter. The day labels are text;
 * the figure itself carries every number in its label.
 */
export function WeekBars({
  days,
  today,
  tone,
  unit,
}: {
  days: Array<{ day: string; value: number }>;
  today: string;
  tone: Tone;
  /** "phút", already in the reader's language: spoken after each value in the label. */
  unit: string;
}) {
  const W = 140;
  const H = 56;
  const max = Math.max(...days.map((d) => d.value), 1);
  const step = W / 7;
  const bar = 10;
  const colour = BAR[tone];
  const label = days
    .map((d, i) => {
      const day = t(WEEKDAY_LONG[i] ?? "");
      return d.value > 0 ? `${day} ${d.value} ${unit}` : t("{day} chưa có", { day });
    })
    .join(", ");
  return (
    <div>
      <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="h-14 w-full">
        {days.map((d, i) => {
          const cx = step * i + step / 2;
          if (d.value <= 0)
            return <circle key={d.day} cx={cx} cy={H - 2} r={2} className={colour.dot} />;
          const h = Math.max(bar, (d.value / max) * H);
          return (
            <rect
              key={d.day}
              x={cx - bar / 2}
              y={H - h}
              width={bar}
              height={h}
              rx={bar / 2}
              className={`bar-grow ${d.day === today ? colour.fill : colour.dim}`}
            />
          );
        })}
      </svg>
      <div aria-hidden="true" className="mt-1 grid grid-cols-7 text-center t-foot">
        {days.map((d, i) => (
          <span
            key={d.day}
            className={d.day === today ? "font-bold text-text" : "font-medium text-text-2"}
          >
            {t(WEEKDAY_SHORT[i] ?? "")}
          </span>
        ))}
      </div>
    </div>
  );
}
