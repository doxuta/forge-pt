import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Block, Card } from "konsta/react";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { useOnline } from "./OfflineBadge.tsx";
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
      <Block>
        <Link
          to="/cai-dat"
          hash="ke-hoach"
          className="block min-h-11 py-2 text-center text-accent underline"
        >
          Đặt kế hoạch “nếu… thì…”
        </Link>
      </Block>
    );
  }
  return (
    <Card>
      {action && <p>{sentence(action)}</p>}
      {coping && <p className={action ? "mt-2" : undefined}>{`Dự phòng: ${sentence(coping)}`}</p>}
      <button
        type="button"
        className="block min-h-11 py-2 text-accent underline"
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
