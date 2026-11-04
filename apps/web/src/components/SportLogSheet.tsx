import { localDate, type SportEntry, type SyncOp, sportOverlaps } from "@forge/engine";
import { type QueryClient, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, List, ListItem, Toggle } from "konsta/react";
import { useId, useState } from "react";
import { enqueue, flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { dayShort } from "../lib/today.ts";
import { EffortPicker } from "./FinishSheet.tsx";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { FieldRow, GlassButton, Section } from "./ui.tsx";

type Kind = Extract<SyncOp, { op: "sport.log" }>["kind"];

/** Football and running are usually outside. */
export const outdoorByDefault = (k: Kind) => k === "football" || k === "run";

const WEEK_MS = 7 * 86_400_000;

/**
 * Started more than a week ago: the sheet and Hỏi Forge stop it here, or the server would refuse it
 * after the screen said saved (it counts in Vietnam days, so it never refuses a younger one).
 */
export const sportTooOld = (startedAt: number): boolean => startedAt < Date.now() - WEEK_MS;

/** The sports POST /api/sync would hold a new one against. networkMode: offline it fails at once. */
export const sportsQueryOptions = queryOptions({
  queryKey: ["sports"],
  queryFn: () => api<{ sports: SportEntry[] }>("/api/sports"),
  networkMode: "always",
  retry: false,
});

/**
 * Whether the server would refuse this sport for sharing its time with a logged one.
 * ponytail: offline it cannot tell; the op then lands in the dead letter, counted in Cài đặt.
 */
export const sportClashes = (queryClient: QueryClient, startedAt: number, durationMin: number) =>
  queryClient
    .fetchQuery(sportsQueryOptions)
    .then((r) => sportOverlaps(r.sports, startedAt, durationMin))
    .catch(() => false);

/** What a sport logged or taken back changes: the next plan's legs, the targets, the minutes. */
async function sportChanged(queryClient: QueryClient) {
  // Reset, not invalidate: offline the refetch fails and would keep showing the old plan.
  await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
  // A sport adds kcal to its day's target: send it now so the targets read it.
  await flushOutbox().catch(() => {});
  for (const key of ["targets", "progress", "stats", "sports"])
    void queryClient.invalidateQueries({ queryKey: [key] });
}

/**
 * Queues a sport session (the sheet and Hỏi Forge) that ended at `endedAt` (now when null), drops
 * the cached next plan so it can avoid heavy legs, sends it now and refreshes what reads it.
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
  await sportChanged(queryClient);
}

/** Takes a logged sport back: a typo's minutes leave the target, the bar and the legs rule. */
async function removeSport(queryClient: QueryClient, id: string): Promise<void> {
  await enqueue({ op: "sport.delete", id }, async (db) => {
    await db.cachedPlan.delete("next");
  });
  await sportChanged(queryClient);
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

/** "Đá bóng, 60 phút": a logged sport in words. */
const sportLine = (s: SportEntry) =>
  t("{sport}, {n} phút", {
    sport: t(KINDS.find(([k]) => k === s.kind)?.[1] ?? "Khác"),
    n: s.durationMin,
  });
/** "04/11 18:00": when it started, as the end-time field reads the phone's clock. */
const sportWhen = (s: SportEntry) => {
  const at = new Date(s.startedAt);
  return `${dayShort(localDate(at))} ${toLocalInput(at).slice(11)}`;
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
  const logged = useQuery(sportsQueryOptions).data?.sports ?? [];
  const [gone, setGone] = useState<string[]>([]);
  const [asking, setAsking] = useState<SportEntry | null>(null);
  const listId = useId();
  const recent = logged.filter((s) => !gone.includes(s.id));

  const durationMin = parseMinutes(minutes);
  const endedAt = endText === null ? null : new Date(endText).getTime();
  const endOk =
    endedAt === null || (Number.isFinite(endedAt) && endedAt <= Date.now() + FUTURE_SLACK_MS);
  // As logSport dates it: the server keeps a sport by when it started.
  const startedAt = durationMin === null ? null : (endedAt ?? Date.now()) - durationMin * 60_000;
  const tooOld = startedAt !== null && endOk && sportTooOld(startedAt);
  const clash =
    startedAt !== null &&
    durationMin !== null &&
    endOk &&
    !tooOld &&
    sportOverlaps(recent, startedAt, durationMin);
  const canSave =
    kind !== null &&
    durationMin !== null &&
    srpe !== null &&
    endOk &&
    !tooOld &&
    !clash &&
    status !== "busy";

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
        {tooOld && (
          <p role="alert" className="px-4 t-sub">
            {t("Đã quá một tuần nên không ghi được nữa.")}
          </p>
        )}
        {clash && (
          <p role="alert" className="px-4 t-sub">
            {t("Trùng giờ với buổi đã ghi. Xoá buổi đó hoặc đổi giờ kết thúc.")}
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
        {recent.length > 0 && (
          <Section
            id={listId}
            title={t("Buổi đã ghi")}
            list
            footer={t("Nhập nhầm? Xoá buổi đó, Forge sẽ tính lại chỉ tiêu calo.")}
            className="mb-8"
          >
            {asking ? (
              <div className="rows bg-sheet-card!">
                <p className="px-4 py-3 t-sub">{t("Xoá {sport}?", { sport: sportLine(asking) })}</p>
                <div>
                  <button
                    type="button"
                    className="row justify-center text-destructive"
                    onClick={() => {
                      setAsking(null);
                      setGone([...gone, asking.id]);
                      void removeSport(queryClient, asking.id);
                    }}
                  >
                    {t("Xoá buổi này")}
                  </button>
                </div>
                <div>
                  <button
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
                {recent.map((s) => (
                  <div key={s.id}>
                    <div className="row">
                      <span className="min-w-0 flex-1">{sportLine(s)}</span>
                      <span className="num text-text-2">{sportWhen(s)}</span>
                      <button
                        type="button"
                        className="press-dim -my-2.5 min-h-11 shrink-0 px-1 text-destructive"
                        aria-label={t("Xoá {sport}", { sport: sportLine(s) })}
                        onClick={() => setAsking(s)}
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
      </div>
    </ModalSheet>
  );
}
