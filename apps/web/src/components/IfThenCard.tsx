import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Card } from "konsta/react";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { useOnline } from "../lib/online.ts";
import { SignpostIcon } from "./icons.tsx";
import { WhySheet } from "./WhySheet.tsx";

// Same shape as `IfThen` in apps/api/src/routes/habits.ts (web does not depend on @forge/api).
// Each side is stored without "nếu"/"thì" or a final dot.
export type IfThen = { ifText: string; thenText: string };
export type IfThenPlans = { action: IfThen | null; coping: IfThen | null };

export const plansQueryOptions = queryOptions({
  queryKey: ["plans"],
  queryFn: () => api<IfThenPlans>("/api/plans"),
});

const sentence = (p: IfThen) => `Nếu ${p.ifText} thì ${p.thenText}.`;

/** The if-then plan on Hôm nay, or a link to set one. Online only: offline or on any error it shows nothing. */
export function IfThenCard() {
  const online = useOnline();
  const { data, isError } = useQuery(plansQueryOptions);
  const [whyOpen, setWhyOpen] = useState(false);
  if (!online || isError || !data) return null;
  const { action, coping } = data;
  if (!action && !coping) {
    return (
      <Card raised>
        <Link
          to="/cai-dat"
          hash="ke-hoach"
          className="flex min-h-11 items-center gap-3 text-[15px] text-accent"
        >
          <SignpostIcon className="size-6 shrink-0" />
          <span className="underline">Đặt kế hoạch “nếu… thì…”</span>
        </Link>
      </Card>
    );
  }
  return (
    <Card raised>
      <div className="flex gap-3 text-[15px]">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#6d28d9]/10 text-[#6d28d9]">
          <SignpostIcon className="size-5" />
        </span>
        <div className="min-w-0 space-y-2 pt-1.5">
          {action && <p className="font-semibold">{sentence(action)}</p>}
          {coping && <p>{`Dự phòng: ${sentence(coping)}`}</p>}
        </div>
      </div>
      <button
        type="button"
        className="mt-1 block min-h-11 py-2 text-accent underline"
        onClick={() => setWhyOpen(true)}
      >
        Vì sao có kế hoạch này?
      </button>
      {whyOpen && (
        <WhySheet reasons={[{ ruleId: "habit.if_then" }]} onClose={() => setWhyOpen(false)} />
      )}
    </Card>
  );
}
