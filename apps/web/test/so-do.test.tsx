import { SITE_VI } from "@forge/content";
import { readGirths, SITES } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { BodyView, MeasureResult } from "../src/data/body.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest, t as tr } from "../src/lib/i18n.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const series = Object.fromEntries(SITES.map((s) => [s, []])) as unknown as BodyView["series"];
series.arm = [{ day: "2026-11-20", cm: 33 }];
const BODY: BodyView = {
  today: "2026-12-01",
  cadenceDays: 7,
  due: true,
  lastDay: "2026-11-20",
  series,
  readings: readGirths(series),
};

type Post = (entries: Array<{ site: string; readings: number[]; confirm?: boolean }>) => {
  results: MeasureResult[];
};
const allSaved: Post = (entries) => ({
  results: entries.map((e) => ({ site: e.site as "arm", saved: true, cm: e.readings[0]! })),
});

function open(post: Post = allSaved) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/body": [200, BODY],
    "/api/measurements": (init) => [200, post(JSON.parse(String(init?.body)).entries)],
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
    "Vòng 1 – ngực",
    "Vòng 2 – eo",
    "Vòng 3 – mông",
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

it("saves the sites typed, skips the rest, and goes to Tiến độ", async () => {
  const { fetchMock, router } = open();
  const chest = await site("Vòng 1 – ngực");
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
  const chest = await site("Vòng 1 – ngực");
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
  type((await site("Vòng 1 – ngực")).getByRole("textbox", { name: "Lần 1 (cm)" }), "82");
  fireEvent.click(save());
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
  expect(bodiesOf(fetchMock, "POST", "/api/measurements")).toEqual([
    { entries: [{ site: "chest", readings: [82] }] },
  ]);
});

it("opens a third reading when two are too far apart, and only then", async () => {
  open();
  const chest = await site("Vòng 1 – ngực");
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
  type((await site("Vòng 3 – mông")).getByRole("textbox", { name: "Lần 1 (cm)" }), "95");
  const arm = await site("Bắp tay (gồng)");
  type(arm.getByRole("textbox", { name: "Lần 1 (cm)" }), "35");
  fireEvent.click(save());
  expect(
    await arm.findByText(
      "Số này lệch hơn 1,5 cm so với lần đo ngày 20/11 (33 cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
    ),
  ).toBeInTheDocument();
  expect((await site("Vòng 3 – mông")).getByText("Đã lưu.")).toBeInTheDocument();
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
  const chest = await site("Vòng 1 – ngực");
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
