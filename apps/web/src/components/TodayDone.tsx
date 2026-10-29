import { localDate, type TodaySession } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { type ActiveSession, currentDb } from "../data/db.ts";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { ChevronRightIcon } from "./icons.tsx";
import { Panel } from "./ui.tsx";

export const todaySessionsQueryOptions = queryOptions({
  queryKey: ["sessions", "today"],
  queryFn: async () => {
    // Push a just-finished session first, so the server lists it.
    await flushOutbox().catch(() => {});
    return api<TodaySession[]>("/api/sessions/today");
  },
  retry: false,
});

/**
 * "Hôm nay đã tập": today's finished sessions, each opening its review (sets, records, edits).
 * The copy kept on this device shows offline; the server adds any other.
 */
export function TodayDone() {
  const titleId = useId();
  const [last, setLast] = useState<ActiveSession | null>(null);
  const server = useQuery(todaySessionsQueryOptions);
  useEffect(() => {
    let live = true;
    currentDb()
      .activeSession.get("last")
      .then(
        (s) => live && setLast(s ?? null),
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);

  const today = localDate(new Date());
  const rows = new Map<string, { nameVi: string; abandoned: boolean }>();
  for (const s of server.data ?? [])
    rows.set(s.id, { nameVi: s.nameVi, abandoned: s.status === "abandoned" });
  if (last?.status && localDate(new Date(last.startedAt)) === today)
    rows.set(last.sessionId, { nameVi: last.plan.nameVi, abandoned: last.status === "abandoned" });
  if (rows.size === 0) return null;
  return (
    <Panel aria-labelledby={titleId}>
      <h2 id={titleId} className="text-[17px] leading-[22px] font-semibold">
        Hôm nay đã tập
      </h2>
      <ul className="mt-1">
        {[...rows].map(([id, s]) => (
          <li key={id}>
            <Link
              to="/buoi/$sessionId"
              params={{ sessionId: id }}
              className="flex min-h-11 items-center justify-between gap-2"
            >
              <span>
                {s.nameVi}
                {s.abandoned && <span className="text-text-2"> · đã dừng giữa chừng</span>}
              </span>
              <span className="flex items-center text-text-2">
                Xem lại
                <ChevronRightIcon className="size-5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
