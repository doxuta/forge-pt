import { t } from "../lib/i18n.ts";
import { mmss } from "../lib/restTimer.ts";

/**
 * The ring's geometry in CSS px, the one source for the drawing and for the fit check in
 * test/rest-timer.test.ts: a small "Nghỉ" over the big time must sit inside the hole.
 */
export const RING = {
  px: 224,
  view: 120,
  r: 55,
  stroke: 8,
  labelPx: 17,
  labelLine: 22,
  timePx: 44,
  timeLine: 48,
} as const;

/** The hole's radius in CSS px: the circle inside the stroke. */
export const holeRadiusPx = () => ((RING.r - RING.stroke / 2) * RING.px) / RING.view;

/** The rest as a workout-colour ring that drains, with "Nghỉ" over "1:30" in the middle. */
export function RestRing({ left, total }: { left: number; total: number }) {
  // pathLength 100: the arc left is the share of the rest still to go.
  const share = total > 0 ? Math.round((left / total) * 1000) / 10 : 0;
  const c = RING.view / 2;
  return (
    <div className="relative mx-auto" style={{ width: RING.px, height: RING.px }}>
      <svg
        viewBox={`0 0 ${RING.view} ${RING.view}`}
        aria-hidden="true"
        className="size-full -rotate-90"
      >
        <circle
          cx={c}
          cy={c}
          r={RING.r}
          fill="none"
          strokeWidth={RING.stroke}
          className="stroke-tint/18 dark:stroke-tint/28"
        />
        {share > 0 && (
          <circle
            cx={c}
            cy={c}
            r={RING.r}
            fill="none"
            strokeWidth={RING.stroke}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={Math.round((100 - share) * 10) / 10}
            className="stroke-tint motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300 motion-safe:ease-linear"
          />
        )}
      </svg>
      {/* Two lines, so the time can stay big and still fit the hole; the space between the spans
          keeps the timer's text "Nghỉ 1:30" for screen readers. */}
      <p
        role="timer"
        className="absolute inset-0 flex flex-col items-center justify-center text-center font-bold text-text tabular-nums"
      >
        <span
          className="font-semibold"
          style={{ fontSize: RING.labelPx, lineHeight: `${RING.labelLine}px` }}
        >
          {t("Nghỉ")}
        </span>{" "}
        <span style={{ fontSize: RING.timePx, lineHeight: `${RING.timeLine}px` }}>
          {mmss(left)}
        </span>
      </p>
    </div>
  );
}
