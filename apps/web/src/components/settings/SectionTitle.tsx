import { BlockTitle } from "konsta/react";
import type { ComponentType, ReactNode } from "react";
import { IconTile, type Tone } from "../ui.tsx";

/**
 * A Cài đặt section heading (h2): a white glyph on a coloured tile, then the name, as in iOS
 * Settings. The name alone labels the section; the tile is decoration.
 */
export function SectionTitle({
  id,
  Icon,
  tone,
  children,
}: {
  /** For the section's aria-labelledby. */
  id: string;
  Icon: ComponentType<{ className?: string }>;
  tone: Tone;
  children: ReactNode;
}) {
  return (
    <BlockTitle component="h2" id={id} medium>
      <span className="flex items-center gap-3 text-[20px] leading-[25px] font-bold">
        <IconTile Icon={Icon} tone={tone} />
        {children}
      </span>
    </BlockTitle>
  );
}
