import { expect, it } from "vitest";
import { keepFocusOnButtons, selectNumberOnFocus } from "../src/lib/selectNumber.ts";

it("selects a number field's value on focus, and leaves text fields alone", async () => {
  selectNumberOnFocus(document);
  const num = Object.assign(document.createElement("input"), { inputMode: "decimal", value: "40" });
  const text = Object.assign(document.createElement("input"), { value: "Phở bò" });
  document.body.append(num, text);
  num.focus();
  num.setSelectionRange(0, 0); // where iOS puts the caret after the tap
  await new Promise((r) => setTimeout(r, 5));
  expect([num.selectionStart, num.selectionEnd]).toEqual([0, 2]);
  text.focus();
  text.setSelectionRange(2, 2);
  await new Promise((r) => setTimeout(r, 5));
  expect([text.selectionStart, text.selectionEnd]).toEqual([2, 2]);
});

it("keeps a typing field focused when any button is pressed, and lets other presses blur", () => {
  keepFocusOnButtons(document);
  const field = document.createElement("input");
  const button = document.createElement("button");
  const label = document.createElement("span");
  button.append(label);
  const plain = document.createElement("div");
  document.body.append(field, button, plain);
  field.focus();
  const press = (el: Element) =>
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  expect(press(label)).toBe(false); // default prevented: no blur, no slide
  expect(press(plain)).toBe(true);
});
