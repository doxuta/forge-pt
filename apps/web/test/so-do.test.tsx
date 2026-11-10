import { SITE_VI } from "@forge/content";
import { readGirths, SITES } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BodyView, MeasureResult } from "../src/data/body.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest, t as tr } from "../src/lib/i18n.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const series = Object.fromEntries(SITES.map((s) => [s, []])) as unknown as BodyView["series"];
series.arm = [{ day: "2026-11-20", cm: 33 }];
const BODY: BodyView = {
  today: "2026-12-01",
  cadenceDays: 7,
  due: true,
  lastDay: "2026-11-20",
  series,
  readings: readGirths(series, "2026-12-01"),
};

type Post = (entries: Array<{ site: string; readings: number[]; confirm?: boolean }>) => {
  results: MeasureResult[];
};
const allSaved: Post = (entries) => ({
  results: entries.map((e) => ({ site: e.site as "arm", saved: true, cm: e.readings[0]! })),
});

function open(post: Post = allSaved, analysis?: () => unknown) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/body": [200, BODY],
    "/api/measurements": (init) => [200, post(JSON.parse(String(init?.body)).entries)],
    ...(analysis && { "/api/body/analysis": () => [200, analysis()] as [number, unknown] }),
  });
  return { fetchMock, ...renderAt("/so-do") };
}

const site = async (name: string) =>
  within((await screen.findByRole("region", { name })) as HTMLElement);
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const save = () => screen.getByRole("button", { name: "Lưu số đo" });

it("lists all eleven sites, each with how to measure and a decimal keypad", async () => {
  open();
  expect(await screen.findByRole("heading", { level: 1, name: "Nhập số đo" })).toBeInTheDocument();
  const names = [
    "Ngực",
    "Eo",
    "Mông",
    "Vòng vai",
    "Bắp tay (gồng)",
    "Cẳng tay",
    "Cổ tay",
    "Cổ",
    "Đùi",
    "Bắp chân",
    "Cổ chân",
  ];
  for (const name of names) {
    const s = await site(name);
    expect(s.getByRole("textbox", { name: "Lần 1 (cm)" })).toHaveAttribute("inputmode", "decimal");
    expect(s.getByRole("textbox", { name: "Lần 2 (cm)" })).toBeInTheDocument();
    expect(s.queryByRole("textbox", { name: "Lần 3 (cm)" })).toBeNull();
  }
  // No fold: nothing hides behind a "đo thêm" button.
  expect(screen.queryByRole("button", { name: /Đo thêm/ })).toBeNull();
  // The arm's last reading, as a reminder of where it stood.
  expect(
    await (await site("Bắp tay (gồng)")).findByText("Lần trước 33 cm · 20/11"),
  ).toBeInTheDocument();
});

it("hints each field with the user's own last reading, never a made-up figure", async () => {
  open();
  const arm = await site("Bắp tay (gồng)");
  await arm.findByText("Lần trước 33 cm · 20/11");
  // The site measured before: its last value in both fields. Never measured: a dash, not the
  // example set that was the same for every user and read as wrong values already filled in.
  for (const name of ["Lần 1 (cm)", "Lần 2 (cm)"])
    expect(arm.getByRole("textbox", { name })).toHaveAttribute("placeholder", "33");
  const chest = (await site("Ngực")).getByRole("textbox", { name: "Lần 1 (cm)" });
  expect(chest).toHaveAttribute("placeholder", "—");
  // Readable: the secondary colour (AA on a card in both schemes), not the tertiary one.
  expect(chest).toHaveClass("placeholder:text-text-2");
  expect(chest.className).not.toMatch(/text-text-3/);
});

it("keeps the last reading out of the hints under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open();
  const arm = await site("Bắp tay (gồng)");
  await arm.findByText("Lần trước 20/11");
  expect(arm.getByRole("textbox", { name: "Lần 1 (cm)" })).toHaveAttribute("placeholder", "—");
});

it("makes the whole row the field's label, the site's name leading over quiet rows", async () => {
  open();
  const arm = await site("Bắp tay (gồng)");
  const field = arm.getByRole("textbox", { name: "Lần 1 (cm)" });
  // A tap anywhere on the row lands in the field: the row is a <label> around it, and the field
  // itself is 44pt tall.
  expect(field.closest("label")).not.toBeNull();
  expect(field).toHaveClass("h-11");
  // "Lần 1" is quiet and the unit a suffix beside the value (said once in the field's name).
  const label = within(field.closest("label") as HTMLElement);
  expect(label.getByText("Lần 1", { exact: false, selector: "span[id]" })).toHaveClass(
    "text-text-2",
  );
  expect(label.getByText("cm", { selector: "[aria-hidden]" })).toBeInTheDocument();
  // The site's name is the bright thing over them.
  expect(arm.getByRole("heading", { level: 2, name: "Bắp tay (gồng)" })).toHaveClass("text-text");
});

