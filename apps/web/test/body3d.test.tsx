import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { Body3D, bandOf, FIGURE, type SegmentReadings } from "../src/components/inbody/Body3D.tsx";
import type { SceneInput } from "../src/components/inbody/body3dScene.ts";

// The owner's InBody270 sheet of 3 Nov 2026 (its figure's left column is the person's left).
const LEAN: SegmentReadings = {
  rightArm: { kg: 2.63, pct: 98.4 },
  leftArm: { kg: 2.71, pct: 101.5 },
  trunk: { kg: 22.6, pct: 106.3 },
  rightLeg: { kg: 8.32, pct: 112.1 },
  leftLeg: { kg: 8.21, pct: 110.7 },
};
const FAT: SegmentReadings = {
  rightArm: { kg: 0.2, pct: 41.9 },
  leftArm: { kg: 0.2, pct: 35.7 },
  trunk: { kg: 1.9, pct: 46.5 },
  rightLeg: { kg: 1.1, pct: 67 },
  leftLeg: { kg: 1.1, pct: 66 },
};

// three.js stands behind this module: the flag says whether Body3D ever imported it.
const scene = vi.hoisted(() => ({ imported: false, mount: vi.fn() }));
vi.mock("../src/components/inbody/body3dScene.ts", () => {
  scene.imported = true;
  return { mountBody: scene.mount };
});

beforeEach(() => {
  scene.mount.mockReset();
});

const classesOf = (segment: string) =>
  [...document.querySelectorAll(`path[data-segment="${segment}"]`)].map((el) =>
    el.getAttribute("class"),
  );
const label = (segment: string) => document.querySelector<HTMLElement>(`[data-label="${segment}"]`);

/** WebGL 2 as a browser has it, and the canvas context Body3D asks for. */
function withWebGl() {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  const loseContext = vi.fn();
  const gl = { getExtension: vi.fn(() => ({ loseContext })) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as never);
  return { gl, loseContext };
}
const fakeScene = () => ({ update: vi.fn(), dispose: vi.fn() });
const inputOf = (call = 0) => scene.mount.mock.calls[call]?.[0] as SceneInput;

// First in the file: once any test loads the module, it stays loaded.
it("never loads three.js without WebGL 2, and draws the figure flat instead", async () => {
  // jsdom has no WebGL 2, like an old browser.
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(scene.imported).toBe(false);
  expect(scene.mount).not.toHaveBeenCalled();
  expect(document.querySelector("canvas")).toBeNull();
  expect(classesOf("trunk")).toEqual(["fill-zone-ok"]);
});

it("colours the flat figure by the sheet's bands and labels each segment", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  // Arms and trunk Normal (green), both legs Over (teal), as the sheet marks them; the head and
  // neck stay neutral. Each arm and leg is three pieces (upper, lower, hand or foot).
  expect(classesOf("rightArm")).toEqual(Array(3).fill("fill-zone-ok"));
  expect(classesOf("leftArm")).toEqual(Array(3).fill("fill-zone-ok"));
  expect(classesOf("trunk")).toEqual(["fill-zone-ok"]);
  expect(classesOf("rightLeg")).toEqual(Array(3).fill("fill-body"));
  expect(classesOf("leftLeg")).toEqual(Array(3).fill("fill-body"));
  expect(new Set(classesOf("neutral"))).toEqual(new Set(["fill-fill"]));

  expect(label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%");
  expect(label("rightArm")).toHaveTextContent("Tay phải2,63 kg98,4%");
  expect(label("trunk")).toHaveTextContent("Thân22,6 kg106,3%");
  expect(label("rightLeg")).toHaveTextContent("Chân phải8,32 kg112,1%");
  expect(label("leftLeg")).toHaveTextContent("Chân trái8,21 kg110,7%");
  // Each label's dot is its segment's colour.
  expect(label("leftLeg")?.querySelector(".bg-body")).not.toBeNull();
  expect(label("trunk")?.querySelector(".bg-zone-ok")).not.toBeNull();
  // Front on: the person's left on the screen's right.
  expect(Number.parseFloat(label("leftArm")?.style.marginLeft ?? "")).toBeGreaterThan(0);
  expect(Number.parseFloat(label("rightArm")?.style.marginLeft ?? "")).toBeLessThan(0);
  expect(Number.parseFloat(label("leftLeg")?.style.marginLeft ?? "")).toBeGreaterThan(0);
  // The legend says what the colours mean, in words.
  expect(screen.getByText("Trên chuẩn")).toBeInTheDocument();
  expect(
    screen.getByText("Chuẩn là 90–110% lượng cơ lý tưởng theo chiều cao."),
  ).toBeInTheDocument();
});

it("names every reading in the figure's label, in the sheet's order and words", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  expect(screen.getByRole("img")).toHaveAttribute(
    "aria-label",
    "Cơ từng phần. Tay phải: 2,63 kg, 98,4%, chuẩn. Tay trái: 2,71 kg, 101,5%, chuẩn. " +
      "Thân: 22,6 kg, 106,3%, chuẩn. Chân phải: 8,32 kg, 112,1%, trên chuẩn. " +
      "Chân trái: 8,21 kg, 110,7%, trên chuẩn.",
  );
});

