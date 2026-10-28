import { MUSCLE_VI } from "@forge/content";
import { daysBetween, formatNumberVi, type Reason, type WeekOverview } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { useState } from "react";
import { CheckinBlock } from "../components/CheckinBlock.tsx";
import { useOnline } from "../components/OfflineBadge.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";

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
const LINK_BUTTON = "block min-h-11 w-full py-2 text-center text-accent underline";
const VOLUME_WHY: Reason[] = [{ ruleId: "volume.band" }];
// Fractional sets (0.5 per secondary muscle) are summed as floats.
const sets = (x: number) => formatNumberVi(Math.round(x * 10) / 10);

function Week() {
  const online = useOnline();
  const { data, isError } = useQuery(weekQueryOptions);
  const [why, setWhy] = useState<Reason[] | null>(null);

  return (
    <Page>
      <Navbar title={<h1>Tuần này</h1>} />
      {!online || isError ? (
        <Block>Cần mạng để xem kế hoạch tuần.</Block>
      ) : (
        <>
          <CheckinBlock />
          {data ? (
            <>
              <Block>
                <section aria-label="Buổi tập" className="space-y-2">
                  <h2 className="text-lg font-semibold">Buổi tập</h2>
                  {data.deload && (
                    <>
                      <p className="font-semibold">Tuần giảm tải</p>
                      <button
                        type="button"
                        className={LINK_BUTTON}
                        onClick={() => setWhy(data.deload ? [data.deload] : [])}
                      >
                        Vì sao tuần giảm tải?
                      </button>
                    </>
                  )}
                  <ul className="space-y-1">
                    {data.sessions.map((s, i) => {
                      const day = s.day ? WEEKDAY_VI[daysBetween(data.weekStart, s.day)] : "";
                      return (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a slot may repeat; the list never reorders.
                        <li key={i}>
                          {s.status === "done"
                            ? `${s.nameVi} · đã tập ${day} · ${s.minutes} phút`
                            : s.status === "abandoned"
                              ? `${s.nameVi} · đã dừng ${day}`
                              : `${s.nameVi} · dự kiến · khoảng ${s.minutes} phút`}
                        </li>
                      );
                    })}
                  </ul>
                  <p>{`Giáo án có ${data.templateSlots} buổi mỗi tuần; chuỗi tuần tính đạt từ ${data.weekTarget} buổi.`}</p>
                </section>
              </Block>
              <Block>
                <section aria-label="Set mỗi nhóm cơ" className="space-y-2">
                  <h2 className="text-lg font-semibold">Set mỗi nhóm cơ</h2>
                  <ul className="space-y-1">
                    {data.volume.map((v) => (
                      <li key={v.muscle}>
                        {`${MUSCLE_VI[v.muscle]}: ${sets(v.done + v.planned)} set (đã tập ${sets(v.done)})`}
                        {v.min !== null && v.max !== null && ` · dải ${v.min}–${v.max}`}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className={LINK_BUTTON} onClick={() => setWhy(VOLUME_WHY)}>
                    Vì sao số set này?
                  </button>
                </section>
              </Block>
            </>
          ) : (
            <Block role="status">Đang tải…</Block>
          )}
        </>
      )}
      <Block>
        <Link to="/" className="block min-h-11 py-2 text-center text-accent underline">
          Về màn Hôm nay
        </Link>
      </Block>
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </Page>
  );
}
