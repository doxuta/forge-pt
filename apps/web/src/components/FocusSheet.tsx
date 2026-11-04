import { MUSCLE_VI } from "@forge/content";
import { FOCUS, FOCUSABLE, type FocusView, type Muscle } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useState } from "react";
import { saveFocus } from "../data/analysis.ts";
import { failureText } from "../lib/api.ts";
import { CHOICE } from "../lib/classes.ts";
import { t } from "../lib/i18n.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

/** A muscle's name as a label: "Tay sau". */
export const muscleName = (m: Muscle): string => {
  const s = t(MUSCLE_VI[m]);
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
};

/**
 * The muscles the sheet opens with (addendum §12): those applied now, else Forge's suggestions and
 * then those waiting for a measurement, in placement order, at most FOCUS.maxMuscles.
 */
export function preselected(focus: FocusView): Muscle[] {
  if (focus.muscles.length > 0) return focus.muscles.map((m) => m.muscle);
  const all = [...focus.candidates, ...focus.pending]
    .map((x) => x.muscle)
    .filter((m) => !focus.excluded.includes(m));
  return [...new Set(all)].slice(0, FOCUS.maxMuscles);
}

/**
 * "Chọn nhóm ưu tiên": up to three muscles of the twelve, or Forge's choice, or none. Saved, the
 * choice plans from the next session. Render only while open.
 */
export function FocusSheet({
  focus,
  onSaved,
  onClose,
}: {
  focus: FocusView;
  onSaved: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Muscle[]>(() => preselected(focus));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = picked.length >= FOCUS.maxMuscles;
  const suggested = new Set(focus.candidates.map((c) => c.muscle));
  const ankle = new Set(
    focus.pending.filter((p) => p.needs.includes("ankle")).map((p) => p.muscle),
  );
  const waiting = new Set(focus.pending.map((p) => p.muscle));
  const excluded = new Set(focus.excluded);

  const toggle = (m: Muscle) =>
    setPicked((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));

  async function save(muscles: Muscle[] | null) {
    setBusy(true);
    setError(null);
    try {
      await saveFocus(queryClient, muscles);
    } catch (err) {
      setError(failureText(err, t("Không lưu được.")));
      setBusy(false);
      return;
    }
    onSaved();
  }

  const hint = (m: Muscle) =>
    excluded.has(m)
      ? t("không có bài với dụng cụ của bạn")
      : suggested.has(m)
        ? t("gợi ý")
        : ankle.has(m)
          ? t("chờ đo cổ chân")
          : waiting.has(m)
            ? t("chờ đo thêm")
            : null;

  return (
    <ModalSheet label={t("Chọn nhóm ưu tiên")} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>{t("Chọn nhóm ưu tiên")}</SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          {t(
            "Chọn tối đa 3 nhóm. Forge thêm hiệp vào phần thời gian còn trống của buổi; các nhóm khác giữ nguyên.",
          )}
        </p>
        <Block className="space-y-4">
          <ul className="flex flex-wrap gap-2" aria-label={t("Nhóm cơ")}>
            {FOCUSABLE.map((m) => {
              const on = picked.includes(m);
              const note = hint(m);
              return (
                <li key={m}>
                  <Button
                    rounded
                    tonal={!on}
                    colors={on ? undefined : CHOICE}
                    type="button"
                    className="min-h-11 px-4"
                    aria-pressed={on}
                    disabled={busy || (!on && (full || excluded.has(m)))}
                    onClick={() => toggle(m)}
                  >
                    {note ? `${muscleName(m)} (${note})` : muscleName(m)}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button
            large
            rounded
            type="button"
            className="min-h-11"
            disabled={busy || picked.length === 0}
            onClick={() => void save(picked)}
          >
            {t("Lưu nhóm ưu tiên")}
          </Button>
          <Button
            large
            rounded
            tonal
            colors={CHOICE}
            type="button"
            className="min-h-11"
            aria-pressed={focus.mode === "auto"}
            disabled={busy}
            onClick={() => void save(null)}
          >
            {t("Để Forge tự chọn")}
          </Button>
          <Button
            large
            rounded
            clear
            type="button"
            className="min-h-11"
            aria-pressed={focus.mode === "off"}
            disabled={busy}
            onClick={() => void save([])}
          >
            {t("Tắt ưu tiên")}
          </Button>
          {error && <p role="alert">{error}</p>}
        </Block>
      </div>
    </ModalSheet>
  );
}
