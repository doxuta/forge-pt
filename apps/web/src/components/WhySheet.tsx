import { explain, explainTopic, READ_MORE, type Source } from "@forge/content";
import type { Reason } from "@forge/engine";
import { Block } from "konsta/react";
import { inLang, t } from "../lib/i18n.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

type Strength = Exclude<Source["strength"], "heuristic">;

/** Whole lines, so each is one catalog entry; read through t() at render. */
const STRENGTH_LINE: Record<Strength, string> = {
  strong: "Bằng chứng: mạnh",
  moderate: "Bằng chứng: vừa",
  weak: "Bằng chứng: yếu",
};

const sourceUrl = (s: { doi?: string; pmid?: string }) =>
  s.doi
    ? `https://doi.org/${s.doi}`
    : s.pmid
      ? `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}`
      : undefined;

/**
 * A card's text: its first sentence, the plain answer, on a line of its own; the details under it.
 * The split matches `explain`'s sentence rule.
 */
function Body({ text }: { text: string }) {
  const at = text.search(/(?<=[.!?])\s/);
  if (at < 0) return <p>{text}</p>;
  return (
    <>
      <p className="font-medium">{text.slice(0, at)}</p>
      <p>{text.slice(at + 1)}</p>
    </>
  );
}

/** Reasons that belong to one exercise; its name is shown on their cards. */
export type LabelledReasons = { label: string; reasons: Reason[] };

/**
 * Each rule + params once (keyed independently of param key order), with the names of the
 * exercises it applies to, so near-identical cards say which lift each one is about.
 */
function unique(reasons: Reason[], labelled: LabelledReasons[]) {
  const byKey = new Map<string, { reason: Reason; labels: string[] }>();
  const add = (r: Reason, label?: string) => {
    const params = Object.entries(r.params ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
    const key = JSON.stringify([r.ruleId, params]);
    const card = byKey.get(key) ?? { reason: r, labels: [] };
    if (label && !card.labels.includes(label)) card.labels.push(label);
    byKey.set(key, card);
  };
  for (const r of reasons) add(r);
  for (const l of labelled) for (const r of l.reasons) add(r, l.label);
  return byKey;
}

/**
 * The evidence cards behind a plan or a load change, duplicates shown once, in the app's language.
 * Render only while open.
 */
export function WhySheet({
  reasons,
  labelled = [],
  topics = [],
  onClose,
}: {
  reasons: Reason[];
  labelled?: LabelledReasons[];
  /** Topic card ids shown under "Đọc thêm", before the ones the rule cards link to. */
  topics?: string[];
  onClose: () => void;
}) {
  const cards = [...unique(reasons, labelled)];
  const readMore = [
    ...new Set([
      ...topics,
      // A protein ceiling (kidney disease) links no topic on eating enough protein (owner ruling).
      ...cards.flatMap(([, c]) =>
        c.reason.params?.ceiling === undefined ? (READ_MORE.get(c.reason.ruleId) ?? []) : [],
      ),
    ]),
  ].flatMap((id) => explainTopic(id) ?? []);
  return (
    <ModalSheet label={t("Tìm hiểu thêm")} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>{t("Tìm hiểu thêm")}</SheetTitle>
        <Block className="mt-3 space-y-5">
          {cards.length === 0 && readMore.length === 0 && (
            <p>{t("Không có gì thay đổi, mọi thứ vẫn theo kế hoạch.")}</p>
          )}
          {cards.map(([key, { reason, labels }]) => {
            const card = explain(reason);
            const detail = inLang(card.detailVi, card.detailEn);
            return (
              <section key={key} className="space-y-2">
                <h3 className="font-semibold">{inLang(card.titleVi, card.titleEn)}</h3>
                {labels.length > 0 && (
                  <p className="t-foot text-text-2">
                    {t("Bài: {names}", { names: labels.join(", "), n: labels.length })}
                  </p>
                )}
                <Body text={inLang(card.bodyVi, card.bodyEn)} />
                {detail && (
                  <details>
                    <summary className="min-h-11 py-2 text-ink">{t("Xem chi tiết")}</summary>
                    <p>{detail}</p>
                  </details>
                )}
                <Sources sources={card.sources} />
              </section>
            );
          })}
          {readMore.length > 0 && (
            <section className="space-y-2">
              <h2 className="t-title3">{t("Đọc thêm")}</h2>
              {readMore.map((topic) => (
                // A lone topic (e.g. opened from the library) starts open.
                <details key={topic.topicId} open={cards.length === 0 && readMore.length === 1}>
                  <summary className="min-h-11 py-2 font-semibold">
                    {inLang(topic.titleVi, topic.titleEn)}
                  </summary>
                  <div className="space-y-2">
                    <Body text={inLang(topic.bodyVi, topic.bodyEn)} />
                    <Sources sources={topic.sources} />
                  </div>
                </details>
              ))}
            </section>
          )}
        </Block>
      </div>
    </ModalSheet>
  );
}

function Sources({ sources }: { sources: Source[] }) {
  return (
    <ul className="space-y-1 t-foot">
      {sources.map((s) => {
        const url = sourceUrl(s);
        return (
          <li key={s.citation}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="text-ink">
                {inLang(s.citation, s.citationEn)}
              </a>
            ) : (
              <span>{inLang(s.citation, s.citationEn)}</span>
            )}
            {/* A rule Forge chose itself says so in its citation; no "evidence" line under it. */}
            {s.strength !== "heuristic" && (
              <span className="block text-text-2">{t(STRENGTH_LINE[s.strength])}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
