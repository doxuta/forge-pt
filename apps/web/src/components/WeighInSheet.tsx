import {
  addDays,
  isOutlier,
  isPlausibleWeight,
  outlierRef,
  parseKg,
  type TodayTargets,
  type WeighIn,
} from "@forge/engine";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ApiError, api, failureText, postJson } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { locale, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { dayShort } from "./DayFlagSheet.tsx";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { FieldRow, GlassButton, LinkRow, Section } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

/** A jump confirmed in the last 7 days that a far-off number says may have been a typo. */
type Suspect = { day: string; kg: number };
type Saved = { weighIn: WeighIn; refKg: number; suspect?: Suspect };

const kgText = (kg: number) => numberVi(Math.round(kg * 10) / 10);
/** The weight as typed, both decimals kept ("60,45"): numberVi would round it to one. */
const kgField = (kg: number) =>
  kg.toLocaleString(locale(), { maximumFractionDigits: 2, useGrouping: false });

/**
 * Logs today's weight (the sheet and Hỏi Forge). Stored either way, a left-out weight too, so
 * Hôm nay and Tiến độ refresh now; status "excluded" waits for the far-off question.
 */
export async function saveWeighIn(
  queryClient: QueryClient,
  body: { kg: number; confirm?: true },
): Promise<Saved> {
  const saved = await postJson<Saved>("/api/weigh-ins", body);
  void queryClient.invalidateQueries({ queryKey: ["targets"] });
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  return saved;
}

/**
 * Deletes the weigh-in of `day` (today or one of the 6 days before). The server judges the later
 * ones again and answers with today's targets.
 */
async function deleteWeighIn(queryClient: QueryClient, day: string): Promise<void> {
  const targets = await api<TodayTargets>(`/api/weigh-ins/${day}`, { method: "DELETE" });
  queryClient.setQueryData(targetsQueryOptions.queryKey, targets);
  // Fetched again too: that saves the offline copy, and drops a refresh sent before the delete.
  void queryClient.invalidateQueries({ queryKey: ["targets"] });
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  // The week's check-in may have run again: the weekly note's facts with it.
  void queryClient.invalidateQueries({ queryKey: ["checkin"] });
}

/**
 * Today's left-out `w`, the sheet opened on it: the jump it may show was a typo, by the rule the
 * server names one with after a save (POST /api/weigh-ins): the last counted weigh-in, confirmed
 * in the last 7 days, and `w` fits the average from before it.
 * ponytail: read from the 30 days of weigh-ins Hôm nay carries, not the whole history, so near
 * the line it can answer differently; deleting stays a question the user answers either way.
 */
function typoJump(targets: TodayTargets | null, w: WeighIn): Suspect | undefined {
  const counted = targets?.recentWeighIns ?? [];
  const jump = counted.filter((x) => x.day < w.day).at(-1);
  // Without a counted weigh-in before it here, the jump is its own reference: nothing is asked.
  return targets &&
    jump?.status === "confirmed" &&
    jump.day >= addDays(targets.day, -6) &&
    !isOutlier(w.kg, outlierRef(counted, jump.day, jump.kg))
    ? { day: jump.day, kg: jump.kg }
    : undefined;
}

/** The question about a weight far from the recent ones. Under Ẩn số the numbers go. */
export function farOffQuestion(kg: number, refKg: number | null, hidden: boolean) {
  const vars = { kg: kgText(kg), ref: refKg === null ? "" : kgText(refKg) };
  return {
    // "56 kg khác khá xa các lần cân gần đây (khoảng 68,6 kg)."
    head: hidden
      ? t("Số này khác khá xa các lần cân gần đây.")
      : refKg === null
        ? t("{kg} kg khác khá xa các lần cân gần đây.", vars)
        : t("{kg} kg khác khá xa các lần cân gần đây (khoảng {ref} kg).", vars),
    rest: hidden
      ? t("Nếu cân đúng là số này, Forge sẽ tính lại từ số này. Nếu không chắc, hãy cân lại.")
      : t(
          "Nếu cân đúng là số này, Forge sẽ tính lại từ {kg} kg. Nếu không chắc, hãy cân lại.",
          vars,
        ),
    yes: hidden ? t("Đúng, lưu số này") : t("Đúng, lưu {kg} kg", vars),
  };
}

/** The title of the sheet, and of the button that opens it: it says what the sheet does. */
export const weighTitle = (today: WeighIn | null) =>
  today ? t("Sửa cân nặng hôm nay") : t("Nhập cân nặng hôm nay");

/**
 * Logs (or replaces) today's morning weight. `pending` is today's weigh-in the server left out of
 * the average: the sheet opens on its question (first on a jump it may show was a typo, as after
 * a save). `stale` is an older one left out: it can no longer be confirmed, so the sheet says to
 * weigh again. `averageKg` is shown in the question. Under the field, the counted weigh-ins of the
 * last 7 days, each to delete (a typo, asked first). Render only while open.
 */
export function WeighInSheet({
  today,
  pending = null,
  stale = null,
  averageKg = null,
  onClose,
}: {
  today: WeighIn | null;
  pending?: WeighIn | null;
  stale?: WeighIn | null;
  averageKg?: number | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [hidden] = useHiddenNumbers();
  // Fixed when the sheet opens: saving refetches today's weigh-in, and the title must not flip from
  // "Nhập…" to "Sửa…" under the question about the number just typed.
  const [title] = useState(() => weighTitle(today));
  // "Sửa cân nặng hôm nay" starts from the weight already logged, unless "Ẩn số" is on.
  const [text, setText] = useState(today && !hidden ? kgField(today.kg) : "");
  // The range error waits for blur or a submit, so typing "7" on the way to "72,5" stays quiet.
  const [touched, setTouched] = useState(false);
  const [why, setWhy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  // Set when the server kept the weight out of the average: it waits for "Đúng, lưu … kg", or
  // first for the question about a jump that may have been a typo.
  const [farOff, setFarOff] = useState<{
    kg: number;
    refKg: number | null;
    suspect?: Suspect;
  } | null>(() =>
    pending ? { kg: pending.kg, refKg: averageKg, suspect: typoJump(targets, pending) } : null,
  );
  // The weigh-in whose "Xoá" was tapped: deleted only after the question.
  const [asking, setAsking] = useState<WeighIn | null>(null);
  // The question replaces the list, and the "Xoá" that had focus with it: focus goes to Huỷ.
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) cancel.current?.focus();
  }, [asking]);
  const listId = useId();
  // Today and the 6 days before on the server's clock, as the server checks; newest first. A copy
  // saved before the field existed has no list.
  const recent = targets
    ? (targets.recentWeighIns ?? []).filter((w) => w.day >= addDays(targets.day, -6)).reverse()
    : [];

  const parsed = parseKg(text);
  const kg = parsed !== null && isPlausibleWeight(parsed) ? parsed : null;
  const showInvalid = touched && text.trim() !== "" && kg === null;

  async function send(body: { kg: number; confirm?: true }) {
    setBusy(true);
    setError(null);
    setAsking(null);
    let saved: Saved;
    try {
      saved = await saveWeighIn(queryClient, body);
    } catch (err) {
      setError(failureText(err, t("Không lưu được cân nặng.")));
      setBusy(false);
      return;
    }
    setBusy(false);
    if (saved.weighIn.status === "excluded") {
      setFarOff({ kg: saved.weighIn.kg, refKg: saved.refKg, suspect: saved.suspect });
      return;
    }
    onClose();
  }

  /** True when `day`'s weigh-in is gone. */
  async function remove(day: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await deleteWeighIn(queryClient, day);
      return true;
    } catch (err) {
      // The list shows what is there now; a 404 is a weigh-in another device deleted already.
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      if (err instanceof ApiError && err.status === 404) return true;
      setError(failureText(err, t("Không xoá được lần cân.")));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // The jump was the typo: once it is gone, today's number fits and is saved again.
  async function deleteJump(day: string, todayKg: number) {
    if (!(await remove(day))) return;
    setFarOff(null);
    await send({ kg: todayKg });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (kg !== null && !busy) void send({ kg });
  }

  const question = farOff && farOffQuestion(farOff.kg, farOff.refKg, hidden);
  const suspect = farOff?.suspect;

  return (
    <ModalSheet label={title} onClose={onClose} focusId="weigh-in-kg">
      <form
        className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto"
        onSubmit={onSubmit}
        noValidate
      >
        <SheetTitle
          onClose={onClose}
          action={
            !question && (
              <GlassButton
                prominent
                type="submit"
                aria-label={t("Lưu cân nặng")}
                disabled={kg === null || busy}
              >
                <CheckIcon />
              </GlassButton>
            )
          }
        >
          {title}
        </SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          {t("Cân buổi sáng, sau khi đi vệ sinh và trước khi ăn. Nên cân ít nhất 4 ngày mỗi tuần.")}
        </p>
        {stale && (
          <p className="mx-4 mt-3 rounded-xl bg-card-2 px-3 py-2 t-sub">
            {hidden
              ? t(
                  "Lần cân ngày {day} chưa được tính vào trung bình. Hãy cân lại sáng nay rồi nhập số mới.",
                  { day: dayShort(stale.day) },
                )
              : t(
                  "Lần cân ngày {day} ({kg} kg) chưa được tính vào trung bình. Hãy cân lại sáng nay rồi nhập số mới.",
                  { day: dayShort(stale.day), kg: kgText(stale.kg) },
                )}
          </p>
        )}
        <List strong inset colors={SHEET_LIST}>
          <FieldRow
            id="weigh-in-kg"
            label={t("Cân nặng (kg)")}
            placeholder={numberVi(62.5)}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onBlur={() => setTouched(true)}
            onChange={(e) => {
              setText(e.target.value);
              setFarOff(null);
            }}
          />
        </List>
        <LinkRow sheet className="mt-4" onClick={() => setWhy(true)}>
          {t("Tìm hiểu thêm về số trung bình")}
        </LinkRow>
        {showInvalid && (
          <p role="alert" className="px-4 t-sub">
            {t("Nhập cân nặng từ 30 đến 250 kg, ví dụ {example}.", { example: numberVi(62.5) })}
          </p>
        )}
        <Block className="space-y-3">
          {farOff && suspect ? (
            <>
              <p>
                {hidden
                  ? t("Số ngày {day} khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?", {
                      day: dayShort(suspect.day),
                    })
                  : t(
                      "{kg} kg ngày {day} khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?",
                      { kg: kgText(suspect.kg), day: dayShort(suspect.day) },
                    )}
              </p>
              <Button
                large
                rounded
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => void deleteJump(suspect.day, farOff.kg)}
              >
                {t("Đúng, xoá số ngày {day}", { day: dayShort(suspect.day) })}
              </Button>
              <Button
                large
                rounded
                clear
                type="button"
                className="min-h-11"
                onClick={() => setFarOff({ ...farOff, suspect: undefined })}
              >
                {t("Không, số đó đúng")}
              </Button>
            </>
          ) : question ? (
            // Weighing again comes first: a mistyped number confirmed here restarts the average.
            <>
              <p>{`${question.head} ${question.rest}`}</p>
              <p className="t-foot text-text-2">
                {t("Ăn mặn hay giữ nước có thể làm cân buổi sáng tăng 1–2 kg.")}
              </p>
              <Button
                large
                rounded
                type="button"
                className="min-h-11"
                onClick={() => {
                  setText("");
                  setFarOff(null);
                }}
              >
                {t("Cân lại")}
              </Button>
              <Button
                large
                rounded
                tonal
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => void send({ kg: farOff.kg, confirm: true })}
              >
                {question.yes}
              </Button>
              {/* Stored already, left out of the average: closing keeps it that way. */}
              <Button large rounded clear type="button" className="min-h-11" onClick={onClose}>
                {t("Không tính lần này")}
              </Button>
            </>
          ) : null}
          {error && (
            <p role="alert" className="text-center">
              {error}
            </p>
          )}
        </Block>
        {!farOff && recent.length > 0 && (
          <Section
            id={listId}
            title={t("Lần cân 7 ngày qua")}
            list
            footer={t("Nhập nhầm một số? Xoá lần cân đó, Forge sẽ tính lại trung bình.")}
            className="mb-8"
          >
            {asking ? (
              <div className="rows bg-sheet-card!">
                <p className="px-4 py-3 t-sub">
                  {t("Xoá lần cân ngày {day}?", { day: dayShort(asking.day) })}
                </p>
                <div>
                  <button
                    type="button"
                    className="row justify-center text-destructive disabled:text-text-3"
                    disabled={busy}
                    onClick={() => {
                      setAsking(null);
                      void remove(asking.day);
                    }}
                  >
                    {t("Xoá lần cân")}
                  </button>
                </div>
                <div>
                  <button
                    ref={cancel}
                    type="button"
                    className="row justify-center font-semibold text-ink"
                    onClick={() => setAsking(null)}
                  >
                    {t("Huỷ")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rows bg-sheet-card!">
                {recent.map((w) => (
                  <div key={w.day}>
                    <div className="row">
                      <span className="min-w-0 flex-1">
                        {w.day === targets?.day ? t("Hôm nay") : dayShort(w.day)}
                      </span>
                      <span className="num text-text-2">{`${shown(kgText(w.kg), hidden)} kg`}</span>
                      <button
                        type="button"
                        className="press-dim -my-2.5 min-h-11 shrink-0 px-1 text-destructive disabled:text-text-3"
                        aria-label={t("Xoá lần cân ngày {day}", { day: dayShort(w.day) })}
                        disabled={busy}
                        onClick={() => setAsking(w)}
                      >
                        {t("Xoá")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}
      </form>
      {why && <WhySheet reasons={[{ ruleId: "weight.trend" }]} onClose={() => setWhy(false)} />}
    </ModalSheet>
  );
}
