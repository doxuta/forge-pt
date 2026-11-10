import { exerciseById, imagesFor, MUSCLE_VI } from "@forge/content";
import {
  blockIds,
  JOINT_VI,
  JOINTS,
  type Joint,
  localDate,
  type Muscle,
  type PlannedSession,
  type Readiness,
  type Reason,
  type SessionDetail,
  type TemplateKey,
} from "@forge/engine";
import { type QueryClient, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Block, Button } from "konsta/react";
import { type ComponentType, type ReactNode, useId, useState } from "react";
import { canCancel, cancelSession, useActiveSession } from "../data/activeSession.ts";
import { type CachedPlan, currentDb } from "../data/db.ts";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText, postJson } from "../lib/api.ts";
import { unlockAudio } from "../lib/beep.ts";
import { exName, locale, t } from "../lib/i18n.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import {
  readSkip,
  type Skip,
  skipFurther,
  skipQuery,
  slotName,
  slotsBetween,
  writeSkip,
} from "../lib/sessionSkip.ts";
import { fromDetail, isIdle, lastSetAt } from "../lib/sessionView.ts";
import { dayShort } from "../lib/today.ts";
import {
  DumbbellFillIcon,
  PlayFillIcon,
  QuestionIcon,
  SkipIcon,
  TimerIcon,
  TrendDownIcon,
} from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { hoursVi } from "./SleepSheet.tsx";
import { Panel, type Tone } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

/**
 * `savedAt` is the cached plan's fetch time (ms) when the server could not be reached, else null.
 * `readiness` is why a lighter session is offered today; never from the cache (offline: no offer).
 * `short` is the 25-minute plan fetched and saved with this one, which the "25 phút" tile shows.
 */
export type NextSession = {
  slotKey: string;
  plan: PlannedSession;
  readiness: Readiness | null;
  savedAt: number | null;
  short?: PlannedSession;
  /** For Sức khỏe; never from the cache, where it stays unknown. */
  moderateLifted?: boolean;
  /** A session the server has in progress; never from the cache. */
  open?: OpenSession;
  /** The slot the queue itself offers: `slotKey`, unless a skip stands. */
  offered: string;
  /** "Bỏ qua buổi này" still standing (lib/sessionSkip.ts); null from the cache. */
  skip: Skip | null;
};
/** The newest session in progress on the server, as GET /api/sessions/next names it. */
type OpenSession = { id: string; nameVi: string; startedAt: string };
export type NextResponse = {
  slotKey: string;
  /** Absent from a server older than the skip. */
  offered?: string;
  plan: PlannedSession;
  readiness?: Readiness | null;
  moderateLifted?: boolean;
  open?: OpenSession;
};

/** GET /api/sessions/next with the standing skip and `more` ("minutes=25", "easy=1"). */
const nextUrl = (skip: Skip | null, more: Record<string, string> = {}) => {
  const query = [skipQuery(skip), new URLSearchParams(more).toString()].filter(Boolean).join("&");
  return `/api/sessions/next${query && `?${query}`}`;
};

/**
 * What became of the skip a plan was asked with: it stands while the answer is the session
 * skipped to; once the queue has moved on without it (a session done, here or on another phone)
 * it is forgotten.
 */
function settleSkip(skip: Skip | null, fresh: NextResponse) {
  const standing = skip && fresh.offered === skip.from && fresh.slotKey === skip.to ? skip : null;
  if (skip && !standing) writeSkip(null);
  return { offered: fresh.offered ?? fresh.slotKey, skip: standing };
}

/** The 25-minute plan saved with `c`, only when it is for the same slot. */
const shortOf = (c: CachedPlan) => (c.short?.slotKey === c.slotKey ? c.short.plan : undefined);

/**
 * Offline-safe GET /api/sessions/next, like fetchMe: a definite 4xx (409 = no program) is
 * rethrown; offline, timeout or 5xx fall back to the plan saved in Dexie, and only rethrow
 * when nothing was ever saved.
 */