it("saves the sites typed, skips the rest, and goes to Tiến độ", async () => {
  const { fetchMock, router } = open();
  const chest = await site("Ngực");
  expect(save()).toBeDisabled();
  type(chest.getByRole("textbox", { name: "Lần 1 (cm)" }), "92");
  type(chest.getByRole("textbox", { name: "Lần 2 (cm)" }), "92,6");
  type((await site("Cổ chân")).getByRole("textbox", { name: "Lần 1 (cm)" }), "22.1");
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    {
      entries: [
        { site: "chest", readings: [92, 92.6] },
        { site: "ankle", readings: [22.1] },
      ],
    },
  ]);
});

it("shows the shoulder row, sends nothing for it when empty, and saves it when typed", async () => {
  const { fetchMock, router } = open();
  const shoulder = await site("Vòng vai");
  expect(shoulder.getByText(/chỗ nhô nhất của hai bắp vai/)).toBeInTheDocument();
  expect(shoulder.getByRole("textbox", { name: "Lần 1 (cm)" })).toHaveValue("");
  // A number out of range blocks the page; cleared again, the row is simply left out.
  const first = shoulder.getByRole("textbox", { name: "Lần 1 (cm)" });
  type(first, "59");
  fireEvent.blur(first);
  expect(await shoulder.findByText("Nhập Vòng vai từ 60 đến 200 cm, ví dụ 110.")).toBeVisible();
  expect(save()).toBeDisabled();
  type(first, "");
  const chest = await site("Ngực");
  type(chest.getByRole("textbox", { name: "Lần 1 (cm)" }), "82");
  expect(save()).toBeEnabled();
  type(first, "110,5");
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    {
      entries: [
        { site: "chest", readings: [82] },
        { site: "shoulder", readings: [110.5] },
      ],
    },
  ]);
});

it("saves the other sites with the shoulder left empty", async () => {
  const { fetchMock, router } = open();
  type((await site("Ngực")).getByRole("textbox", { name: "Lần 1 (cm)" }), "82");
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    { entries: [{ site: "chest", readings: [82] }] },
  ]);
});

it("opens a third reading when two are too far apart, and only then", async () => {
  open();
  const chest = await site("Ngực");
  type(chest.getByRole("textbox", { name: "Lần 1 (cm)" }), "90");
  type(chest.getByRole("textbox", { name: "Lần 2 (cm)" }), "91,2");
  expect(chest.getByText(/Hai lần đo lệch 1,2 cm, nhiều hơn 1 cm/)).toBeInTheDocument();
  expect(save()).toBeDisabled();
  type(chest.getByRole("textbox", { name: "Lần 3 (cm)" }), "90,4");
  expect(save()).toBeEnabled();
  const arm = await site("Bắp tay (gồng)");
  type(arm.getByRole("textbox", { name: "Lần 1 (cm)" }), "33");
  type(arm.getByRole("textbox", { name: "Lần 2 (cm)" }), "33,5");
  expect(arm.queryByRole("textbox", { name: "Lần 3 (cm)" })).toBeNull();
});

it("keeps the third field while it is typed key by key, then saves the median", async () => {
  const { fetchMock, router } = open();
  const hip = await site("Mông");
  type(hip.getByRole("textbox", { name: "Lần 1 (cm)" }), "90");
  type(hip.getByRole("textbox", { name: "Lần 2 (cm)" }), "92");
  // "9" on the way to "91" is under the hip's 50 cm: the field and its prompt stay.
  type(hip.getByRole("textbox", { name: "Lần 3 (cm)" }), "9");
  expect(hip.getByRole("textbox", { name: "Lần 3 (cm)" })).toHaveValue("9");
  expect(hip.getByText(/Hai lần đo lệch 2 cm/)).toBeInTheDocument();
  expect(save()).toBeDisabled();
  type(hip.getByRole("textbox", { name: "Lần 3 (cm)" }), "91");
  expect(save()).toBeEnabled();
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    { entries: [{ site: "hip", readings: [90, 92, 91] }] },
  ]);
});

it("ignores a third reading once the pair agrees, so it neither blocks nor goes out", async () => {
  const { fetchMock, router } = open();
  const hip = await site("Mông");
  type(hip.getByRole("textbox", { name: "Lần 1 (cm)" }), "90");
  type(hip.getByRole("textbox", { name: "Lần 2 (cm)" }), "92");
  type(hip.getByRole("textbox", { name: "Lần 3 (cm)" }), "9");
  // Lần 2 fixed to agree: Lần 3 hides, and its stray "9" no longer locks the page.
  type(hip.getByRole("textbox", { name: "Lần 2 (cm)" }), "90,6");
  expect(hip.queryByRole("textbox", { name: "Lần 3 (cm)" })).toBeNull();
  expect(save()).toBeEnabled();
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    { entries: [{ site: "hip", readings: [90, 90.6] }] },
  ]);
});

