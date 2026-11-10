import {
  jumpText,
  MEASURE_LEAD,
  rangeText,
  repeatText,
  type Say,
  SITE_HOW_VI,
  SITE_VI,
} from "@forge/content";
import { addDays, GIRTH, needsThird, parseKg, SITES, type Site } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button, List } from "konsta/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { CheckIcon } from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { FieldRow, GlassButton, LinkRow } from "../components/ui.tsx";
import { analysisQueryOptions, type BodyAnalysisView } from "../data/analysis.ts";
import {
  bodyQueryOptions,
  deleteMeasurement,
  type MeasureResult,
  saveMeasurements,
} from "../data/body.ts";
import { failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { inLang, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { dayShort } from "../lib/today.ts";

export const Route = createFileRoute("/_app/so-do")({
  // ?vong=ankle opens on that site (Phân tích cơ thể's "measure" rows).
  validateSearch: (search: Record<string, unknown>): { vong?: Site } =>
    SITES.includes(search.vong as Site) ? { vong: search.vong as Site } : {},
  component: MeasurePage,
});

/** How the girth lines from @forge/content speak: this app's language and number format. */
const SAY: Say = { t, num: numberVi, day: dayShort };

type Texts = [string, string, string];
type Outcome =
  | { kind: "saved" }
  | { kind: "jump"; previous: { day: string | null; cm: number } }
  | { kind: "repeat" };
type Entry = { site: Site; readings: number[]; confirm?: true };

const EMPTY: Texts = ["", "", ""];
const blank = () => Object.fromEntries(SITES.map((s) => [s, EMPTY])) as Record<Site, Texts>;

/** A reading as typed ("33,5" or "33.5"), or null outside the site's range. */
const parseGirth = (site: Site, text: string) => {
  const cm = parseKg(text);
  return cm !== null && cm >= GIRTH[site].minCm && cm <= GIRTH[site].maxCm ? cm : null;
};

/**
 * What a site's fields hold: nothing, a number out of range, two readings waiting for a third,
 * or readings ready to send. Whether Lần 3 shows is decided by the pair alone, so a half-typed
 * third ("9" on the way to "91") keeps the field and waits; and Lần 3 counts only while it
 * shows, so a number left in it after the pair agrees is neither sent nor blocking.
 */
function readSite(site: Site, texts: Texts) {
  const pair = [texts[0], texts[1]].map((t) => parseGirth(site, t));
  const third = pair[0] != null && pair[1] != null && needsThird(site, pair as number[]);
  if (third) {
    const c = parseGirth(site, texts[2]);
    if (c === null) return { state: "third", pair: pair as number[] } as const;
    const readings: number[] = [...(pair as number[]), c];
    return { state: "ready", readings, third } as const;
  }
  const typed = [texts[0], texts[1]].filter((t) => t.trim() !== "");
  const readings = typed.map((t) => parseGirth(site, t));
  if (readings.length === 0) return { state: "empty" } as const;
  if (readings.some((r) => r === null)) return { state: "bad" } as const;
  return { state: "ready", readings: readings as number[], third } as const;
}

/** What a new measurement can change that the user would want to know: the headline and the picks. */
const analysisSign = ({ analysis, focus }: BodyAnalysisView) =>
  JSON.stringify([
    analysis.headline.vi,
    [...focus.muscles, ...focus.candidates, ...focus.pending].map((m) => m.muscle),
  ]);

/**
 * Cài đặt › Hồ sơ › Nhập số đo: all eleven sites on one page, each with how to measure it and two
 * readings (a third when they disagree). Any of them can be left empty; ✓ saves the rest.
 */
function MeasurePage() {
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const body = useQuery(bodyQueryOptions).data;
  const [texts, setTexts] = useState(blank);
  // A field's range message waits for blur, so typing "3" on the way to "33" stays quiet.
  const [left, setLeft] = useState<Set<string>>(() => new Set());
  const [outcome, setOutcome] = useState<Partial<Record<Site, Outcome>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The analysis before this page's first save, and the new one when the saves changed it (§12).
  useQuery(analysisQueryOptions);
  const analysisBefore = useRef<BodyAnalysisView | undefined>(undefined);
  const [changed, setChanged] = useState<BodyAnalysisView | null>(null);
  useEffect(() => {
    if (changed) document.getElementById("analysis-changed")?.scrollIntoView?.({ block: "center" });
  }, [changed]);
  const { vong } = Route.useSearch();
  useEffect(() => {
    if (!vong) return;
    document.getElementById(`${vong}-title`)?.scrollIntoView?.({ block: "start" });
    document.getElementById(`${vong}-0`)?.focus({ preventScroll: true });
  }, [vong]);

  const read = (site: Site) =>
    outcome[site]?.kind === "saved" ? ({ state: "empty" } as const) : readSite(site, texts[site]);
  const states = SITES.map((site) => ({ site, ...read(site) }));
  const ready = states.flatMap((s) =>
    s.state === "ready" && outcome[s.site]?.kind !== "jump"
      ? [{ site: s.site, readings: s.readings }]
      : [],
  );
  const blocked = states.some((s) => s.state === "bad" || s.state === "third");
  const canSave = online && !busy && ready.length > 0 && !blocked;

  /** Takes back the site's last reading (a confirmed typo), which the next one is compared with. */
  async function remove(site: Site, day: string) {
    setBusy(true);
    setError(null);
    try {
      await deleteMeasurement(queryClient, day, site);
      // Its jump question was about the reading just deleted.
      setOutcome((o) => ({ ...o, [site]: undefined }));
    } catch (err) {
      setError(failureText(err, t("Chưa xoá được số đo.")));
    } finally {
      setBusy(false);
    }
  }

  async function send(entries: Entry[]) {
    setBusy(true);
    setError(null);
    analysisBefore.current ??= queryClient.getQueryData<BodyAnalysisView>(["analysis"]);
    let results: MeasureResult[];
    try {
      results = await saveMeasurements(queryClient, entries);
    } catch (err) {
      setError(failureText(err, t("Chưa lưu được số đo.")));
      setBusy(false);
      return;
    }
    setBusy(false);
    const next = { ...outcome };
    for (const r of results)
      next[r.site] = r.saved
        ? { kind: "saved" }
        : r.reason === "jump"
          ? { kind: "jump", previous: r.previous }
          : { kind: "repeat" };
    setOutcome(next);
    // Done once every site typed is saved.
    const pending = SITES.some(
      (s) => next[s]?.kind !== "saved" && readSite(s, texts[s]).state !== "empty",
    );
    if (pending) return;
    const before = analysisBefore.current;
    const after =
      before &&
      (await queryClient.fetchQuery({ ...analysisQueryOptions, staleTime: 0 }).catch(() => null));
    if (before && after && analysisSign(after) !== analysisSign(before)) setChanged(after);
    else void navigate({ to: "/tien-do", replace: true });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLeft(new Set(SITES.flatMap((s) => [0, 1, 2].map((i) => `${s}-${i}`))));
    if (canSave) void send(ready);
  }

  const edit = (site: Site, i: number, value: string) => {
    setTexts((t) => ({ ...t, [site]: t[site].map((x, j) => (j === i ? value : x)) as Texts }));
    // A new number takes back the question about the old one.
    setOutcome((o) => ({ ...o, [site]: undefined }));
  };

  return (
    <TabPage
      title={t("Nhập số đo")}
      back
      save={
        <GlassButton
          prominent
          type="submit"
          form="measure-form"
          aria-label={t("Lưu số đo")}
          disabled={!canSave}
        >
          <CheckIcon />
        </GlassButton>
      }
    >
      <p className="px-[calc(var(--margin)+16px)] pt-2 t-sub text-text-2">{t(MEASURE_LEAD)}</p>
      {changed && (
        <div id="analysis-changed" role="status">
          <LinkRow className="mt-3" onClick={() => void navigate({ to: "/phan-tich" })}>
            <span className="block">{t("Phân tích cơ thể vừa đổi")}</span>
            <span className="block t-foot text-text-2">
              {inLang(changed.analysis.headline.vi, changed.analysis.headline.en)}
            </span>
          </LinkRow>
        </div>
      )}
      <form id="measure-form" onSubmit={onSubmit} noValidate>
        {states.map((s) => {
          const { site } = s;
          const done = outcome[site];
          const last = body?.series[site].at(-1);
          const showThird = s.state === "third" || (s.state === "ready" && s.third);
          const titleId = `${site}-title`;
          return (
            <section key={site} aria-labelledby={titleId}>
              {/* The site's name leads in the label colour; "Lần 1", "Lần 2" under it are quiet.
                  (It was the other way round: a grey name over bright repeated labels.) */}
              <h2 id={titleId} className="px-[calc(var(--margin)+16px)] pt-8 t-head text-text">
                {t(SITE_VI[site])}
              </h2>
              <p className="mt-1 px-[calc(var(--margin)+16px)] t-foot text-text-2">
                {t(SITE_HOW_VI[site])}
              </p>
              {done?.kind === "saved" ? (
                <p className="mt-2 px-[calc(var(--margin)+16px)] t-sub">{t("Đã lưu.")}</p>
              ) : (
                <>
                  <List strong inset className="mt-2 mb-0!">
                    {(showThird ? [0, 1, 2] : [0, 1]).map((i) => (
                      <FieldRow
                        key={i}
                        id={`${site}-${i}`}
                        label={t("Lần {n}", { n: i + 1 })}
                        unit="cm"
                        quiet
                        // The user's own last reading, or a dash: never a made-up figure. The
                        // example set ("92", "82,5", "95") was the same for everyone and read as
                        // wrong values already filled in. Ẩn số keeps the last reading out.
                        placeholder={last && !hidden ? numberVi(last.cm) : "—"}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={texts[site][i]}
                        onBlur={() => setLeft((l) => new Set(l).add(`${site}-${i}`))}
                        onChange={(e) => edit(site, i, e.target.value)}
                      />
                    ))}
                  </List>
                  <SiteNote
                    site={site}
                    badRange={(showThird ? [0, 1, 2] : [0, 1]).some(
                      (i) =>
                        left.has(`${site}-${i}`) &&
                        texts[site][i].trim() !== "" &&
                        parseGirth(site, texts[site][i]) === null,
                    )}
                    third={s.state === "third" ? s.pair : null}
                    outcome={done}
                    hidden={hidden}
                    last={last}
                    // Today and the 6 days before, as the server allows.
                    onDelete={
                      body && last && last.day >= addDays(body.today, -6)
                        ? () => void remove(site, last.day)
                        : null
                    }
                    busy={busy}
                    readings={s.state === "ready" ? s.readings : null}
                    onConfirm={(readings) => void send([{ site, readings, confirm: true }])}
                    onAgain={() => {
                      setTexts((t) => ({ ...t, [site]: EMPTY }));
                      setOutcome((o) => ({ ...o, [site]: undefined }));
                    }}
                  />
                </>
              )}
            </section>
          );
        })}
        <div className="mt-6 space-y-2 px-[calc(var(--margin)+16px)] t-foot text-text-2">
          {!online && <p>{t("Cần mạng để lưu số đo.")}</p>}
          {error && <p role="alert">{error}</p>}
          {body && (
            <p>
              {body.cadenceDays === 7
                ? t("Forge nhắc đo mỗi tuần; đổi ở Cài đặt › Hồ sơ.")
                : t("Forge nhắc đo mỗi 3 ngày; đổi ở Cài đặt › Hồ sơ.")}
            </p>
          )}
        </div>
      </form>
    </TabPage>
  );
}

/** Under a site's fields: what is wrong with them, the question about a jump, the last reading. */
function SiteNote({
  site,
  badRange,
  third,
  outcome,
  hidden,
  last,
  onDelete,
  busy,
  readings,
  onConfirm,
  onAgain,
}: {
  site: Site;
  /** A field left with a number out of the site's range. */
  badRange: boolean;
  /** Two readings waiting for a third. */
  third: number[] | null;
  outcome: Outcome | undefined;
  hidden: boolean;
  last: { day: string; cm: number } | undefined;
  /** Deletes `last`; null when it is too old to delete. */
  onDelete: (() => void) | null;
  busy: boolean;
  readings: number[] | null;
  onConfirm: (readings: number[]) => void;
  onAgain: () => void;
}) {
  // The last reading whose "Xoá" was tapped: deleted only after the question.
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-2 space-y-2 px-[calc(var(--margin)+16px)] t-foot text-text-2">
      {badRange && (
        <p role="alert" className="text-text">
          {rangeText(site, SAY)}
        </p>
      )}
      {third && <p className="text-text">{repeatText(site, third, SAY)}</p>}
      {outcome?.kind === "repeat" && readings && (
        <p className="text-text">{repeatText(site, readings, SAY)}</p>
      )}
      {outcome?.kind === "jump" && readings && (
        <div className="space-y-2">
          <p className="t-sub text-text">{jumpText(site, outcome.previous, hidden, SAY)}</p>
          <div className="flex gap-3">
            <Button
              rounded
              type="button"
              className="min-h-11"
              disabled={busy}
              onClick={() => onConfirm(readings)}
            >
              {t("Đúng, lưu số này")}
            </Button>
            <Button rounded clear type="button" className="min-h-11" onClick={onAgain}>
              {t("Đo lại")}
            </Button>
          </div>
        </div>
      )}
      {last && (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1">
            {hidden
              ? t("Lần trước {day}", { day: dayShort(last.day) })
              : t("Lần trước {cm} cm · {day}", { cm: numberVi(last.cm), day: dayShort(last.day) })}
          </p>
          {onDelete && !asking && (
            <button
              type="button"
              className="press-dim -my-2.5 min-h-11 shrink-0 px-1 text-destructive disabled:text-text-3"
              aria-label={t("Xoá số đo ngày {day}", { day: dayShort(last.day) })}
              disabled={busy}
              onClick={() => setAsking(true)}
            >
              {t("Xoá")}
            </button>
          )}
        </div>
      )}
      {last && onDelete && asking && (
        <div className="space-y-2">
          <p className="t-sub text-text">
            {t("Xoá số đo ngày {day}? Lần đo sau sẽ so với số trước nó.", {
              day: dayShort(last.day),
            })}
          </p>
          <div className="flex gap-3">
            <Button
              rounded
              type="button"
              className="min-h-11"
              disabled={busy}
              onClick={() => {
                setAsking(false);
                onDelete();
              }}
            >
              {t("Xoá số đo")}
            </Button>
            <Button
              rounded
              clear
              type="button"
              className="min-h-11"
              onClick={() => setAsking(false)}
            >
              {t("Huỷ")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
