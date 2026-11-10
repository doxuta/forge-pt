import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StandardsCard } from "../src/components/inbody/StandardsCard.tsx";
import { fatHighOf, gradeLook, siteGrades } from "../src/components/inbody/standards.ts";
import { setLangForTest } from "../src/lib/i18n.ts";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigate,
}));

afterEach(() => {
  cleanup();
  navigate.mockReset();
  localStorage.clear();
  setLangForTest("vi");
});

const day = "2026-11-08";
const tape = (cm: number) => [{ day, cm }];
// The owner's tape of 2026-11-08.
const OWNER = {
  chest: tape(82),
  waist: tape(73),
  hip: tape(89),
  shoulder: tape(97.3),
  arm: tape(31),
  forearm: tape(24),
  wrist: tape(15),
  neck: tape(36.5),
  thigh: tape(51),
  calf: tape(33.5),
  ankle: tape(20),
};

function show(
  series: Record<string, unknown>,
  profile: Record<string, unknown> = {},
  hidden = false,
  targets: Record<string, unknown> | null = { trendKg: 58.2, lastWeighIn: { day, kg: 58.4 } },
  week: Record<string, unknown> | null = null,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(["profile"], {
    // The weight typed at onboarding, long out of date: never the one graded.
    profile: { heightCm: 172, sex: "male", weightKg: 45, ...profile },
  });
  client.setQueryData(["body"], { series });
  // The weight comes with today's targets: the average of the weigh-ins.
  if (targets) client.setQueryData(["targets", "today"], targets);
  if (week) client.setQueryData(["week"], week);
  const out = render(
    <QueryClientProvider client={client}>
      <StandardsCard hidden={hidden} />
    </QueryClientProvider>,
  );
  return { ...out, client };
}

/** A row of the card by its name: "Ngực" → its text, bar and all. */
const rowOf = (name: string) => screen.getByText(name).closest("div.px-4") as HTMLElement;

it("lists the weight and every site that has a standard, each with its range and grade", () => {
  show(OWNER);
  expect(screen.getByRole("heading", { name: "Chuẩn số đo" })).toBeInTheDocument();
  // Which sites are small, said once, in words.
  expect(screen.getByText("Dưới chuẩn: ngực, vai.")).toBeInTheDocument();
  const text = (name: string) => rowOf(name).textContent;
  expect(text("Cân nặng")).toBe("Cân nặng58,2 kgChuẩn 54,8–68 kgTrong chuẩn");
  expect(text("Ngực")).toBe("Ngực82 cmChuẩn 87,7–93,9 cmDưới chuẩn");
  expect(text("Eo")).toBe("Eo73 cmChuẩn dưới 86 cmTốt");
  expect(text("Mông")).toBe("Mông89 cmChuẩn 87,4–92,4 cmVừa");
  expect(text("Vòng vai")).toBe("Vòng vai97,3 cmChuẩn 103,9–109,5 cmDưới chuẩn");
  expect(text("Bắp tay (gồng)")).toBe("Bắp tay (gồng)31 cmChuẩn 27,7–31,2 cmVừa");
  expect(text("Cổ")).toBe("Cổ36,5 cmChuẩn 34,5–36,6 cmVừa");
  expect(text("Đùi")).toBe("Đùi51 cmChuẩn 46,6–52,1 cmVừa");
  expect(text("Bắp chân")).toBe("Bắp chân33,5 cmChuẩn 33–34,9 cmVừa");
  // The forearm and the two bones have no standard: no row.
  for (const none of ["Cẳng tay", "Cổ tay", "Cổ chân"]) expect(screen.queryByText(none)).toBeNull();
  // The grade's colour: yellow under, green in.
  expect(rowOf("Ngực").querySelector(".bg-zone-low")).not.toBeNull();
  expect(rowOf("Bắp tay (gồng)").querySelector(".bg-zone-ok")).not.toBeNull();
});

it("marks the reading on a bar: left of the standard's span when under it, inside it when in", () => {
  show(OWNER);
  const mark = (name: string) =>
    Number.parseFloat(rowOf(name).querySelector<HTMLElement>(".size-3")?.style.left ?? "");
  // The span is the bar's middle quarter (37.5 % to 62.5 %).
  expect(mark("Ngực")).toBeLessThan(37.5);
  expect(mark("Vòng vai")).toBeLessThan(37.5);
  expect(mark("Bắp tay (gồng)")).toBeGreaterThan(37.5);
  expect(mark("Bắp tay (gồng)")).toBeLessThanOrEqual(62.5);
  // The waist's limit sits at 60 %: under it is in range.
  expect(mark("Eo")).toBeLessThan(60);
});

it("hides every number and the bars with Ẩn số on, and keeps the grades", () => {
  show(OWNER, {}, true);
  const chest = rowOf("Ngực");
  expect(chest.textContent).toBe("Ngực••• cmChuẩn •••–••• cmDưới chuẩn");
  expect(chest.querySelector(".size-3")).toBeNull();
  // No digit left at all: a site name carries none ("Vòng 1 – ngực" is "Ngực" now).
  expect(document.body.textContent).not.toMatch(/\d/);
});

