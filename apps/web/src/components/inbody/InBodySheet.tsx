import {
  INBODY_SEGMENTS,
  type InBodyDraft,
  type InBodyScan,
  type InBodySegment,
  inbodyConflicts,
  inbodyDraftSchema,
  inbodyLatestMs,
} from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Block, Button, List, ListItem, Preloader, Toggle } from "konsta/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  deleteScan,
  downscalePhoto,
  extractInBody,
  type InBodyPast,
  savePastScans,
  saveScan,
  scanAt,
} from "../../data/inbody.ts";
import { ApiError, failureText } from "../../lib/api.ts";
import { CHOICE } from "../../lib/classes.ts";
import { useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { locale, t } from "../../lib/i18n.ts";
import { useOnline } from "../../lib/online.ts";
import { CheckIcon } from "../icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "../ModalSheet.tsx";
import { GlassButton } from "../ui.tsx";
import { FIGURES, type FigureKey, PARTS, scanWhen, threeNumbers, ZONE } from "./InBodyCards.tsx";

type Kind = "lean" | "fat";
/** One row of the form. Its fields are named by the draft's own paths ("weightKg", "lean.leftArm.kg"). */
type Row =
  | { kind: "date" }
  | { kind: "device" }
  | { kind: "number"; key: FigureKey; label: string; unit: string }
  | { kind: "part"; of: Kind; part: InBodySegment; name: string };

const KIND_VI: Record<Kind, string> = { lean: "Cơ", fat: "Mỡ" };
const partRows = (of: Kind): Row[] =>
  PARTS.map(([part, name]) => ({ kind: "part", of, part, name }));
/** The form in the sheet's order; Vietnamese titles are t() keys. */
const GROUPS: Array<{ id: string; title: string; rows: Row[]; kind?: Kind }> = [
  { id: "when", title: "Ngày đo", rows: [{ kind: "date" }, { kind: "device" }] },
  {
    id: "main",
    title: "Số chính",
    rows: FIGURES.slice(0, 4).map((f) => ({ kind: "number", ...f })),
  },
  { id: "more", title: "Số khác", rows: FIGURES.slice(4).map((f) => ({ kind: "number", ...f })) },
  { id: "lean", title: "Cơ từng vùng", rows: partRows("lean"), kind: "lean" },
  { id: "fat", title: "Mỡ từng vùng", rows: partRows("fat"), kind: "fat" },
];
const idsOf = (row: Row): string[] =>
  row.kind === "date"
    ? ["measuredAt"]
    : row.kind === "device"
      ? ["device"]
      : row.kind === "number"
        ? [row.key]
        : [`${row.of}.${row.part}.kg`, `${row.of}.${row.part}.pct`];
const domId = (id: string) => `inbody-${id.replaceAll(".", "-")}`;

/** `date` is what the datetime-local field holds; `measuredAt` is sent as is until it changes. */
type Form = { measuredAt: string; date: string; device: string; values: Record<string, string> };

const INPUT = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** An instant as a datetime-local value in the sheet's (Vietnam) time: "2026-11-03T20:19". */
function inputValue(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return "";
  const p = Object.fromEntries(INPUT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
// ponytail: Vietnam keeps +07:00 all year, so the sheet's own clock maps to one offset.
const fromInput = (value: string) => `${value}:00+07:00`;

/** A number as typed in a field: both decimals kept, no thousands dot ("1462", "2,71"). */
const fieldText = (n: number | null | undefined) =>
  n == null ? "" : n.toLocaleString(locale(), { maximumFractionDigits: 2, useGrouping: false });
const NUMBER = /^\d+([.,]\d+)?$/;

function formOf(draft: InBodyDraft): Form {
  const values: Record<string, string> = {};
  for (const f of FIGURES) values[f.key] = fieldText(draft[f.key]);
  for (const of of ["lean", "fat"] as const)
    for (const part of INBODY_SEGMENTS) {
      values[`${of}.${part}.kg`] = fieldText(draft[of]?.[part].kg);
      values[`${of}.${part}.pct`] = fieldText(draft[of]?.[part].pct);
    }
  return {
    measuredAt: draft.measuredAt,
    date: inputValue(draft.measuredAt),
    device: draft.device ?? "",
    values,
  };
}

function blankForm(): Form {
  const now = inputValue(new Date().toISOString());
  return { measuredAt: fromInput(now), date: now, device: "", values: {} };
}

/**
 * The form as a draft the API takes, checked by the shared schema; or the fields to fix (by path)
 * and the part blocks filled only in part.
 */
function readForm(form: Form) {
  const text = (id: string) => form.values[id]?.trim() ?? "";
  // Blank is "not on this sheet" (null); anything else that is not a number fails as NaN.
  const num = (id: string) => {
    const s = text(id);
    return s === "" ? null : NUMBER.test(s) ? Number(s.replace(",", ".")) : Number.NaN;
  };
  const bad = new Set<string>();
  const partial = new Set<Kind>();
  const block = (of: Kind) => {
    const ids = INBODY_SEGMENTS.flatMap((p) => [`${of}.${p}.kg`, `${of}.${p}.pct`]);
    const blank = ids.filter((id) => text(id) === "");
    if (blank.length === ids.length) return null;
    // All five parts or none: half a block is a misread, not a reading.
    if (blank.length > 0) partial.add(of);
    for (const id of blank) bad.add(id);
    return Object.fromEntries(
      INBODY_SEGMENTS.map((p) => [
        p,
        { kg: num(`${of}.${p}.kg`) ?? Number.NaN, pct: num(`${of}.${p}.pct`) ?? Number.NaN },
      ]),
    );
  };
  const measuredAt =
    form.date === inputValue(form.measuredAt) ? form.measuredAt : fromInput(form.date);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(form.date) ||
    // The API's own window: today, plus a few hours for a device clock fast or on Korean time.
    Date.parse(measuredAt) > inbodyLatestMs(new Date())
  )
    bad.add("measuredAt");
  const parsed = inbodyDraftSchema.safeParse({
    measuredAt,
    device: form.device.trim() || null,
    ...Object.fromEntries(FIGURES.map((f) => [f.key, num(f.key)])),
    lean: block("lean"),
    fat: block("fat"),
  });
  if (!parsed.success) for (const issue of parsed.error.issues) bad.add(issue.path.join("."));
  // Figures that cannot be one body, as the API refuses them: noted on each field to check.
  else for (const path of inbodyConflicts(parsed.data)) bad.add(path);
  return { draft: parsed.success && bad.size === 0 ? parsed.data : null, bad, partial };
}

/** What went wrong reading the photo, in plain words. */
function readFailure(err: unknown): string {
  if (err instanceof ApiError && err.status === 422)
    return t(
      "Forge không đọc được tờ kết quả trong ảnh này. Chụp lại thẳng, đủ sáng, rõ cả tờ, hoặc nhập tay.",
    );
  if (err instanceof ApiError && err.status === 503)
    return t("Forge chưa đọc ảnh được lúc này. Bạn vẫn nhập tay được các số trên tờ.");
  if (err instanceof ApiError && err.status === 413)
    return t("Ảnh quá lớn để gửi. Chụp lại, hoặc chọn ảnh khác.");
  if ((err as Error | null)?.name === "TimeoutError")
    return t("Đọc ảnh lâu quá nên Forge đã dừng. Thử lại, hoặc nhập tay.");
  return failureText(err, t("Chưa đọc được ảnh."));
}

const INPUT_CLASS =
  "bg-transparent text-right t-body text-text outline-none placeholder:text-text-3";

/**
 * A thin row: no fat mass, BMR or parts, as a quick entry of the three numbers gives. (The API
 * fills in a row from a history strip by itself; one with any other field set, it refuses.)
 */
const bare = (s: InBodyDraft) =>
  s.bodyFatKg === null && s.bmrKcal === null && s.lean === null && s.fat === null;
/** The stored columns keep two decimals, so the three numbers are compared at that. */
const sameThree = (a: InBodyDraft, b: InBodyDraft) =>
  (["weightKg", "smmKg", "pbf"] as const).every(
    (k) => Math.round(a[k] * 100) === Math.round(b[k] * 100),
  );

/**
 * "Thêm kết quả InBody": a photo of the result sheet (one file field, so iOS offers the camera or
 * the library), shrunk and read by the AI, then every number in a form to check, the ones the
 * reader was unsure of first, with the older scans from the sheet's history strip to keep too.
 * "Nhập tay" opens the same form empty. Under Ẩn số the numbers read from a photo wait behind one
 * button that shows them, since checking needs them; nothing is saved unseen. With AI off for the
 * account, only "Nhập tay" is offered. Render only while open.
 */
export function InBodySheet({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { user } = useRouteContext({ from: "/_app" });
  const online = useOnline();
  const [hidden, toggleHidden] = useHiddenNumbers();
  const photo = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"pick" | "reading" | "check">("pick");
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(blankForm);
  const [fromPhoto, setFromPhoto] = useState(false);
  const [unsure, setUnsure] = useState<string[]>([]);
  const [past, setPast] = useState<InBodyPast[]>([]);
  const [keepPast, setKeepPast] = useState(true);
  // Notes on the fields wait for the first tap on Lưu.
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Set once the scan is stored: a retry after the older scans failed does not send it twice, and
  // its fields lock, so no later edit is dropped unseen.
  const [scanSaved, setScanSaved] = useState(false);
  // A row with only the three numbers stored at this time, which this sheet may replace.
  const [stub, setStub] = useState<InBodyScan | null>(null);
  const title = t("Thêm kết quả InBody");
  const result = readForm(form);
  const gated = hidden && fromPhoto;
  // The button that opened the form (or the gate's) is gone: the focus moves to what comes next.
  const intro = useRef<HTMLParagraphElement>(null);
  const shownStep = step === "check" ? (gated ? "gate" : "form") : null;
  useEffect(() => {
    if (shownStep) intro.current?.focus();
  }, [shownStep]);

  async function read(file: File) {
    setProblem(null);
    setStep("reading");
    let image: string;
    try {
      image = await downscalePhoto(file);
    } catch {
      setStep("pick");
      setProblem(t("Không mở được ảnh này. Chụp lại, hoặc chọn ảnh khác."));
      return;
    }
    try {
      const { draft, history, unsure } = await extractInBody(image);
      const at = Date.parse(draft.measuredAt);
      // The strip ends with this very scan; only the older ones are offered.
      setPast(history.filter((h) => Date.parse(h.measuredAt) !== at));
      // Older scans the reader doubts wait for the owner's own yes.
      setKeepPast(!unsure.includes("history"));
      setUnsure(unsure);
      setForm(formOf(draft));
      setFromPhoto(true);
      setStep("check");
    } catch (err) {
      setStep("pick");
      setProblem(readFailure(err));
    }
  }

  function typeIn() {
    setForm(blankForm());
    setFromPhoto(false);
    setUnsure([]);
    setPast([]);
    setProblem(null);
    setStep("check");
  }

  /**
   * After a 409, what is stored at this time: "same" when it holds this sheet's three numbers (an
   * earlier tap got through, or the sheet was read again for its older scans), a stub when it
   * holds only those three and this sheet has more, else null.
   */
  async function storedAs(draft: InBodyDraft): Promise<"same" | InBodyScan | null> {
    let stored: InBodyScan | undefined;
    try {
      stored = await scanAt(queryClient, draft.measuredAt);
    } catch {
      return null;
    }
    if (!stored) return null;
    // Before the match: a stub from a history strip holds the very numbers of the full sheet.
    if (bare(stored) && !bare(draft)) return stored;
    return sameThree(stored, draft) ? "same" : null;
  }

  async function save() {
    setChecked(true);
    setStub(null);
    const { draft } = result;
    if (!draft) {
      setSaveError(t("Kiểm tra lại các ô có ghi chú."));
      return;
    }
    setBusy(true);
    setSaveError(null);
    let saved = scanSaved;
    try {
      if (!saved) {
        try {
          await saveScan(queryClient, draft);
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 409)) throw err;
          const stored = await storedAs(draft);
          if (stored !== "same") {
            setBusy(false);
            if (stored) setStub(stored);
            else
              setSaveError(
                t("Forge đã có lần đo lúc {when}. Nếu đây là lần đo khác, sửa lại ngày giờ.", {
                  when: scanWhen(draft.measuredAt),
                }),
              );
            return;
          }
        }
        saved = true;
        setScanSaved(true);
      }
      if (keepPast && past.length > 0) await savePastScans(queryClient, past);
    } catch (err) {
      setBusy(false);
      setSaveError(
        saved
          ? failureText(err, t("Đã lưu lần đo này, nhưng chưa lưu được các lần đo trước."))
          : failureText(err, t("Chưa lưu được lần đo.")),
      );
      return;
    }
    onClose();
  }

  /** "Thay lần đo cũ bằng tờ này": the stub goes, then this sheet is saved in its place. */
  async function replace(old: InBodyScan) {
    setBusy(true);
    setStub(null);
    setSaveError(null);
    try {
      await deleteScan(queryClient, old.id);
    } catch (err) {
      setBusy(false);
      setSaveError(failureText(err, t("Chưa lưu được lần đo.")));
      return;
    }
    await save();
  }
  // Offered only while the form still holds that time.
  const offer =
    stub && result.draft && Date.parse(result.draft.measuredAt) === Date.parse(stub.measuredAt)
      ? stub
      : null;

  const isUnsure = (row: Row) =>
    idsOf(row).some((id) => unsure.some((u) => id === u || id.startsWith(`${u}.`)));
  const setValue = (id: string, value: string) =>
    setForm((f) => ({ ...f, values: { ...f.values, [id]: value } }));
  /** The note under a field once Lưu was tapped: what to fix. */
  const noteOf = (id: string) => {
    if (!checked || !result.bad.has(id)) return null;
    if (id === "measuredAt") return t("Kiểm tra lại ngày giờ đo.");
    return (form.values[id]?.trim() ?? "") === "" ? t("Cần số này.") : t("Kiểm tra lại số này.");
  };

  function renderRow(row: Row, withKind: boolean): ReactNode {
    if (row.kind === "date")
      return (
        <ListItem
          key="date"
          label
          title={<span id="inbody-date-label">{t("Ngày giờ đo")}</span>}
          footer={noteOf("measuredAt")}
          after={
            <input
              id="inbody-date"
              aria-labelledby="inbody-date-label"
              aria-invalid={noteOf("measuredAt") ? true : undefined}
              type="datetime-local"
              className={`w-auto ${INPUT_CLASS}`}
              value={form.date}
              readOnly={scanSaved}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          }
        />
      );
    if (row.kind === "device")
      return (
        <ListItem
          key="device"
          label
          title={<span id="inbody-device-label">{t("Máy đo")}</span>}
          after={
            <input
              id="inbody-device"
              aria-labelledby="inbody-device-label"
              type="text"
              maxLength={40}
              autoComplete="off"
              placeholder="InBody270"
              className={`w-32 ${INPUT_CLASS}`}
              value={form.device}
              readOnly={scanSaved}
              onChange={(e) => setForm((f) => ({ ...f, device: e.target.value }))}
            />
          }
        />
      );
    if (row.kind === "number") {
      const id = domId(row.key);
      const note = noteOf(row.key);
      return (
        <ListItem
          key={row.key}
          label
          title={
            <span id={`${id}-label`}>
              {row.unit ? `${t(row.label)} (${row.unit})` : t(row.label)}
            </span>
          }
          footer={note}
          after={
            <input
              id={id}
              aria-labelledby={`${id}-label`}
              aria-invalid={note ? true : undefined}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={`w-24 ${INPUT_CLASS}`}
              value={form.values[row.key] ?? ""}
              readOnly={scanSaved}
              onChange={(e) => setValue(row.key, e.target.value)}
            />
          }
        />
      );
    }
    // A part has two fields, so the row is no <label>: each field carries its own name, and is as
    // tall as the row (44pt to tap) while the row keeps its height.
    const full = `${t(KIND_VI[row.of])}: ${t(row.name)}`;
    const [kgId, pctId] = idsOf(row) as [string, string];
    const note = noteOf(kgId) ?? noteOf(pctId);
    const field = (id: string, unit: string) => (
      <>
        <input
          aria-label={`${full} (${unit})`}
          aria-invalid={noteOf(id) ? true : undefined}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={`-my-2 h-11 w-16 ${INPUT_CLASS}`}
          value={form.values[id] ?? ""}
          readOnly={scanSaved}
          onChange={(e) => setValue(id, e.target.value)}
        />
        <span className="t-sub text-text-2">{unit}</span>
      </>
    );
    return (
      <ListItem
        key={kgId}
        title={withKind ? full : t(row.name)}
        footer={note}
        after={
          <span className="flex items-center gap-1.5">
            {field(kgId, "kg")}
            {field(pctId, "%")}
          </span>
        }
      />
    );
  }

  const group = (id: string, heading: string, rows: Row[], withKind: boolean, foot?: string) => (
    <section key={id} aria-labelledby={`inbody-group-${id}`}>
      <h3 id={`inbody-group-${id}`} className="px-8 pt-5 t-head text-text-2">
        {heading}
      </h3>
      <List strong inset colors={SHEET_LIST} className="my-2">
        {rows.map((row) => renderRow(row, withKind))}
      </List>
      {foot && <p className="px-8 t-foot text-text">{foot}</p>}
    </section>
  );
  const first = GROUPS.flatMap((g) => g.rows).filter(isUnsure);

  return (
    <ModalSheet label={title} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <SheetTitle
          onClose={onClose}
          action={
            shownStep === "form" ? (
              <GlassButton
                prominent
                aria-label={t("Lưu lần đo")}
                disabled={busy || !online}
                onClick={() => void save()}
              >
                <CheckIcon />
              </GlassButton>
            ) : undefined
          }
        >
          {title}
        </SheetTitle>
        {step === "pick" && (
          <>
            <p className="px-4 pt-3 t-sub text-text-2">
              {t(
                "Chụp thẳng cả tờ, đủ sáng, không bị lóa. Forge đọc các số để bạn kiểm tra trước khi lưu, và không giữ lại ảnh.",
              )}
            </p>
            <Block className="space-y-3">
              {/* AI off for the account: no photo goes up only to be refused. */}
              {user.aiEnabled && (
                <input
                  ref={photo}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label={t("Ảnh tờ kết quả InBody")}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    // Cleared, so picking the same photo again still reads it.
                    e.target.value = "";
                    if (file) void read(file);
                  }}
                />
              )}
              <Button
                large
                rounded
                className="min-h-11"
                disabled={!online || !user.aiEnabled}
                onClick={() => photo.current?.click()}
              >
                {t("Chụp hoặc chọn ảnh")}
              </Button>
              <Button large rounded tonal colors={CHOICE} className="min-h-11" onClick={typeIn}>
                {t("Nhập tay")}
              </Button>
              {!user.aiEnabled && (
                <p className="t-sub text-text-2">
                  {t("AI đang tắt cho tài khoản này. Bạn vẫn nhập tay được các số trên tờ.")}
                </p>
              )}
              {!online && (
                <p className="t-sub text-text-2">{t("Cần mạng để đọc ảnh và lưu kết quả.")}</p>
              )}
              {problem && (
                <p role="alert" className="t-sub">
                  {problem}
                </p>
              )}
            </Block>
          </>
        )}
        {step === "reading" && (
          <div role="status" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <Preloader />
            <p className="t-body">{t("Đang đọc tờ kết quả…")}</p>
            <p className="t-sub text-text-2">{t("Thường mất 10–30 giây.")}</p>
          </div>
        )}
        {shownStep === "gate" && (
          <Block className="space-y-3">
            <p ref={intro} tabIndex={-1} className="t-sub text-text-2 outline-none">
              {t("Các số đang ẩn. Hiện số để so với tờ kết quả.")}
            </p>
            <Button large rounded className="min-h-11" onClick={toggleHidden}>
              {t("Hiện số để kiểm tra")}
            </Button>
          </Block>
        )}
        {shownStep === "form" && (
          <>
            <p ref={intro} tabIndex={-1} className="px-4 pt-3 t-sub text-text-2 outline-none">
              {t(
                "So từng số với tờ kết quả, sửa chỗ sai rồi bấm Lưu. Để trống số không có trên tờ.",
              )}
            </p>
            {first.length > 0 &&
              group("unsure", t("Xem lại trước: Forge chưa chắc các số này"), first, true)}
            {GROUPS.map((g) => {
              const rows = g.rows.filter((r) => !isUnsure(r));
              const foot =
                checked && g.kind && result.partial.has(g.kind)
                  ? t("Điền đủ cả 5 vùng, hoặc để trống cả nhóm.")
                  : undefined;
              return rows.length > 0 ? group(g.id, t(g.title), rows, false, foot) : null;
            })}
          </>
        )}
        {step === "check" && past.length > 0 && (
          <section aria-labelledby="inbody-group-past">
            <h3 id="inbody-group-past" className="px-8 pt-5 t-head text-text-2">
              {t("Các lần đo trước trên tờ này")}
            </h3>
            <List strong inset colors={SHEET_LIST} className="my-2">
              {past.map((p) => (
                <ListItem
                  key={p.measuredAt}
                  title={scanWhen(p.measuredAt)}
                  footer={threeNumbers(p, hidden)}
                />
              ))}
              <ListItem
                label
                title={t("Lưu cả {n} lần đo trước", { n: past.length })}
                after={
                  <Toggle
                    component="div"
                    checked={keepPast}
                    onChange={() => setKeepPast(!keepPast)}
                  />
                }
              />
            </List>
            {unsure.includes("history") && (
              <p className="px-8 t-foot text-text">
                {t("Forge chưa chắc các số này. Chỉ lưu khi đã so với tờ kết quả.")}
              </p>
            )}
          </section>
        )}
        {shownStep === "form" && (
          <Block className="space-y-3">
            <Button
              large
              rounded
              className="min-h-11"
              disabled={busy || !online}
              onClick={() => void save()}
            >
              {t("Lưu")}
            </Button>
            {!online && (
              <p className="t-sub text-text-2">{t("Cần mạng để đọc ảnh và lưu kết quả.")}</p>
            )}
            {saveError && (
              <p role="alert" className="t-sub">
                {saveError}
              </p>
            )}
            {offer && (
              <>
                <p role="alert" className="t-sub">
                  {t(
                    "Forge đã có lần đo lúc {when}, nhưng chỉ có cân nặng, cơ xương và tỉ lệ mỡ.",
                    { when: scanWhen(offer.measuredAt) },
                  )}
                </p>
                <Button
                  large
                  rounded
                  tonal
                  colors={CHOICE}
                  className="min-h-11"
                  disabled={busy || !online}
                  onClick={() => void replace(offer)}
                >
                  {t("Thay lần đo cũ bằng tờ này")}
                </Button>
              </>
            )}
          </Block>
        )}
      </div>
    </ModalSheet>
  );
}
