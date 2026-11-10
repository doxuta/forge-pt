import { EXERCISES, exerciseById } from "@forge/content";
import { isLowerPlyo } from "@forge/engine";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

afterEach(() => setLangForTest("vi"));

/** Signs in; only the login check and, when given, the owned equipment answer. */
function signIn(equipmentIds?: string[]) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    ...(equipmentIds && { "/api/equipment": [200, { equipmentIds }] }),
  });
}

/** The lifts listed, by id, read from their links. */
const listed = () =>
  [...document.querySelectorAll<HTMLAnchorElement>('a[href*="bai="]')].map(
    (a) => new URL(a.href).searchParams.get("bai") ?? "",
  );
const patterns = () => new Set(listed().map((id) => exerciseById(id)?.pattern));
const search = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Tìm bài tập" }), { target: { value } });

it("lists the whole catalog and narrows it with the Plyometrics, Core and muscle chips", async () => {
  signIn();
  renderAt("/bai-tap");
  expect(await screen.findByRole("heading", { level: 1, name: "Kho bài tập" })).toBeInTheDocument();
  expect(listed()).toHaveLength(EXERCISES.length);
  expect(screen.getByRole("region", { name: `${EXERCISES.length} bài` })).toBeInTheDocument();

  // The two chips carry exactly these words.
  const plyo = screen.getByRole("button", { name: "Plyometrics" });
  expect(plyo).toHaveTextContent(/^Plyometrics$/);
  fireEvent.click(plyo);
  expect(plyo).toHaveAttribute("aria-pressed", "true");
  expect(listed()).toEqual(expect.arrayContaining(["box-jump", "squat-jump", "pogo-hops"]));
  expect(listed()).not.toContain("barbell-back-squat");
  expect(patterns()).toEqual(new Set(["plyometric"]));

  // One chip at a time: Core replaces Plyometrics.
  const core = screen.getByRole("button", { name: "Core" });
  expect(core).toHaveTextContent(/^Core$/);
  fireEvent.click(core);
  expect(plyo).toHaveAttribute("aria-pressed", "false");
  expect(listed()).toEqual(expect.arrayContaining(["front-plank", "cable-crunch", "dead-bug"]));
  expect(patterns()).toEqual(new Set(["core"]));

  // A muscle chip: the lifts that work it first, whatever their pattern.
  fireEvent.click(screen.getByRole("button", { name: "Bắp chân" }));
  expect(listed().length).toBeGreaterThan(0);
  expect(listed().every((id) => exerciseById(id)?.primary.includes("calves"))).toBe(true);
  expect(listed()).not.toContain("front-plank");

  // A second tap clears it.
  fireEvent.click(screen.getByRole("button", { name: "Bắp chân" }));
  expect(listed()).toHaveLength(EXERCISES.length);
});

it("finds plyo, core and bụng (with or without marks) in the search box", async () => {
  signIn();
  renderAt("/bai-tap");
  await screen.findByRole("heading", { level: 1, name: "Kho bài tập" });

  search("plyo");
  expect(listed()).toEqual(expect.arrayContaining(["box-jump", "squat-jump"]));
  expect(patterns()).toEqual(new Set(["plyometric"]));

  search("core");
  expect(listed()).toEqual(expect.arrayContaining(["front-plank", "cable-crunch"]));
  expect(patterns()).toEqual(new Set(["core"]));

  search("bụng");
  expect(listed()).toEqual(expect.arrayContaining(["cable-crunch", "front-plank"]));
  expect(listed().every((id) => exerciseById(id)?.primary.includes("abs"))).toBe(true);
  search("bung");
  expect(listed()).toContain("cable-crunch");

  // Names too, and words add up.
  search("squat jump");
  expect(listed()).toContain("squat-jump");
  expect(listed()).not.toContain("box-jump");

  // A typed word starts a word, marks kept when typed: "gối" is not "ngồi", "tạ ấm" not "Plank".
  search("gối");
  expect(listed().sort()).toEqual(["captains-chair-knee-raise", "hanging-knee-raise", "tuck-jump"]);
  search("tạ ấm");
  expect(listed().every((id) => exerciseById(id)?.nameVi.includes("tạ ấm"))).toBe(true);
  expect(listed()).toContain("kettlebell-swing");
  search("goi");
  expect(listed()).toContain("tuck-jump");
  expect(listed()).not.toContain("seated-cable-row");
  // "nhảy" finds every leg jump, named so or not.
  search("nhảy");
  expect(listed()).toEqual(expect.arrayContaining(EXERCISES.filter(isLowerPlyo).map((e) => e.id)));

  search("zzz");
  expect(listed()).toEqual([]);
  expect(screen.getByText("Không có bài nào khớp.")).toBeInTheDocument();
});

