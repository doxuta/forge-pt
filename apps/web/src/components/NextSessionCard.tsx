import { exerciseById } from "@forge/content";
import type { PlannedSession, Reason } from "@forge/engine";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Block, Button, Card } from "konsta/react";
import { useState } from "react";
import { useActiveSession } from "../data/activeSession.ts";
import { currentDb } from "../data/db.ts";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText, postJson } from "../lib/api.ts";
import { unlockAudio } from "../lib/beep.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "./OfflineBadge.tsx";
import { WhySheet } from "./WhySheet.tsx";

/** `savedAt` is the cached plan's fetch time (ms) when the server could not be reached, else null. */
export type NextSession = { slotKey: string; plan: PlannedSession; savedAt: number | null };

/**
 * Offline-safe GET /api/sessions/next, like fetchMe: a definite 4xx (409 = no program) is
 * rethrown; offline, timeout or 5xx fall back to the plan saved in Dexie, and only rethrow
 * when nothing was ever saved.
 */
async function fetchNextSession(): Promise<NextSession> {
  // Push the queued finish/sport ops first, so the server plans from what was just logged.
  await flushOutbox().catch(() => {});
  const db = currentDb();
  let fresh: { slotKey: string; plan: PlannedSession };
  try {
    fresh = await api<{ slotKey: string; plan: PlannedSession }>("/api/sessions/next");
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) throw err;
    const cached = await db.cachedPlan.get("next");
    if (cached) return { slotKey: cached.slotKey, plan: cached.plan, savedAt: cached.fetchedAt };
    throw err;
  }
  await db.cachedPlan.put({ ...fresh, fetchedAt: Date.now() }, "next");
  return { ...fresh, savedAt: null };
}

// networkMode "always": the default pauses while the browser reports offline, so the cached
// fallback would never run. retry false: what fetchNextSession throws is final.
// refetchOnReconnect: TanStack turns it off for networkMode "always"; without it a session
// finished offline leaves "Cần mạng để tải" (or a saved plan) up after the network returns.
export const nextSessionQueryOptions = queryOptions({
  queryKey: ["sessions", "next"],
  queryFn: fetchNextSession,
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

// ponytail: the 25-minute plan is never cached, so it is offered online only. Upgrade path: save
// it in Dexie beside `cachedPlan` "next".
export const shortSessionQueryOptions = queryOptions({
  queryKey: ["sessions", "next", 25],
  queryFn: async (): Promise<NextSession> => {
    await flushOutbox().catch(() => {});
    const fresh = await api<{ slotKey: string; plan: PlannedSession }>(
      "/api/sessions/next?minutes=25",
    );
    return { ...fresh, savedAt: null };
  },
  // "always": a request that loses the network fails (and says so) instead of pausing forever.
  networkMode: "always",
  retry: false,
});

const MINIMUM_SESSION: Reason = { ruleId: "habit.minimum_session" };

const HH_MM = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Shown when the local session store could not be read: retry, never assume there is none. */
export function ActiveReadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Block>
      <p role="alert" className="mb-4">
        Không đọc được buổi đang tập trên máy.
      </p>
      <Button large onClick={onRetry}>
        Thử lại
      </Button>
    </Block>
  );
}

class ActiveSessionExists extends Error {
  readonly sessionId: string;
  constructor(sessionId: string) {
    super("active_exists");
    this.sessionId = sessionId;
  }
}

export function NextSessionCard() {
  const [active, , retryRead] = useActiveSession();
  const { user } = useRouteContext({ from: "/_app" });
  const profile = useQuery(profileQueryOptions);
  // First visit (no stored flag): ask for a plan only once the profile is known, so a brand-new
  // user is sent to onboarding without a 409 first. Offline (an error) the plan is asked for.
  const waitForProfile =
    readProfileFlag(user.id) === null && (profile.isPending || profile.data?.profile === null);
  const next = useQuery({ ...nextSessionQueryOptions, enabled: !waitForProfile });
  // The normal query stays mounted while the short one is shown, so going back needs no refetch.
  const [short, setShort] = useState(false);
  const shortNext = useQuery({ ...shortSessionQueryOptions, enabled: short });
  const online = useOnline();
  const navigate = useNavigate();

  if (retryRead) return <ActiveReadError onRetry={retryRead} />;
  // Wait for Dexie: never offer "Bắt đầu" while an unfinished session may exist.
  if (active === undefined) return null;
  // Local state wins over the server: a session in progress is resumable offline.
  if (active) {
    return (
      <Card header={`Buổi đang tập: ${active.plan.nameVi}`}>
        <Button
          large
          onClick={() => {
            // Inside the tap: iOS only lets audio start from a gesture.
            void unlockAudio();
            void navigate({ to: "/tap/$sessionId", params: { sessionId: active.sessionId } });
          }}
        >
          Tiếp tục buổi đang tập
        </Button>
      </Card>
    );
  }
  if (short) {
    const toNormal = () => setShort(false);
    if (shortNext.data)
      return <PlanCard key="short" next={shortNext.data} short onToggle={toNormal} />;
    return (
      <Block>
        {shortNext.error ? (
          <p role="alert">{failureText(shortNext.error, "Không tải được buổi ngắn.")}</p>
        ) : (
          <p>Đang tải buổi ngắn…</p>
        )}
        <NormalSessionButton onClick={toNormal} />
      </Block>
    );
  }
  if (next.data) {
    return (
      <PlanCard
        key="normal"
        next={next.data}
        short={false}
        onToggle={online ? () => setShort(true) : undefined}
      />
    );
  }
  if (next.error) return <LoadError error={next.error} />;
  return <Block>Đang tải buổi tiếp theo…</Block>;
}

