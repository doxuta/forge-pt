import type { ComponentType, ReactNode } from "react";
import type { Tone } from "../ui.tsx";

/**
 * A Cài đặt section heading (h2) outside its card, as in iOS Settings: 17pt semibold, secondary,
 * aligned with the text inside the card. ponytail: Icon and tone are accepted and ignored until
 * the callers drop them.
 */
export function SectionTitle({
  id,
  children,
}: {
  /** For the section's aria-labelledby. */
  id: string;
  Icon?: ComponentType<{ className?: string }>;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <h2 id={id} className="mt-8 mb-2 px-[calc(var(--margin)+16px)] t-head text-text-2">
      {children}
    </h2>
  );
}
