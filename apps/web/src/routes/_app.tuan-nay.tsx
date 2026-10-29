import { MUSCLE_VI } from "@forge/content";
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
import {
  CalendarIcon,
  CheckCircleFillIcon,
  ChevronRightIcon,
  CircleIcon,
  DumbbellIcon,
  EyeIcon,
  EyeOffIcon,
  TrendFlatIcon,
} from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { CardHeader, GlassButton, Panel, Section } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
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
 * This week as seven days, Monday to Sunday: a filled check on a day with training (a session or
 * a sport), an empty circle otherwise, today's label bold. Reads the stats Hôm nay saved, so it
 * shows offline.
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
          <span className="t-sub text-text-2 num">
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
              <span className={`t-foot ${isToday ? "font-semibold text-text" : "text-text-2"}`}>
                {WEEKDAY_SHORT[i]}
              </span>
              {trained ? (
                <CheckCircleFillIcon className="size-[22px] text-training" />
              ) : (
                <CircleIcon className="size-[22px] text-text-3" />
              )}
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

/**
 * One session as an inset-list row, as in Reminders: a filled check when done, an empty circle
 * otherwise, its name, when and how long, and a chevron when it opens what was done in it.
 */
function SessionRow({ s, weekStart }: { s: WeekSession; weekStart: string }) {
  const day = s.day ? WEEKDAY_VI[daysBetween(weekStart, s.day)] : "";
  const status =
    s.status === "done"
      ? `Đã tập ${day} · ${s.minutes} phút`
      : s.status === "abandoned"
        ? `Đã dừng ${day}`
        : `Sắp tới · khoảng ${s.minutes} phút`;
  const body = (
    <>
      {s.status === "done" ? (
        <CheckCircleFillIcon className="size-[22px] shrink-0 text-training" />
      ) : (
        <CircleIcon className="size-[22px] shrink-0 text-text-3" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block">{s.nameVi}</span>
        <span className="block t-sub text-text-2">{status}</span>
      </span>
      {s.id && <ChevronRightIcon className="size-4 shrink-0 text-text-3" />}
    </>
  );
  return (
    <li>
      {/* A done or stopped session opens what was done in it. */}
      {s.id ? (
        <Link to="/buoi/$sessionId" params={{ sessionId: s.id }} className="row">
          {body}
        </Link>
      ) : (
        <div className="row">{body}</div>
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
      <p className="flex items-baseline justify-between gap-2 t-sub">
        <span>{`${MUSCLE_VI[v.muscle].charAt(0).toUpperCase()}${MUSCLE_VI[v.muscle].slice(1)}`}</span>
        <span className="text-text-2 num">
          {`${sets(total)} hiệp (đã tập ${sets(v.done)})`}
          {v.min !== null && v.max !== null && ` · nên ${v.min}–${v.max}`}
        </span>
      </p>
      <div aria-hidden="true" className="relative mt-1.5 h-1 rounded-full bg-fill">
        {v.min !== null && v.max !== null && (
          <span
            className="absolute inset-y-0 rounded-full bg-training/20"
            style={{ left: pct(v.min), width: `calc(${pct(v.max)} - ${pct(v.min)})` }}
          />
        )}
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-training/45"
          style={{ width: pct(total) }}
        />
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-training"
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
  const [hidden, toggleHidden] = useHiddenNumbers();
  const scale = data
    ? Math.max(...data.volume.map((v) => Math.max(v.done + v.planned, v.max ?? 0)), 1)
    : 1;

  return (
    <TabPage
      title="Tuần này"
      actions={
        <GlassButton aria-label={hidden ? "Hiện số" : "Ẩn số"} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {!online ? (
        <Panel>{NEED_NETWORK}</Panel>
      ) : (
        <>
          {isError ? (
            <Panel>{weekError(error)}</Panel>
          ) : data ? (
            <>
              <Section
                id="tuan-buoi-tap"
                title="Buổi tập"
                footer={`Giáo án có ${data.templateSlots} buổi mỗi tuần. Tập đủ ${data.weekTarget} buổi là tuần đó được tính vào chuỗi.`}
              >
                {data.deload && (
                  <div className="mx-[var(--margin)] mb-3 rounded-3xl bg-card px-4 pt-3 t-sub">
                    <p className="t-head">Tuần tập nhẹ</p>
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
                <ul aria-label="Buổi tập" className="rows">
                  {data.sessions.map((s, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a slot may repeat; the list never reorders.
                    <SessionRow key={i} s={s} weekStart={data.weekStart} />
                  ))}
                </ul>
              </Section>
              {data.stalls.length > 0 && (
                <Panel aria-labelledby="bai-chung">
                  <CardHeader
                    id="bai-chung"
                    Icon={TrendFlatIcon}
                    tone="streak"
                    title="Bài chính đang chững"
                  />
                  <ul className="mt-2 space-y-1 t-sub">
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
                <p className="mt-1 t-foot text-text-2">
                  Thanh đậm là số đã tập, thanh nhạt là phần còn trong kế hoạch, nền mờ là khoảng
                  nên tập.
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
          <CheckinBlock />
        </>
      )}
      {/* Last, and offline too: it reads the stats Hôm nay saved. */}
      <DayStrip />
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
