import type { MissState, Reason } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { api } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { ChevronRightIcon, SignpostIcon } from "./icons.tsx";
import { CardHeader, MoreRow, Panel } from "./ui.tsx";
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

// The owner's own words go in as typed; only the frame around them is translated.
const sentence = (p: IfThen) => t("Nếu {cue} thì {action}.", { cue: p.ifText, action: p.thenText });
const backup = (p: IfThen) =>
  t("Dự phòng: Nếu {cue} thì {action}.", { cue: p.ifText, action: p.thenText });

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
        <CardHeader id={titleId} Icon={SignpostIcon} tone="streak" title={t("Giữ nhịp tập")} />
        <div className="mt-2 space-y-2 t-sub">
          {missed && missed.missState !== "none" && (
            <p className="font-semibold">{t(RETURN_LINE[missed.missState])}</p>
          )}
          {plans && hasPlan && (
            <div className={missed ? "border-t border-separator pt-3" : ""}>
              {plans.action && <p className="font-semibold">{sentence(plans.action)}</p>}
              {plans.coping && (
                <p className={plans.action ? "mt-1 text-text-2" : ""}>{backup(plans.coping)}</p>
              )}
            </div>
          )}
          {/* The one row here that changes something (it leads to the plan's form): in the tint. */}
          {plans && !hasPlan && (
            <Link
              to="/cai-dat"
              hash="ke-hoach"
              className="press-dim -mb-2 flex min-h-11 items-center justify-between gap-2 text-ink"
            >
              <span>{t("Đặt kế hoạch “nếu… thì…”")}</span>
              <ChevronRightIcon className="size-4 shrink-0" />
            </Link>
          )}
        </div>
        {/* What explains each part, as the card's quiet last rows. */}
        {missed && missed.missState !== "none" && (
          <MoreRow padded onClick={() => setWhy(missed.reasons)}>
            {t("Tìm hiểu thêm về việc tập lại")}
          </MoreRow>
        )}
        {plans && hasPlan && (
          <MoreRow padded onClick={() => setWhy(IF_THEN_WHY)}>
            {t("Tìm hiểu thêm về kế hoạch “nếu… thì…”")}
          </MoreRow>
        )}
      </Panel>
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </>
  );
}
