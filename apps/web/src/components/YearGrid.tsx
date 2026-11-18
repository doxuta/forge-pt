import { addDays, DONE, type DoneKind, doneCount, type YearView } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "../lib/api.ts";
import { locale, t } from "../lib/i18n.ts";
import { dayShort } from "../lib/today.ts";
import { Section } from "./ui.tsx";

/**
 * "Cả năm": one cell a day, a week a column, darker the more of weighing, eating, sleeping and
 * training the day holds (engine year.ts). The newest weeks are in view; older ones scroll in
 * from the left. A tap on a cell names the day and what it holds; today is named at first.
 * Shades of the label colour, not a metric's: the four are counted together here.
 * Nothing without the network: the grid is a look back, not something to act on.
 */
export const yearQueryOptions = {
  queryKey: ["progress", "year"],
  queryFn: () => api<YearView>("/api/progress/year"),
} as const;

// 0 to 4 things done. Every step is told from its neighbours without colour (WCAG 1.4.1).
const SHADE = ["bg-fill-3", "bg-text/25", "bg-text/45", "bg-text/70", "bg-text"];
const KIND_VI: Record<DoneKind, string> = { weigh: "cân", eat: "ăn", sleep: "ngủ", train: "tập" };
const WEEKDAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/** "cân, ăn" for a day's bits; "chưa có gì" for none. */
const held = (bits: number) => {
  const kinds = (Object.keys(DONE) as DoneKind[]).filter((k) => bits & DONE[k]);
  return kinds.length === 0
    ? t("chưa có gì")
    : new Intl.ListFormat(locale(), { style: "narrow", type: "conjunction" }).format(
        kinds.map((k) => t(KIND_VI[k])),
      );
};

export function YearGrid() {
  const titleId = useId();
  const { data } = useQuery(yearQueryOptions);
  const scroller = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const loaded = data !== undefined;
  // The newest weeks first in view.
  useEffect(() => {
    if (loaded && scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [loaded]);
  if (!data) return null;

  const { start, days } = data;
  const last = days.length - 1;
  const at = picked ?? last;
  const weeks = Math.ceil(days.length / 7);
  const kept = days.filter((d) => d !== 0).length;
  const month = new Intl.DateTimeFormat(locale(), { month: "short", timeZone: "UTC" });
  return (
    <Section id={titleId} title={t("Cả năm")}>
      <div className="mx-[var(--margin)] rounded-3xl bg-card p-4">
        <div ref={scroller} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
          {/* Month names over the week each month starts in. */}
          <div aria-hidden="true" className="flex h-5 gap-[3px] t-foot text-text-2">
            {Array.from({ length: weeks }, (_, w) => {
              const monday = addDays(start, w * 7);
              const first = w === 0 || addDays(monday, 6).slice(8) <= "07";
              const named = first ? addDays(monday, w === 0 ? 0 : 6) : null;
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: one fixed column per week
                <span key={w} className="w-3.5 shrink-0 whitespace-nowrap">
                  {named && month.format(new Date(`${named}T00:00:00Z`))}
                </span>
              );
            })}
          </div>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: the words under the grid say the same for a keyboard or a screen reader */}
          <div
            role="img"
            aria-label={t("Lưới {weeks} tuần gần đây: {n} ngày có ghi hoặc tập.", {
              weeks,
              n: kept,
            })}
            className="grid w-max grid-flow-col grid-rows-7 gap-[3px]"
            onClick={(e) => {
              const i = (e.target as HTMLElement).dataset.i;
              if (i !== undefined) setPicked(Number(i));
            }}
          >
            {days.map((bits, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: one fixed cell per day
                key={i}
                data-i={i}
                className={`size-3.5 rounded-[4px] ${SHADE[doneCount(bits)]} ${
                  i === at ? "outline-2 outline-offset-1 outline-text" : ""
                }`}
              />
            ))}
          </div>
        </div>
        <p role="status" className="mt-3 t-sub">
          {t("{day}: {what}", {
            day:
              at === last
                ? t("Hôm nay")
                : `${t(WEEKDAY[at % 7] ?? "")} ${dayShort(addDays(start, at))}`,
            what: held(days[at] ?? 0),
          })}
        </p>
        <p className="mt-1 t-foot text-text-2">
          {t(
            "Mỗi ô là một ngày, đậm dần theo số việc đã làm: cân, ăn, ngủ, tập. Chạm một ô để xem ngày đó.",
          )}
        </p>
      </div>
    </Section>
  );
}
