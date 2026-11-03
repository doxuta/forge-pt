import { isPlausibleWeight, parseKg, type WeighIn } from "@forge/engine";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { locale, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { dayShort } from "./DayFlagSheet.tsx";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { FieldRow, GlassButton, LinkRow } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

type Saved = { weighIn: WeighIn; refKg: number };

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
  return saved;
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
 * the average: the sheet opens on its question. `stale` is an older one left out: it can no longer
 * be confirmed, so the sheet says to weigh again. `averageKg` is shown in the question. Render
 * only while open.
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
  // Set when the server kept the weight out of the average: it waits for "Đúng, lưu … kg".
  const [farOff, setFarOff] = useState<{ kg: number; refKg: number | null } | null>(
    pending ? { kg: pending.kg, refKg: averageKg } : null,
  );

  const parsed = parseKg(text);
  const kg = parsed !== null && isPlausibleWeight(parsed) ? parsed : null;
  const showInvalid = touched && text.trim() !== "" && kg === null;

  async function send(body: { kg: number; confirm?: true }) {
    setBusy(true);
    setError(null);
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
      setFarOff({ kg: saved.weighIn.kg, refKg: saved.refKg });
      return;
    }
    onClose();
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (kg !== null && !busy) void send({ kg });
  }

  const question = farOff && farOffQuestion(farOff.kg, farOff.refKg, hidden);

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
          {question ? (
            <>
              <p>{`${question.head} ${question.rest}`}</p>
              <Button
                large
                rounded
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => void send({ kg: farOff.kg, confirm: true })}
              >
                {question.yes}
              </Button>
              <Button
                large
                rounded
                clear
                type="button"
                className="min-h-11"
                onClick={() => {
                  setText("");
                  setFarOff(null);
                }}
              >
                {t("Cân lại")}
              </Button>
            </>
          ) : null}
          {error && (
            <p role="alert" className="text-center">
              {error}
            </p>
          )}
        </Block>
      </form>
      {why && <WhySheet reasons={[{ ruleId: "weight.trend" }]} onClose={() => setWhy(false)} />}
    </ModalSheet>
  );
}
