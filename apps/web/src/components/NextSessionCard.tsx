import { exerciseById, imagesFor, MUSCLE_VI } from "@forge/content";
import {
  formatNumberVi,
  type Muscle,
  type PlannedExercise,
  type PlannedSession,
  type Reason,
} from "@forge/engine";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Button } from "konsta/react";
import { type ReactNode, useId, useState } from "react";
import { useActiveSession } from "../data/activeSession.ts";
import { currentDb } from "../data/db.ts";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText, postJson } from "../lib/api.ts";
import { unlockAudio } from "../lib/beep.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { ExerciseGuideSheet } from "./ExerciseGuide.tsx";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { DumbbellIcon } from "./icons.tsx";
import { Panel, TONE_DEEP_TEXT, TONE_HERO, type Tone } from "./ui.tsx";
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
    <Panel>
      <p role="alert" className="mb-4">
        Không đọc được buổi đang tập trên máy.
      </p>
      <Button large rounded onClick={onRetry}>
        Thử lại
      </Button>
    </Panel>
  );
}

// The hero's buttons: a white fill under the tone's deep text, and a white outline.
const heroStart = (tone: Tone) => ({
  fillBgIos: "bg-white active:bg-white/85",
  fillTextIos: TONE_DEEP_TEXT[tone],
});
const HERO_OUTLINE = {
  outlineBorderIos: "border-white",
  textIos: "text-white",
  outlineBgIos: "bg-transparent active:bg-white/15",
};

/** The hero's colour by the session's kind: upper and pull blue, lower and legs green, push orange. */
export function slotTone(slotKey: string, short = false): Tone {
  if (short) return "streak";
  if (slotKey === "push") return "kcal";
  if (slotKey.startsWith("lower") || slotKey === "legs") return "protein";
  return "workout";
}

/** The day's main action: an overline and a big title, read as one heading ("Buổi tiếp theo: X"). */
function HeroCard({
  overline,
  title,
  tone,
  children,
}: {
  overline: string;
  title: string;
  tone: Tone;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`card-in mx-safe-4 my-3 rounded-[20px] bg-linear-to-br ${TONE_HERO[tone]} p-5 text-white`}
    >
      <h2 id={id}>
        <span className="flex items-center gap-2 text-[13px] font-semibold tracking-wide uppercase">
          <DumbbellIcon className="size-5" />
          {overline}
          <span className="sr-only">:</span>
        </span>{" "}
        <span className="mt-1 block text-[22px] leading-7 font-bold">{title}</span>
      </h2>
      {children}
    </section>
  );
}

/**
 * The start position of the first three exercises that have a photo, on white tiles (the photos
 * have white backgrounds); a dumbbell when none has one or every photo failed to load.
 */
