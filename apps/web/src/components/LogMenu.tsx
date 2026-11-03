import type { ProgressView } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ComponentType, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../lib/i18n.ts";
import { DayFlagSheet, FLAG_WORD } from "./DayFlagSheet.tsx";
import {
  BallIcon,
  BandaidsIcon,
  MealIcon,
  MoonIcon,
  PlusIcon,
  RulerIcon,
  ScaleIcon,
  ShoeIcon,
  UserIcon,
} from "./icons.tsx";
import { SleepSheet } from "./SleepSheet.tsx";
import { SportLogSheet } from "./SportLogSheet.tsx";
import { StepsSheet } from "./StepsSheet.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { GlassButton } from "./ui.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";

type Item = { label: string; Icon: ComponentType<{ className?: string }>; run: () => void };

/** The sheets the menu opens. */
export type LogSheet = "weigh" | "sleep" | "steps" | "flag" | "sport";

/**
 * Hôm nay's one way in for logging: a glass "+" in the top bar opening an iOS menu under it, a
 * glyph and a word on each row, in three groups (the meal; the body and the day's numbers; a sick
 * or away day). A tap outside or Escape closes it and gives the focus back to the "+". The meal
 * sheet belongs to Hôm nay (one sheet and one undo note for the whole screen), so it only asks for
 * it. The other sheets live here, but Hôm nay holds which one is open (`open`), so its checklist
 * rows open the same sheets as the "+"; the tape measurements have their own page.
 */
export function LogMenu({
  onLogFood,
  open,
  onOpen,
}: {
  onLogFood: () => void;
  open: LogSheet | null;
  onOpen: (sheet: LogSheet | null) => void;
}) {
  const [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  // Today's weigh-in from TargetCard's query (or today's saved copy offline), never fetched from
  // here: TargetCard waits for the profile check before asking a brand-new user's targets.
  const { data } = useQuery({ ...targetsQueryOptions, enabled: false });
  const saved = data ?? savedTargets();
  const weighIn = saved?.weighIn ?? null;
  const flag = saved?.dayFlag ?? null;
  // A copy saved before recentDayFlags existed has none.
  const flags = saved?.recentDayFlags ?? [];
  // The last logged night from Tiến độ's cached data, as the pickers' start; never fetched here.
  const queryClient = useQueryClient();
  const sleep = queryClient.getQueryData<ProgressView>(["progress"])?.sleep[0] ?? null;
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    setMenu(false);
    trigger.current?.focus();
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: on open only; closeMenu is per render.
  useEffect(() => {
    if (!menu) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);
  const pick = (run: () => void) => () => {
    setMenu(false);
    run();
  };
  const close = () => onOpen(null);
  const groups: Item[][] = [
    [{ label: t("Ghi bữa ăn"), Icon: MealIcon, run: onLogFood }],
    [
      {
        label: weighIn ? t("Sửa cân nặng") : t("Nhập cân nặng"),
        Icon: ScaleIcon,
        run: () => onOpen("weigh"),
      },
      { label: t("Ghi giấc ngủ"), Icon: MoonIcon, run: () => onOpen("sleep") },
      { label: t("Ghi thể thao"), Icon: BallIcon, run: () => onOpen("sport") },
      { label: t("Nhập số đo"), Icon: RulerIcon, run: () => void navigate({ to: "/so-do" }) },
      {
        label: t("Thêm kết quả InBody"),
        Icon: UserIcon,
        run: () => void navigate({ to: "/inbody", search: { them: 1 } }),
      },
      { label: t("Ghi bước chân"), Icon: ShoeIcon, run: () => onOpen("steps") },
    ],
    [
      {
        // FLAG_WORD is DayFlagSheet's Vietnamese; its English is in that sheet's catalog.
        label: flag ? t("Hôm nay: {flag}", { flag: t(FLAG_WORD[flag]) }) : t("Ngày ốm hoặc đi xa"),
        Icon: BandaidsIcon,
        run: () => onOpen("flag"),
      },
    ],
  ];
  return (
    <>
      <GlassButton
        ref={trigger}
        aria-label={t("Ghi")}
        aria-haspopup="dialog"
        aria-expanded={menu}
        onClick={() => setMenu(true)}
      >
        <PlusIcon />
      </GlassButton>
      {/* On the body: inside the top bar the menu would be clipped to the bar's corner. */}
      {createPortal(
        <>
          {menu && (
            <>
              {/* The rest of the screen: a tap there closes the menu, as on iOS. */}
              <button
                type="button"
                aria-label={t("Đóng menu")}
                tabIndex={-1}
                className="fixed inset-0 z-40 cursor-default"
                onClick={closeMenu}
              />
              <div
                data-log-menu
                role="dialog"
                aria-label={t("Ghi")}
                className="menu-in menu-glass fixed top-[calc(max(16px,var(--k-safe-area-top))+52px)] right-[var(--margin)] z-40 w-[min(17.5rem,calc(100vw-2*var(--margin)))] overflow-hidden rounded-[26px]"
              >
                {groups.map((group, g) => (
                  <ul key={group[0]?.label} className={g > 0 ? "border-t-8 border-menu-gap" : ""}>
                    {group.map(({ label, Icon, run }, i) => (
                      <li key={label} className="[&+&]:border-t [&+&]:border-separator">
                        <button
                          ref={g === 0 && i === 0 ? first : undefined}
                          type="button"
                          className="flex min-h-12 w-full items-center gap-3 px-4 text-left t-body active:bg-fill-3"
                          onClick={pick(run)}
                        >
                          <Icon className="size-[22px] shrink-0" />
                          {label}
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </>
          )}
          {open === "weigh" && <WeighInSheet today={weighIn} onClose={close} />}
          {open === "sleep" && <SleepSheet last={sleep} onClose={close} />}
          {open === "sport" && <SportLogSheet onClose={close} />}
          {open === "steps" && <StepsSheet onClose={close} />}
          {open === "flag" && <DayFlagSheet flags={flags} onClose={close} />}
        </>,
        document.body,
      )}
    </>
  );
}
