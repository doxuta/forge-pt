import { Sheet } from "konsta/react";
import { type ReactNode, useEffect, useRef } from "react";
import { XIcon } from "./icons.tsx";
import { GlassButton } from "./ui.tsx";

/**
 * A Konsta bottom sheet as a modal dialog: aria-modal, focus moved into it when it opens (onto the
 * `focusId` field if given, so a one-field sheet says where to type) and given back to whatever had
 * it when it closes. Render only while open.
 */
export function ModalSheet({
  label,
  onClose,
  focusId,
  children,
}: {
  label: string;
  onClose: () => void;
  focusId?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: focus once, on open.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Not React's autoFocus: a child focuses before this parent effect, which would take it back.
    (ref.current?.querySelector<HTMLElement>(`#${focusId}`) ?? ref.current)?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <Sheet
      ref={(el: HTMLElement | null) => {
        ref.current = el;
      }}
      opened
      backdrop
      onBackdropClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      colors={{ bgIos: "bg-sheet" }}
      className="focus:outline-none"
    >
      {/* The grabber: decoration only, the sheet closes on the backdrop or its × button. */}
      <div aria-hidden="true" className="mx-auto mt-1.5 h-[5px] w-9 rounded-full bg-text-3" />
      {children}
    </Sheet>
  );
}

/**
 * A sheet's top row, as Health's Add Data: a round glass × on the left (named "Đóng") and the
 * title centred in 17pt semibold, the sheet's heading. Without `onClose`, a left-aligned 22pt
 * title for a sheet that closes some other way.
 */
export function SheetTitle({ onClose, children }: { onClose?: () => void; children: ReactNode }) {
  if (!onClose) return <h2 className="px-4 pt-4 t-title2">{children}</h2>;
  return (
    <div className="grid grid-cols-[44px_1fr_44px] items-center gap-2 px-4 pt-4">
      <GlassButton aria-label="Đóng" onClick={onClose}>
        <XIcon />
      </GlassButton>
      <h2 className="text-center t-head">{children}</h2>
    </div>
  );
}
