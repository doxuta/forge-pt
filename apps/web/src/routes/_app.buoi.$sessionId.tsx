import { editableOn, type SessionDetail, setsEditableOn } from "@forge/engine";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { useEffect, useState } from "react";
import { nextSessionQueryOptions } from "../components/NextSessionCard.tsx";
import { SessionPlayer } from "../components/SessionPlayer.tsx";
import { type ActiveSession, currentDb } from "../data/db.ts";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { refreshRecords } from "../data/records.ts";
import { statsQueryOptions } from "../data/stats.ts";
import { ApiError, api } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { fromDetail } from "../lib/sessionView.ts";

export const Route = createFileRoute("/_app/buoi/$sessionId")({
  validateSearch: (search: Record<string, unknown>): { bai?: string } =>
    typeof search.bai === "string" && search.bai !== "" ? { bai: search.bai } : {},
  component: SessionReview,
});

export const sessionQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["session", id],
    queryFn: async () => {
      // Push queued edits first, so the server's sets and records include them.
      await flushOutbox().catch(() => {});
      return api<SessionDetail>(`/api/sessions/${id}`);
    },
    retry: false,
  });

class ActiveSessionExists extends Error {}

/**
 * A finished session: what was done, the records it set, its logged sets editable for a week, and on
 * its own day the unlogged ones too, plus "Mở lại buổi". The copy kept on this device ("last") wins,
 * so this works offline right after finishing; otherwise the server's copy is shown.
 */
function SessionReview() {
  const { sessionId } = Route.useParams();
  const { bai } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [local, setLocal] = useState<ActiveSession | null>();
  const [edited, setEdited] = useState<ActiveSession | null>(null);
  const detail = useQuery(sessionQueryOptions(sessionId));

  useEffect(() => {
    let live = true;
    (async () => {
      const db = currentDb();
      const current = await db.activeSession.get("current");
      // Still in progress here: the workout screen is the place for it.
      if (current?.sessionId === sessionId) {
        await navigate({ to: "/tap/$sessionId", params: { sessionId }, replace: true });
        return;
      }
      const last = await db.activeSession.get("last");
      if (live) setLocal(last?.sessionId === sessionId ? last : null);
    })().catch(() => live && setLocal(null));
    return () => {
      live = false;
    };
  }, [sessionId, navigate]);

  const server = detail.data ? fromDetail(detail.data) : null;
  const session = edited ?? local ?? server;

  if (local === undefined || (!session && detail.isPending)) return null;
  if (!session) {
    const gone = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <Page>
        <Navbar title={<h1>{t("Chi tiết buổi tập")}</h1>} />
        <Block className="space-y-2">
          <p>{gone ? t("Không tìm thấy buổi tập này.") : t("Cần mạng để xem buổi tập này.")}</p>
          <Link to="/" className="press-dim block py-2 text-center text-ink">
            {t("Về màn Hôm nay")}
          </Link>
        </Block>
      </Page>
    );
  }

  const times = local && {
    startedAt: new Date(local.startedAt),
    finishedAt: local.finishedAt ? new Date(local.finishedAt) : null,
  };
  const editable = times ? editableOn(times, new Date()) : (detail.data?.editable ?? false);
  const setsEditable = times
    ? setsEditableOn(times, new Date())
    : (detail.data?.setsEditable ?? false);

  // Everything an edit moves: the next plan, the week, the streak, progress and the records.
  async function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["session", sessionId] });
    await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: statsQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: ["week"] });
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
    void queryClient.invalidateQueries({ queryKey: ["sessions", "today"] });
    // ponytail: offline this keeps the stored records, which finishing only ever raised, so an
    // edit downward shows the old best until the phone is back online. Upgrade path: recompute the
    // stored records from the sessions kept on the device.
    void refreshRecords();
  }

  async function reopen(s: ActiveSession) {
    await enqueue(
      { op: "session.reopen", id: s.sessionId, at: new Date().toISOString() },
      async (db) => {
        // The throw also drops the queued reopen: one session in progress at a time.
        if (await db.activeSession.get("current")) throw new ActiveSessionExists();
        const { status: _, finishedAt, ...rest } = s;
        // The clock resumes where it stopped: the time between finishing and reopening is not
        // part of the session (a morning session reopened at night is not "736 phút"). Kept apart,
        // as the server keeps it, so the start and its day stay as they were.
        const gap = finishedAt ? Math.max(0, Date.now() - Date.parse(finishedAt)) : 0;
        const pausedMs = (s.pausedMs ?? 0) + gap;
        await db.activeSession.put({ ...rest, pausedMs, restStartedAt: null }, "current");
        if ((await db.activeSession.get("last"))?.sessionId === s.sessionId)
          await db.activeSession.delete("last");
      },
    );
    await refresh();
    await navigate({ to: "/tap/$sessionId", params: { sessionId: s.sessionId } });
  }

  return (
    <SessionPlayer
      active={session}
      onChange={setEdited}
      store={local ? "last" : null}
      mode="review"
      editable={editable}
      setsEditable={setsEditable}
      // The server's records follow every edit; offline, the ones kept with the session.
      records={detail.data?.records}
      onSaved={() => void refresh()}
      onReopen={editable && session.status === "done" ? () => reopen(session) : undefined}
      bai={bai}
      onBai={(itemKey, replace) =>
        void navigate({
          to: "/buoi/$sessionId",
          params: { sessionId },
          search: itemKey ? { bai: itemKey } : {},
          replace,
        })
      }
    />
  );
}
