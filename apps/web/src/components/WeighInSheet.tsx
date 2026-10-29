import { formatNumberVi, isPlausibleWeight, parseKg, type WeighIn } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button, List, ListInput } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { ModalSheet } from "./ModalSheet.tsx";

type Saved = { weighIn: WeighIn; refKg: number };

/** Logs (or replaces) today's morning weight. Render only while open. */
export function WeighInSheet({ today, onClose }: { today: WeighIn | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [hidden] = useHiddenNumbers();
  // "Sửa cân hôm nay" starts from the weight already logged, unless "Ẩn số" is on.
  const [text, setText] = useState(today && !hidden ? formatNumberVi(today.kg) : "");
  // The range error waits for blur or a submit, so typing "7" on the way to "72,5" stays quiet.
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the server kept the weight out of the trend: it waits for "Đúng, dùng số này".
  const [farOff, setFarOff] = useState<{ kg: number; refKg: number } | null>(null);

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
    // Stored either way (an excluded weight too), so both screens refresh now.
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

  return (
    <ModalSheet label="Cân hôm nay" onClose={onClose} focusId="weigh-in-kg">
      <form className="max-h-[85vh] overflow-y-auto" onSubmit={onSubmit} noValidate>
        <h2 className="px-4 pt-6 text-lg font-semibold">Cân hôm nay</h2>
        <p className="px-4 pt-2">
          Cân buổi sáng, sau khi đi vệ sinh và trước khi ăn. Nên cân ít nhất 4 ngày mỗi tuần.
        </p>
        {/* Tinted and outlined: a white list on the white sheet showed no field at all. */}
        <List strong inset outline colors={{ strongBgIos: "bg-bg" }}>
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
          <p role="alert" className="px-4 text-sm">
            Nhập cân nặng từ 30 đến 250 kg, ví dụ 62,5.
          </p>
        )}
        <Block className="space-y-3">
          {farOff ? (
            <>
              <p>{`Số này lệch nhiều so với cân tham chiếu${hidden ? "" : ` (${formatNumberVi(Math.round(farOff.refKg * 10) / 10)} kg)`}. Cân tham chiếu là xu hướng cân; khi chưa có xu hướng thì là trung bình các lần cân trước, hoặc cân trong hồ sơ. Nếu đúng là số trên cân, hãy xác nhận; nếu không, hãy cân lại.`}</p>
              <Button
                large
                rounded
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => void send({ kg: farOff.kg, confirm: true })}
              >
                Đúng, dùng số này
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
