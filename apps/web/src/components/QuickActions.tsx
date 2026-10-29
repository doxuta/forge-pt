import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ComponentType, type ReactNode, useId, useState } from "react";
import { BallIcon, MealIcon, RulerIcon, ScaleIcon, SignpostIcon, TimerIcon } from "./icons.tsx";
import { SportLogSheet } from "./SportLogSheet.tsx";
import { targetsQueryOptions } from "./TargetCard.tsx";
import { WaistSheet } from "./WaistSheet.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";

// Content from the top, so every icon in a row lines up however its label wraps; h-full so every
// tile in a row is as tall as the tallest.
const TILE =
  "flex h-full min-h-24 w-full flex-col items-center justify-start gap-2 rounded-2xl bg-white px-2 pt-3 pb-2 text-center text-[13px] leading-tight font-medium shadow-sm ring-1 ring-black/5 transition-transform active:scale-95";

type Icon = ComponentType<{ className?: string }>;

/** Icon on a tinted disc over the label; the label alone names the tile. */
function Face({ Icon, tint, label }: { Icon: Icon; tint: string; label: ReactNode }) {
  return (
    <>
      <span className={`flex size-10 items-center justify-center rounded-full ${tint}`}>
        <Icon className="size-6" />
      </span>
      {/* One flex item, so "Cân" and "hôm nay" wrap as text instead of stacking with the gap. */}
      <span>{label}</span>
    </>
  );
}

/**
 * Hôm nay's shortcuts to the things done now and then: a sheet, or the screen that has it. The meal
 * sheet belongs to Hôm nay (the rings and today's meals open it too), so this tile only asks for it.
 */
export function QuickActions({ onLogFood }: { onLogFood: () => void }) {
  const titleId = useId();
  const [open, setOpen] = useState<"weigh" | "sport" | "waist" | null>(null);
  // Today's weigh-in from TargetCard's query, never fetched from here: TargetCard waits for the
  // profile check before asking a brand-new user's targets.
  const weighIn = useQuery({ ...targetsQueryOptions, enabled: false }).data?.weighIn ?? null;
  const close = () => setOpen(null);
  // "hôm nay" never splits across two lines.
  const today = <span className="whitespace-nowrap">hôm nay</span>;
  const sheets: [key: "weigh" | "sport" | "waist", label: ReactNode, Icon, tint: string][] = [
    [
      "weigh",
      weighIn ? <>Sửa cân {today}</> : <>Cân {today}</>,
      ScaleIcon,
      "bg-[#c2410c]/10 text-[#c2410c]",
    ],
    ["sport", "Ghi thể thao", BallIcon, "bg-[#1d4ed8]/10 text-[#1d4ed8]"],
    ["waist", "Đo vòng eo", RulerIcon, "bg-[#0f766e]/10 text-[#0f766e]"],
  ];

  return (
    <section aria-labelledby={titleId} className="mt-6">
      <h2 id={titleId} className="px-safe-4 text-[17px] font-semibold">
        Thao tác nhanh
      </h2>
      <ul className="mx-safe-4 mt-3 grid grid-cols-3 gap-3">
        <li>
          <button type="button" className={TILE} onClick={onLogFood}>
            <Face Icon={MealIcon} tint="bg-kcal/10 text-kcal" label="Ghi bữa" />
          </button>
        </li>
        {sheets.map(([key, label, Icon, tint]) => (
          <li key={key}>
            <button type="button" className={TILE} onClick={() => setOpen(key)}>
              <Face Icon={Icon} tint={tint} label={label} />
            </button>
          </li>
        ))}
        <li>
          <Link to="/cai-dat" hash="ke-hoach" className={TILE}>
            <Face Icon={SignpostIcon} tint="bg-[#6d28d9]/10 text-[#6d28d9]" label="Nếu… thì…" />
          </Link>
        </li>
        <li>
          <Link to="/thu-nghiem" className={TILE}>
            <Face Icon={TimerIcon} tint="bg-[#b45309]/10 text-[#b45309]" label="Đồng hồ nghỉ" />
          </Link>
        </li>
      </ul>
      {open === "weigh" && <WeighInSheet today={weighIn} onClose={close} />}
      {open === "sport" && <SportLogSheet onClose={close} />}
      {open === "waist" && <WaistSheet onClose={close} />}
    </section>
  );
}
