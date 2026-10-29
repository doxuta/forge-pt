import type { MissState, Reason } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { api } from "../lib/api.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { ChevronRightIcon, SignpostIcon } from "./icons.tsx";
import { CardHeader, Panel } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

// Same shape as `IfThen` in apps/api/src/routes/habits.ts (web does not depend on @forge/api).
// Each side is stored without "nếu"/"thì" or a final dot.
export type IfThen = { ifText: string; thenText: string };
export type IfThenPlans = { action: IfThen | null; coping: IfThen | null };

const SAVED_PLANS = "plans";

export const plansQueryOptions = queryOptions({
  queryKey: ["plans"],
  queryFn: async () => {
    const plans = await api<IfThenPlans>("/api/plans");
    // Saved for Hôm nay, whose habit card still shows the plan offline.
    saveCopy(SAVED_PLANS, plans);
    return plans;
  },
});

const sentence = (p: IfThen) => `Nếu ${p.ifText} thì ${p.thenText}.`;

// A state, never a count: Hôm nay never says how many sessions were missed.
const RETURN_LINE: Record<Exclude<MissState, "none">, string> = {
  once: "Hôm nay tập lại là giữ được nhịp. Buổi ngắn 25 phút cũng được tính.",
  twice_plus: "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính.",
};
const IF_THEN_WHY: Reason[] = [{ ruleId: "habit.if_then" }];

/**
 * "Giữ nhịp tập" on Hôm nay: the gentle line after a missed day ("không bỏ 2 lần liền") and the
 * if-then plan, or a link to set one. Offline both read the copies saved on this device. Nothing to
 * say: no card.
 */
export function IfThenCard() {
  const titleId = useId();
  const online = useOnline();
  const { data, isError } = useQuery(plansQueryOptions);
  const stats = useQuery(statsQueryOptions).data ?? savedStats();
  const [why, setWhy] = useState<Reason[] | null>(null);
  const habit = stats?.habit?.expectedToday ? stats.habit : null;
  const missed = habit && habit.missState !== "none" ? habit : null;
  // Offline or on an error: the plan as last fetched on this device (a plan has no day).
  const plans = online && !isError ? data : (readCopy<IfThenPlans>(SAVED_PLANS) ?? undefined);
  if (!missed && !plans) return null;
  const hasPlan = !!plans && (plans.action !== null || plans.coping !== null);

  // The sheet sits outside the card, so no card ever traps it under a later one.
  return (
    <>
      <Panel aria-labelledby={titleId}>
        <CardHeader id={titleId} Icon={SignpostIcon} tone="streak" title="Giữ nhịp tập" />
        <div className="space-y-2 text-[15px] leading-5">
          {missed && missed.missState !== "none" && (
            <>
              <p className="font-semibold">{RETURN_LINE[missed.missState]}</p>
              <button
                type="button"
                className="block min-h-11 text-ink underline"
                onClick={() => setWhy(missed.reasons)}
              >
                Tìm hiểu thêm về việc tập lại
              </button>
            </>
          )}
          {plans && hasPlan && (
            <div className={missed ? "border-t border-separator pt-3" : ""}>
              {plans.action && <p className="font-semibold">{sentence(plans.action)}</p>}
              {plans.coping && (
                <p className={plans.action ? "mt-1 text-text-2" : ""}>
                  {`Dự phòng: ${sentence(plans.coping)}`}
                </p>
              )}
              <button
                type="button"
                className="mt-1 block min-h-11 text-ink underline"
                onClick={() => setWhy(IF_THEN_WHY)}
              >
                Tìm hiểu thêm về kế hoạch “nếu… thì…”
              </button>
            </div>
          )}
          {plans && !hasPlan && (
            <Link
              to="/cai-dat"
              hash="ke-hoach"
              className="flex min-h-11 items-center justify-between gap-2 text-ink"
            >
              <span className="underline">Đặt kế hoạch “nếu… thì…”</span>
              <ChevronRightIcon className="size-4 shrink-0" />
            </Link>
          )}
        </div>
      </Panel>
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </>
  );
}
