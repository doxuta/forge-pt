import { Sheet } from "konsta/react";
import { createContext, type ReactNode, useContext, useEffect, useRef } from "react";
import { t } from "../lib/i18n.ts";
import { XIcon } from "./icons.tsx";
import { GlassButton } from "./ui.tsx";

const InSheet = createContext(false);

/** True inside a ModalSheet: its lists sit on the sheet colour, so they need the sheet's card. */
export const useInSheet = () => useContext(InSheet);

/** Colours for a Konsta List inside a sheet: a card that stands out from the sheet in both themes. */
export const SHEET_LIST = { strongBgIos: "bg-sheet-card" };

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
      // iOS scrolled the window for the keyboard; a field removed while focused fires no focusout
      // (main.tsx's reset), so the top bar stayed half off screen after the sheet closed.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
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
      // Konsta hangs the sheet from top: 100% (then lifts it by its height): moving that line up by
      // the keyboard keeps the sheet above it, not behind it (lib/selectNumber.ts keeps --kb).
      style={{ top: "calc(100% - var(--kb, 0px))" }}
    >
      {/* The grabber: decoration only, the sheet closes on the backdrop or its × button. */}
      <div aria-hidden="true" className="mx-auto mt-1.5 h-[5px] w-9 rounded-full bg-text-3" />
      <InSheet.Provider value>{children}</InSheet.Provider>
    </Sheet>
  );
}

/**
 * A sheet's top row, as Health's Add Data: a round glass × on the left (named "Đóng") and the
 * title centred in 17pt semibold, the sheet's heading. Without `onClose`, a left-aligned 22pt
 * title for a sheet that closes some other way.
 */
export function SheetTitle({
  onClose,
  action,
  children,
}: {
  onClose?: () => void;
  /** A glass control on the right (the ✓ that saves); an empty cell keeps the title centred. */
  action?: ReactNode;
  children: ReactNode;
}) {
  if (!onClose) return <h2 className="px-4 pt-4 t-title2">{children}</h2>;
  return (
    <div className="grid grid-cols-[44px_1fr_44px] items-center gap-2 px-4 pt-4">
      <GlassButton aria-label={t("Đóng")} onClick={onClose}>
        <XIcon />
      </GlassButton>
      <h2 className="text-center t-head">{children}</h2>
      {action ?? <span aria-hidden="true" />}
    </div>
  );
}
