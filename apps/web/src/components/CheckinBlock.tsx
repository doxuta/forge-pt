import type { CheckinStatus, IntakeAnswer, TodayTargets } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Segmented, SegmentedButton } from "konsta/react";
import { useState } from "react";
import { ApiError, failureText, postJson, putJson } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { FlameIcon } from "./icons.tsx";
import { targetsQueryOptions } from "./TargetCard.tsx";
import { Section } from "./ui.tsx";
import { MoreRow, noteQueryOptions, WeeklyNote } from "./WeeklyNote.tsx";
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
  const [hidden] = useHiddenNumbers();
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

  const { status, weekChange, intake, targetKcal } = data;
  // What the check-in used: the typed answer, else what last week's food logs say.
  // Logs count only when they say "more" (logged food runs low, so real intake is higher still).
  const logged = intake?.fromLogs?.answer === "more" ? "more" : null;
  const answer = intake ? (intake.answer ?? logged) : null;
  const edge = data.reasons.find((r) => r.ruleId === "checkin.recheck")?.params?.edge;
  const why = data.reasons.filter(
    (r) => r.ruleId.startsWith("checkin.") || WHY_RULES.includes(r.ruleId),
  );
  const thanks = "Cảm ơn bạn đã cho biết.";

  // The sheet sits outside the card, so no card ever traps it under a later one. One card: the
  // figure led by the calorie flame, what changed, the question, then its "Tìm hiểu thêm" row.
  return (
    <>
      <Section id="calo-tuan-title" title="Calo tuần này" footer="Mỗi thứ Hai Forge xem lại.">
        <div className="rows">
          <div className="space-y-2 p-4 t-sub">
            <p className="flex items-center gap-2">
              <FlameIcon className="size-7 shrink-0 text-nutrition" />
              <span>
                <span className="t-metric-xl text-nutrition-text">
                  {shown(numberVi(targetKcal), hidden)}
                </span>
                <span className="ml-1 t-head text-nutrition-text">kcal mỗi ngày</span>
              </span>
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
            {status === "on_track" && (
              <p>{`Chỉ tiêu tính lại gần như không đổi nên Forge giữ ${kcal(targetKcal)}.`}</p>
            )}
            {HELD_TEXT[status] && <p>{HELD_TEXT[status]}</p>}
            {status === "intake_off" && answer === "less" && (
              <p>{`${intake?.answer ? `${thanks} ` : ""}Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này. Ăn đủ chỉ tiêu giúp ${goal === "gain" ? "tăng cơ" : "giữ cơ"} và sức tập.`}</p>
            )}
            {status === "intake_off" && answer === "more" && (
              <p>{`${intake?.answer ? `${thanks} ` : ""}Forge giữ chỉ tiêu ${kcal(targetKcal)} tuần này. Tuần nào bạn ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.`}</p>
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
              <fieldset className="space-y-2 pt-2">
                <legend className="float-left mb-2 w-full t-head">
                  Tuần qua bạn ăn so với chỉ tiêu thế nào?
                </legend>
                <Segmented strong className="clear-both">
                  {ANSWERS.map(([answer, label]) => (
                    <SegmentedButton
                      key={answer}
                      type="button"
                      className="min-h-11"
                      active={(intake.answer ?? logged) === answer}
                      aria-pressed={intake.answer === answer}
                      disabled={busy}
                      onClick={() => onAnswer(answer)}
                    >
                      {label}
                    </SegmentedButton>
                  ))}
                </Segmented>
                {intake.answer === null && intake.fromLogs && (
                  <p>
                    {`Theo món bạn ghi (${intake.fromLogs.days}/7 ngày): trung bình ${shown(numberVi(intake.fromLogs.avgKcal), hidden)} kcal mỗi ngày, chỉ tiêu ${shown(numberVi(intake.fromLogs.avgTargetKcal), hidden)} kcal. `}
                    {logged
                      ? "Forge điền sẵn “Nhiều hơn”. Nếu bạn ghi nhầm, hãy chọn lại."
                      : "Người ghi món thường ghi thiếu, nên Forge không tự điền khi số ghi bằng hoặc thấp hơn chỉ tiêu. Hãy tự chọn."}
                  </p>
                )}
                {intake.answer === null && !logged && (
                  <p>Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu.</p>
                )}
              </fieldset>
            )}
            {message && <p role="status">{message}</p>}
            {data.hasEstimate && (
              <p className="text-text-2">{`Lượng calo giữ cân (Forge tính từ số cân của bạn): ${kcal(data.maintenanceKcal)}.`}</p>
            )}
          </div>
          <MoreRow onClick={() => setWhyOpen(true)}>Tìm hiểu thêm về calo tuần này</MoreRow>
        </div>
      </Section>
      <WeeklyNote />
      {whyOpen && <WhySheet reasons={whyReasons(why, hidden)} onClose={() => setWhyOpen(false)} />}
    </>
  );
}