function NormalSessionButton({ onClick }: { onClick: () => void }) {
  return (
    <Button large outline className="mt-4" onClick={onClick}>
      Buổi bình thường
    </Button>
  );
}

/** `onToggle` switches between the normal and the 25-minute plan; absent, no switch is offered. */
function PlanCard({
  next,
  short,
  onToggle,
}: {
  next: NextSession;
  short: boolean;
  onToggle?: () => void;
}) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "busy" | { error: string }>("idle");
  const [whyOpen, setWhyOpen] = useState(false);
  const { slotKey, plan, savedAt } = next;

  async function onStart() {
    // First, while still inside the tap: iOS only lets audio start from a gesture.
    void unlockAudio();
    setStatus("busy");
    const sessionId = crypto.randomUUID();
    // One ISO string for both the op and activeSession, so they never disagree.
    const startedAt = new Date().toISOString();
    const { templateKey } = plan;
    try {
      await enqueue(
        { op: "session.start", id: sessionId, slotKey, templateKey, plan, startedAt },
        async (db) => {
          // In the same transaction as the put: an unfinished session is never overwritten, even
          // if this screen could not see it. The throw also drops the queued session.start.
          const existing = await db.activeSession.get("current");
          if (existing) throw new ActiveSessionExists(existing.sessionId);
          await db.activeSession.put(
            {
              sessionId,
              slotKey,
              templateKey,
              plan,
              startedAt,
              logs: [],
              swaps: {},
              nextLoads: {},
              pendingPain: null,
              restStartedAt: null,
            },
            "current",
          );
        },
      );
    } catch (err) {
      if (err instanceof ActiveSessionExists) {
        await navigate({ to: "/tap/$sessionId", params: { sessionId: err.sessionId } });
        return;
      }
      setStatus({ error: "Không bắt đầu được buổi tập. Thử lại." });
      return;
    }
    await navigate({ to: "/tap/$sessionId", params: { sessionId } });
  }

  return (
    <>
      <Card
        header={`Buổi tiếp theo: ${plan.nameVi}`}
        footer={savedAt !== null ? `Kế hoạch đã lưu lúc ${HH_MM.format(savedAt)}` : undefined}
      >
        <p className="mb-4">{`Khoảng ${plan.estimatedMinutes} phút · ${plan.exercises.length} bài`}</p>
        <Button large onClick={onStart} disabled={status === "busy"}>
          Bắt đầu
        </Button>
        {typeof status === "object" && (
          <p role="alert" className="mt-4 text-center">
            {status.error}
          </p>
        )}
        {onToggle &&
          (short ? (
            <NormalSessionButton onClick={onToggle} />
          ) : (
            <Button large outline className="mt-4" onClick={onToggle}>
              Bận? Buổi ngắn 25 phút
            </Button>
          ))}
        <button
          type="button"
          className="mt-4 block w-full py-2 text-center text-accent underline"
          onClick={() => setWhyOpen(true)}
        >
          Vì sao buổi này?
        </button>
      </Card>
      {whyOpen && (
        <WhySheet
          // Each rule + params once across the session and its exercises, naming the exercises.
          reasons={short ? [...plan.reasons, MINIMUM_SESSION] : plan.reasons}
          labelled={plan.exercises.map((e) => ({
            label: exerciseById(e.exerciseId)?.nameVi ?? e.exerciseId,
            reasons: e.reasons,
          }))}
          onClose={() => setWhyOpen(false)}
        />
      )}
    </>
  );
}

function LoadError({ error }: { error: Error }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "busy" | { error: string }>("idle");

  // A profile but no program: the onboarding's program POST failed. The server derives the
  // template from the stored profile, so the body stays empty (as in Cài đặt).
  async function onCreateProgram() {
    setStatus("busy");
    try {
      await postJson("/api/program", {});
    } catch (err) {
      // 409 here means no profile after all: the onboarding is the way to make one.
      if (err instanceof ApiError && err.status === 409) {
        await navigate({ to: "/bat-dau/an-toan" });
        return;
      }
      setStatus({ error: failureText(err, "Không tạo được giáo án.") });
      return;
    }
    await queryClient.refetchQueries({ queryKey: nextSessionQueryOptions.queryKey });
  }

  if (error instanceof ApiError && error.status === 409) {
    return (
      <Block>
        <p className="mb-4">Chưa có giáo án.</p>
        <Button large onClick={onCreateProgram} disabled={status === "busy"}>
          Tạo giáo án
        </Button>
        {typeof status === "object" && (
          <p role="alert" className="mt-4 text-center">
            {status.error}
          </p>
        )}
      </Block>
    );
  }
  if (!(error instanceof ApiError)) {
    return <Block>Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải.</Block>;
  }
  return <Block>{failureText(error, "Không tải được buổi tiếp theo.")}</Block>;
}
