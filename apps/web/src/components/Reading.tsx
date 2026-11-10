import type { ComponentType, ReactNode } from "react";
import { t } from "../lib/i18n.ts";
import { CheckIcon, ChevronRightIcon, EyeIcon, TargetIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

/** Shape, not colour, tells the lines apart; the word is for screen readers. */
export const TONES: Record<
  "good" | "watch" | "act",
  { Icon: ComponentType<{ className?: string }>; word: string }
> = {
  good: { Icon: CheckIcon, word: "Tốt" },
  watch: { Icon: EyeIcon, word: "Nên để ý" },
  act: { Icon: TargetIcon, word: "Nên làm" },
};

/**
 * A paragraph as its sentences, cut after a full stop, "?" or "!" followed by a space. A decimal
 * ("17,1", "17.1") or a date never cuts: neither has a space after its mark.
 */
export function sentences(text: string): string[] {
  const parts = text.trim().split(/([.!?])\s+/u);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 2) out.push(`${parts[i] ?? ""}${parts[i + 1] ?? ""}`);
  return out.filter(Boolean);
}

/** What a reading's "Xem cách tính" opens: its title, how sure it is, and every sentence. */
export type ReadingDetail = { title: string; note?: string; body: string };

/** The quiet way from a short reading to its full text; `name` says whose, for screen readers. */
export function HowButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={name ? t("Xem cách tính: {name}", { name }) : t("Xem cách tính")}
      className="press-dim flex min-h-11 items-center gap-0.5 t-sub text-text-2"
      onClick={onClick}
    >
      {t("Xem cách tính")}
      <ChevronRightIcon className="size-3.5 shrink-0 text-text-3" />
    </button>
  );
}

/**
 * One reading of the body, short: a glyph for its tone, its title, how sure it is, and its first
 * sentence in the label colour. The sentences after it (the figures and how they were worked out)
 * wait behind "Xem cách tính", which hands them to `onMore`; a wall of grey text on the screen was
 * never read (critique 2026-11-11). `children` are ways to the data behind it, beside that button.
 */
export function Reading({
  tone,
  title,
  note,
  body,
  onMore,
  children,
}: {
  tone: keyof typeof TONES;
  title: string;
  /** How sure the reading is ("khá chắc"). */
  note?: string;
  body: string;
  onMore: (detail: ReadingDetail) => void;
  children?: ReactNode;
}) {
  const { Icon, word } = TONES[tone];
  const [lead, ...rest] = sentences(body);
  return (
    <li className="flex gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-text-2" />
      <div className="min-w-0 flex-1">
        <span className="sr-only">{`${t(word)}: `}</span>
        {title && <p className="t-body font-semibold">{title}</p>}
        {note && <p className="t-foot text-text-2">{note}</p>}
        {lead && <p className="mt-1 t-sub text-text">{lead}</p>}
        {(rest.length > 0 || children) && (
          // -mb-2: the 44pt targets keep their height while the rows keep their rhythm.
          <div className="-mb-2 flex flex-wrap gap-x-4">
            {rest.length > 0 && (
              <HowButton
                name={title}
                onClick={() => onMore({ title, body, ...(note && { note }) })}
              />
            )}
            {children}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * The full text of one reading or several (a card's whole reading), a sentence to a line so the
 * figures can be found again. Render only while open, outside the card it belongs to.
 */
export function ReadingSheet({
  label,
  details,
  onClose,
}: {
  label: string;
  details: ReadingDetail[];
  onClose: () => void;
}) {
  const single = details.length === 1;
  return (
    <ModalSheet label={label} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <SheetTitle onClose={onClose}>{label}</SheetTitle>
        <div className="space-y-5 px-4 pt-4">
          {details.map((d) => (
            <section key={`${d.title}|${d.body}`} className="space-y-2">
              {!single && d.title && <h3 className="t-head">{d.title}</h3>}
              {d.note && (
                <p className="t-foot text-text-2">{t("Mức chắc chắn: {note}", { note: d.note })}</p>
              )}
              {sentences(d.body).map((line) => (
                <p key={line} className="t-body">
                  {line}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </ModalSheet>
  );
}
