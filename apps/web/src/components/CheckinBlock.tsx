import {
  CHECKIN,
  type CheckinStatus,
  type IntakeAnswer,
  type Reason,
  type TodayTargets,
} from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Segmented, SegmentedButton } from "konsta/react";
import { useState } from "react";
import { ApiError, failureText, postJson, putJson } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { dayShort } from "../lib/today.ts";
import { FlameIcon } from "./icons.tsx";
import { targetsQueryOptions } from "./TargetCard.tsx";
import { Section } from "./ui.tsx";
import { MoreRow, noteQueryOptions, WeeklyNote } from "./WeeklyNote.tsx";
import { WhySheet } from "./WhySheet.tsx";

// Each line below goes through t() where it is shown. LEARNING is the fallback for a hold whose
// numbers did not come (see holdLine).
const LEARNING =
  "Forge đang làm quen với cơ thể bạn. Cân thêm vài buổi sáng nữa rồi Forge mới chỉnh calo.";
const HELD_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: LEARNING,
  few_weighins: LEARNING,
  too_little_data: LEARNING,
  // Same words as TargetCard on Hôm nay: one state, one sentence (its English is in today.ts).
  paused_screening:
    "Theo câu hỏi sức khỏe lúc đầu, Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, chưa cho ăn ít đi.",
};
const ANSWERS: [IntakeAnswer, string][] = [
  ["less", "Ít hơn"],
  ["about", "Gần đúng"],
  ["more", "Nhiều hơn"],
];
const WHY_RULES = ["weight.trend", "safety.limits"];
/** The library card on the intake question: why it is asked and when the food log fills it in. */
const INTAKE_TOPIC = "edu.nutrition.intake_question";

/**
 * A check-in held for weigh-ins, with its own numbers (the checkin.calibrating params): the Monday
 * it can start, last week's weigh-ins against the 4 it needs, or what is still missing. Never "weigh
 * more" while only the calendar holds it. Null without those numbers: LEARNING says it in general.
 */
