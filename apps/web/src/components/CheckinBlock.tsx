import type { CheckinStatus, IntakeAnswer, TodayTargets } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useState } from "react";
import { ApiError, failureText, postJson, putJson } from "../lib/api.ts";
import { CHOICE, LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { FlameIcon } from "./icons.tsx";
import { targetsQueryOptions } from "./TargetCard.tsx";
import { IconDisc, Panel } from "./ui.tsx";
import { noteQueryOptions, WeeklyNote } from "./WeeklyNote.tsx";
import { WhySheet } from "./WhySheet.tsx";

const LEARNING =
  "Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa rồi Forge mới chỉnh calo.";
const HELD_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: LEARNING,
  few_weighins: LEARNING,
  too_little_data: LEARNING,
  paused_screening:
    "Theo câu hỏi sức khỏe lúc đầu, Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, chưa cho ăn ít đi.",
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
  const kcal = (x: number) => `${shown(numberVi(x), hidden)} kcal`;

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

  // The sheet sits outside the card, so no card ever traps it under a later one.
  return (
    <>
      <Panel aria-label="Calo tuần này" className="space-y-2 text-[15px] leading-5">
        <div className="-mt-1 flex items-center gap-3">
          <IconDisc Icon={FlameIcon} tone="kcal" size="lg" />
          <div className="min-w-0">
            <h2 className="text-[20px] leading-[25px] font-bold">Calo tuần này</h2>
            <p className="text-[13px] leading-[18px] text-text-2">Mỗi thứ Hai Forge xem lại</p>
          </div>
        </div>
        <p>
          <span className="text-[34px] leading-10 font-bold text-kcal tabular-nums">
            {shown(numberVi(targetKcal), hidden)}
          </span>
          <span className="ml-1 text-[17px] font-semibold text-text-2">kcal mỗi ngày</span>
        </p>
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
            {`${raised ? `Forge chỉ nâng tới ${kcal(targetKcal)}` : `Forge giữ ${kcal(targetKcal)}`}: số cân cho thấy bạn có thể cần ăn nhiều hơn. Khi bạn chưa trả lời câu hỏi bên dưới, chỉ tiêu không cao hơn lượng calo giữ cân quá 10%.`}
            {intake?.answer !== "about" &&
              ' Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng" để Forge tăng tiếp.'}
          </p>
        )}
        {HELD_TEXT[status] && <p>{HELD_TEXT[status]}</p>}
        {status === "intake_off" && intake?.answer === "less" && (
          <p>{`${thanks} Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này. Ăn đủ chỉ tiêu giúp ${goal === "gain" ? "tăng cơ" : "giữ cơ"} và sức tập.`}</p>
        )}
        {status === "intake_off" && intake?.answer === "more" && (
          <p>{`${thanks} Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này. Tuần nào bạn ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.`}</p>
        )}
        {status === "recheck" && (
          <>
            <p className="font-semibold">Xem lại cách ăn và cách cân</p>
            <p>
              {`Lượng calo giữ cân mà Forge tính từ số cân của bạn đã chạm giới hạn Forge cho phép, nên Forge dừng ở đó. Chỉ tiêu hiện là ${kcal(targetKcal)}. Hãy xem lại: tuần qua bạn có ăn gần đúng chỉ tiêu không, và có cân buổi sáng đều không?`}
              {/* Ruling P4: only "Gần đúng" lifts the upper edge; nothing opens the lower one. */}
              {edge === "trên" &&
                intake !== null &&
                intake.answer !== "about" &&
                ' Số cân cho thấy bạn có thể cần nhiều calo hơn Forge ước tính. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": chỉ khi đó Forge mới vượt giới hạn trên.'}
            </p>
          </>
        )}
        {intake && (
          <fieldset className="space-y-2 rounded-2xl bg-card-2 p-3">
            <legend className="float-left mb-2 w-full font-semibold">
              Tuần qua bạn ăn so với chỉ tiêu thế nào?
            </legend>
            <div className="clear-both flex gap-2">
              {ANSWERS.map(([answer, label]) => (
                <Button
                  rounded
                  key={answer}
                  type="button"
                  className="min-h-11 flex-1"
                  tonal={intake.answer !== answer}
                  colors={CHOICE}
                  aria-pressed={intake.answer === answer}
                  disabled={busy}
                  onClick={() => onAnswer(answer)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {intake.answer === null && (
              <p>{`Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu${goal === "gain" ? ", và chỉ tiêu tuần sau không cao hơn lượng calo giữ cân quá 10%" : ""}.`}</p>
            )}
          </fieldset>
        )}
        {message && <p role="status">{message}</p>}
        {data.hasEstimate && (
          <p className="text-text-2">{`Lượng calo giữ cân (Forge tính từ số cân của bạn): ${kcal(data.maintenanceKcal)}.`}</p>
        )}
        <button type="button" className={LINK_BUTTON} onClick={() => setWhyOpen(true)}>
          Tìm hiểu thêm về calo tuần này
        </button>
        <button type="button" className={LINK_BUTTON} onClick={toggleHidden}>
          {hidden ? "Hiện số" : "Ẩn số"}
        </button>
      </Panel>
      <WeeklyNote />
      {whyOpen && <WhySheet reasons={whyReasons(why, hidden)} onClose={() => setWhyOpen(false)} />}
    </>
  );
}
