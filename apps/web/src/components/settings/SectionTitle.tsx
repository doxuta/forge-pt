import { BlockTitle } from "konsta/react";
import type { ComponentType, ReactNode } from "react";

/**
 * A Cài đặt section heading (h2): a white glyph on a coloured tile, then the name, as in iOS
 * Settings. The name alone labels the section; the tile is decoration.
 */
export function SectionTitle({
  id,
  Icon,
  tile,
  children,
}: {
  /** For the section's aria-labelledby. */
  id: string;
  Icon: ComponentType<{ className?: string }>;
  /** Tile background, dark enough for the white glyph (all 4.5:1 or more). */
  tile: string;
  children: ReactNode;
}) {
  return (
    <BlockTitle component="h2" id={id} medium>
      <span className="flex items-center gap-3">
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-[9px] text-white ${tile}`}
        >
          <Icon className="size-5" />
        </span>
        {children}
      </span>
    </BlockTitle>
  );
}