it("deletes a reading of the last 7 days after asking, and only those", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const recent = { ...series, calf: [{ day: "2026-11-30", cm: 70 }] };
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/body": [200, { ...BODY, series: recent, readings: readGirths(recent, BODY.today) }],
    "/api/measurements/2026-11-30/calf": [204, null],
  });
  renderAt("/so-do");
  // The arm's 20/11 is older than the 6 days before today: nothing to delete there.
  const arm = await site("Bắp tay (gồng)");
  expect(arm.queryByRole("button", { name: /^Xoá số đo/ })).toBeNull();
  const calf = await site("Bắp chân");
  fireEvent.click(calf.getByRole("button", { name: "Xoá số đo ngày 30/11" }));
  expect(calf.getByText(/Xoá số đo ngày 30\/11\?/)).toBeInTheDocument();
  fireEvent.click(calf.getByRole("button", { name: "Xoá số đo" }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).endsWith("/api/measurements/2026-11-30/calf") && init?.method === "DELETE",
      ),
    ).toBe(true),
  );
});

it("says the range once a number out of it is left, and will not save it", async () => {
  open();
  const arm = await site("Bắp tay (gồng)");
  const field = arm.getByRole("textbox", { name: "Lần 1 (cm)" });
  type(field, "8");
  expect(arm.queryByRole("alert")).toBeNull();
  fireEvent.blur(field);
  expect(arm.getByRole("alert")).toHaveTextContent(
    "Nhập Bắp tay (gồng) từ 15 đến 70 cm, ví dụ 33,5.",
  );
  expect(save()).toBeDisabled();
});

it("asks about a jump, saves the rest, and sends the confirmation for that site alone", async () => {
  let calls = 0;
  const { fetchMock, router } = open((entries) => {
    calls++;
    return {
      results: entries.map((e) =>
        e.site === "arm" && !e.confirm
          ? { site: "arm", saved: false, reason: "jump", previous: { day: "2026-11-20", cm: 33 } }
          : { site: e.site as "arm", saved: true, cm: e.readings[0]! },
      ),
    };
  });
  type((await site("Mông")).getByRole("textbox", { name: "Lần 1 (cm)" }), "95");
  const arm = await site("Bắp tay (gồng)");
  type(arm.getByRole("textbox", { name: "Lần 1 (cm)" }), "35");
  fireEvent.click(save());
  expect(
    await arm.findByText(
      "Số này lệch hơn 1,5 cm so với lần đo ngày 20/11 (33 cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
    ),
  ).toBeInTheDocument();
  expect((await site("Mông")).getByText("Đã lưu.")).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/so-do");
  fireEvent.click(arm.getByRole("button", { name: "Đúng, lưu số này" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(calls).toBe(2);
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")[1]).toEqual({
    entries: [{ site: "arm", readings: [35], confirm: true }],
  });
});

it("clears a site on Đo lại, and leaves the old number out while numbers are hidden", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open(() => ({
    results: [
      { site: "arm", saved: false, reason: "jump", previous: { day: "2026-11-20", cm: 33 } },
    ],
  }));
  const arm = await site("Bắp tay (gồng)");
  expect(await arm.findByText("Lần trước 20/11")).toBeInTheDocument();
  type(arm.getByRole("textbox", { name: "Lần 1 (cm)" }), "35");
  fireEvent.click(save());
  const question = await arm.findByText(/Số này lệch hơn/);
  expect(question.textContent).not.toMatch(/33/);
  fireEvent.click(arm.getByRole("button", { name: "Đo lại" }));
  expect(arm.getByRole("textbox", { name: "Lần 1 (cm)" })).toHaveValue("");
  expect(arm.queryByText(/Số này lệch hơn/)).toBeNull();
});

it("needs the network to save", async () => {
  open();
  const chest = await site("Ngực");
  type(chest.getByRole("textbox", { name: "Lần 1 (cm)" }), "92");
  onlineManager.setOnline(false);
  expect(await screen.findByText("Cần mạng để lưu số đo.")).toBeInTheDocument();
  expect(save()).toBeDisabled();
  onlineManager.setOnline(true);
});

it("speaks English when the owner picks it", async () => {
  setLangForTest("en");
  try {
    open();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Log measurements" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save measurements" })).toBeDisabled();
    expect(screen.getAllByRole("textbox", { name: "Reading 1 (cm)" })).toHaveLength(11);
    expect(screen.getAllByRole("textbox", { name: "Reading 2 (cm)" })).toHaveLength(11);
    const reminder = await screen.findByText(
      "Forge reminds you to measure every week; change it in Settings › Profile.",
    );
    expect(await screen.findByText("Last time 33 cm · Nov 20")).toBeInTheDocument();
    // The site names and the how-to lines come from the content catalog; Forge's own words here are
    // English.
    expect(reminder.parentElement?.textContent).not.toMatch(
      /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i,
    );
  } finally {
    setLangForTest("vi");
  }
});

