import type { CheckinStatus, IntakeAnswer, TodayTargets } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card } from "konsta/react";
import { useState } from "react";
import { ApiError, failureText, postJson, putJson } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { targetsQueryOptions } from "./TargetCard.tsx";
import { noteQueryOptions, WeeklyNote } from "./WeeklyNote.tsx";
import { WhySheet } from "./WhySheet.tsx";

const CALIBRATING = "Đang hiệu chỉnh: Forge cần thêm dữ liệu cân trước khi chỉnh calo.";
const HELD_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: CALIBRATING,
  few_weighins: CALIBRATING,
  too_little_data: CALIBRATING,
  paused_screening: "Chỉ tiêu giữ ở mức duy trì theo kết quả sàng lọc sức khỏe.",
};
const ANSWERS: [IntakeAnswer, string][] = [
  ["less", "Ít hơn"],
  ["about", "Gần đúng"],
  ["more", "Nhiều hơn"],
];
const WHY_RULES = ["weight.trend", "safety.limits"];

const isConflict = (err: unknown) => err instanceof ApiError && err.status === 409;

/** This week's calorie check-in on Tuần này: the change and its undo, the hold reason, the intake question. */
export function CheckinBlock() {
  const online = useOnline();
  const queryClient = useQueryClient();
  const { data, isError } = useQuery(targetsQueryOptions);
  const goal = useQuery(profileQueryOptions).data?.profile?.goal;
  const [hidden, toggleHidden] = useHiddenNumbers();
  const [whyOpen, setWhyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Kept while a refetch runs, so the 409 message is not wiped by the refresh it triggers;
  // a failed refetch hides the block, as TargetCard does, instead of showing stale numbers.
  if (!online || isError || !data) return null;
  const kcal = (x: number) => `${shown(String(x), hidden)} kcal`;

  /** True when the request went through. */
  async function send(request: () => Promise<TodayTargets>, failed: string, conflict?: string) {
    setBusy(true);
    setMessage(null);
    try {
      queryClient.setQueryData(targetsQueryOptions.queryKey, await request());
      // The answer or the undo changes the note's facts: the stored note no longer applies.
      void queryClient.invalidateQueries({ queryKey: noteQueryOptions.queryKey });
      return true;
    } catch (err) {
      // 409: the week moved on (past Monday 00:00, or changed on another device); refresh, no blame.
      if (isConflict(err)) {
        void queryClient.invalidateQueries({ queryKey: ["targets"] });
        void queryClient.invalidateQueries({ queryKey: noteQueryOptions.queryKey });
        if (conflict) setMessage(conflict);
      } else setMessage(failureText(err, failed));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const onUndo = () =>
    send(
      () => postJson<TodayTargets>("/api/targets/undo", {}),
      "Không hoàn tác được.",
      "Không còn thay đổi nào để hoàn tác.",
    );
  // After Hoàn tác the answer is only stored (plan): say so, since nothing on screen changes.
  const onAnswer = (answer: IntakeAnswer) =>
    send(
      () => putJson<TodayTargets>("/api/intake", { answer }),
      "Không lưu được câu trả lời.",
    ).then((ok) => {
      if (ok && data.weekChange?.undone)
        setMessage(
          "Đã lưu câu trả lời. Tuần này giữ chỉ tiêu cũ; Forge dùng câu trả lời khi chỉnh tuần sau.",
        );
    });

  const { status, weekChange, intake, targetKcal, surplusHeld } = data;
  const edge = data.reasons.find((r) => r.ruleId === "checkin.recheck")?.params?.edge;
  const why = data.reasons.filter(
    (r) => r.ruleId.startsWith("checkin.") || WHY_RULES.includes(r.ruleId),
  );
  const thanks = "Cảm ơn bạn đã cho biết.";
  const raised = !!weekChange && !weekChange.undone && weekChange.toKcal > weekChange.fromKcal;

  // The sheet sits outside the card: a Konsta Block is "z-10 relative", which would trap the
  // sheet's z-40 under later Blocks, so no sheet ever goes inside one.
  return (
    <>
      <Card raised>
        <section aria-label="Calo tuần này" className="space-y-2">
          <h2 className="text-lg font-semibold">Calo tuần này</h2>
          {weekChange &&
            (weekChange.undone ? (
              <p>{`Đã giữ chỉ tiêu cũ: ${kcal(weekChange.fromKcal)}.`}</p>
            ) : (
              <p>{`Chỉ tiêu calo tuần này: ${kcal(weekChange.toKcal)} (trước ${kcal(weekChange.fromKcal)}).`}</p>
            ))}
          {data.undoable && (
            <button type="button" className={LINK_BUTTON} disabled={busy} onClick={onUndo}>
              Hoàn tác
            </button>
          )}
          {status === "on_track" && !surplusHeld && (
            <p>{`Chỉ tiêu tính lại gần như không đổi nên Forge giữ ${kcal(targetKcal)}.`}</p>
          )}
          {surplusHeld && status !== "recheck" && (
            <p>
              {/* A capped week can still raise the target; "giữ" (held) would contradict the line above. */}
              {`${raised ? `Forge chỉ nâng tới ${kcal(targetKcal)}` : `Forge giữ ${kcal(targetKcal)}`}: cân cho thấy bạn có thể cần nhiều calo hơn, nhưng khi chưa có câu trả lời, Forge không cho ăn dư quá 10% trên ước tính theo công thức.`}
              {intake?.answer !== "about" &&
                ' Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng" để Forge tăng tiếp.'}
            </p>
          )}
          {HELD_TEXT[status] && <p>{HELD_TEXT[status]}</p>}
          {status === "intake_off" && intake?.answer === "less" && (
            <p>{`${thanks} Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này. Ăn đủ chỉ tiêu giúp ${goal === "gain" ? "tăng cơ" : "giữ cơ"} và sức tập.`}</p>
          )}
          {status === "intake_off" && intake?.answer === "more" && (
            <p>{`${thanks} Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này; tuần nào ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.`}</p>
          )}
          {status === "recheck" && (
            <>
              <p className="font-semibold">Kiểm tra lại</p>
              <p>
                {`Mức duy trì Forge tính từ cân nặng đã chạm mép khoảng quanh ước tính theo công thức, nên Forge dừng ở mép đó; chỉ tiêu hiện là ${kcal(targetKcal)}. Hãy xem lại: tuần qua bạn ăn có gần đúng chỉ tiêu không, và có cân buổi sáng đều không?`}
                {/* Ruling P4: only "Gần đúng" lifts the upper edge; nothing opens the lower one. */}
                {edge === "trên" &&
                  intake !== null &&
                  intake.answer !== "about" &&
                  ' Cân cho thấy bạn có thể cần nhiều calo hơn ước tính. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": Forge chỉ vượt mép trên của ước tính khi bạn xác nhận như vậy.'}
              </p>
            </>
          )}
          {intake && (
            <fieldset className="space-y-2">
              <legend className="font-semibold">Tuần qua bạn ăn so với chỉ tiêu thế nào?</legend>
              <div className="flex gap-2">
                {ANSWERS.map(([answer, label]) => (
                  <Button
                    key={answer}
                    type="button"
                    className="min-h-11 flex-1"
                    outline={intake.answer !== answer}
                    aria-pressed={intake.answer === answer}
                    disabled={busy}
                    onClick={() => onAnswer(answer)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {intake.answer === null && (
                <p>{`Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu${goal === "gain" ? ", nhưng không cho ăn dư quá 10% trên ước tính theo công thức" : ""}.`}</p>
              )}
            </fieldset>
          )}
          {message && <p role="status">{message}</p>}
          {data.hasEstimate && (
            <p>{`Mức duy trì Forge ước tính theo xu hướng cân: ${kcal(data.maintenanceKcal)}.`}</p>
          )}
          <button type="button" className={LINK_BUTTON} onClick={() => setWhyOpen(true)}>
            Vì sao calo tuần này?
          </button>
          <button type="button" className={LINK_BUTTON} onClick={toggleHidden}>
            {hidden ? "Hiện số" : "Ẩn số"}
          </button>
        </section>
      </Card>
      <WeeklyNote />
      {whyOpen && <WhySheet reasons={whyReasons(why, hidden)} onClose={() => setWhyOpen(false)} />}
    </>
  );
}
