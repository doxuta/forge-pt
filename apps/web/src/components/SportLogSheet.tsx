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
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  const durationMin = parseMinutes(minutes);
  const canSave = kind !== null && durationMin !== null && srpe !== null && status !== "busy";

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
          // Logged right after playing: it started `durationMin` ago.
          startedAt: new Date(Date.now() - durationMin * 60_000).toISOString(),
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
        <List strong inset>
          <ListInput
            inputId="sport-minutes"
            label={<label htmlFor="sport-minutes">Thời lượng (phút)</label>}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={minutes}
            onChange={(e: { target: HTMLInputElement }) => setMinutes(e.target.value)}
          />
        </List>
        <EffortPicker legend="Nặng cỡ nào? (1–10)" value={srpe} onPick={setSrpe} />
        <List strong inset>
          <ListItem
            label
            title="Ngoài trời"
            after={
              <Toggle component="div" checked={outdoor} onChange={() => setOutdoor(!outdoor)} />
            }
          />
        </List>
        <Block className="space-y-3">
          <Button large disabled={!canSave} onClick={save}>
            Lưu buổi thể thao
          </Button>
          {status === "error" && (
            <p role="alert" className="text-center">
              Không lưu được buổi thể thao. Thử lại.
            </p>
          )}
          <Button clear onClick={onClose}>
            Đóng
          </Button>
        </Block>
      </div>
    </ModalSheet>
  );
}
