import { MUSCLE_VI, SITE_SHORT_VI } from "@forge/content";
import type {
  BodyAction,
  BodyAnalysis,
  BodyFinding,
  FindingArea,
  ProgressView,
  Reason,
} from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRightIcon, EyeIcon, EyeOffIcon } from "../components/icons.tsx";
import { TONES } from "../components/inbody/InBodyCards.tsx";
import { SleepSheet } from "../components/SleepSheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { GlassButton, LinkRow, Panel, Section } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { analysisQueryOptions, type BodyAnalysisView } from "../data/analysis.ts";
import { ApiError, failureText } from "../lib/api.ts";
import { shown, useHiddenNumbers, whyReasons, withoutNumbers } from "../lib/hideNumbers.ts";
import { inLang, t } from "../lib/i18n.ts";
import { formatSigned, numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";

export const Route = createFileRoute("/_app/phan-tich")({ component: AnalysisPage });

/** A card of a section, as on Tiến độ: the card colour, 24px corners, 16px padding. */
const CARD = "mx-[var(--margin)] rounded-3xl bg-card p-4";

const CONFIDENCE: Record<BodyFinding["confidence"], string> = {
  high: "chắc",
  medium: "khá chắc",
  low: "có thể",
};

/** The server's Vietnamese/English pair in the current language, its figures dropped under Ẩn số. */
const say = (text: { vi: string; en: string }, hidden: boolean) => {
  const line = inLang(text.vi, text.en);
  return hidden ? withoutNumbers(line) : line;
};

/** The cards behind some findings, one per rule, for a section's learn-more row. */
const reasonsOf = (findings: BodyFinding[]): Reason[] => [
  ...new Map(findings.map((f) => [f.reason.ruleId, f.reason])).values(),
];

/**
 * Phân tích cơ thể (addendum §12): every body source read together. Wave 1 shows the summary, the
 * frame and ceilings, muscle and fat, balance, the change between scans and what to measure next;
 * priorities (block 2) and why muscle is not coming yet (block 7) arrive with the later waves.
 */
function AnalysisPage() {
  const online = useOnline();
  const [hidden, toggleHidden] = useHiddenNumbers();
  const { data, isError, error } = useQuery(analysisQueryOptions);
  return (
    <TabPage
      title={t("Phân tích cơ thể")}
      back
      actions={
        <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {data ? (
        <Analysis view={data} hidden={hidden} />
      ) : !online || (isError && !(error instanceof ApiError)) ? (
        <Panel>{t("Cần mạng để xem phân tích cơ thể.")}</Panel>
      ) : isError ? (
        <Panel>{failureText(error, t("Không tải được phân tích cơ thể."))}</Panel>
      ) : (
        <Panel role="status">{t("Đang tải…")}</Panel>
      )}
    </TabPage>
  );
}

function Analysis({ view, hidden }: { view: BodyAnalysisView; hidden: boolean }) {
  const { analysis: a } = view;
  const [why, setWhy] = useState<Reason[] | null>(null);
  const of = (...areas: FindingArea[]) => a.findings.filter((f) => areas.includes(f.area));
  const potentialSites = new Set(a.potential.map((p) => `potential.${p.site}`));
  const frame = of("frame");
  const ceiling = of("potential");
  const mass = of("mass");
  const balance = of("balance");
  const change = of("change");
  const learn = (findings: BodyFinding[], label: string) =>
    findings.length > 0 && (
      <LinkRow className="mt-3" onClick={() => setWhy(reasonsOf(findings))}>
        {t(label)}
      </LinkRow>
    );
  return (
    <>
      <Summary a={a} focus={view.focus} />
      {(frame.length > 0 || ceiling.length > 0) && (
        <Section id="phan-tich-khung" title={t("Khung xương và mức tối đa")}>
          <div className={`${CARD} space-y-4`}>
            <Findings findings={frame} hidden={hidden} />
            {a.potential.map((p) => (
              <Ceiling
                key={p.site}
                p={p}
                finding={ceiling.find((f) => f.id === `potential.${p.site}`)}
                hidden={hidden}
              />
            ))}
            <Findings findings={ceiling.filter((f) => !potentialSites.has(f.id))} hidden={hidden} />
          </div>
          {learn([...frame, ...ceiling], "Tìm hiểu thêm về khung xương và mức tối đa")}
        </Section>
      )}
      {a.mass && (
        <Section id="phan-tich-co-mo" title={t("Lượng cơ và mỡ")}>
          <div className={`${CARD} space-y-4`}>
            <FfmiBand pctile={a.mass.ffmiPctile} hidden={hidden} />
            <Findings findings={mass} hidden={hidden} />
          </div>
          {learn(mass, "Tìm hiểu thêm về lượng cơ")}
        </Section>
      )}
      {balance.length > 0 && (
        <Section id="phan-tich-can-doi" title={t("Cân đối")}>
          <div className={CARD}>
            <Findings findings={balance} hidden={hidden} />
          </div>
          {learn(balance, "Cách Forge tìm nhóm cơ đang kém")}
        </Section>
      )}
      {a.change && (
        <Section id="phan-tich-thay-doi" title={t("Thay đổi giữa hai lần InBody")}>
          <div className={`${CARD} space-y-4`}>
            <Findings findings={change} hidden={hidden} />
            <ChangeTable change={a.change} hidden={hidden} />
          </div>
          {learn(change, "Cách Forge so hai lần đo InBody")}
        </Section>
      )}
      <Missing items={a.missing} />
      {why && (
        <WhySheet reasons={whyReasons(why, hidden)} topics={[]} onClose={() => setWhy(null)} />
      )}
    </>
  );
}

/** Block 1: the headline (never a digit), the priorities applied, and Forge's suggestions. */
function Summary({ a, focus }: { a: BodyAnalysis; focus: BodyAnalysisView["focus"] }) {
  const names = (ms: string[]) => ms.map((m) => t(MUSCLE_VI[m as keyof typeof MUSCLE_VI]));
  const list = (ms: string[]) => {
    const s = names(ms).join(", ");
    return s.charAt(0).toLocaleUpperCase() + s.slice(1);
  };
  const suggested = focus.candidates.map((c) => c.muscle);
  const waiting = focus.pending.filter((p) => p.needs.includes("ankle")).map((p) => p.muscle);
  return (
    <Section id="phan-tich-tom-tat" title={t("Tóm tắt")}>
      <div className={CARD}>
        <p className="t-title3">{inLang(a.headline.vi, a.headline.en)}</p>
        {/* Wave 1 applies no priority yet; block 2 and its sheet arrive with the enforcement. */}
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("Nhóm ưu tiên")}>
          <li className="rounded-full bg-fill-2 px-3 py-1 t-sub text-text-2">
            {t("Chưa có nhóm ưu tiên")}
          </li>
        </ul>
        {suggested.length > 0 && (
          <p className="mt-3 t-sub text-text-2">
            {t("Forge gợi ý: {muscles}.", { muscles: list(suggested) })}
          </p>
        )}
        {waiting.length > 0 && (
          <p className="mt-1 t-sub text-text-2">
            {t("Chờ đo cổ chân: {muscles}.", { muscles: list(waiting) })}
          </p>
        )}
      </div>
    </Section>
  );
}

/** Findings as Hồ sơ InBody's reading lists them: a glyph per tone, the title, then the sentences. */
function Findings({ findings, hidden }: { findings: BodyFinding[]; hidden: boolean }) {
  if (findings.length === 0) return null;
  return (
    <ul className="space-y-3">
      {findings.map((f) => (
        <FindingRow key={f.id} f={f} hidden={hidden} />
      ))}
    </ul>
  );
}

function FindingRow({ f, hidden }: { f: BodyFinding; hidden: boolean }) {
  const { Icon, word } = TONES[f.tone];
  const body = say(f.body, hidden);
  return (
    <li className="flex gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-text-2" />
      <div className="min-w-0">
        <span className="sr-only">{`${t(word)}: `}</span>
        <p className="t-body font-semibold">{inLang(f.title.vi, f.title.en)}</p>
        <p className="t-foot text-text-2">{t(CONFIDENCE[f.confidence])}</p>
        {body && <p className="mt-1 t-sub text-text-2">{body}</p>}
      </div>
    </li>
  );
}

type Potential = BodyAnalysis["potential"][number];
const pctText = (pct: number | [number, number]) =>
  typeof pct === "number" ? `${numberVi(pct)}%` : `${numberVi(pct[0])}–${numberVi(pct[1])}%`;

/**
 * One site against its ceiling: a bar from 0 to 100 % with ticks at 90 and 95 % (the model and
 * lifetime marks), the range faded when the ankle is estimated. Ẩn số keeps the ticks only.
 */
function Ceiling({
  p,
  finding,
  hidden,
}: {
  p: Potential;
  finding: BodyFinding | undefined;
  hidden: boolean;
}) {
  const name = t(SITE_SHORT_VI[p.site]);
  if (p.pct === null)
    return (
      <p className="t-sub text-text-2">
        {t("{site}: chưa đo", { site: name })}
        {p.estimated && ` · ${t("cần cổ chân để tính mức tối đa")}`}
      </p>
    );
  const [low, high] = typeof p.pct === "number" ? [p.pct, p.pct] : p.pct;
  const clamp = (x: number) => Math.min(Math.max(x, 0), 100);
  const text = pctText(p.pct);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 t-sub">
        <span className="font-semibold">
          {finding ? inLang(finding.title.vi, finding.title.en) : name}
        </span>
        <span className="num shrink-0 font-semibold text-body-text">{shown(text, hidden)}</span>
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot draw the 90 and 95 % marks or the faded range inside it. */}
      <div
        role="meter"
        aria-label={t("{site} so với mức tối đa", { site: name })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hidden ? undefined : Math.round((low + high) / 2)}
        aria-valuetext={hidden ? t("Đã ẩn số") : text}
        className="relative mt-2 h-2 rounded-full bg-fill"
      >
        {!hidden && (
          <>
            <div
              data-fill
              className="absolute inset-y-0 left-0 rounded-full bg-body"
              style={{ width: `${clamp(low)}%` }}
            />
            {high > low && (
              <div
                data-range
                className="absolute inset-y-0 rounded-full bg-body/35"
                style={{ left: `${clamp(low)}%`, width: `${clamp(high) - clamp(low)}%` }}
              />
            )}
          </>
        )}
        {[90, 95].map((x) => (
          <div
            key={x}
            data-tick={x}
            className="absolute -inset-y-1 w-0.5 rounded-full bg-text-2"
            style={{ left: `${x}%` }}
          />
        ))}
      </div>
      <p className="mt-1 t-foot text-text-2">
        {[
          p.estimated && t("ước tính: chưa đo cổ chân"),
          p.fatInflated === "high" && t("đang tính cả mỡ"),
          p.fatInflated === "unknown" && t("có thể tính cả mỡ"),
          t("vạch: 90% và 95% mức tối đa"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {finding && <p className="mt-1 t-sub text-text-2">{say(finding.body, hidden)}</p>}
    </div>
  );
}

/** Where the lean-mass index sits among people of the same sex and age (P5 to P95). */
function FfmiBand({
  pctile,
  hidden,
}: {
  pctile: NonNullable<BodyAnalysis["mass"]>["ffmiPctile"];
  hidden: boolean;
}) {
  if (pctile === null) return null;
  const at = pctile === "<5" ? 5 : pctile === ">95" ? 95 : pctile;
  // P5..P95 spread over the whole bar.
  const left = ((Math.min(Math.max(at, 5), 95) - 5) / 90) * 100;
  const text =
    pctile === "<5"
      ? t("thấp hơn 95% người cùng tuổi")
      : pctile === ">95"
        ? t("nhóm 5% cao nhất")
        : t("cao hơn khoảng {pct}% người cùng tuổi", { pct: numberVi(Math.round(pctile)) });
  return (
    <div>
      <p className="t-sub font-semibold">{t("Chỉ số khối nạc (FFMI)")}</p>
      {/* biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot draw the quartile marks and the dot inside it. */}
      <div
        role="meter"
        aria-label={t("Chỉ số khối nạc so với người cùng tuổi")}
        aria-valuemin={5}
        aria-valuemax={95}
        aria-valuenow={hidden ? undefined : Math.round(at)}
        aria-valuetext={hidden ? t("Đã ẩn số") : text}
        className="relative mt-2 h-2 rounded-full bg-fill"
      >
        {[25, 50, 75].map((x) => (
          <div
            key={x}
            className="absolute -inset-y-1 w-0.5 rounded-full bg-text-3"
            style={{ left: `${((x - 5) / 90) * 100}%` }}
          />
        ))}
        {!hidden && (
          <div
            data-marker
            className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-2 border-card bg-body"
            style={{ left: `${left}%` }}
          />
        )}
      </div>
      <p className="mt-2 flex justify-between t-foot text-text-2">
        <span>{t("Thấp")}</span>
        <span>{t("Giữa")}</span>
        <span>{t("Cao")}</span>
      </p>
    </div>
  );
}

const METRIC: Record<
  NonNullable<BodyAnalysis["change"]>["metrics"][number]["key"],
  [string, string]
> = {
  smm: ["Cơ xương", "kg"],
  ffm: ["Khối nạc", "kg"],
  fm: ["Mỡ cơ thể", "kg"],
  pbf: ["Tỉ lệ mỡ", "điểm"],
  weight: ["Cân nặng", "kg"],
};
const LEVEL = {
  beyond: "vượt sai số máy",
  possible: "có thể",
  none: "trong sai số máy",
} as const;

/** Block 6: each metric's change with how far it stands from the scale's error, then the energy. */
function ChangeTable({
  change,
  hidden,
}: {
  change: NonNullable<BodyAnalysis["change"]>;
  hidden: boolean;
}) {
  return (
    <div>
      <table className="w-full">
        <thead className="t-foot text-text-2">
          <tr>
            <th scope="col" className="pb-1 text-left font-normal">
              {t("Chỉ số")}
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              {t("Thay đổi")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {change.metrics.map((m) => {
            const [label, unit] = METRIC[m.key];
            return (
              <tr key={m.key}>
                <th scope="row" className="py-2 text-left align-top t-sub font-semibold">
                  {t(label)}
                </th>
                <td className="num py-2 text-right align-top">
                  <span className="block t-sub font-semibold text-body-text">
                    {`${shown(formatSigned(m.delta), hidden)} ${t(unit)}`}
                  </span>
                  {m.key !== "weight" && (
                    <span className="block t-foot text-text-2">{t(LEVEL[m.level])}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {change.energyKcalPerDay !== null && (
        <p className="mt-3 t-sub text-text-2">
          {t("Năng lượng tích trữ: khoảng {kcal} kcal/ngày.", {
            kcal: shown(formatSigned(Math.round(change.energyKcalPerDay)), hidden),
          })}
        </p>
      )}
    </div>
  );
}

/** Block 8: what to measure or log next, each one a way straight to it. */
function Missing({ items }: { items: BodyAnalysis["missing"] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sleeping, setSleeping] = useState(false);
  if (items.length === 0) return null;
  const run = (action: BodyAction) => {
    if (action.kind === "measure")
      void navigate({ to: "/so-do", search: { vong: action.sites[0] } });
    else if (action.kind === "rescan") void navigate({ to: "/inbody", search: { them: 1 } });
    else if (action.kind === "weighIn") void navigate({ to: "/", search: { ghi: "can-nang" } });
    else if (action.kind === "logSleep") setSleeping(true);
    // The meal sheet belongs to Hôm nay.
    else void navigate({ to: "/", search: { ghi: "an" } });
  };
  // The last logged night from Tiến độ's cached data, as LogMenu starts its picker.
  const last = queryClient.getQueryData<ProgressView>(["progress"])?.sleep[0] ?? null;
  return (
    <Section id="phan-tich-can-do" title={t("Cần đo, ghi thêm")}>
      {/* Not body numbers: what to do and when, so Ẩn số leaves these whole. */}
      <div className="rows">
        {items.map((m) => (
          <div key={m.id}>
            <button type="button" className="row min-h-11 text-ink" onClick={() => run(m.action)}>
              <span className="min-w-0 flex-1 t-sub">{inLang(m.text.vi, m.text.en)}</span>
              <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
            </button>
          </div>
        ))}
      </div>
      {sleeping && <SleepSheet last={last} onClose={() => setSleeping(false)} />}
    </Section>
  );
}
