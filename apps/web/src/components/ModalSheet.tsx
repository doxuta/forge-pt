import { Sheet } from "konsta/react";
import { type ReactNode, useEffect, useRef } from "react";

/**
 * A Konsta bottom sheet as a modal dialog: aria-modal, focus moved into it when it opens and given
 * back to whatever had it when it closes. Render only while open.
 */
export function ModalSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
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
      {children}
    </Sheet>
  );
}