async function fetchNextSession(): Promise<NextSession> {
  // Push the queued finish/sport ops first, so the server plans from what was just logged.
  await flushOutbox().catch(() => {});
  const db = currentDb();
  const skip = readSkip();
  const normal = api<NextResponse>(nextUrl(skip));
  // The 25-minute plan too, asked right after (side by side) and saved in the same record, so
  // whatever drops the plan drops it; it backs the "25 phút" tile, which then needs no signal.
  // Missing it, the tile asks the server when tapped.
  const short = api<NextResponse>(nextUrl(skip, { minutes: "25" })).catch(() => null);
  let fresh: NextResponse;
  try {
    fresh = await normal;
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) throw err;
    const cached = await db.cachedPlan.get("next");
    if (cached)
      return {
        slotKey: cached.slotKey,
        plan: cached.plan,
        readiness: null,
        savedAt: cached.fetchedAt,
        short: shortOf(cached),
        offered: cached.slotKey,
        skip: null,
      };
    throw err;
  }
  const { slotKey, plan } = fresh;
  const quick = await short;
  // One write with the plan: a later one could bring back a record a finished session dropped.
  const saved: CachedPlan = {
    slotKey,
    plan,
    fetchedAt: Date.now(),
    ...(quick && { short: { slotKey: quick.slotKey, plan: quick.plan } }),
  };
  await db.cachedPlan.put(saved, "next");
  return {
    slotKey,
    plan,
    readiness: fresh.readiness ?? null,
    savedAt: null,
    short: shortOf(saved),
    ...(fresh.moderateLifted !== undefined && { moderateLifted: fresh.moderateLifted }),
    ...(fresh.open && { open: fresh.open }),
    ...settleSkip(skip, fresh),
  };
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

// ponytail: the lighter plan is never cached, so it is offered online only (the 25-minute one is
// saved with the normal plan by fetchNextSession). Upgrade path: save it beside `short`.
export const variantSessionQueryOptions = (v: { short: boolean; easy: boolean }) =>
  queryOptions({
    queryKey: ["sessions", "next", v],
    queryFn: async (): Promise<NextSession> => {
      await flushOutbox().catch(() => {});
      const skip = readSkip();
      const fresh = await api<NextResponse>(
        nextUrl(skip, {
          ...(v.short ? { minutes: "25" } : {}),
          ...(v.easy ? { easy: "1" } : {}),
        }),
      );
      return {
        slotKey: fresh.slotKey,
        plan: fresh.plan,
        readiness: null,
        savedAt: null,
        ...settleSkip(skip, fresh),
      };
    },
    // "always": a request that loses the network fails (and says so) instead of pausing forever.
    networkMode: "always",
    retry: false,
  });

const MINIMUM_SESSION: Reason = { ruleId: "habit.minimum_session" };

/** "08:30" in Vietnam time, in the app's language. */
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat(locale(), {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(ms);

/** Under the title of a screen showing its copy saved on this device at `ms` (Tiến độ, Tuần này). */
export const savedLine = (ms: number) =>
  t("Đang xem bản lưu lúc {time} ngày {day}. Có mạng là Forge cập nhật.", {
    time: hhmm(ms),
    day: dayShort(localDate(new Date(ms))),
  });

/** Shown when the local session store could not be read: retry, never assume there is none. */
export function ActiveReadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Panel>
      <p role="alert" className="mb-4">
        {t("Không đọc được buổi đang tập trên máy.")}
      </p>
      <Button large rounded onClick={onRetry}>
        {t("Thử lại")}
      </Button>
    </Panel>
  );
}

// Secondary actions under "Bắt đầu": plain tint words, no fill or border.
const PLAIN = "mt-2 min-h-11";

/**
 * The day's main action as a plain card under an outside section header ("Buổi tiếp theo"), the
 * session's name as the card's title: read as one heading ("Buổi tiếp theo: X").
 */
/**
 * The session's card, in Fitness's proportions: a solid dumbbell and a round play button of the
 * same size, both in the tint (the play button is named for what it does), the session's name
 * large under them, the details, then the options as a row of tiles. The same grey card as every
 * other on the screen.
 */
