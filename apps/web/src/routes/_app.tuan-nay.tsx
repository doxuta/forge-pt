import { imagesFor, MUSCLE_VI } from "@forge/content";
import {
  daysBetween,
  formatNumberVi,
  localDate,
  type Reason,
  type StallAction,
  type WeekOverview,
  type WeekSession,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { CheckinBlock } from "../components/CheckinBlock.tsx";
import { CalendarIcon, CheckIcon, DumbbellIcon, TrendFlatIcon } from "../components/icons.tsx";
import { slotTone } from "../components/NextSessionCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { CardHeader, GroupTitle, IconDisc, Panel, type Tone } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { useOnline } from "../lib/online.ts";

export const weekQueryOptions = queryOptions({
  queryKey: ["week"],
  queryFn: async () => {
    // Push a just-finished session first, so it counts as done instead of planned.
    await flushOutbox().catch(() => {});
    return api<WeekOverview>("/api/week");
  },
  retry: false,
});

export const Route = createFileRoute("/_app/tuan-nay")({ component: Week });

const WEEKDAY_VI = ["thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ nhật"];
const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const VOLUME_WHY: Reason[] = [{ ruleId: "volume.band" }];
const STALL_VI: Record<StallAction, string> = {
  reduce: "đang chững, buổi tới giảm tạ 10% rồi tập lên lại",
  swap: "vẫn chững sau khi giảm tạ, buổi tới đổi sang bài tương tự",
  keep: "đi ngang khi đang giảm cân, Forge giữ mức tạ",
};
const NEED_NETWORK = "Cần mạng để xem kế hoạch tuần.";
// Literal class names, so Tailwind finds them: the band down a session card's left edge.
const BAND: Record<Tone, string> = {
  kcal: "bg-kcal",
  protein: "bg-protein",
  workout: "bg-workout",
  weight: "bg-weight",
  streak: "bg-streak",
};

/** Only a failed fetch is a network problem; a 409 is "no program yet" (the check-in still shows). */
function weekError(err: unknown): string {
  if (!(err instanceof ApiError)) return NEED_NETWORK;
  if (err.status === 409)
    return "Chưa có giáo án nên chưa có kế hoạch tuần. Về màn Hôm nay để tạo giáo án.";
  return failureText(err, "Không tải được kế hoạch tuần.");
}

// Fractional sets (0.5 per secondary muscle) are summed as floats.
// Whole sets: a set that also works a second muscle counts half there, but "1,5 hiệp" reads as a
// set cut in two.
const sets = (x: number) => formatNumberVi(Math.round(x));

/**
 * This week as seven small rings, Monday to Sunday, as in Fitness: full on a day with training
 * (a session or a sport), today's label bold. Reads the stats Hôm nay saved, so it shows offline.
 */
function DayStrip() {
  const titleId = useId();
  const { data } = useQuery(statsQueryOptions);
  const stats = data ?? savedStats();
  if (!stats || (stats.days ?? []).length !== 7) return null;
  const today = localDate(new Date());
  return (
    <Panel aria-labelledby={titleId}>
      <CardHeader
        id={titleId}
        Icon={CalendarIcon}
        tone="workout"
        title="Tuần này"
        action={
          <span className="text-[15px] font-semibold text-text-2 tabular-nums">
            {/* The plan's sessions, as on Hôm nay's ring; the streak's 3 is in the note below.
                A copy saved before `planned` existed has the streak count only. */}
            {`${stats.thisWeekDone}/${stats.planned ?? stats.weekTarget} buổi`}
          </span>
        }
      />
      <ol className="mt-2 grid grid-cols-7 gap-1">
        {stats.days.map((d, i) => {
          const trained = d.minutes > 0;
          const isToday = d.day === today;
          return (
            <li key={d.day} className="flex flex-col items-center gap-1">
              <span
                className={`text-[13px] leading-[18px] ${isToday ? "font-bold text-text" : "font-medium text-text-2"}`}
              >
                {WEEKDAY_SHORT[i]}
              </span>
              <span
                className={`flex size-9 items-center justify-center rounded-full border-[5px] ${trained ? "border-workout" : "border-workout/18 dark:border-workout/28"}`}
              >
                {trained && <CheckIcon className="size-3.5 text-workout" />}
              </span>
              <span className="sr-only">
                {`${WEEKDAY_VI[i]}: ${trained ? `đã tập ${d.minutes} phút` : "chưa tập"}`}
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** One session: its kind's colour down the left, its name, when and how long, its first photo. */
function SessionCard({ s, weekStart }: { s: WeekSession; weekStart: string }) {
  const [failed, setFailed] = useState(false);
  const tone = slotTone(s.slotKey);
  const day = s.day ? WEEKDAY_VI[daysBetween(weekStart, s.day)] : "";
  const src = s.firstExerciseId ? imagesFor(s.firstExerciseId)[0] : undefined;
  const status =
    s.status === "done"
      ? `Đã tập ${day} · ${s.minutes} phút`
      : s.status === "abandoned"
        ? `Đã dừng ${day}`
        : `Sắp tới · khoảng ${s.minutes} phút`;
  const body = (
    <>
      <span aria-hidden="true" className={`w-1.5 shrink-0 ${BAND[tone]}`} />
      <div className="flex min-w-0 flex-1 items-center gap-3 p-3 pl-3.5">
        <IconDisc Icon={s.status === "done" ? CheckIcon : DumbbellIcon} tone={tone} />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] leading-[22px] font-semibold">{s.nameVi}</p>
          <p className="text-[15px] leading-5 text-text-2">{status}</p>
        </div>
        {src && !failed && (
          <img
            src={src}
            alt=""
            loading="lazy"
            crossOrigin="anonymous"
            width={64}
            height={48}
            className="h-12 w-16 shrink-0 rounded-xl bg-white object-contain"
            onError={() => setFailed(true)}
          />
        )}
      </div>
    </>
  );
  return (
    <li className="card-in overflow-hidden rounded-[20px] bg-card">
      {/* A done or stopped session opens what was done in it. */}
      {s.id ? (
        <Link to="/buoi/$sessionId" params={{ sessionId: s.id }} className="flex">
          {body}
        </Link>
      ) : (
        <div className="flex">{body}</div>
      )}
    </li>
  );
}

/** Sets per muscle as a bar: what is done, then what is planned, against the band to stay in. */
function VolumeRow({ v, scale }: { v: WeekOverview["volume"][number]; scale: number }) {
  const total = v.done + v.planned;
  const pct = (x: number) => `${Math.min(100, Math.round((x / scale) * 1000) / 10)}%`;
  return (
    <li className="py-2">
      <p className="flex items-baseline justify-between gap-2 text-[15px] leading-5">
        <span className="font-semibold">{`${MUSCLE_VI[v.muscle].charAt(0).toUpperCase()}${MUSCLE_VI[v.muscle].slice(1)}`}</span>
        <span className="text-text-2 tabular-nums">
          {`${sets(total)} hiệp (đã tập ${sets(v.done)})`}
          {v.min !== null && v.max !== null && ` · nên ${v.min}–${v.max}`}
        </span>
      </p>
      <div aria-hidden="true" className="relative mt-1.5 h-2 rounded-full bg-card-2">
        {v.min !== null && v.max !== null && (
          <span
            className="absolute inset-y-0 rounded-full bg-protein/25"
            style={{ left: pct(v.min), width: `calc(${pct(v.max)} - ${pct(v.min)})` }}
          />
        )}
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-workout/40"
          style={{ width: pct(total) }}
        />
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-workout"
          style={{ width: pct(v.done) }}
        />
      </div>
    </li>
  );
}

function Week() {
  const online = useOnline();
  const { data, isError, error } = useQuery(weekQueryOptions);
  const [why, setWhy] = useState<Reason[] | null>(null);
  const scale = data
    ? Math.max(...data.volume.map((v) => Math.max(v.done + v.planned, v.max ?? 0)), 1)
    : 1;

  return (
    <TabPage title="Kế hoạch tuần">
      <DayStrip />
      {!online ? (
        <Panel>{NEED_NETWORK}</Panel>
      ) : (
        <>
          <CheckinBlock />
          {isError ? (
            <Panel>{weekError(error)}</Panel>
          ) : data ? (
            <>
              <section aria-label="Buổi tập" className="card-in">
                <GroupTitle>Buổi tập</GroupTitle>
                {data.deload && (
                  <div className="mx-safe-4 mt-2 rounded-[20px] bg-streak/15 p-3 text-[15px] leading-5">
                    <p className="font-semibold">Tuần tập nhẹ</p>
                    <p className="text-text-2">Tạ và số hiệp giảm bớt để cơ thể hồi lại.</p>
                    <button
                      type="button"
                      className={LINK_BUTTON}
                      onClick={() => setWhy(data.deload ? [data.deload] : [])}
                    >
                      Tìm hiểu thêm về tuần tập nhẹ
                    </button>
                  </div>
                )}
                <ul className="mx-safe-4 mt-2 space-y-2">
                  {data.sessions.map((s, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a slot may repeat; the list never reorders.
                    <SessionCard key={i} s={s} weekStart={data.weekStart} />
                  ))}
                </ul>
                <p className="mx-safe-4 mt-2 px-1 text-[13px] leading-[18px] text-text-2">
                  {`Giáo án có ${data.templateSlots} buổi mỗi tuần. Tập đủ ${data.weekTarget} buổi là tuần đó được tính vào chuỗi.`}
                </p>
              </section>
              {data.stalls.length > 0 && (
                <Panel aria-labelledby="bai-chung">
                  <CardHeader
                    id="bai-chung"
                    Icon={TrendFlatIcon}
                    tone="streak"
                    title="Bài chính đang chững"
                  />
                  <ul className="space-y-1 text-[15px] leading-5">
                    {data.stalls.map((s) => (
                      <li key={s.itemKey}>{`${s.nameVi}: ${STALL_VI[s.action]}.`}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    onClick={() =>
                      // one card per rule and step, however many lifts share it
                      setWhy([
                        ...new Map(
                          data.stalls.map((s) => [JSON.stringify(s.reason), s.reason]),
                        ).values(),
                      ])
                    }
                  >
                    Tìm hiểu thêm về bài bị chững
                  </button>
                </Panel>
              )}
              <Panel aria-labelledby="so-hiep">
                <CardHeader
                  id="so-hiep"
                  Icon={DumbbellIcon}
                  tone="workout"
                  title="Số hiệp mỗi nhóm cơ"
                />
                <p className="text-[13px] leading-[18px] text-text-2">
                  Cột đậm: đã tập · Cột nhạt: còn trong kế hoạch · Nền xanh lá: khoảng nên tập
                </p>
                <ul className="divide-y divide-separator">
                  {data.volume.map((v) => (
                    <VolumeRow key={v.muscle} v={v} scale={scale} />
                  ))}
                </ul>
                <button type="button" className={LINK_BUTTON} onClick={() => setWhy(VOLUME_WHY)}>
                  Cách Forge chia số hiệp
                </button>
              </Panel>
            </>
          ) : (
            <Panel role="status">Đang tải…</Panel>
          )}
        </>
      )}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