it("keeps to the owned equipment, bodyweight always owned, and hides the chip offline", async () => {
  signIn(["plyo_box"]);
  renderAt("/bai-tap");
  const mine = await screen.findByRole("button", { name: "Hợp dụng cụ của tôi" });
  fireEvent.click(mine);
  expect(mine).toHaveAttribute("aria-pressed", "true");
  // The box he ticked, and lifts that need nothing.
  expect(listed()).toEqual(expect.arrayContaining(["box-jump", "squat-jump", "front-plank"]));
  expect(listed()).not.toContain("barbell-back-squat");
  expect(listed()).not.toContain("cable-crunch");
  // It adds to a chip.
  fireEvent.click(screen.getByRole("button", { name: "Core" }));
  expect(listed()).toContain("front-plank");
  expect(listed()).not.toContain("cable-crunch");
});

it("leaves the equipment chip out when the owned list cannot load", async () => {
  signIn(); // /api/equipment rejects: offline
  renderAt("/bai-tap");
  await screen.findByRole("heading", { level: 1, name: "Kho bài tập" });
  expect(screen.queryByRole("button", { name: "Hợp dụng cụ của tôi" })).not.toBeInTheDocument();
  expect(listed()).toHaveLength(EXERCISES.length);
});

it("opens a lift's guide, photos and video to read, with nothing to add it to a session", async () => {
  signIn();
  renderAt("/bai-tap");
  await screen.findByRole("heading", { level: 1, name: "Kho bài tập" });
  search("plank");
  const plank = exerciseById("front-plank");
  fireEvent.click(document.querySelector('a[href$="bai=front-plank"]') as HTMLElement);
  expect(await screen.findByRole("heading", { level: 1, name: plank?.nameVi })).toBeInTheDocument();
  const how = screen.getByRole("region", { name: "Cách làm" });
  expect(within(how).getAllByRole("listitem")).toHaveLength(plank?.cuesVi.length ?? 0);
  expect(screen.getByRole("region", { name: "An toàn" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: new RegExp(`^Mở trên YouTube – ${plank?.nameVi}`) }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Thêm|Đổi/ })).not.toBeInTheDocument();
  // Back finds the list as it was left.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await screen.findByRole("searchbox", { name: "Tìm bài tập" })).toHaveValue("plank");
  expect(listed()).toContain("front-plank");
  expect(listed().length).toBeLessThan(EXERCISES.length);
  // An unknown id falls back to the list.
  renderAt("/bai-tap?bai=khong-co");
  expect(await screen.findAllByRole("heading", { level: 1, name: "Kho bài tập" })).toHaveLength(1);
});

it("is reached from Tuần này, even with no week to show, and from Cài đặt", async () => {
  signIn(); // /api/week rejects: offline with no saved week
  const week = renderAt("/tuan-nay");
  fireEvent.click(await screen.findByRole("button", { name: "Kho bài tập" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Kho bài tập" })).toBeInTheDocument();
  week.unmount();

  renderAt("/cai-dat");
  const link = await screen.findByRole("link", { name: "Kho bài tập" });
  expect(link).toHaveAttribute("href", "/bai-tap");
  fireEvent.click(link);
  expect(await screen.findByRole("heading", { level: 1, name: "Kho bài tập" })).toBeInTheDocument();
});

it("speaks English, abs included", async () => {
  setLangForTest("en");
  signIn(["plyo_box"]);
  renderAt("/bai-tap");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Exercise library" }),
  ).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Fits my equipment" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Plyometrics" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search exercises" }), {
    target: { value: "abs" },
  });
  expect(listed()).toContain("cable-crunch");
  expect(screen.getByRole("region", { name: `${listed().length} exercises` })).toBeInTheDocument();
});

it("opens on a muscle's lifts when the 3D body sends its group", async () => {
  signIn();
  renderAt("/bai-tap?nhom=chest");
  await screen.findByRole("heading", { level: 1, name: "Kho bài tập" });
  expect(screen.getByRole("button", { name: "Ngực" })).toHaveAttribute("aria-pressed", "true");
  // Only lifts that work the chest first are listed.
  expect(listed().length).toBeGreaterThan(0);
  expect(new Set(listed())).toEqual(
    new Set(EXERCISES.filter((e) => e.primary.includes("chest")).map((e) => e.id)),
  );
});

it("ignores a group it does not know", async () => {
  signIn();
  renderAt("/bai-tap?nhom=wings");
  await screen.findByRole("heading", { level: 1, name: "Kho bài tập" });
  expect(screen.getByRole("button", { name: "Ngực" })).toHaveAttribute("aria-pressed", "false");
  expect(listed()).toHaveLength(EXERCISES.length);
});
