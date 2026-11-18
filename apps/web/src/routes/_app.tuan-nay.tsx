import { exerciseById, MUSCLE_VI } from "@forge/content";
import {
  daysBetween,
  type Reason,
  type StallAction,
  type WeekOverview,
  type WeekSession,
  weekStartLocal,
} from "@forge/engine";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { CheckinBlock } from "../components/CheckinBlock.tsx";
import { ExerciseCover } from "../components/ExerciseImages.tsx";
import {
  CheckCircleFillIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
} from "../components/icons.tsx";
import { BlockRows, refreshQueue, SkippedLine, savedLine } from "../components/NextSessionCard.tsx";
import { ProgrammeOffer } from "../components/ProgrammeOffer.tsx";
import { SessionPickSheet } from "../components/SessionPickSheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { GlassButton, LinkRow, MoreRow, Panel, Section } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { currentDb } from "../data/db.ts";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { exName, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { readSkip, type Skip, skipFurther, skipQuery, writeSkip } from "../lib/sessionSkip.ts";

/**
 * Tuần này as shown: `savedAt` (ms) is set on the copy saved on this device, never on a fresh one;
 * `skip` is the standing "Bỏ qua buổi này", only on a fresh one.
 */
type SavedWeek = WeekOverview & { savedAt?: number; skip?: Skip | null };
const SAVED = "week";

/**
 * GET /api/week, kept on this device as Tiến độ's: offline, on a timeout or a 5xx this week's last
 * good answer stands in (with its savedAt); a 4xx (409: no program yet) is final.
 */
