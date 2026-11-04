import { showsToday, type TodaySession } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { type ActiveSession, currentDb } from "../data/db.ts";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { ChevronRightIcon } from "./icons.tsx";
import { Section } from "./ui.tsx";

export const todaySessionsQueryOptions = queryOptions({
  queryKey: ["sessions", "today"],
  queryFn: async () => {
    // Push a just-finished session first, so the server lists it.
    await flushOutbox().catch(() => {});
    return api<TodaySession[]>("/api/sessions/today");
  },
  retry: false,
});

export type DoneRow = { id: string; nameVi: string; abandoned: boolean };

/**
 * Today's finished sessions: the copy kept on this device (it shows offline) plus any the server
 * lists, by the same rule (showsToday: one that ran past midnight stays for a few hours). Empty
 * while there is none.
 */
export function useTodayDone(): DoneRow[] {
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

  const rows = new Map<string, DoneRow>();
  for (const s of server.data ?? [])
    rows.set(s.id, { id: s.id, nameVi: s.nameVi, abandoned: s.status === "abandoned" });
  const times = last && {
    startedAt: new Date(last.startedAt),
    finishedAt: last.finishedAt ? new Date(last.finishedAt) : null,
    pausedMs: last.pausedMs,
  };
  if (last?.status && times && showsToday(times, new Date()))
    rows.set(last.sessionId, {
      id: last.sessionId,
      nameVi: last.plan.nameVi,
      abandoned: last.status === "abandoned",
    });
  return [...rows.values()];
}

/**
 * "Buổi hôm nay": once today's session is done it takes the slot of the next one, with a row to
 * look back at what was done (and fix it). Hôm nay shows no "Bắt đầu" for the rest of that day, or
 * for 6 hours after a session that ran past midnight.
 */
export function TodayDone({ rows }: { rows: DoneRow[] }) {
  const titleId = useId();
  if (rows.length === 0) return null;
  return (
    <Section id={titleId} title={t("Buổi hôm nay")}>
      <ul className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
        {rows.map((s) => {
          const name = t(s.nameVi);
          return (
            <li key={s.id} className="[&+&]:border-t [&+&]:border-separator">
              <Link
                to="/buoi/$sessionId"
                params={{ sessionId: s.id }}
                aria-label={t("Xem lại buổi tập – {name}", { name })}
                className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-fill-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block t-body">{name}</span>
                  <span className="block t-sub text-text-2">
                    {s.abandoned
                      ? t("Dừng giữa chừng · Xem lại buổi tập")
                      : t("Đã xong · Xem lại buổi tập")}
                  </span>
                </span>
                <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
