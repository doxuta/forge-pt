import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ComponentType, type ReactNode, useId, useState } from "react";
import { BallIcon, MealIcon, RulerIcon, ScaleIcon, SignpostIcon, TimerIcon } from "./icons.tsx";
import { SportLogSheet } from "./SportLogSheet.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { GroupTitle, IconTile, type Tone } from "./ui.tsx";
import { WaistSheet } from "./WaistSheet.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";

// Content from the top, so every icon in a row lines up however its label wraps; h-full so every
// tile in a row is as tall as the tallest.
const TILE =
  "flex h-full min-h-24 w-full flex-col items-center justify-start gap-2 rounded-[20px] bg-card px-2 pt-3.5 pb-2.5 text-center text-[13px] leading-tight font-semibold active:scale-95 motion-safe:transition-transform";

type Icon = ComponentType<{ className?: string }>;

/** A white glyph on its colour over the label; the label alone names the tile. */
function Face({ Icon, tone, label }: { Icon: Icon; tone: Tone; label: ReactNode }) {
  return (
    <>
      <IconTile Icon={Icon} tone={tone} size="lg" />
      {/* One flex item, so a label wraps as text instead of stacking with the gap. */}
      <span>{label}</span>
    </>
  );
}

/**
 * "Lối tắt": the things done now and then, each a sheet or the screen that has it. The meal sheet
 * belongs to Hôm nay (the rings and today's meals open it too), so this tile only asks for it.
 */
export function QuickActions({ onLogFood }: { onLogFood: () => void }) {
  const titleId = useId();
  const [open, setOpen] = useState<"weigh" | "sport" | "waist" | null>(null);
  // Today's weigh-in from TargetCard's query (or today's saved copy offline, as WeightCard), never
  // fetched from here: TargetCard waits for the profile check before asking a brand-new user's targets.
  const { data } = useQuery({ ...targetsQueryOptions, enabled: false });
  const weighIn = (data ?? savedTargets())?.weighIn ?? null;
  const close = () => setOpen(null);
  const sheets: [key: "weigh" | "sport" | "waist", label: string, Icon, Tone][] = [
    ["weigh", weighIn ? "Sửa cân nặng" : "Nhập cân nặng", ScaleIcon, "weight"],
    ["sport", "Ghi thể thao", BallIcon, "protein"],
    ["waist", "Đo vòng eo", RulerIcon, "streak"],
  ];

  return (
    <section aria-labelledby={titleId} className="card-in">
      <GroupTitle id={titleId}>Lối tắt</GroupTitle>
      <ul className="mx-safe-4 mt-2 grid grid-cols-3 gap-3">
        <li>
          <button type="button" className={TILE} onClick={onLogFood}>
            <Face Icon={MealIcon} tone="kcal" label="Ghi bữa" />
          </button>
        </li>
        {sheets.map(([key, label, Icon, tone]) => (
          <li key={key}>
            <button type="button" className={TILE} onClick={() => setOpen(key)}>
              <Face Icon={Icon} tone={tone} label={label} />
            </button>
          </li>
        ))}
        <li>
          <Link to="/cai-dat" hash="ke-hoach" className={TILE}>
            <Face Icon={SignpostIcon} tone="workout" label="Nếu… thì…" />
          </Link>
        </li>
        <li>
          <Link to="/thu-nghiem" className={TILE}>
            <Face Icon={TimerIcon} tone="kcal" label="Đồng hồ nghỉ" />
          </Link>
        </li>
      </ul>
      {open === "weigh" && <WeighInSheet today={weighIn} onClose={close} />}
      {open === "sport" && <SportLogSheet onClose={close} />}
      {open === "waist" && <WaistSheet onClose={close} />}
    </section>
  );
}