it("shades fat by amount: the owner's, all under the normal band, in the lightest shade", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  for (const s of ["rightArm", "leftArm", "rightLeg", "leftLeg"])
    expect(classesOf(s)).toEqual(Array(3).fill("fill-zone-watch/35"));
  expect(classesOf("trunk")).toEqual(["fill-zone-watch/35"]);
  expect(label("trunk")).toHaveTextContent("Thân1,9 kg46,5%");
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
    "Mỡ từng phần. Tay phải: 0,2 kg, 41,9%, dưới chuẩn. Tay trái: 0,2 kg, 35,7%, dưới chuẩn. " +
      "Thân: 1,9 kg, 46,5%, dưới chuẩn. Chân phải: 1,1 kg, 67%, dưới chuẩn. " +
      "Chân trái: 1,1 kg, 66%, dưới chuẩn.",
  );
  expect(screen.getByText("Chuẩn là 80–160% lượng mỡ bình thường.")).toBeInTheDocument();
});

it("hides every figure behind ••• with Ẩn số on, in the labels and in the spoken name", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden />);
  expect(screen.getAllByText("•••")).toHaveLength(5);
  const box = screen.getByRole("img");
  expect(box).not.toHaveTextContent(/\d/);
  expect(box.getAttribute("aria-label")).toBe(
    "Cơ từng phần. Tay phải: chuẩn. Tay trái: chuẩn. Thân: chuẩn. Chân phải: trên chuẩn. " +
      "Chân trái: trên chuẩn.",
  );
  // The bands are words, not the owner's numbers: the colours stay.
  expect(classesOf("leftLeg")).toEqual(Array(3).fill("fill-body"));
});

it("draws a neutral figure and says so when the scan has no segment readings", () => {
  render(<Body3D lean={null} fat={null} mode="lean" hidden={false} />);
  expect(new Set(classesOf("leftArm"))).toEqual(new Set(["fill-fill"]));
  expect(document.querySelector("[data-label]")).toBeNull();
  expect(screen.getByText("Lần đo này không có số từng phần.")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute(
    "aria-label",
    "Cơ từng phần. Lần đo này không có số từng phần.",
  );
});

it("reads the sheet's word for every one of the owner's ten segment values, and the edges", () => {
  const segments = ["rightArm", "leftArm", "trunk", "rightLeg", "leftLeg"] as const;
  expect(segments.map((s) => bandOf("lean", LEAN[s].pct))).toEqual([
    "normal",
    "normal",
    "normal",
    "over",
    "over",
  ]);
  expect(segments.map((s) => bandOf("fat", FAT[s].pct))).toEqual(Array(5).fill("under"));
  expect([89.9, 90, 110, 110.1].map((p) => bandOf("lean", p))).toEqual([
    "under",
    "normal",
    "normal",
    "over",
  ]);
  expect([79.9, 80, 160, 160.1].map((p) => bandOf("fat", p))).toEqual([
    "under",
    "normal",
    "normal",
    "over",
  ]);
});

it("with WebGL 2, loads the scene, hands it the canvas, colours and labels, and lets it go", async () => {
  const { gl } = withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { unmount } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  // While three.js loads: a quiet neutral stand-in, no labels yet.
  expect(new Set(classesOf("trunk"))).toEqual(new Set(["fill-fill"]));
  expect(document.querySelector("[data-label]")).toBeNull();

  await waitFor(() => expect(live.update).toHaveBeenCalled());
  expect(scene.imported).toBe(true);
  expect(scene.mount).toHaveBeenCalledTimes(1);
  const input = inputOf();
  expect(input.gl).toBe(gl);
  expect(input.canvas).toBeInstanceOf(HTMLCanvasElement);
  expect(input.box).toBe(screen.getByRole("img"));
  expect(input.figure).toBe(FIGURE);
  // jsdom has no stylesheet: the light tokens. Green for Normal, teal for Over, the fill's grey
  // on the white card for the head.
  expect(live.update).toHaveBeenLastCalledWith({
    segments: {
      rightArm: "#34c759",
      leftArm: "#34c759",
      trunk: "#34c759",
      rightLeg: "#0098a8",
      leftLeg: "#0098a8",
    },
    neutral: "#e4e4e6",
  });
  // The flat figure is gone; the scene places the labels it is handed.
  expect(document.querySelector("svg")).toBeNull();
  expect(input.label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%");
  expect(input.label("trunk")).toBe(label("trunk"));

  unmount();
  expect(live.dispose).toHaveBeenCalledTimes(1);
});

it("recolours the 3D figure for a new mode and when the page turns dark", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { rerender } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(live.update).toHaveBeenCalledTimes(1));

  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  // Fat Under: 35 % of the orange on the white card.
  expect(live.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ segments: expect.objectContaining({ trunk: "#ffd7b4" }) }),
  );
  expect(inputOf().label("trunk")).toHaveTextContent("Thân1,9 kg46,5%");

  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden />);
  expect(inputOf().label("trunk")).toHaveTextContent("Thân•••");
  const updates = live.update.mock.calls.length;

  document.documentElement.classList.add("dark");
  try {
    await waitFor(() => expect(live.update).toHaveBeenCalledTimes(updates + 1));
  } finally {
    document.documentElement.classList.remove("dark");
  }
});

it("falls back to the flat figure when the scene cannot start, letting the context go", async () => {
  const { loseContext } = withWebGl();
  scene.mount.mockImplementation(() => {
    throw new Error("no GPU today");
  });
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(classesOf("leftLeg")).toEqual(Array(3).fill("fill-body")));
  expect(label("leftArm")).toHaveTextContent("2,71 kg");
  expect(loseContext).toHaveBeenCalled();
});

it("falls back to the flat figure when the GPU drops the context", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(live.update).toHaveBeenCalled());

  act(() => inputOf().onLost());
  expect(live.dispose).toHaveBeenCalledTimes(1);
  expect(classesOf("trunk")).toEqual(["fill-zone-ok"]);
  expect(label("rightLeg")).toHaveTextContent("8,32 kg");
});
