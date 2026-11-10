import type { SyncOp } from "@forge/engine";
import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { enqueue, flushOutbox } from "../src/data/outbox.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Hôm nay's one line for what still waits in the outbox, whatever its kind.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const sport = (): SyncOp => ({
  op: "sport.log",
  id: crypto.randomUUID(),
  kind: "run",
  startedAt: new Date().toISOString(),
  durationMin: 30,
  srpe: 5,
  outdoor: true,
});
const weighIn = (): SyncOp => ({
  op: "weighin.log",
  id: crypto.randomUUID(),
  kg: 62.4,
  at: new Date().toISOString(),
});
const line = () => screen.queryByText(/đang chờ kết nối để gửi/);

async function openHome(sync: () => [number, unknown]) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({ "/api/me": [200, { user: OWNER }], "/api/sync": sync });
  renderAt("/");
  await screen.findByRole("heading", { level: 1, name: "Hôm nay" });
}

it("says how many entries wait for the connection, and nothing once they are sent", async () => {
  let online = false;
  await openHome(() => {
    if (!online) throw new TypeError("Failed to fetch");
    return [200, { applied: 2, duplicates: 0, rejected: [] }];
  });
  expect(line()).toBeNull();
  await enqueue([sport(), weighIn()]);
  // Not at once (an op sent within a moment never shows), but soon.
  await new Promise((done) => setTimeout(done, 500));
  expect(line()).toBeNull();
  const shown = await screen.findByRole("status", {}, { timeout: 5000 });
  expect(shown).toHaveTextContent("2 lần ghi đang chờ kết nối để gửi.");

  online = true;
  await flushOutbox();
  await waitFor(() => expect(line()).toBeNull());
});

it("stays quiet when an entry is sent as soon as it is queued", async () => {
  await openHome(() => [200, { applied: 1, duplicates: 0, rejected: [] }]);
  await enqueue(sport());
  await flushOutbox();
  await new Promise((done) => setTimeout(done, 2500));
  expect(line()).toBeNull();
});