function holdLine(status: CheckinStatus, p: Reason["params"] = {}): string | null {
  if (status === "calibrating" && typeof p.readyFrom === "string")
    return t("Forge đang làm quen với cơ thể bạn và sẽ chỉnh calo sớm nhất từ thứ Hai {day}.", {
      day: dayShort(p.readyFrom),
    });
  // last7 counts the weigh-ins the check-in could use: none from a day marked ill or away, nor a
  // far-off number left out, so it may be fewer than the user typed.
  if (status === "few_weighins" && typeof p.last7 === "number")
    return [
      t("Tuần qua Forge dùng được {n} lần cân của bạn (không tính ngày ốm hoặc đi xa).", {
        n: p.last7,
      }),
      t("Cân ít nhất {min} buổi sáng mỗi tuần thì Forge mới chỉnh calo.", {
        min: CHECKIN.minLast7,
      }),
    ].join(" ");
  // The engine names only the rule not met yet: too few weigh-ins, too few days, or both.
  const points = typeof p.points === "number" ? CHECKIN.minPoints - p.points : 0;
  const days = typeof p.spanDays === "number" ? CHECKIN.minSpanDays - p.spanDays : 0;
  if (status !== "too_little_data" || (points <= 0 && days <= 0)) return null;
  return [
    t("Forge chưa đủ số cân để chỉnh calo."),
    points > 0 ? t("Còn thiếu {n} lần cân.", { n: points }) : "",
    days > 0 ? t("Các lần cân cần kéo dài thêm {n} ngày.", { n: days }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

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
      t("Không hoàn tác được."),
      t("Không còn thay đổi nào để hoàn tác."),
    );
  // After Hoàn tác the answer is only stored (plan): say so, since nothing on screen changes.
  const onAnswer = (answer: IntakeAnswer) =>
    send(
      () => putJson<TodayTargets>("/api/intake", { answer }),
      t("Không lưu được câu trả lời."),
    ).then((ok) => {
      if (ok && data.weekChange?.undone)
        setMessage(
          t("Đã lưu câu trả lời. Tuần này vẫn giữ chỉ tiêu cũ, tuần sau Forge mới dùng tới."),
        );
    });

  const { status, weekChange, intake, targetKcal } = data;
  // What the check-in used: the typed answer, else what last week's food logs say.
  // Logs count only when they say "more" (logged food runs low, so real intake is higher still).
  const logged = intake?.fromLogs?.answer === "more" ? "more" : null;
  const answer = intake ? (intake.answer ?? logged) : null;
  const edge = data.reasons.find((r) => r.ruleId === "checkin.recheck")?.params?.edge;
  const held =
    holdLine(status, data.reasons.find((r) => r.ruleId === "checkin.calibrating")?.params) ??
    (HELD_TEXT[status] && t(HELD_TEXT[status]));
  // Kept by the safety limits rather than for a small change: the number Forge wanted.
  const wanted = data.reasons.find((r) => r.ruleId === "checkin.weekly_adjust")?.params?.wanted;
  const capped = status === "on_track" && typeof wanted === "number" ? wanted : null;
  const why = data.reasons.filter(
    (r) =>
      r.ruleId.startsWith("checkin.") ||
      WHY_RULES.includes(r.ruleId) ||
      // The line names the safety limits: their card explains them.
      (capped !== null && r.ruleId === "energy.caps"),
  );
  // Whole sentences, each translated on its own: thanks (only for a typed answer), the kept
  // target, then what follows from the answer.
  const kept = [
    intake?.answer ? t("Cảm ơn bạn đã cho biết.") : "",
    t("Forge giữ chỉ tiêu {kcal} tuần này.", { kcal: kcal(targetKcal) }),
  ];

  // The sheet sits outside the card, so no card ever traps it under a later one. One card: the
  // figure led by the calorie flame, what changed, the question, then its "Tìm hiểu thêm" row.
  return (
    <>
      <Section
        id="calo-tuan-title"
        title={t("Calo tuần này")}
        footer={t("Mỗi thứ Hai Forge xem lại.")}
      >
        <div className="rows">
          <div className="space-y-2 p-4 t-sub">
            <p className="flex items-center gap-2">
              <FlameIcon className="size-7 shrink-0 text-nutrition" />
              <span>
                <span className="t-metric-xl text-nutrition-text">
                  {shown(numberVi(targetKcal), hidden)}
                </span>
                <span className="ml-1 t-head text-nutrition-text">{t("kcal mỗi ngày")}</span>
              </span>
            </p>
            {weekChange &&
              (weekChange.undone ? (
                <p>{t("Đã giữ chỉ tiêu cũ: {kcal}.", { kcal: kcal(weekChange.fromKcal) })}</p>
              ) : (
                <p>
                  {t("Chỉ tiêu calo tuần này: {to} (trước {from}).", {
                    to: kcal(weekChange.toKcal),
                    from: kcal(weekChange.fromKcal),
                  })}
                </p>
              ))}
            {data.undoable && (
              <button type="button" className={LINK_BUTTON} disabled={busy} onClick={onUndo}>
                {t("Hoàn tác")}
              </button>
            )}
            {status === "on_track" && (
              <p>
                {capped !== null
                  ? t(
                      "Forge muốn hạ chỉ tiêu xuống {wanted}, nhưng giới hạn an toàn giữ ở {kcal}.",
                      { wanted: kcal(capped), kcal: kcal(targetKcal) },
                    )
                  : t("Chỉ tiêu tính lại gần như không đổi, nên Forge giữ {kcal}.", {
                      kcal: kcal(targetKcal),
                    })}
              </p>
            )}
            {held && <p>{held}</p>}
            {status === "intake_off" && answer === "less" && (
              <p>
                {[
                  ...kept,
                  goal === "gain"
                    ? t("Ăn đủ chỉ tiêu giúp tăng cơ và sức tập.")
                    : t("Ăn đủ chỉ tiêu giúp giữ cơ và sức tập."),
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
            {status === "intake_off" && answer === "more" && (
              <p>
                {[...kept, t("Tuần nào bạn ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.")]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
            {status === "recheck" && (
              <>
                <p className="font-semibold">{t("Xem lại cách ăn và cách cân")}</p>
                <p>
                  {t(
                    "Mức calo giữ cân Forge ước từ số cân của bạn đã chạm giới hạn, nên chỉ tiêu dừng ở {kcal}. Tuần qua bạn có ăn gần đúng chỉ tiêu và cân buổi sáng đều không?",
                    { kcal: kcal(targetKcal) },
                  )}
                  {/* Ruling P4: only "Gần đúng" lifts the upper edge; nothing opens the lower one. */}
                  {edge === "trên" &&
                    intake !== null &&
                    intake.answer !== "about" &&
                    ` ${t('Có thể bạn cần nhiều calo hơn. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": chỉ khi đó Forge mới tăng chỉ tiêu quá giới hạn.')}`}
                </p>
              </>
            )}
            {intake && (
              <fieldset className="space-y-2 pt-2">
                <legend className="float-left mb-2 w-full t-head">
                  {t("Tuần qua bạn ăn thế nào so với chỉ tiêu?")}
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
                      {t(label)}
                    </SegmentedButton>
                  ))}
                </Segmented>
                {intake.answer === null && intake.fromLogs && (
                  <p>
                    {t(
                      "Món bạn ghi ({days}/7 ngày): trung bình {avg} kcal mỗi ngày, chỉ tiêu {target} kcal.",
                      {
                        days: intake.fromLogs.days,
                        avg: shown(numberVi(intake.fromLogs.avgKcal), hidden),
                        target: shown(numberVi(intake.fromLogs.avgTargetKcal), hidden),
                      },
                    )}{" "}
                    {logged
                      ? t("Forge đã điền sẵn “Nhiều hơn”; ghi nhầm thì bạn chọn lại nhé.")
                      : t(
                          "Món bạn ghi thường thiếu so với thực tế, nên Forge không tự điền. Bạn tự chọn nhé.",
                        )}
                  </p>
                )}
                {intake.answer === null && !logged && (
                  <p>{t("Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu.")}</p>
                )}
              </fieldset>
            )}
            {message && <p role="status">{message}</p>}
            {data.hasEstimate && (
              <p className="text-text-2">
                {t("Calo giữ cân (Forge ước từ số cân của bạn): {kcal}.", {
                  kcal: kcal(data.maintenanceKcal),
                })}
              </p>
            )}
          </div>
          <MoreRow onClick={() => setWhyOpen(true)}>{t("Tìm hiểu thêm về calo tuần này")}</MoreRow>
        </div>
      </Section>
      <WeeklyNote />
      {whyOpen && (
        <WhySheet
          reasons={whyReasons(why, hidden)}
          // intake_off already brings the checkin.intake card, which says the same.
          topics={intake && status !== "intake_off" ? [INTAKE_TOPIC] : []}
          onClose={() => setWhyOpen(false)}
        />
      )}
    </>
  );
}