function HeroCard({
  overline,
  title,
  play,
  options,
  footer,
  children,
}: {
  overline: string;
  title: string;
  tone?: Tone;
  /** Absent when there is nothing to start. */
  play?: { label: string; onClick: () => void; disabled?: boolean };
  /** OptionTiles, side by side under the details. */
  options?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="mt-8">
      {/* One heading for both lines ("Buổi tiếp theo: X"); the card shows the name visually. */}
      <h2 id={id} className="mb-2 px-[calc(var(--margin)+16px)] t-title2">
        {overline}
        <span className="sr-only">{`: ${title}`}</span>
      </h2>
      <div className="mx-[var(--margin)] rounded-3xl bg-card p-4">
        <div className="flex items-center justify-between">
          <DumbbellFillIcon className="size-[60px] text-tint" />
          {play && (
            <button
              type="button"
              aria-label={play.label}
              disabled={play.disabled}
              onClick={play.onClick}
              className="press-sink flex size-[60px] shrink-0 items-center justify-center rounded-full bg-tint text-white disabled:opacity-40"
            >
              <PlayFillIcon className="size-7 translate-x-px" />
            </button>
          )}
        </div>
        <p aria-hidden="true" className="mt-3 t-title1">
          {title}
        </p>
        {children}
        {options && <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2">{options}</div>}
        {footer}
      </div>
    </section>
  );
}

/** One option under the session, as Fitness's tiles: a glyph over a short word; the name says it all. */
function OptionTile({
  Icon,
  word,
  label,
  onClick,
}: {
  Icon: ComponentType<{ className?: string }>;
  word: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="press-dim flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-fill-4 px-2 py-2 t-foot font-semibold text-ink"
    >
      <Icon className="size-5" />
      <span aria-hidden="true">{word}</span>
    </button>
  );
}

/**
 * The start position of the first four exercises that have a photo, then "+N" for the rest, on white tiles (the photos
 * have white backgrounds); a dumbbell when none has one or every photo failed to load.
 */
function HeroPhotos({ plan }: { plan: PlannedSession }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const photos = plan.exercises
    .flatMap((e) => {
      const src = imagesFor(e.exerciseId)[0];
      return src ? [{ id: e.exerciseId, src }] : [];
    })
    .slice(0, 4)
    .filter((p) => !failed.has(p.src));
  if (photos.length === 0) return null;
  const more = plan.exercises.length - 4;
  return (
    <ul aria-hidden="true" className="mt-3 flex items-center gap-2">
      {photos.map((p) => (
        <li key={p.src}>
          <img
            src={p.src}
            alt=""
            loading="lazy"
            // CORS, like ExerciseImages: the service worker caches a readable 200.
            crossOrigin="anonymous"
            width={72}
            height={48}
            className="h-12 w-[72px] rounded-lg object-cover"
            onError={() => setFailed((prev) => new Set(prev).add(p.src))}
          />
        </li>
      ))}
      {more > 0 && <li className="t-sub text-text-2 num">{`+${more}`}</li>}
    </ul>
  );
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Each primary muscle once, in the order the session reaches it; an unknown exercise adds none. */
function musclesOf(plan: PlannedSession): string[] {
  const seen = new Set<Muscle>();
  for (const e of plan.exercises)
    for (const m of exerciseById(e.exerciseId)?.primary ?? []) seen.add(m);
  return [...seen].map((m) => capitalized(t(MUSCLE_VI[m])));
}

/**
 * "Plyometrics: …" and "Core: …" under a session (spec §4.1), each only when it has any. Block
 * spans, so a row inside a link (Tuần) stays valid HTML.
 */
export function BlockRows({ plyo = [], core = [] }: { plyo?: string[]; core?: string[] }) {
  const names = (ids: string[]) => ids.map((id) => exName(exerciseById(id), id)).join(", ");
  return (
    <>
      {plyo.length > 0 && (
        <span className="block t-sub text-text-2">
          {t("Plyometrics: {names}", { names: names(plyo) })}
        </span>
      )}
      {core.length > 0 && (
        <span className="block t-sub text-text-2">
          {t("Core: {names}", { names: names(core) })}
        </span>
      )}
    </>
  );
}

class ActiveSessionExists extends Error {
  readonly sessionId: string;
  constructor(sessionId: string) {
    super("active_exists");
    this.sessionId = sessionId;
  }
}

/**
 * Starts `plan` as the session in progress on this phone and queues its session.start. Resolves
 * with the id of the session to open: the new one, or the unfinished one already here (never
 * overwritten). Call it inside the tap (iOS only lets audio start from a gesture). Throws when it
 * could not be saved.
 */
export async function startSession(slotKey: string, plan: PlannedSession): Promise<string> {
  void unlockAudio();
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
    if (err instanceof ActiveSessionExists) return err.sessionId;
    throw err;
  }
  // A skip ends with the session it led to: once done, the queue goes on from that session.
  writeSkip(null);
  return sessionId;
}

/** After a skip is made or taken back: the next session and the week are planned again. */
export function refreshQueue(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: nextSessionQueryOptions.queryKey });
  void queryClient.invalidateQueries({ queryKey: ["week"] });
}

