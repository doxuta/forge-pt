import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderAt } from "./utils.tsx";

const diag = (name: string) => screen.getByTestId(name).textContent;

it("reports unsupported APIs instead of failing", async () => {
  renderAt("/thu-nghiem");
  expect(
    await screen.findByRole("heading", { name: "Thử nghiệm đồng hồ nghỉ" }),
  ).toBeInTheDocument();
  expect(diag("audioSession.type")).toBe("không hỗ trợ");
  expect(screen.getByRole("timer")).toHaveTextContent("90");
});

it("unlocks audio and the wake lock inside the Bắt đầu tap and shows their state", async () => {
  const resume = vi.fn(async () => {});
  class FakeAudioContext {
    state = "running";
    resume = resume;
    close = async () => {};
  }
  const release = async () => {};
  const request = vi.fn(async () => ({ addEventListener: () => {}, release }));
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request } });

  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));

  expect(await screen.findByRole("button", { name: "Xong hiệp" })).toBeInTheDocument();
  expect(resume).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith("screen");
  expect(await screen.findByText("đang giữ sáng")).toBeInTheDocument();
  expect(diag("AudioContext")).toBe("running");
});

it("shows a refused wake lock", async () => {
  vi.stubGlobal("navigator", {
    onLine: true,
    wakeLock: {
      request: async () => {
        throw new DOMException("no", "NotAllowedError");
      },
    },
  });
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByText("bị từ chối: NotAllowedError")).toBeInTheDocument();
});