it("says its checks in English too", async () => {
  setLangForTest("en");
  try {
    open((entries) => ({
      results: entries.map((e) =>
        e.site === "arm" && !e.confirm
          ? { site: "arm", saved: false, reason: "jump", previous: { day: "2026-11-20", cm: 33 } }
          : { site: e.site as "arm", saved: true, cm: e.readings[0]! },
      ),
    }));
    // The site names come from the content catalog; the checks around them are this screen's.
    const chest = await site(tr(SITE_VI.chest));
    type(chest.getByRole("textbox", { name: "Reading 1 (cm)" }), "90");
    type(chest.getByRole("textbox", { name: "Reading 2 (cm)" }), "91,2");
    expect(
      chest.getByText(
        "The two readings are 1,2 cm apart, more than 1 cm. Take a third and Forge will use the middle one.",
      ),
    ).toBeInTheDocument();
    type(chest.getByRole("textbox", { name: "Reading 3 (cm)" }), "90,4");
    const arm = await site(tr(SITE_VI.arm));
    const field = arm.getByRole("textbox", { name: "Reading 1 (cm)" });
    type(field, "8");
    fireEvent.blur(field);
    expect(arm.getByRole("alert")).toHaveTextContent(
      `Enter ${tr(SITE_VI.arm)} between 15 and 70 cm, for example 33,5.`,
    );
    type(field, "35");
    fireEvent.click(screen.getByRole("button", { name: "Save measurements" }));
    expect(
      await arm.findByText(
        "This is more than 1,5 cm off your measurement on Nov 20 (33 cm). Measure again as shown; if the tape really says this, confirm it.",
      ),
    ).toBeInTheDocument();
    expect(arm.getByRole("button", { name: /^Yes, save/ })).toBeInTheDocument();
    expect(arm.getByRole("button", { name: "Measure again" })).toBeInTheDocument();
  } finally {
    setLangForTest("vi");
  }
});

describe("the link to Phân tích cơ thể after a save (addendum §12)", () => {
  const view = (vi: string, candidates: string[], pending: string[]) => ({
    analysis: { headline: { vi, en: `${vi} (en)` } },
    focus: {
      muscles: [],
      candidates: candidates.map((muscle) => ({ muscle })),
      pending: pending.map((muscle) => ({ muscle })),
    },
  });
  const waiting = view("Lượng cơ dưới trung bình.", ["triceps"], ["chest"]);
  async function saveAnkle() {
    const { fetchMock, router } = open(allSaved, () =>
      bodiesOf(fetchMock, "POST", "/api/measurements").length > 0 ? now : waiting,
    );
    await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/body/analysis"));
    await act(async () => {
      await Promise.resolve();
    });
    type((await site("Cổ chân")).getByRole("textbox", { name: "Lần 1 (cm)" }), "22");
    fireEvent.click(save());
    return router;
  }
  let now = waiting;

  it("offers the page when the candidates moved, instead of leaving", async () => {
    now = view("Lượng cơ dưới trung bình.", ["chest", "triceps"], []);
    const router = await saveAnkle();
    const link = await screen.findByRole("button", { name: /Phân tích cơ thể vừa đổi/ });
    expect(link).toHaveTextContent("Lượng cơ dưới trung bình.");
    expect(router.state.location.pathname).toBe("/so-do");
    fireEvent.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/phan-tich"));
  });

  it("offers it when the headline moved", async () => {
    now = view("Ngực đang kém.", ["triceps"], ["chest"]);
    await saveAnkle();
    expect(await screen.findByRole("button", { name: /Ngực đang kém/ })).toBeInTheDocument();
  });

  it("goes to Tiến độ as before when nothing changed", async () => {
    now = waiting;
    const router = await saveAnkle();
    await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
    expect(screen.queryByRole("button", { name: /vừa đổi/ })).toBeNull();
  });

  it("goes to Tiến độ as before when the new analysis cannot be read", async () => {
    let saved = false;
    const { fetchMock, router } = open(
      (entries) => {
        saved = true;
        return allSaved(entries);
      },
      () => {
        if (saved) throw new TypeError("Failed to fetch");
        return waiting;
      },
    );
    await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/body/analysis"));
    await act(async () => {
      await Promise.resolve();
    });
    type((await site("Cổ chân")).getByRole("textbox", { name: "Lần 1 (cm)" }), "22");
    fireEvent.click(save());
    await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  });
});