it("asks for the frame bone a standard needs, and shows a site not measured yet with its range", () => {
  const { wrist: _wrist, calf: _calf, ...rest } = OWNER;
  show(rest);
  // No wrist: the upper-body sites have no standard yet, so no rows, and one line says what to do.
  expect(screen.queryByText("Ngực")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Đo cổ tay để có chuẩn cho cổ, vai, ngực và bắp tay" }),
  );
  expect(navigate).toHaveBeenCalledWith({ to: "/so-do", search: { vong: "wrist" } });
  // The calf has its standard (by the ankle) and no tape.
  expect(rowOf("Bắp chân").textContent).toBe("Bắp chânChưa đoChuẩn 33–34,9 cm");
  expect(screen.getByText("Không vòng nào đã đo dưới chuẩn.")).toBeInTheDocument();
});

it("grades the weight of today's targets, never the profile's old one, and none while they are unread", () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  const first = show(OWNER, {}, false, null);
  expect(screen.queryByText("Cân nặng")).toBeNull();
  expect(screen.getByText("Ngực")).toBeInTheDocument();
  first.unmount();
  // No average yet: the last weigh-in.
  show(OWNER, {}, false, { trendKg: null, lastWeighIn: { day, kg: 54.5 } });
  expect(rowOf("Cân nặng").textContent).toBe("Cân nặng54,5 kgChuẩn 54,8–68 kgDưới chuẩn");
  vi.unstubAllGlobals();
});

it("says what this week's plan does for the muscles of the sites under their standard", () => {
  const client = show(OWNER).client;
  // No week read yet (no programme, or offline): nothing about the plan.
  expect(screen.queryByText(/Giáo án tuần này/)).toBeNull();
  cleanup();
  const row = (muscle: string, done: number, planned: number, focus?: { target: number }) => ({
    muscle,
    done,
    planned,
    min: 10,
    max: 20,
    ...(focus && { focus }),
  });
  show(OWNER, {}, false, undefined, {
    volume: [
      row("chest", 4, 8, { target: 14 }),
      row("lats", 3, 9),
      row("side_delts", 0, 6),
      row("biceps", 2, 6),
    ],
  });
  expect(client).toBeDefined();
  expect(screen.getByText("Giáo án tuần này cho các vòng dưới chuẩn:")).toBeInTheDocument();
  // The chest tape is "Ngực" as its muscle is (it was "Vòng 1 – ngực"): the plan's row is the
  // one in a .row.
  const line = (name: string) =>
    screen
      .getAllByText(name)
      .map((el) => el.closest(".row"))
      .find(Boolean)?.textContent;
  // Chest and shoulders are under: the chest tape's muscles and the side delts, never the arm's.
  expect(line("Ngực")).toBe("NgựcForge đang ưu tiên nhóm này12 hiệp (đã tập 4)");
  expect(line("Xô")).toBe("Xô12 hiệp (đã tập 3)");
  expect(line("Vai giữa")).toBe("Vai giữa6 hiệp (đã tập 0)");
  expect(screen.queryByText("Tay trước")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  expect(navigate).toHaveBeenCalledWith({ to: "/phan-tich" });
});

it("says where the standards come from, one tap away", () => {
  show(OWNER);
  fireEvent.click(screen.getByRole("button", { name: "Chuẩn này từ đâu?" }));
  const sheet = screen.getByRole("dialog");
  expect(within(sheet).getByText(/nam giới eo gọn/)).toBeInTheDocument();
  expect(within(sheet).getByText(/ANSUR II/)).toBeInTheDocument();
});

it("reads a big girth as muscle only while the waist is inside its limit", () => {
  const body = { sex: "male", heightCm: 172 } as const;
  const lean = siteGrades(body, { wrist: 15, ankle: 20, waist: 73, arm: 34 });
  expect(lean.find((g) => g.site === "arm")?.grade).toBe("above");
  expect(fatHighOf(lean)).toBe(false);
  expect(gradeLook("size", "above", false).word).toBe("Tốt");
  const round = siteGrades(body, { wrist: 15, ankle: 20, waist: 92, arm: 34 });
  expect(fatHighOf(round)).toBe(true);
  expect(gradeLook("size", "above", true).word).toBe("Trên chuẩn");
  expect(gradeLook("limit", "above").word).toBe("Vượt ngưỡng");
  expect(gradeLook("weight", "within").word).toBe("Trong chuẩn");
  // A woman has the waist's limit only.
  const woman = siteGrades({ sex: "female", heightCm: 160 }, { wrist: 14, waist: 70, arm: 27 });
  expect(woman.filter((g) => g.std).map((g) => g.site)).toEqual(["waist"]);
});

it("speaks English when the owner picked it", () => {
  setLangForTest("en");
  show(OWNER);
  expect(screen.getByRole("heading", { name: "Measurement standards" })).toBeInTheDocument();
  expect(screen.getByText("Below standard: chest, shoulders.")).toBeInTheDocument();
});
