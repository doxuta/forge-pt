/**
 * A number field selects its whole value when it gets focus, so typing replaces it ("40" → "42"
 * in two taps). iOS puts the caret where the finger landed, often before the number, and moves
 * it there after the focus event: the select waits a tick. Text fields keep the caret.
 */
export function selectNumberOnFocus(doc: Document): void {
  doc.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement)) return;
    if (el.inputMode !== "decimal" && el.inputMode !== "numeric" && el.type !== "number") return;
    setTimeout(() => {
      if (doc.activeElement === el && el.value !== "") el.setSelectionRange(0, el.value.length);
    }, 0);
  });
}
