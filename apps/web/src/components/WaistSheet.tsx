import { formatNumberVi, type WaistResult } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { parseCm } from "../lib/onboarding.ts";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { FieldRow, GlassButton } from "./ui.tsx";

type Previous = Extract<WaistResult, { saved: false }>["previous"];

/** "2026-11-20" as "20/11". */
export const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Logs today's waist. Render only while open. */
export function WaistSheet({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [hidden] = useHiddenNumbers();
  const [text, setText] = useState("");
  // The range error waits for blur or a submit, so typing "8" on the way to "82" stays quiet.
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the server found the number far from the last one: it waits for "Đúng, lưu số này".
  const [jump, setJump] = useState<{ cm: number; previous: Previous } | null>(null);

  const cm = parseCm(text);
  const showInvalid = touched && text.trim() !== "" && cm === null;

  async function send(body: { cm: number; confirm?: true }) {
    setBusy(true);
    setError(null);
    let result: WaistResult;
    try {
      result = await postJson<WaistResult>("/api/waist", body);
    } catch (err) {
      setError(failureText(err, "Không lưu được vòng eo."));
      setBusy(false);
      return;
    }
    setBusy(false);
    if (!result.saved) {
      setJump({ cm: body.cm, previous: result.previous });
      return;
    }
    // The newest waist can flip the "lean" flag, so today's targets change too.
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
    void queryClient.invalidateQueries({ queryKey: ["targets"] });
    onClose();
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (cm !== null && !busy) void send({ cm });
  }

  return (
    <ModalSheet label="Đo vòng eo" onClose={onClose} focusId="waist-cm">
      <form className="max-h-[85vh] overflow-y-auto" onSubmit={onSubmit} noValidate>
        <SheetTitle
          onClose={onClose}
          action={
            !jump && (
              <GlassButton
                prominent
                type="submit"
                aria-label="Lưu vòng eo"
                disabled={cm === null || busy}
              >
                <CheckIcon />
              </GlassButton>
            )
          }
        >
          Đo vòng eo
        </SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          Đo ở giữa xương sườn dưới cùng và mào chậu (xương hông), buổi sáng, sau khi thở ra bình
          thường. Đo 2 lần rồi lấy trung bình. Nên đo 2–4 tuần một lần.
        </p>
        {/* A white card on the grey sheet, as Health's Add Data. */}
        <List strong inset colors={SHEET_LIST}>
          <FieldRow
            id="waist-cm"
            label="Vòng eo (cm)"
            placeholder="82,5"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onBlur={() => setTouched(true)}
            onChange={(e) => {
              setText(e.target.value);
              setJump(null);
            }}
          />
        </List>
        {showInvalid && (
          <p role="alert" className="px-4 t-sub">
            Nhập vòng eo từ 10 đến 300 cm, ví dụ 82,5.
          </p>
        )}
        <Block className="space-y-3">
          {jump ? (
            <>
              <p>{`Số này lệch hơn 3 cm so với ${
                jump.previous.day === null
                  ? "số đo lúc bắt đầu"
                  : `lần đo ngày ${ddmm(jump.previous.day)}`
              }${hidden ? "" : ` (${formatNumberVi(jump.previous.cm)} cm)`}. Hãy đo lại theo hướng dẫn. Nếu đúng là số trên thước, hãy xác nhận.`}</p>
              <Button
                large
                rounded
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => void send({ cm: jump.cm, confirm: true })}
              >
                Đúng, lưu số này
              </Button>
              <Button
                large
                rounded
                clear
                type="button"
                className="min-h-11"
                onClick={() => {
                  setText("");
                  setJump(null);
                }}
              >
                Đo lại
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
    </ModalSheet>
  );
}
