import { Sheet } from "konsta/react";
import { type ReactNode, useEffect, useRef } from "react";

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
      className="outline-none"
    >
      {/* The grabber: decoration only, the sheet closes on the backdrop or its Đóng. */}
      <div aria-hidden="true" className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-text-2/40" />
      {children}
    </Sheet>
  );
}

/** A sheet's title: 22/28 bold, the sheet's heading. */
export function SheetTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-4 pt-4 text-[22px] leading-7 font-bold">{children}</h2>;
}
