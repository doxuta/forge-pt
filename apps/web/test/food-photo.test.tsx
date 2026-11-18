import type { FoodParse } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

// jsdom can neither decode a photo nor draw on a canvas.
vi.mock("../src/data/inbody.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data/inbody.ts")>()),
  downscalePhoto: vi.fn(async () => "data:image/jpeg;base64,QUJD"),
}));

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };
const PARSE: FoodParse = {
  source: "ai",
  items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
  estimates: [
    {
      name: "Nước sâm bí đao nhà nấu",
      portion: "1 ly ~300 ml",
      quantity: 1,
      kcal: 5,
      proteinG: 0,
      fatG: 0,
      carbG: 1,
    },
  ],
};

type Reply = [number, unknown] | ((init?: RequestInit) => [number, unknown]);
async function openSheet(routes: Record<string, Reply>) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/food/today": [
      200,
      {
        day: "2026-11-18",
        items: [],
        totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false },
      },
    ],
    "/api/food/recent": [200, { items: [] }],
    "/api/food/mine": [200, { items: [] }],
    ...routes,
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Ghi" }));
  const menu = await screen.findByRole("dialog", { name: "Ghi" });
  fireEvent.click(within(menu).getByRole("button", { name: "Ghi bữa ăn" }));
  const sheet = await screen.findByRole("dialog", { name: "Ghi bữa ăn" });
  // Live once the dish store has loaded.
  const pick = (await within(sheet).findByLabelText("Chụp ảnh bữa ăn")) as HTMLInputElement;
  await waitFor(() => expect(pick).toBeEnabled());
  const photograph = () =>
    fireEvent.change(pick, {
      target: { files: [new File(["x"], "meal.heic", { type: "image/heic" })] },
    });
  return { fetchMock, sheet, photograph };
}

it("puts what the AI saw in the text field and lists its dishes unticked", async () => {
  const { fetchMock, sheet, photograph } = await openSheet({
    "/api/food/photo": [200, { text: "1 tô phở bò, 1 ly trà đá" }],
    "/api/food/parse": [200, PARSE],
  });
  photograph();
  expect(await within(sheet).findByDisplayValue("1 tô phở bò, 1 ly trà đá")).toBeInTheDocument();
  const pho = await within(sheet).findByRole("checkbox", { name: "Phở bò" });
  const tea = await within(sheet).findByRole("checkbox", { name: "Nước sâm bí đao nhà nấu" });
  expect(pho).not.toBeChecked();
  expect(tea).not.toBeChecked();
  expect(
    within(sheet).getByText(/AI đoán món từ ảnh nên dễ nhầm món và cỡ phần/),
  ).toBeInTheDocument();
  // The downscaled photo went to the photo route only; the parse got the sentence.
  expect(bodiesOf(fetchMock, "POST", "/api/food/photo")).toEqual([
    { image: "data:image/jpeg;base64,QUJD" },
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toMatchObject([
    { text: "1 tô phở bò, 1 ly trà đá", mode: "read" },
  ]);
});

it("says so when the photo shows no food or the AI cannot look, reading nothing", async () => {
  let status = 200;
  const { fetchMock, sheet, photograph } = await openSheet({
    "/api/food/photo": () =>
      status === 200 ? [200, { text: "" }] : [503, { error: "ai_unavailable", message: "x" }],
  });
  photograph();
  expect(
    await within(sheet).findByText(
      "AI không thấy món ăn nào trong ảnh. Chụp lại gần hơn, hoặc gõ tên món.",
    ),
  ).toBeInTheDocument();
  status = 503;
  photograph();
  expect(
    await within(sheet).findByText("AI chưa xem được ảnh lúc này. Thử lại sau, hoặc gõ tên món."),
  ).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toEqual([]);
});
