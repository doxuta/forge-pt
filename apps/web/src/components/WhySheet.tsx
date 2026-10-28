import { explain } from "@forge/content";
import type { Reason } from "@forge/engine";
import { Block, Button } from "konsta/react";
import { ModalSheet } from "./ModalSheet.tsx";

type Strength = ReturnType<typeof explain>["sources"][number]["strength"];

const STRENGTH_VI: Record<Strength, string> = {
  strong: "mạnh",
  moderate: "vừa",
  weak: "yếu",
  heuristic: "quy ước tự đặt",
};

const sourceUrl = (s: { doi?: string; pmid?: string }) =>
  s.doi
    ? `https://doi.org/${s.doi}`
    : s.pmid
      ? `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}`
      : undefined;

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

/** The evidence cards behind a plan or a load change, duplicates shown once. Render only while open. */
export function WhySheet({
  reasons,
  labelled = [],
  onClose,
}: {
  reasons: Reason[];
  labelled?: LabelledReasons[];
  onClose: () => void;
}) {
  const cards = [...unique(reasons, labelled)];
  return (
    <ModalSheet label="Vì sao?" onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto">
        <Block className="space-y-5">
          <h2 className="text-lg font-semibold">Vì sao?</h2>
          {cards.length === 0 && (
            <p>Không có điều chỉnh đặc biệt nào, mọi thứ theo kế hoạch thường lệ.</p>
          )}
          {cards.map(([key, { reason, labels }]) => {
            const card = explain(reason);
            return (
              <section key={key} className="space-y-2">
                <h3 className="font-semibold">{card.titleVi}</h3>
                {labels.length > 0 && (
                  <p className="text-sm opacity-70">{`Bài: ${labels.join(", ")}`}</p>
                )}
                <p>{card.bodyVi}</p>
                <ul className="space-y-1 text-sm">
                  {card.sources.map((s) => {
                    const url = sourceUrl(s);
                    return (
                      <li key={s.citation}>
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent underline"
                          >
                            {s.citation}
                          </a>
                        ) : (
                          <span>{s.citation}</span>
                        )}
                        <span className="block opacity-70">{`Bằng chứng: ${STRENGTH_VI[s.strength]}`}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          <Button clear onClick={onClose}>
            Đóng
          </Button>
        </Block>
      </div>
    </ModalSheet>
  );
}
