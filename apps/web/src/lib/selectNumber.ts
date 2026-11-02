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

/**
 * Pressing a button while a field has the keyboard up keeps the focus where it is. On iOS the blur
 * closes the keyboard, the sheet slides down under the finger and the click lands beside the
 * button, so it took a second tap ("Áp dụng", "Lưu", "Xong hiệp"). The click itself still fires.
 */
export function keepFocusOnButtons(doc: Document): void {
  doc.addEventListener("mousedown", (e) => {
    const field = doc.activeElement;
    const typing =
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement &&
        !["checkbox", "radio", "button", "submit"].includes(field.type));
    if (typing && e.target instanceof Element && e.target.closest("button")) e.preventDefault();
  });
}
