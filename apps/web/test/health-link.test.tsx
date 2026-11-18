import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };
const SECRET = `fg_${"A".repeat(43)}`;

it("makes the link code, shows it once with what it can do, and unlinks", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  let linked = false;
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/ingest/token": (init) => {
      if (init?.method === "POST") {
        linked = true;
        return [
          200,
          { secret: SECRET, token: { createdAt: "2026-11-18T13:00:00.000Z", lastUsedAt: null } },
        ];
      }
      if (init?.method === "DELETE") linked = false;
      return [
        200,
        { token: linked ? { createdAt: "2026-11-18T13:00:00.000Z", lastUsedAt: null } : null },
      ];
    },
  });
  renderAt("/cai-dat#iphone");

  const code = await screen.findByRole("region", { name: "Mã kết nối" });
  expect(within(code).queryByText(/^Bearer /)).not.toBeInTheDocument();
  fireEvent.click(within(code).getByRole("button", { name: "Tạo mã kết nối" }));
  expect(await within(code).findByText(`Bearer ${SECRET}`)).toBeInTheDocument();
  expect(
    within(code).getByText(/Ai có mã này ghi được số bước, giấc ngủ và cân nặng/),
  ).toBeInTheDocument();
  expect(within(code).getByRole("status")).toHaveTextContent("chưa nhận số nào");
  expect(bodiesOf(fetchMock, "POST", "/api/ingest/token")).toEqual([{}]);
  // The steps name the one field the Shortcut sends.
  expect(screen.getByText(/một trường tên stepsWeek, kiểu Số/)).toBeInTheDocument();

  fireEvent.click(within(code).getByRole("button", { name: "Ngắt kết nối" }));
  expect(await within(code).findByRole("button", { name: "Tạo mã kết nối" })).toBeInTheDocument();
  expect(within(code).queryByText(`Bearer ${SECRET}`)).not.toBeInTheDocument();
});
