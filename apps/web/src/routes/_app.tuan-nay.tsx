import { MUSCLE_VI } from "@forge/content";
import {
  daysBetween,
  formatNumberVi,
  type Reason,
  type StallAction,
  type WeekOverview,
  type WeekSession,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckinBlock } from "../components/CheckinBlock.tsx";
import { ExerciseCover } from "../components/ExerciseImages.tsx";
import {
  CheckCircleFillIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
} from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { GlassButton, LinkRow, Panel, Section } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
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
const _WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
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
 * The hairline above a session row starts at its text (16 + 72px photo + 12px gap), as iOS insets
 * it beside a picture; important, since that hairline is unlayered CSS (styles.css .rows).
 */
const PHOTO_ROW = "row bg-size-[calc(100%-100px)_1px]!";

/**
 * One session as an inset-list row, as Fitness lists workouts: the photo of its first lift (the
 * dumbbell tile when there is none), its name, when and how long, and a chevron when it opens what
 * was done in it. A done session wears the training tick on the photo's corner; a planned one
 * stays plain.
 */
function SessionRow({ s, weekStart }: { s: WeekSession; weekStart: string }) {
  const day = s.day ? WEEKDAY_VI[daysBetween(weekStart, s.day)] : "";
  // The minutes in the training hue, as every training figure (the colour standard in styles.css).
  const minutes = <span className="font-semibold text-training-text">{`${s.minutes} phút`}</span>;
  const status =
    s.status === "done" ? (
      <>
        {`Đã tập ${day} · `}
        {minutes}
      </>
    ) : s.status === "abandoned" ? (
      `Đã dừng ${day}`
    ) : (
      <>
        {"Sắp tới · khoảng "}
        {minutes}
      </>
    );
  const body = (
    <>
      <span className="relative shrink-0">
        <ExerciseCover exerciseId={s.firstExerciseId ?? ""} className="w-[72px] rounded-xl" />
        {s.status === "done" && (
          // A ring of the card colour parts the tick from the photo under it.
          <span className="absolute -right-1.5 -bottom-1.5 rounded-full bg-card">
            <CheckCircleFillIcon className="size-[22px] text-training" />
          </span>
        )}
      </span>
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
        <Link to="/buoi/$sessionId" params={{ sessionId: s.id }} className={PHOTO_ROW}>
          {body}
        </Link>
      ) : (
        <div className={PHOTO_ROW}>{body}</div>
      )}
    </li>
  );
}

/** Sets per muscle as a bar: what is done, then what is planned, against the band to stay in. */
function VolumeRow({ v, scale }: { v: WeekOverview["volume"][number]; scale: number }) {
  const total = v.done + v.planned;
  const pct = (x: number) => `${Math.min(100, Math.round((x / scale) * 1000) / 10)}%`;
  return (
    <li className="py-3">
      <p className="flex items-baseline justify-between gap-3 t-sub">
        <span>{`${MUSCLE_VI[v.muscle].charAt(0).toUpperCase()}${MUSCLE_VI[v.muscle].slice(1)}`}</span>
        <span className="text-text-2 num">
          <span className="font-semibold text-training-text">{`${sets(total)} hiệp`}</span>
          {` (đã tập ${sets(v.done)})`}
          {v.min !== null && v.max !== null && ` · nên ${v.min}–${v.max}`}
        </span>
      </p>
      <div aria-hidden="true" className="relative mt-2 h-1.5 rounded-full bg-fill">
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

/**
 * Audit EVIDENCE-2: the WHO 2020 aerobic baseline (Bull et al., BJSM, PMID 33239350) for every goal,
 * static, no tracking. Exercise calories are never added to the target: the Monday check-in sees
 * them in the weight trend.
 */
function Cardio() {
  const goal = useQuery(profileQueryOptions).data?.profile?.goal;
  const [open, setOpen] = useState(false);
  return (
    <Section id="van-dong-them" title="Vận động thêm">
      <div className="mx-[var(--margin)] space-y-2 rounded-3xl bg-card p-4 t-sub">
        <p>
          Ngoài các buổi tạ, Tổ chức Y tế Thế giới khuyên 150–300 phút vận động vừa (đi bộ nhanh
          cũng tính) hoặc 75–150 phút vận động mạnh mỗi tuần.
        </p>
        {goal === "lose" && (
          <p>
            Muốn giảm mỡ nhanh hơn thì thêm đi bộ hoặc cardio ở mức vừa đủ; cùng ngày thì tập tạ
            trước. Forge không cộng calo vận động vào chỉ tiêu: cân nặng trung bình sẽ cho thấy.
          </p>
        )}
        {(goal === "gain" || goal === "recomp") && (
          <p>
            Cardio không cản tăng cơ hay sức mạnh, chỉ làm giảm sức bật một chút; calo đốt thêm hiện
            ra qua cân và Forge chỉnh chỉ tiêu mỗi thứ Hai.
          </p>
        )}
      </div>
      <LinkRow className="mt-3" onClick={() => setOpen(true)}>
        Tìm hiểu thêm về vận động thêm
      </LinkRow>
      {open && (
        <WhySheet reasons={[]} topics={["edu.training.cardio"]} onClose={() => setOpen(false)} />
      )}
    </Section>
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
      ) : isError ? (
        <>
          <Panel>{weekError(error)}</Panel>
          <CheckinBlock />
        </>
      ) : data ? (
        <>
          <Section
            id="tuan-buoi-tap"
            title="Buổi tập"
            footer={`Giáo án có ${data.templateSlots} buổi mỗi tuần. Tập đủ ${data.weekTarget} buổi là tuần đó được tính vào chuỗi.`}
          >
            {data.deload && (
              <div className="mx-[var(--margin)] mb-3 rounded-3xl bg-card p-4 t-sub">
                <p className="t-head">Tuần tập nhẹ</p>
                <p className="text-text-2">Tạ và số hiệp giảm bớt để cơ thể hồi lại.</p>
                <button
                  type="button"
                  className="press-dim mt-1 min-h-11 text-left t-body text-ink"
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
          <CheckinBlock />
          {data.stalls.length > 0 && (
            <Section id="bai-chung" title="Bài chính đang chững">
              <ul className="mx-[var(--margin)] divide-y divide-separator overflow-hidden rounded-3xl bg-card">
                {data.stalls.map((s) => (
                  <li
                    key={s.itemKey}
                    className="px-4 py-3 t-sub"
                  >{`${s.nameVi}: ${STALL_VI[s.action]}.`}</li>
                ))}
              </ul>
              <LinkRow
                className="mt-3"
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
              </LinkRow>
            </Section>
          )}
          <Section
            id="so-hiep"
            title="Số hiệp mỗi nhóm cơ"
            footer="Thanh đậm là số đã tập, thanh nhạt là phần còn trong kế hoạch, nền mờ là khoảng nên tập."
          >
            <ul className="mx-[var(--margin)] divide-y divide-separator rounded-3xl bg-card px-4">
              {data.volume.map((v) => (
                <VolumeRow key={v.muscle} v={v} scale={scale} />
              ))}
            </ul>
            <LinkRow className="mt-3" onClick={() => setWhy(VOLUME_WHY)}>
              Cách Forge chia số hiệp
            </LinkRow>
          </Section>
          <Cardio />
        </>
      ) : (
        <>
          <Panel role="status">Đang tải…</Panel>
          <CheckinBlock />
        </>
      )}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
