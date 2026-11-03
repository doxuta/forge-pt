import type { SyncOp } from "@forge/engine";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Block, List, ListItem, Toggle } from "konsta/react";
import { useState } from "react";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { t } from "../lib/i18n.ts";
import { EffortPicker } from "./FinishSheet.tsx";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { FieldRow, GlassButton } from "./ui.tsx";

type Kind = Extract<SyncOp, { op: "sport.log" }>["kind"];

/** Football and running are usually outside. */
export const outdoorByDefault = (k: Kind) => k === "football" || k === "run";

/**
 * Queues a sport session (the sheet and Hỏi Forge) that ended at `endedAt` (now when null), drops
 * the cached next plan so it can avoid heavy legs, sends it now and refreshes the targets.
 */
export async function logSport(
  queryClient: QueryClient,
  s: { kind: Kind; durationMin: number; srpe: number; outdoor: boolean; endedAt: number | null },
): Promise<void> {
  await enqueue(
    {
      op: "sport.log",
      id: crypto.randomUUID(),
      kind: s.kind,
      // By default it just ended, so it started `durationMin` ago.
      startedAt: new Date((s.endedAt ?? Date.now()) - s.durationMin * 60_000).toISOString(),
      durationMin: s.durationMin,
      srpe: s.srpe,
      outdoor: s.outdoor,
    },
    async (db) => {
      await db.cachedPlan.delete("next");
    },
  );
  // Reset, not invalidate: offline the refetch fails and would keep showing the old plan.
  await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
  // A sport adds kcal to its day's target: send it now so the targets read it.
  await flushOutbox().catch(() => {});
  void queryClient.invalidateQueries({ queryKey: ["targets"] });
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
}

/** Vietnamese keys: shown through t() (Choice translates its labels itself). */
export const KINDS: [Kind, string][] = [
  ["football", "Đá bóng"],
  ["badminton", "Cầu lông"],
  ["run", "Chạy bộ"],
  ["other", "Khác"],
];

const two = (n: number) => String(n).padStart(2, "0");
/** A time as an <input type="datetime-local"> value, in the phone's own time zone. */
const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
/** A few seconds of clock slack, so "now" typed by the user is never "in the future". */
const FUTURE_SLACK_MS = 60_000;

const parseMinutes = (text: string) => {
  const t = text.trim();
  return /^\d{1,3}$/.test(t) && Number(t) >= 1 && Number(t) <= 600 ? Number(t) : null;
};

/** Logs a sport session that just ended, so the next plan can avoid heavy legs. Render only while open. */
export function SportLogSheet({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind | null>(null);
  const [minutes, setMinutes] = useState("");
  const [srpe, setSrpe] = useState<number | null>(null);
  const [outdoor, setOutdoor] = useState(false);
  // null = it just ended. A match logged later gets its real end time, so the 24-hour no-heavy-legs
  // window starts when the match ended, not when it was logged.
  const [endText, setEndText] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  const durationMin = parseMinutes(minutes);
  const endedAt = endText === null ? null : new Date(endText).getTime();
  const endOk =
    endedAt === null || (Number.isFinite(endedAt) && endedAt <= Date.now() + FUTURE_SLACK_MS);
  const canSave =
    kind !== null && durationMin !== null && srpe !== null && endOk && status !== "busy";

  function pickKind(k: Kind) {
    setKind(k);
    // The user can still flip it.
    setOutdoor(outdoorByDefault(k));
  }

  async function save() {
    if (kind === null || durationMin === null || srpe === null) return;
    setStatus("busy");
    try {
      await logSport(queryClient, { kind, durationMin, srpe, outdoor, endedAt });
    } catch {
      setStatus("error");
      return;
    }
    onClose();
  }

  return (
    <ModalSheet label={t("Ghi buổi thể thao")} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle
          onClose={onClose}
          action={
            <GlassButton
              prominent
              aria-label={t("Lưu buổi thể thao")}
              disabled={!canSave}
              onClick={save}
            >
              <CheckIcon />
            </GlassButton>
          }
        >
          {t("Ghi buổi thể thao")}
        </SheetTitle>
        <Choice legend="Loại" name="sport-kind" options={KINDS} value={kind} onChange={pickKind} />
        <List strong inset colors={SHEET_LIST}>
          <FieldRow
            id="sport-minutes"
            label={t("Thời lượng (phút)")}
            placeholder="60"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
          <FieldRow
            id="sport-ended"
            label={t("Kết thúc lúc")}
            className="w-auto"
            type="datetime-local"
            value={endText ?? toLocalInput(new Date())}
            max={toLocalInput(new Date())}
            onChange={(e) => setEndText(e.target.value)}
          />
        </List>
        {!endOk && (
          <p role="alert" className="px-4 t-sub">
            {t("Giờ kết thúc không được ở tương lai.")}
          </p>
        )}
        <EffortPicker legend={t("Nặng cỡ nào? (1–10)")} value={srpe} onPick={setSrpe} />
        <List strong inset colors={SHEET_LIST}>
          <ListItem
            label
            title={t("Ngoài trời")}
            after={
              <Toggle component="div" checked={outdoor} onChange={() => setOutdoor(!outdoor)} />
            }
          />
        </List>
        <Block className="space-y-3">
          {status === "error" && (
            <p role="alert" className="text-center">
              {t("Không lưu được buổi thể thao. Thử lại.")}
            </p>
          )}
        </Block>
      </div>
    </ModalSheet>
  );
}