export const weekQueryOptions = queryOptions({
  queryKey: ["week"],
  queryFn: async (): Promise<SavedWeek> => {
    // Push a just-finished session first, so it counts as done instead of planned.
    await flushOutbox().catch(() => {});
    try {
      // "Bỏ qua buổi này" (lib/sessionSkip.ts): the week as it runs from the session skipped to.
      const skip = readSkip();
      const query = skipQuery(skip);
      const week = await api<WeekOverview>(`/api/week${query && `?${query}`}`);
      saveCopy(SAVED, { ...week, savedAt: Date.now() });
      // It stands while the queue still offers the session it skipped; else it is forgotten.
      const standing = skip && week.offered === skip.from ? skip : null;
      if (skip && !standing) writeSkip(null);
      return { ...week, skip: standing };
    } catch (err) {
      const saved = err instanceof ApiError && err.status < 500 ? null : readCopy<SavedWeek>(SAVED);
      // This week's copy only: last week's sessions are not this week's.
      if (saved?.weekStart !== weekStartLocal(new Date())) throw err;
      // Nor one saved before a session ended on this device (still queued, or sent but this GET
      // failed): it would list that session as still to come.
      const last = await currentDb()
        .activeSession.get("last")
        .catch(() => {
          throw err;
        });
      if (last?.finishedAt && Date.parse(last.finishedAt) > (saved.savedAt ?? 0)) throw err;
      return saved;
    }
  },
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

export const Route = createFileRoute("/_app/tuan-nay")({ component: Week });

// Lower case: the day sits mid-sentence ("Đã tập thứ Hai"). Each goes through t() where shown.
const WEEKDAY_VI = ["thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ nhật"];
const VOLUME_WHY: Reason[] = [{ ruleId: "volume.band" }];
// Whole sentences with the lift's name as a placeholder, so each reads right in either language.
// reduce and swap stay conditional: a session of the lift in another slot before its main one is
// new evidence and can lift the stall, so neither names the next session as the one that changes.
const STALL_VI: Record<StallAction, string> = {
  reduce:
    "{name}: đang chững. Nếu đến buổi chính của bài này vẫn vậy, Forge giảm 10% tạ (người tập lâu năm 5%) rồi tăng lại từ từ.",
  swap: "{name}: vẫn chững sau khi giảm tạ. Nếu đến buổi chính của bài này vẫn vậy, Forge đổi sang bài tương tự.",
  // A policy, not a reading: the load still steps up when the reps allow, and Tiến độ can read the
  // same lift as rising over the month, so this line says neither "flat now" nor "load held".
  keep: "{name}: khi đang giảm cân, Forge không giảm tạ hay đổi bài vì sức nâng đi ngang.",
};
const NEED_NETWORK = "Cần có mạng để xem kế hoạch tuần.";
/** Only a failed fetch is a network problem; a 409 is "no program yet" (the check-in still shows). */
function weekError(err: unknown): string {
  if (!(err instanceof ApiError)) return t(NEED_NETWORK);
  if (err.status === 409)
    return t("Chưa có giáo án nên chưa có kế hoạch tuần. Vào Hôm nay để tạo giáo án.");
  return failureText(err, t("Không tải được kế hoạch tuần."));
}

// Fractional sets (0.5 per secondary muscle) are summed as floats.
// Whole sets: a set that also works a second muscle counts half there, but "1,5 hiệp" reads as a
// set cut in two.
const sets = (x: number) => numberVi(Math.round(x));

/** The week's jumps, "30–50" while some are only planned (a range), else one number. */
const jumps = ([low, high]: [number, number]) =>
  low === high ? numberVi(low) : `${numberVi(low)}–${numberVi(high)}`;

/**
 * A translated line with one {key} filled by a styled node (a figure in its hue), so the sentence
 * stays whole in either language instead of being glued from fragments.
 */
function withNode(line: string, key: string, node: ReactNode) {
  const [before = "", after = ""] = line.split(`{${key}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

/**
 * One session as Fitness+ lists its sessions: a big photo of its first lift on the left (the
 * dumbbell tile when there is none), its name and when and how long beside it, and a chevron when
 * it opens what was done in it. No card: the rows sit on the page. A done session wears the
 * training tick on the photo's corner. A planned one is a button that opens that session, to
 * start it (or, for the next one, to skip it); the next one wears "Tiếp theo".
 */
function SessionRow({
  s,
  weekStart,
  next = false,
  onOpen,
}: {
  s: WeekSession;
  weekStart: string;
  /** The first planned session: the one Hôm nay offers. */
  next?: boolean;
  /** Opens a planned session's sheet. */
  onOpen?: () => void;
}) {
  const weekday = s.day ? WEEKDAY_VI[daysBetween(weekStart, s.day)] : undefined;
  const day = weekday ? t(weekday) : "";
  // The minutes in the training hue, as every training figure (the colour standard in styles.css).
  const minutes = (
    <span className="font-semibold text-training-text">{t("{n} phút", { n: s.minutes })}</span>
  );
  const status =
    s.status === "done"
      ? withNode(t("Đã tập {day} · {minutes}", { day }), "minutes", minutes)
      : s.status === "abandoned"
        ? t("Đã dừng {day}", { day })
        : withNode(t("Sắp tới · khoảng {minutes}"), "minutes", minutes);
  const body = (
    <>
      <span className="relative w-[44%] shrink-0">
        <ExerciseCover exerciseId={s.firstExerciseId ?? ""} className="w-full rounded-2xl" />
        {s.status === "done" && (
          // A ring of the page colour parts the tick from the photo under it.
          <span className="absolute -right-1.5 -bottom-1.5 rounded-full bg-bg">
            <CheckCircleFillIcon className="size-6 text-training" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        {next && (
          <span className="mb-1 inline-block rounded-full bg-fill-3 px-2 py-0.5 t-cap font-semibold">
            {t("Tiếp theo")}
          </span>
        )}
        <span className="line-clamp-2 t-head">{t(s.nameVi)}</span>
        <span className="mt-1 block t-sub text-text-2">{status}</span>
        <BlockRows plyo={s.plyoIds} core={s.coreIds} />
      </span>
      {(s.id || onOpen) && <ChevronRightIcon className="size-4 shrink-0 text-text-3" />}
    </>
  );
  const row = "flex items-center gap-3 py-2 text-left";
  return (
    <li>
      {/* A done or stopped session opens what was done in it, a planned one its plan. */}
      {s.id ? (
        <Link to="/buoi/$sessionId" params={{ sessionId: s.id }} className={`press-dim ${row}`}>
          {body}
        </Link>
      ) : onOpen ? (
        <button
          type="button"
          aria-haspopup="dialog"
          className={`press-dim min-h-11 w-full ${row}`}
          onClick={onOpen}
        >
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** The muscle groups shown before "Xem cả … nhóm": the list's first rows, enough to scan. */
const VOLUME_FIRST = 6;

/**
 * What the bars of "Số hiệp mỗi nhóm cơ" mean, above the list (it came after sixteen rows): the
 * same marks as the rows draw, each with its word.
 */
function VolumeLegend() {
  const swatch = "inline-block h-1.5 w-4 rounded-full align-middle";
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-3 t-cap text-text-2">
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`${swatch} bg-training`} />
        {t("Đã tập")}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`${swatch} bg-training/35`} />
        {t("Còn lại")}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="flex items-center gap-2">
          <span className="h-3 w-0.5 rounded-full bg-text-2" />
          <span className="h-3 w-0.5 rounded-full bg-text-2" />
        </span>
        {t("Khoảng nên tập")}
      </span>
    </p>
  );
}

/**
 * Sets per muscle as a bar: what is done (solid), what is still planned (the same hue at 35 %),
 * and the band to stay in as two ticks on the track. Three blues close together could not be told
 * apart. The eye gets "5/12" and the band; the whole sentence stays for a screen reader.
 */
function VolumeRow({ v, scale }: { v: WeekOverview["volume"][number]; scale: number }) {
  const total = v.done + v.planned;
  const pct = (x: number) => `${Math.min(100, Math.round((x / scale) * 1000) / 10)}%`;
  const muscle = t(MUSCLE_VI[v.muscle]);
  const done = sets(v.done);
  const range = v.min !== null && v.max !== null ? { min: v.min, max: v.max } : null;
  const band = range
    ? t("{sets} (đã tập {done}) · nên {min}–{max}", { done, ...range })
    : t("{sets} (đã tập {done})", { done });
  // A priority muscle (addendum §12) also says its own weekly goal.
  const focus = v.focus ? t("ưu tiên {target}", { target: sets(v.focus.target) }) : null;
  const line = (focus ? `${band} · ${focus}` : band).replace(
    "{sets}",
    t("{n} hiệp", { n: sets(total) }),
  );
  return (
    <li className="py-3">
      <p className="flex items-baseline justify-between gap-3 t-sub">
        <span>{`${muscle.charAt(0).toUpperCase()}${muscle.slice(1)}`}</span>
        <span className="sr-only">{line}</span>
        <span aria-hidden="true" className="flex items-baseline gap-2">
          <span className="t-cap text-text-2 num">
            {[range && t("nên {min}–{max}", range), focus].filter(Boolean).join(" · ")}
          </span>
          <span className="num font-semibold text-text">{`${done}/${sets(total)}`}</span>
        </span>
      </p>
      <div aria-hidden="true" className="relative mt-2 h-1.5 rounded-full bg-fill">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-training/35"
          style={{ width: pct(total) }}
        />
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-training"
          style={{ width: pct(v.done) }}
        />
        {range &&
          [range.min, range.max].map((edge) => (
            <span
              key={edge}
              data-tick
              className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-text-2"
              style={{ left: pct(edge) }}
            />
          ))}
      </div>
    </li>
  );
}

/**
 * Audit EVIDENCE-2: the WHO 2020 aerobic baseline (Bull et al., BJSM, PMID 33239350) for every goal,
 * static, no tracking, in one line. What it means for the goal lives in the library: a cut gets the
 * walking card (exercise calories are never added to the target: the Monday check-in sees them in
 * the weight trend), a gain or recomp the card on cardio while building muscle.
 */
function Cardio() {
  const goal = useQuery(profileQueryOptions).data?.profile?.goal;
  const [open, setOpen] = useState(false);
  return (
    <Section id="van-dong-them" title={t("Vận động thêm")}>
      <div className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
        <p className="p-4 t-sub">
          {t(
            "Ngoài buổi tạ, mỗi tuần nên có thêm 150–300 phút vận động vừa, đi bộ nhanh cũng tính.",
          )}
        </p>
        <MoreRow onClick={() => setOpen(true)}>{t("Tìm hiểu thêm về vận động thêm")}</MoreRow>
      </div>
      {open && (
        <WhySheet
          reasons={[]}
          topics={[goal === "lose" ? "edu.energy.cardio_cut" : "edu.training.cardio"]}
          onClose={() => setOpen(false)}
        />
      )}
    </Section>
  );
}

function Week() {
  const { data, isError, error } = useQuery(weekQueryOptions);
  const [why, setWhy] = useState<{ reasons: Reason[]; topics?: string[] } | null>(null);
  const [hidden, toggleHidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const [allGroups, setAllGroups] = useState(false);
  const queryClient = useQueryClient();
  // The planned session whose sheet is open, by its slot (the rows are replaced on each refetch).
  const [pickedSlot, setPickedSlot] = useState<string | null>(null);
  const planned = data?.sessions.filter((s) => s.status === "planned") ?? [];
  const picked = planned.find((s) => s.slotKey === pickedSlot);
  // Skipping the next session needs the server to plan the week again, so not on a saved copy.
  const further =
    data?.templateKey && data.offered && planned[0] && data.savedAt === undefined
      ? skipFurther(data.templateKey, data.offered, planned[0].slotKey)
      : null;
  const setSkip = (skip: Skip | null) => {
    writeSkip(skip);
    setPickedSlot(null);
    refreshQueue(queryClient);
  };
  const scale = data
    ? Math.max(...data.volume.map((v) => Math.max(v.done + v.planned, v.max ?? 0)), 1)
    : 1;

  return (
    <TabPage
      title={t("Tuần này")}
      subtitle={data?.savedAt !== undefined && savedLine(data.savedAt)}
      actions={
        <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {/* The check-in is one block in all three branches: its key keeps it mounted when the week
          loads, wherever it sits among the branch's siblings (the offer moved it down one, and it
          was mounted again, asking the server twice).
          Unreachable with no copy of this week saved: weekError asks for the network. */}
      {isError ? (
        <>
          <Panel>{weekError(error)}</Panel>
          <CheckinBlock key="checkin" />
        </>
      ) : data ? (
        <>
          {/* First, as it is about the whole week below. Saving it needs the server, so not on a
              saved copy. */}
          {data.programme && data.savedAt === undefined && (
            <ProgrammeOffer offer={data.programme} />
          )}
          <Section
            id="tuan-buoi-tap"
            title={t("Buổi tập")}
            footer={t("Tập đủ {target} trong {slots} buổi là giữ được chuỗi tuần.", {
              target: data.weekTarget,
              slots: data.templateSlots,
            })}
          >
            {data.deload && (
              <div className="mx-[var(--margin)] mb-3 rounded-3xl bg-card p-4 t-sub">
                <p className="t-head">{t("Tuần tập nhẹ")}</p>
                <p className="text-text-2">{t("Bớt tạ, bớt hiệp để cơ thể hồi lại.")}</p>
                <MoreRow
                  padded
                  onClick={() => setWhy({ reasons: data.deload ? [data.deload] : [] })}
                >
                  {t("Tìm hiểu thêm về tuần tập nhẹ")}
                </MoreRow>
              </div>
            )}
            {/* Above the rows it changed, so it is seen without a scroll. */}
            {data.skip && data.templateKey && (
              <SkippedLine
                templateKey={data.templateKey}
                skip={data.skip}
                onUndo={() => setSkip(null)}
                className="mx-[calc(var(--margin)+16px)] mb-1"
              />
            )}
            <ul aria-label={t("Buổi tập")} className="mx-[var(--margin)] space-y-2">
              {data.sessions.map((s, i) => (
                <SessionRow
                  // biome-ignore lint/suspicious/noArrayIndexKey: a slot may repeat; the list never reorders.
                  key={i}
                  s={s}
                  weekStart={data.weekStart}
                  next={s === planned[0]}
                  onOpen={s.status === "planned" ? () => setPickedSlot(s.slotKey) : undefined}
                />
              ))}
            </ul>
            {picked && (
              <SessionPickSheet
                slotKey={picked.slotKey}
                name={t(picked.nameVi)}
                passedOver={planned.slice(0, planned.indexOf(picked)).map((s) => t(s.nameVi))}
                onSkip={picked === planned[0] && further ? () => setSkip(further) : undefined}
                onClose={() => setPickedSlot(null)}
              />
            )}
            {data.plyoContacts && data.plyoContacts[1] > 0 && (
              <p className="mx-[calc(var(--margin)+16px)] mt-3 t-sub text-text-2">
                {t("Bật nhảy cả tuần: {count} lần", {
                  count: jumps(data.plyoContacts),
                  n: data.plyoContacts[1],
                })}
              </p>
            )}
          </Section>
          <CheckinBlock key="checkin" />
          {/* A flat lift on a cut is no stall (spec §14), so "keep" has its own heading. */}
          {[
            {
              id: "bai-chung",
              title: t("Bài chính đang chững"),
              more: t("Tìm hiểu thêm về bài đang chững"),
              rows: data.stalls.filter((s) => s.action !== "keep"),
            },
            {
              id: "giu-suc",
              title: t("Giảm cân mà vẫn giữ sức"),
              more: t("Tìm hiểu thêm về giữ sức khi giảm cân"),
              rows: data.stalls.filter((s) => s.action === "keep"),
            },
          ].map(
            ({ id, title, more, rows }) =>
              rows.length > 0 && (
                <Section key={id} id={id} title={title}>
                  <div className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
                    <ul className="divide-y divide-separator">
                      {rows.map((s) => (
                        <li key={s.itemKey} className="px-4 py-3 t-sub">
                          {t(STALL_VI[s.action], {
                            name: exName(exerciseById(s.exerciseId), s.nameVi),
                          })}
                        </li>
                      ))}
                    </ul>
                    <MoreRow
                      onClick={() =>
                        // one card per rule and step, however many lifts share it
                        setWhy({
                          reasons: [
                            ...new Map(
                              rows.map((s) => [JSON.stringify(s.reason), s.reason]),
                            ).values(),
                          ],
                        })
                      }
                    >
                      {more}
                    </MoreRow>
                  </div>
                </Section>
              ),
          )}
          <Section id="so-hiep" title={t("Số hiệp mỗi nhóm cơ")}>
            <div className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
              <VolumeLegend />
              <ul className="divide-y divide-separator px-4">
                {/* The first groups and every priority one; the rest wait behind one row. */}
                {data.volume
                  .filter((v, i) => allGroups || i < VOLUME_FIRST || v.focus)
                  .map((v) => (
                    <VolumeRow key={v.muscle} v={v} scale={scale} />
                  ))}
              </ul>
              {!allGroups && data.volume.some((v, i) => i >= VOLUME_FIRST && !v.focus) && (
                <button
                  type="button"
                  className="more-row flex min-h-11 w-full items-center gap-2 px-4 py-3 text-left t-sub text-text active:bg-fill-4"
                  onClick={() => setAllGroups(true)}
                >
                  <span className="min-w-0 flex-1">
                    {t("Xem cả {n} nhóm", { n: data.volume.length })}
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 rotate-90 text-text-3" />
                </button>
              )}
              <MoreRow
                onClick={() => setWhy({ reasons: VOLUME_WHY, topics: ["edu.volume.week_bars"] })}
              >
                {t("Cách Forge đếm số hiệp")}
              </MoreRow>
            </div>
            {/* A 2- or 3-day programme sits under "nên 10–16" on purpose (templates.ts): said
                once here, so the bars never read as sets he failed to do. */}
            {data.templateSlots < 4 && (
              <p className="mx-[calc(var(--margin)+16px)] mt-3 t-foot text-text-2">
                {t(
                  "Giáo án {slots} buổi tập ít hiệp hơn khoảng nên tập ở mỗi nhóm cơ. Đó là do số buổi của giáo án, không phải bạn tập thiếu.",
                  { slots: data.templateSlots },
                )}
              </p>
            )}
            {data.volume.some((v) => v.focus) && (
              <LinkRow className="mt-3" onClick={() => void navigate({ to: "/phan-tich" })}>
                {t("Xem phân tích đầy đủ")}
              </LinkRow>
            )}
          </Section>
          <Cardio />
        </>
      ) : (
        <>
          <Panel role="status">{t("Đang tải…")}</Panel>
          <CheckinBlock key="checkin" />
        </>
      )}
      {/* Outside the week's branches: the catalog ships with the app, offline or with no program. */}
      <LinkRow className="mt-8" onClick={() => void navigate({ to: "/bai-tap" })}>
        {t("Kho bài tập")}
      </LinkRow>
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
