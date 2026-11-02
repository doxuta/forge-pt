import { expect, it, vi } from "vitest";
import { keepFocusOnButtons, selectNumberOnFocus, trackKeyboard } from "../src/lib/selectNumber.ts";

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

it("tracks how far the keyboard reaches into the page", () => {
  const listeners: Record<string, () => void> = {};
  const vv = {
    height: 500,
    offsetTop: 0,
    addEventListener: (t: string, f: () => void) => {
      listeners[t] = f;
    },
  };
  const win = { visualViewport: vv, innerHeight: 800, document } as unknown as Window;
  trackKeyboard(win);
  const css = (name: string) => document.documentElement.style.getPropertyValue(name);
  expect([css("--kb"), css("--vvh")]).toEqual(["300px", "500px"]);
  vv.height = 800;
  listeners.resize?.();
  expect(css("--kb")).toBe("0px");
});

it("writes the keyboard variables only when they change, not on every viewport scroll", () => {
  const listeners: Record<string, () => void> = {};
  const vv = {
    height: 500,
    offsetTop: 0,
    addEventListener: (t: string, f: () => void) => {
      listeners[t] = f;
    },
  };
  const win = { visualViewport: vv, innerHeight: 800, document } as unknown as Window;
  const set = vi.spyOn(document.documentElement.style, "setProperty");
  trackKeyboard(win);
  expect(set).toHaveBeenCalledTimes(2);
  // A swipe fires viewport scroll all the way through; a write each time restyled the page.
  for (let i = 0; i < 20; i++) listeners.scroll?.();
  expect(set).toHaveBeenCalledTimes(2);
  vv.height = 800;
  listeners.resize?.();
  expect(set).toHaveBeenCalledTimes(4);
  set.mockRestore();
});
