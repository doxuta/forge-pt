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

/** Each rule + params once, keyed independently of param key order. */
function unique(reasons: Reason[]): Map<string, Reason> {
  const byKey = new Map<string, Reason>();
  for (const r of reasons) {
    const params = Object.entries(r.params ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
    byKey.set(JSON.stringify([r.ruleId, params]), r);
  }
  return byKey;
}

/** The evidence cards behind a plan or a load change, duplicates shown once. Render only while open. */
export function WhySheet({ reasons, onClose }: { reasons: Reason[]; onClose: () => void }) {
  const cards = [...unique(reasons)];
  return (
    <ModalSheet label="Vì sao?" onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto">
        <Block className="space-y-5">
          <h2 className="text-lg font-semibold">Vì sao?</h2>
          {cards.length === 0 && (
            <p>Không có điều chỉnh đặc biệt nào, mọi thứ theo kế hoạch thường lệ.</p>
          )}
          {cards.map(([key, r]) => {
            const card = explain(r);
            return (
              <section key={key} className="space-y-2">
                <h3 className="font-semibold">{card.titleVi}</h3>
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