/** "Đã bỏ qua Thân dưới A." with its way back, under the session offered in its place. */
export function SkippedLine({
  templateKey,
  skip,
  onUndo,
  className = "",
}: {
  templateKey: TemplateKey;
  skip: Skip;
  onUndo: () => void;
  className?: string;
}) {
  const names = slotsBetween(templateKey, skip.from, skip.to)
    .map((key) => t(slotName(templateKey, key)))
    .join(", ");
  return (
    <p className={`flex items-center justify-between gap-3 t-sub text-text-2 ${className}`}>
      <span>{t("Đã bỏ qua {names}.", { names })}</span>
      <button
        type="button"
        aria-label={t("Hoàn tác bỏ qua")}
        className="press-dim min-h-11 shrink-0 px-1 t-body text-ink"
        onClick={onUndo}
      >
        {t("Hoàn tác")}
      </button>
    </p>
  );
}

export function NextSessionCard() {
  const [active, setActive, retryRead] = useActiveSession();
  const queryClient = useQueryClient();
  const [cancelFailed, setCancelFailed] = useState(false);
  const { user } = useRouteContext({ from: "/_app" });
  const profile = useQuery(profileQueryOptions);
  // First visit (no stored flag): ask for a plan only once the profile is known, so a brand-new
  // user is sent to onboarding without a 409 first. Offline (an error) the plan is asked for.
  const waitForProfile =
    readProfileFlag(user.id) === null && (profile.isPending || profile.data?.profile === null);
  const next = useQuery({ ...nextSessionQueryOptions, enabled: !waitForProfile });
  const online = useOnline();
  // The 25-minute plan fetched (and saved) with the normal one: the tile needs no request of its
  // own, so it works offline and on a weak signal. Only without one does it ask the server.
  const savedShort = next.data?.short;
  // The normal query stays mounted while the short or lighter one is shown, so going back needs
  // no refetch.
  const [short, setShort] = useState(false);
  const [easy, setEasy] = useState(false);
  const fromSaved = short && !easy && savedShort !== undefined;
  const variant = useQuery({
    ...variantSessionQueryOptions({ short, easy }),
    enabled: (short || easy) && !fromSaved,
  });
  const navigate = useNavigate();

  if (retryRead) return <ActiveReadError onRetry={retryRead} />;
  // Wait for Dexie: never offer "Bắt đầu" while an unfinished session may exist.
  if (active === undefined) return null;
  // Local state wins over the server: a session in progress is resumable offline.
  if (active) {
    const lastSet = lastSetAt(active);
    return (
      <HeroCard
        overline={t("Buổi đang tập")}
        title={t(active.plan.nameVi)}
        play={{
          label: t("Tiếp tục buổi đang tập"),
          onClick: () => {
            // Inside the tap: iOS only lets audio start from a gesture.
            void unlockAudio();
            void navigate({ to: "/tap/$sessionId", params: { sessionId: active.sessionId } });
          },
        }}
      >
        <p className="mt-1 t-sub text-text-2">
          {lastSet !== null && isIdle(active, Date.now())
            ? // Left open for hours: say since when; the player then asks which it is.
              t(
                "Buổi này mở từ {time} ngày {day}, hiệp cuối ghi lúc {last}. Bấm nút phát để kết thúc và lưu, hoặc tập tiếp.",
                {
                  time: hhmm(Date.parse(active.startedAt)),
                  day: dayShort(localDate(new Date(active.startedAt))),
                  last: hhmm(lastSet),
                },
              )
            : t("Bạn đang tập dở. Bấm nút phát để tập tiếp.")}
        </p>
        {/* A stray "Bắt đầu" is undone here too: nothing logged yet, so nothing is lost. */}
        {canCancel(active) && (
          <button
            type="button"
            className="mt-2 min-h-11 t-body text-destructive"
            onClick={() =>
              void cancelSession(queryClient, active).then(
                () => setActive(null),
                () => setCancelFailed(true),
              )
            }
          >
            {t("Huỷ buổi")}
          </button>
        )}
        {cancelFailed && (
          <p role="alert" className="t-sub">
            {t("Không huỷ được buổi tập. Thử lại.")}
          </p>
        )}
      </HeroCard>
    );
  }
  // The server has a session in progress that this phone holds no copy of (site data cleared, a
  // reinstall, another device): it is resumed, never joined by a second one.
  if (next.data?.open) return <OpenElsewhereCard open={next.data.open} />;
  // Today's offer comes with the normal plan only; offline (a cached plan) there is none.
  const readiness = online ? (next.data?.readiness ?? null) : null;
  // Once on, the way back stays even if the offer goes away (offline, say).
  const onEasy = readiness || easy ? () => setEasy((on) => !on) : undefined;
  if (short || easy) {
    const toNormal = () => {
      setShort(false);
      setEasy(false);
    };
    const shown = fromSaved && next.data ? { ...next.data, plan: savedShort } : variant.data;
    if (shown)
      return (
        <PlanCard
          key={`${short}-${easy}`}
          next={shown}
          short={short}
          onToggle={short ? () => setShort(false) : online ? () => setShort(true) : undefined}
          readiness={readiness}
          easy={easy}
          onEasy={onEasy}
        />
      );
    return (
      <Panel>
        {variant.error ? (
          <p role="alert">
            {failureText(
              variant.error,
              short ? t("Không tải được buổi ngắn.") : t("Không tải được buổi nhẹ hơn."),
            )}
          </p>
        ) : (
          <p>{short ? t("Đang tải buổi ngắn…") : t("Đang tải buổi nhẹ hơn…")}</p>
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
        onToggle={online || savedShort ? () => setShort(true) : undefined}
        readiness={readiness}
        easy={false}
        onEasy={onEasy}
      />
    );
  }
  if (next.error) return <LoadError error={next.error} />;
  return <Panel>{t("Đang tải buổi tiếp theo…")}</Panel>;
}

/**
 * "Buổi đang tập" for a session only the server holds: the play button loads it onto this phone
 * as the session in progress and opens it (the player asks about one left open for hours).
 */
function OpenElsewhereCard({ open }: { open: OpenSession }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  async function onResume() {
    // Inside the tap: iOS only lets audio start from a gesture.
    void unlockAudio();
    setStatus("busy");
    try {
      const detail = await api<SessionDetail>(`/api/sessions/${open.id}`);
      const db = currentDb();
      // A session this phone does hold is never overwritten.
      const mine = await db.activeSession.get("current");
      if (!mine && detail.status === "in_progress")
        await db.activeSession.put(fromDetail(detail), "current");
      await navigate({
        to: "/tap/$sessionId",
        params: { sessionId: mine?.sessionId ?? detail.id },
      });
    } catch {
      setStatus("error");
    }
  }

  return (
    <HeroCard
      overline={t("Buổi đang tập")}
      title={t(open.nameVi)}
      play={{
        label: t("Tiếp tục buổi đang tập"),
        onClick: () => void onResume(),
        disabled: status === "busy",
      }}
    >
      <p className="mt-1 t-sub text-text-2">
        {t("Buổi này đang mở từ {time} ngày {day}. Bấm nút phát để tập tiếp hoặc kết thúc.", {
          time: hhmm(Date.parse(open.startedAt)),
          day: dayShort(localDate(new Date(open.startedAt))),
        })}
      </p>
      {status === "error" && (
        <p role="alert" className="mt-3 t-sub">
          {t("Không tải được buổi đang tập. Thử lại.")}
        </p>
      )}
    </HeroCard>
  );
}

/** The joints this plan spares, each with a way out: pain gone early, or a mistaken tap. */
function SparedJoints({ plan }: { plan: PlannedSession }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<Joint | null>(null);
  const spared = JOINTS.filter((j) =>
    plan.reasons.some((r) => r.ruleId === "pain.skip_joint" && r.params?.joint === j),
  );
  async function clear(site: Joint) {
    setAsking(null);
    await enqueue({
      op: "pain.clear",
      id: crypto.randomUUID(),
      site,
      at: new Date().toISOString(),
    });
    // fetchNextSession flushes the outbox first, so the plan comes back without the block.
    await queryClient.invalidateQueries({ queryKey: nextSessionQueryOptions.queryKey });
  }
  return (
    <>
      {spared.map((j) => (
        <Button key={j} large rounded clear className={PLAIN} onClick={() => setAsking(j)}>
          {t("Hết đau {joint} hoặc bấm nhầm?", { joint: t(JOINT_VI[j]) })}
        </Button>
      ))}
      {asking && (
        <ModalSheet
          label={t("Thôi tránh {joint}?", { joint: t(JOINT_VI[asking]) })}
          onClose={() => setAsking(null)}
        >
          <SheetTitle onClose={() => setAsking(null)}>
            {t("Thôi tránh {joint}?", { joint: t(JOINT_VI[asking]) })}
          </SheetTitle>
          <Block>
            <p className="mb-4 t-sub text-text-2">
              {t(
                "Forge xoá các lần báo đau ở {joint} và xếp lại bài đè lên chỗ đó. Còn đau thì báo lại trong buổi tập.",
                {
                  joint: t(JOINT_VI[asking]),
                },
              )}
            </p>
            <Button large rounded onClick={() => void clear(asking)}>
              {t("Thôi tránh")}
            </Button>
          </Block>
        </ModalSheet>
      )}
    </>
  );
}

function NormalSessionButton({ onClick }: { onClick: () => void }) {
  return (
    <Button large rounded clear className={PLAIN} onClick={onClick}>
      {t("Buổi bình thường")}
    </Button>
  );
}

/** Today's offer in plain words: why a lighter session may suit today. */
function readinessText(r: Readiness): string {
  return r.reason === "sick"
    ? t("Hôm nay bạn đánh dấu ốm. Tập nhẹ hơn hoặc nghỉ hẳn cũng được.")
    : t("Đêm qua bạn ngủ {hours}. Tập nhẹ hơn hôm nay?", { hours: hoursVi(r.minutes) });
}

/**
 * `onToggle` switches between the normal and the 25-minute plan, `onEasy` between the normal and
 * the lighter one ("Tập nhẹ hơn"); absent, that switch is not offered.
 */
function PlanCard({
  next,
  short,
  onToggle,
  readiness,
  easy,
  onEasy,
}: {
  next: NextSession;
  short: boolean;
  onToggle?: () => void;
  readiness: Readiness | null;
  easy: boolean;
  onEasy?: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [status, setStatus] = useState<"idle" | "busy" | { error: string }>("idle");
  const [whyOpen, setWhyOpen] = useState(false);
  const { slotKey, plan, savedAt } = next;

  async function onStart() {
    setStatus("busy");
    try {
      const sessionId = await startSession(slotKey, plan);
      await navigate({ to: "/tap/$sessionId", params: { sessionId } });
    } catch {
      setStatus({ error: t("Không bắt đầu được buổi tập. Thử lại nhé.") });
    }
  }

  // "Bỏ qua buổi này": the session after this one is offered instead (needs the server to plan
  // it), until a session is started or the skip is taken back.
  const further =
    online && savedAt === null ? skipFurther(plan.templateKey, next.offered, slotKey) : null;
  const setSkip = (skip: Skip | null) => {
    writeSkip(skip);
    refreshQueue(queryClient);
  };

  const muscles = musclesOf(plan);
  // Nothing left in any slot (the server tried each in turn): pain's rest day, or missing equipment.
  const empty = plan.exercises.length === 0;
  const fromPain = plan.reasons.some((r) => r.ruleId.startsWith("pain.skip"));
  return (
    <>
      <HeroCard
        overline={t("Buổi tiếp theo")}
        title={t(plan.nameVi)}
        {...(!empty && {
          play: { label: t("Bắt đầu"), onClick: () => void onStart(), disabled: status === "busy" },
        })}
        options={
          <>
            {onEasy && !empty && (
              <OptionTile
                Icon={TrendDownIcon}
                word={easy ? t("Bình thường") : t("Nhẹ hơn")}
                label={easy ? t("Tập như bình thường") : t("Tập nhẹ hơn")}
                onClick={onEasy}
              />
            )}
            {onToggle && !empty && (
              <OptionTile
                Icon={TimerIcon}
                word={short ? t("Bình thường") : t("25 phút")}
                label={short ? t("Buổi bình thường") : t("Bận? Buổi ngắn 25 phút")}
                onClick={onToggle}
              />
            )}
            {further && !empty && (
              <OptionTile
                Icon={SkipIcon}
                word={t("Bỏ qua")}
                label={t("Bỏ qua buổi này")}
                onClick={() => setSkip(further)}
              />
            )}
            <OptionTile
              Icon={QuestionIcon}
              word={t("Lý do")}
              label={t("Cách Forge chọn buổi tập này")}
              onClick={() => setWhyOpen(true)}
            />
          </>
        }
        footer={
          savedAt !== null && (
            <p className="mt-3 text-center t-foot text-text-2">
              {t("Kế hoạch đã lưu lúc {time}", { time: hhmm(savedAt) })}
            </p>
          )
        }
      >
        {empty ? (
          <p className="mt-1 t-body">
            {fromPain
              ? t(
                  "Bài nào cũng dùng tới chỗ đang đau, nên hôm nay nghỉ. Đau mới thì nên đi khám trước khi tập lại.",
                )
              : t("Dụng cụ của bạn chưa đủ cho buổi nào. Xem lại phần dụng cụ trong Cài đặt nhé.")}
          </p>
        ) : (
          <p className="mt-1 t-sub text-text-2">
            {t("{n} bài · khoảng {minutes} phút", {
              n: plan.exercises.length,
              minutes: plan.estimatedMinutes,
            })}
          </p>
        )}
        {muscles.length > 0 && (
          <p className="t-sub text-text-2">
            <span className="sr-only">{t("Nhóm cơ chính: ")}</span>
            {muscles.join(", ")}
          </p>
        )}
        <BlockRows
          {...blockIds(
            plan.exercises.map((e) => e.exerciseId),
            exerciseById,
          )}
        />
        <HeroPhotos plan={plan} />
        {next.skip && (
          <SkippedLine
            templateKey={plan.templateKey}
            skip={next.skip}
            onUndo={() => setSkip(null)}
            className="mt-2"
          />
        )}
        {readiness && <p className="mt-3 t-body">{readinessText(readiness)}</p>}
        {typeof status === "object" && (
          <p role="alert" className="mt-3 text-center t-sub">
            {status.error}
          </p>
        )}
        <SparedJoints plan={plan} />
      </HeroCard>
      {whyOpen && (
        <WhySheet
          // Each rule + params once across the session and its exercises, naming the exercises.
          reasons={short ? [...plan.reasons, MINIMUM_SESSION] : plan.reasons}
          labelled={plan.exercises.map((e) => ({
            label: exName(exerciseById(e.exerciseId), e.exerciseId),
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
      setStatus({ error: failureText(err, t("Không tạo được giáo án.")) });
      return;
    }
    await queryClient.refetchQueries({ queryKey: nextSessionQueryOptions.queryKey });
  }

  if (error instanceof ApiError && error.status === 409) {
    return (
      <Panel>
        <p className="mb-4">{t("Chưa có giáo án.")}</p>
        <Button large rounded onClick={onCreateProgram} disabled={status === "busy"}>
          {t("Tạo giáo án")}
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
    return <Panel>{t("Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải.")}</Panel>;
  }
  return <Panel>{failureText(error, t("Không tải được buổi tiếp theo."))}</Panel>;
}