function HeroPhotos({ plan }: { plan: PlannedSession }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const photos = plan.exercises
    .flatMap((e) => {
      const src = imagesFor(e.exerciseId)[0];
      return src ? [{ id: e.exerciseId, src }] : [];
    })
    .slice(0, 3)
    .filter((p) => !failed.has(p.src));
  if (photos.length === 0)
    return (
      <span aria-hidden="true" className="mt-4 flex justify-center text-white/90">
        <DumbbellIcon className="size-16" />
      </span>
    );
  return (
    <ul aria-hidden="true" className="mt-4 grid grid-cols-3 gap-2">
      {photos.map((p) => (
        <li key={p.src}>
          <img
            src={p.src}
            alt=""
            loading="lazy"
            // CORS, like ExerciseImages: the service worker caches a readable 200.
            crossOrigin="anonymous"
            width={96}
            height={72}
            className="aspect-[4/3] w-full rounded-xl bg-white object-contain"
            onError={() => setFailed((prev) => new Set(prev).add(p.src))}
          />
        </li>
      ))}
    </ul>
  );
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Each primary muscle once, in the order the session reaches it; an unknown exercise adds none. */
function musclesOf(plan: PlannedSession): string[] {
  const seen = new Set<Muscle>();
  for (const e of plan.exercises)
    for (const m of exerciseById(e.exerciseId)?.primary ?? []) seen.add(m);
  return [...seen].map((m) => capitalized(MUSCLE_VI[m]));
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
      <HeroCard overline="Buổi đang tập" title={active.plan.nameVi} tone={slotTone(active.slotKey)}>
        <Button
          large
          rounded
          className="mt-4"
          colors={heroStart(slotTone(active.slotKey))}
          onClick={() => {
            // Inside the tap: iOS only lets audio start from a gesture.
            void unlockAudio();
            void navigate({ to: "/tap/$sessionId", params: { sessionId: active.sessionId } });
          }}
        >
          Tiếp tục buổi đang tập
        </Button>
      </HeroCard>
    );
  }
  if (short) {
    const toNormal = () => setShort(false);
    if (shortNext.data)
      return <PlanCard key="short" next={shortNext.data} short onToggle={toNormal} />;
    return (
      <Panel>
        {shortNext.error ? (
          <p role="alert">{failureText(shortNext.error, "Không tải được buổi ngắn.")}</p>
        ) : (
          <p>Đang tải buổi ngắn…</p>
        )}
        <NormalSessionButton onClick={toNormal} />
      </Panel>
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
  return <Panel>Đang tải buổi tiếp theo…</Panel>;
}

function NormalSessionButton({
  onClick,
  colors,
}: {
  onClick: () => void;
  colors?: typeof HERO_OUTLINE;
}) {
  return (
    <Button large rounded outline className="mt-3" colors={colors} onClick={onClick}>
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

  const muscles = musclesOf(plan);
  const tone = slotTone(slotKey, short);
  return (
    <>
      <HeroCard overline="Buổi tiếp theo" title={plan.nameVi} tone={tone}>
        <p className="mt-1 text-[15px]">{`${plan.exercises.length} bài · khoảng ${plan.estimatedMinutes} phút`}</p>
        <HeroPhotos plan={plan} />
        {muscles.length > 0 && (
          <ul aria-label="Nhóm cơ chính" className="mt-3 flex flex-wrap gap-1.5">
            {muscles.map((m) => (
              <li
                key={m}
                className="rounded-full px-2.5 py-1 text-[13px] font-medium ring-1 ring-white/70 ring-inset"
              >
                {m}
              </li>
            ))}
          </ul>
        )}
        <Button
          large
          rounded
          className="mt-4"
          colors={heroStart(tone)}
          onClick={onStart}
          disabled={status === "busy"}
        >
          Bắt đầu
        </Button>
        {typeof status === "object" && (
          <p role="alert" className="mt-3 text-center">
            {status.error}
          </p>
        )}
        {onToggle &&
          (short ? (
            <NormalSessionButton onClick={onToggle} colors={HERO_OUTLINE} />
          ) : (
            <Button large rounded outline className="mt-3" colors={HERO_OUTLINE} onClick={onToggle}>
              Bận? Buổi ngắn 25 phút
            </Button>
          ))}
        <button
          type="button"
          className="mt-2 block min-h-11 w-full py-2 text-center text-white underline"
          onClick={() => setWhyOpen(true)}
        >
          Cách Forge chọn buổi tập này
        </button>
        {savedAt !== null && (
          <p className="text-center text-[13px]">{`Kế hoạch đã lưu lúc ${HH_MM.format(savedAt)}`}</p>
        )}
      </HeroCard>
      <SessionPreview plan={plan} />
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

/** "3 hiệp · 6–10 lần · 60 kg": the first set's target stands for the exercise. */
function setsLine(e: PlannedExercise): string {
  const first = e.sets[0];
  if (!first) return "";
  const [lo, hi] = first.targetReps;
  const load = first.loadKg === null ? "" : ` · ${formatNumberVi(first.loadKg)} kg`;
  return `${e.sets.length} hiệp · ${lo}–${hi} lần${load}`;
}

/** Every exercise of the plan before starting: its photos, sets, and how to do it. */
function SessionPreview({ plan }: { plan: PlannedSession }) {
  const titleId = useId();
  const [guide, setGuide] = useState<string | null>(null);
  if (plan.exercises.length === 0) return null;
  return (
    <Panel aria-labelledby={titleId}>
      <h2 id={titleId} className="text-[17px] leading-[22px] font-semibold">
        Các bài trong buổi
      </h2>
      <ul className="mt-2 divide-y divide-separator">
        {plan.exercises.map((e) => {
          const name = exerciseById(e.exerciseId)?.nameVi ?? e.exerciseId;
          return (
            <li key={e.itemKey} className="flex items-center gap-3 py-2">
              <ExerciseImages exerciseId={e.exerciseId} size="loop" className="w-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{name}</p>
                <p className="text-[15px] text-text-2">{setsLine(e)}</p>
              </div>
              <button
                type="button"
                aria-label={`Hướng dẫn – ${name}`}
                className="min-h-11 shrink-0 text-ink"
                onClick={() => setGuide(e.exerciseId)}
              >
                Hướng dẫn
              </button>
            </li>
          );
        })}
      </ul>
      {guide && <ExerciseGuideSheet exerciseId={guide} onClose={() => setGuide(null)} />}
    </Panel>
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
      <Panel>
        <p className="mb-4">Chưa có giáo án.</p>
        <Button large rounded onClick={onCreateProgram} disabled={status === "busy"}>
          Tạo giáo án
        </Button>
        {typeof status === "object" && (
          <p role="alert" className="mt-4 text-center">
            {status.error}
          </p>
        )}
      </Panel>
    );
  }
  if (!(error instanceof ApiError)) {
    return <Panel>Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải.</Panel>;
  }
  return <Panel>{failureText(error, "Không tải được buổi tiếp theo.")}</Panel>;
}
