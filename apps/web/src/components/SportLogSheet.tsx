import type { SyncOp } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button, List, ListInput, ListItem, Toggle } from "konsta/react";
import { useState } from "react";
import { enqueue } from "../data/outbox.ts";
import { EffortPicker } from "./FinishSheet.tsx";
import { ModalSheet } from "./ModalSheet.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { Choice } from "./onboarding/Choice.tsx";

type Kind = Extract<SyncOp, { op: "sport.log" }>["kind"];

const KINDS: [Kind, string][] = [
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
    // Football and running are usually outside; the user can still flip it.
    setOutdoor(k === "football" || k === "run");
  }

  async function save() {
    if (kind === null || durationMin === null || srpe === null) return;
    setStatus("busy");
    try {
      await enqueue(
        {
          op: "sport.log",
          id: crypto.randomUUID(),
          kind,
          // By default it just ended, so it started `durationMin` ago.
          startedAt: new Date((endedAt ?? Date.now()) - durationMin * 60_000).toISOString(),
          durationMin,
          srpe,
          outdoor,
        },
        async (db) => {
          await db.cachedPlan.delete("next");
        },
      );
    } catch {
      setStatus("error");
      return;
    }
    // Reset, not invalidate: offline the refetch fails and would keep showing the old plan.
    await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
    onClose();
  }

  return (
    <ModalSheet label="Ghi buổi thể thao" onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto">
        <h2 className="px-4 pt-6 text-lg font-semibold">Ghi buổi thể thao</h2>
        <Choice legend="Loại" name="sport-kind" options={KINDS} value={kind} onChange={pickKind} />
        <List strong inset outline colors={{ strongBgIos: "bg-bg" }}>
          <ListInput
            inputId="sport-minutes"
            label={<label htmlFor="sport-minutes">Thời lượng (phút)</label>}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={minutes}
            onChange={(e: { target: HTMLInputElement }) => setMinutes(e.target.value)}
          />
          <ListInput
            inputId="sport-ended"
            label={<label htmlFor="sport-ended">Kết thúc lúc</label>}
            type="datetime-local"
            value={endText ?? toLocalInput(new Date())}
            max={toLocalInput(new Date())}
            onChange={(e: { target: HTMLInputElement }) => setEndText(e.target.value)}
          />
        </List>
        {!endOk && (
          <p role="alert" className="px-4 text-sm">
            Giờ kết thúc không được ở tương lai.
          </p>
        )}
        <EffortPicker legend="Nặng cỡ nào? (1–10)" value={srpe} onPick={setSrpe} />
        <List strong inset outline colors={{ strongBgIos: "bg-bg" }}>
          <ListItem
            label
            title="Ngoài trời"
            after={
              <Toggle component="div" checked={outdoor} onChange={() => setOutdoor(!outdoor)} />
            }
          />
        </List>
        <Block className="space-y-3">
          <Button large rounded disabled={!canSave} onClick={save}>
            Lưu buổi thể thao
          </Button>
          {status === "error" && (
            <p role="alert" className="text-center">
              Không lưu được buổi thể thao. Thử lại.
            </p>
          )}
          <Button clear rounded onClick={onClose}>
            Đóng
          </Button>
        </Block>
      </div>
    </ModalSheet>
  );
}
