import { formatNumberVi, isPlausibleWeight, parseKg, type WeighIn } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button, List, ListInput } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { ddmm } from "./WaistSheet.tsx";

type Saved = { weighIn: WeighIn; refKg: number };

const kgText = (kg: number) => formatNumberVi(Math.round(kg * 10) / 10);

/** The title of the sheet, and of the button that opens it: it says what the sheet does. */
export const weighTitle = (today: WeighIn | null) =>
  today ? "Sửa cân nặng hôm nay" : "Nhập cân nặng hôm nay";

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
  const [text, setText] = useState(today && !hidden ? formatNumberVi(today.kg) : "");
  // The range error waits for blur or a submit, so typing "7" on the way to "72,5" stays quiet.
  const [touched, setTouched] = useState(false);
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
      saved = await postJson<Saved>("/api/weigh-ins", body);
    } catch (err) {
      setError(failureText(err, "Không lưu được cân nặng."));
      setBusy(false);
      return;
    }
    // Stored either way (a left-out weight too), so both screens refresh now.
    void queryClient.invalidateQueries({ queryKey: ["targets"] });
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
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

  // "56 kg khác khá xa các lần cân gần đây (khoảng 68,6 kg)." Under Ẩn số the numbers go.
  const question = farOff && {
    head: hidden
      ? "Số này khác khá xa các lần cân gần đây."
      : `${kgText(farOff.kg)} kg khác khá xa các lần cân gần đây${farOff.refKg === null ? "" : ` (khoảng ${kgText(farOff.refKg)} kg)`}.`,
    rest: `Nếu cân đúng là số này, Forge sẽ tính lại từ ${hidden ? "số này" : `${kgText(farOff.kg)} kg`}. Nếu không chắc, hãy cân lại.`,
    yes: hidden ? "Đúng, lưu số này" : `Đúng, lưu ${kgText(farOff.kg)} kg`,
  };

  return (
    <ModalSheet label={title} onClose={onClose} focusId="weigh-in-kg">
      <form className="max-h-[85vh] overflow-y-auto" onSubmit={onSubmit} noValidate>
        <SheetTitle>{title}</SheetTitle>
        <p className="px-4 pt-2 text-[15px] leading-5 text-text-2">
          Cân buổi sáng, sau khi đi vệ sinh và trước khi ăn. Nên cân ít nhất 4 ngày mỗi tuần.
        </p>
        {stale && (
          <p className="mx-4 mt-3 rounded-xl bg-card-2 px-3 py-2 text-[15px] leading-5">
            {`Lần cân ngày ${ddmm(stale.day)}${hidden ? "" : ` (${kgText(stale.kg)} kg)`} chưa được tính vào trung bình. Hãy cân lại sáng nay rồi nhập số mới.`}
          </p>
        )}
        <List strong inset outline colors={{ strongBgIos: "bg-card-2" }}>
          <ListInput
            inputId="weigh-in-kg"
            label={<label htmlFor="weigh-in-kg">Cân nặng (kg)</label>}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onBlur={() => setTouched(true)}
            onChange={(e: { target: HTMLInputElement }) => {
              setText(e.target.value);
              setFarOff(null);
            }}
          />
        </List>
        {showInvalid && (
          <p role="alert" className="px-4 text-[15px]">
            Nhập cân nặng từ 30 đến 250 kg, ví dụ 62,5.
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
                outline
                type="button"
                className="min-h-11"
                onClick={() => {
                  setText("");
                  setFarOff(null);
                }}
              >
                Cân lại
              </Button>
            </>
          ) : (
            <Button large rounded type="submit" className="min-h-11" disabled={kg === null || busy}>
              Lưu cân nặng
            </Button>
          )}
          {error && (
            <p role="alert" className="text-center">
              {error}
            </p>
          )}
          <Button clear rounded type="button" className="min-h-11" onClick={onClose}>
            Đóng
          </Button>
        </Block>
      </form>
    </ModalSheet>
  );
}
