export type RingTone = "kcal" | "protein" | "workout";

export type Ring = {
  /** The progressbar's name, e.g. "Calo hôm nay". */
  label: string;
  /** How far, and the target; null while unknown, so no arc is drawn. */
  value: number | null;
  max: number | null;
  /** aria-valuetext: the numbers in words, or why there are none. */
  text: string;
  tone: RingTone;
  /** Under Ẩn số the arc is not drawn (body and food numbers; sessions stay). */
  hidden?: boolean;
};

// Literal class names, so Tailwind finds them: the arc, its track (18 % of the colour, 28 % in
// the dark), and the darker head of a second lap.
const TONE: Record<RingTone, { arc: string; track: string; head: string }> = {
  kcal: { arc: "stroke-kcal", track: "stroke-kcal/18 dark:stroke-kcal/28", head: "fill-kcal-deep" },
  protein: {
    arc: "stroke-protein",
    track: "stroke-protein/18 dark:stroke-protein/28",
    head: "fill-protein-deep",
  },
  workout: {
    arc: "stroke-workout",
    track: "stroke-workout/18 dark:stroke-workout/28",
    head: "fill-workout-deep",
  },
};

const SIZE = 152;
const STROKE = 14;
const GAP = 3;
// Each ring sits STROKE + GAP inside the one around it. Classes, not a style: no number on the
// element under Ẩn số.
const INSET = ["inset-0", "inset-[17px]", "inset-[34px]"] as const;

const tenth = (x: number) => Math.round(x * 10) / 10;

/**
 * Activity-style concentric rings, outermost first, each a progressbar of its own. pathLength 100:
 * an arc is the share reached, drawn by its dash offset (which styles.css animates). Past 100% a
 * second lap of the same colour runs on top with a darker head: never red. Nothing is drawn at 0
 * (a round cap would leave a dot), while a number is unknown, or under Ẩn số.
 */
export function Rings({ rings }: { rings: Ring[] }) {
  return (
    <div className="relative size-[152px] shrink-0">
      {rings.map((ring, i) => {
        const d = SIZE - 2 * i * (STROKE + GAP);
        const c = d / 2;
        const r = (d - STROKE) / 2;
        const { value, max } = ring;
        const known = !ring.hidden && value !== null && max !== null && max > 0;
        const share = known ? value / max : 0;
        const laps = [Math.min(share, 1), Math.min(Math.max(share - 1, 0), 1)].map((s) =>
          tenth(s * 100),
        );
        const second = laps[1] ?? 0;
        const head = (second / 100) * 2 * Math.PI;
        const tone = TONE[ring.tone];
        return (
          <div
            key={ring.label}
            role="progressbar"
            aria-label={ring.label}
            aria-valuemin={0}
            aria-valuemax={known ? max : undefined}
            aria-valuenow={known ? Math.min(value, max) : undefined}
            aria-valuetext={ring.text}
            className={`absolute ${INSET[i] ?? ""}`}
          >
            {/* Rotated so every lap starts at 12 o'clock. */}
            <svg viewBox={`0 0 ${d} ${d}`} aria-hidden="true" className="size-full -rotate-90">
              <circle cx={c} cy={c} r={r} fill="none" strokeWidth={STROKE} className={tone.track} />
              {laps.map(
                (lap, n) =>
                  lap > 0 && (
                    <circle
                      // biome-ignore lint/suspicious/noArrayIndexKey: two fixed laps.
                      key={n}
                      data-arc={n + 1}
                      cx={c}
                      cy={c}
                      r={r}
                      fill="none"
                      strokeWidth={STROKE}
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray="100 100"
                      strokeDashoffset={tenth(100 - lap)}
                      className={`ring-arc ${tone.arc}`}
                    />
                  ),
              )}
              {second > 0 && (
                <circle
                  data-cap
                  cx={c + r * Math.cos(head)}
                  cy={c + r * Math.sin(head)}
                  r={STROKE / 2 - 1}
                  className={`ring-cap ${tone.head}`}
                />
              )}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
