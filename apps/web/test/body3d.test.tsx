import { INBODY_SEGMENTS, type InBodySegment } from "@forge/engine";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { Body3D, bandOf, FIGURE, type SegmentReadings } from "../src/components/inbody/Body3D.tsx";
import type { SceneColours, SceneInput } from "../src/components/inbody/body3dScene.ts";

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

// The scene's own tests (at the end) load the real module through vi.importActual, on real
// three.js but for the renderer: jsdom has no WebGL. The stand-in draws nothing and keeps the
// figure's turn at each frame it is asked to draw.
const gpu = vi.hoisted(() => ({ angles: [] as number[] }));
vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<typeof import("three")>();
  class WebGLRenderer {
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render(drawn: import("three").Scene) {
      gpu.angles.push(drawn.getObjectByProperty("type", "Group")?.rotation.y ?? Number.NaN);
    }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...three, WebGLRenderer };
});

beforeEach(() => {
  scene.mount.mockReset();
  gpu.angles.length = 0;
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
  expect(new Set(classesOf("neutral"))).toEqual(new Set(["fill-text"]));
  // One layer at 15 %, under the coloured pieces: overlaps never darken.
  expect(document.querySelector('path[data-segment="neutral"]')?.parentElement).toHaveClass(
    "opacity-15",
  );

  expect(label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%Chuẩn");
  expect(label("rightArm")).toHaveTextContent("Tay phải2,63 kg98,4%Chuẩn");
  expect(label("trunk")).toHaveTextContent("Thân22,6 kg106,3%Chuẩn");
  expect(label("rightLeg")).toHaveTextContent("Chân phải8,32 kg112,1%Trên chuẩn");
  expect(label("leftLeg")).toHaveTextContent("Chân trái8,21 kg110,7%Trên chuẩn");
  // Each label's dot is its segment's colour, and its word says the same: never colour alone.
  expect(label("leftLeg")?.querySelector(".bg-body")).not.toBeNull();
  expect(label("trunk")?.querySelector(".bg-zone-ok")).not.toBeNull();
  // A solid chip: the trunk's sits on the body, whose colour must not tint the text (AA).
  expect(label("trunk")).toHaveClass("bg-card");
  // Front on: the person's left on the screen's right.
  expect(Number.parseFloat(label("leftArm")?.style.marginLeft ?? "")).toBeGreaterThan(0);
  expect(Number.parseFloat(label("rightArm")?.style.marginLeft ?? "")).toBeLessThan(0);
  expect(Number.parseFloat(label("leftLeg")?.style.marginLeft ?? "")).toBeGreaterThan(0);
  // The legend says what the colours mean, in words.
  expect(within(screen.getByRole("list")).getByText("Trên chuẩn")).toBeInTheDocument();
  expect(screen.getByText("Chuẩn là 90–110% mức chuẩn của máy.")).toBeInTheDocument();
});

it("names every reading in the figure's label, in the sheet's order and words", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  expect(screen.getByRole("img")).toHaveAttribute(
    "aria-label",
    "Cơ từng vùng. Tay phải: 2,63 kg, 98,4%, chuẩn. Tay trái: 2,71 kg, 101,5%, chuẩn. " +
      "Thân: 22,6 kg, 106,3%, chuẩn. Chân phải: 8,32 kg, 112,1%, trên chuẩn. " +
      "Chân trái: 8,21 kg, 110,7%, trên chuẩn.",
  );
});

it("shades fat by amount: the owner's, all under the normal band, in the lightest shade", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  const palest = "fill-[color-mix(in_srgb,var(--color-zone-watch)_35%,white)]";
  for (const s of ["rightArm", "leftArm", "rightLeg", "leftLeg"])
    expect(classesOf(s)).toEqual(Array(3).fill(palest));
  expect(classesOf("trunk")).toEqual([palest]);
  expect(label("trunk")).toHaveTextContent("Thân1,9 kg46,5%Dưới chuẩn");
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
    "Mỡ từng vùng. Tay phải: 0,2 kg, 41,9%, dưới chuẩn. Tay trái: 0,2 kg, 35,7%, dưới chuẩn. " +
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
    "Cơ từng vùng. Tay phải: chuẩn. Tay trái: chuẩn. Thân: chuẩn. Chân phải: trên chuẩn. " +
      "Chân trái: trên chuẩn.",
  );
  // The bands are words, not the owner's numbers: the colours and the words stay.
  expect(classesOf("leftLeg")).toEqual(Array(3).fill("fill-body"));
  expect(label("trunk")).toHaveTextContent("Thân•••Chuẩn");
  expect(label("leftLeg")).toHaveTextContent("Chân trái•••Trên chuẩn");
});

it("draws a neutral figure and says so when the scan has no segment readings", () => {
  render(<Body3D lean={null} fat={null} mode="lean" hidden={false} />);
  expect(new Set(classesOf("leftArm"))).toEqual(new Set(["fill-text"]));
  expect(document.querySelector("[data-label]")).toBeNull();
  expect(screen.getByText("Lần đo này không có số từng vùng.")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute(
    "aria-label",
    "Cơ từng vùng. Lần đo này không có số từng vùng.",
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
  expect(new Set(classesOf("trunk"))).toEqual(new Set(["fill-text"]));
  expect(document.querySelector("[data-label]")).toBeNull();

  await waitFor(() => expect(live.update).toHaveBeenCalled());
  expect(scene.imported).toBe(true);
  expect(scene.mount).toHaveBeenCalledTimes(1);
  const input = inputOf();
  expect(input.gl).toBe(gl);
  expect(input.canvas).toBeInstanceOf(HTMLCanvasElement);
  expect(input.box).toBe(screen.getByRole("img"));
  expect(input.figure).toBe(FIGURE);
  // jsdom has no stylesheet: the light tokens. Green for Normal, teal for Over, and for the head
  // the label colour at 15 % on the white card.
  expect(live.update).toHaveBeenLastCalledWith({
    segments: {
      rightArm: "#34c759",
      leftArm: "#34c759",
      trunk: "#34c759",
      rightLeg: "#0098a8",
      leftLeg: "#0098a8",
    },
    neutral: "#d9d9d9",
  });
  // The flat figure is gone; the scene places the labels it is handed.
  expect(document.querySelector("svg")).toBeNull();
  expect(input.label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%Chuẩn");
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
  expect(inputOf().label("trunk")).toHaveTextContent("Thân1,9 kg46,5%Dưới chuẩn");

  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden />);
  expect(inputOf().label("trunk")).toHaveTextContent("Thân•••Dưới chuẩn");
  const updates = live.update.mock.calls.length;

  document.documentElement.classList.add("dark");
  try {
    await waitFor(() => expect(live.update).toHaveBeenCalledTimes(updates + 1));
  } finally {
    document.documentElement.classList.remove("dark");
  }
});

it("reads the tokens as the built CSS writes them, short hex included", async () => {
  // The production build minifies the dark tokens to "#fff" and the low zone to "#fc0".
  const tokens = {
    "--color-card": "#1c1c1e",
    "--color-text": "#fff",
    "--color-zone-low": "#fc0",
    "--color-zone-ok": "#34c759",
    "--color-body": "#00d2e0",
  };
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(tokens)) root.setProperty(name, value);
  try {
    withWebGl();
    const live = fakeScene();
    scene.mount.mockReturnValue(live);
    const short: SegmentReadings = { ...LEAN, rightArm: { kg: 2.2, pct: 84 } };
    render(<Body3D lean={short} fat={FAT} mode="lean" hidden={false} />);
    await waitFor(() => expect(live.update).toHaveBeenCalled());
    expect(live.update).toHaveBeenLastCalledWith({
      segments: {
        rightArm: "#ffcc00",
        leftArm: "#34c759",
        trunk: "#34c759",
        rightLeg: "#00d2e0",
        leftLeg: "#00d2e0",
      },
      // White at 15 % on the dark card.
      neutral: "#3e3e40",
    });
  } finally {
    for (const name of Object.keys(tokens)) root.removeProperty(name);
  }
});

it("drops a scene that arrives after unmount, and lets its context go (StrictMode mounts twice)", async () => {
  const { loseContext } = withWebGl();
  scene.mount.mockReturnValue(fakeScene());
  const { unmount } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  unmount();
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(scene.mount).not.toHaveBeenCalled();
  expect(loseContext).toHaveBeenCalledTimes(1);
});

it("stays flat when the browser refuses a WebGL 2 context (a software renderer, too many open)", async () => {
  withWebGl();
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(classesOf("rightLeg")).toEqual(Array(3).fill("fill-body")));
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(scene.mount).not.toHaveBeenCalled();
  expect(label("rightLeg")).toHaveTextContent("8,32 kg");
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

// The scene itself, on a page the test drives: an iPhone X's card (311 × 320 px), the screen's
// frames, the IntersectionObserver, the tab's visibility and Reduce Motion.

const COLOURS: SceneColours = {
  segments: {
    rightArm: "#34c759",
    leftArm: "#34c759",
    trunk: "#34c759",
    rightLeg: "#0098a8",
    leftLeg: "#0098a8",
  },
  neutral: "#d9d9d9",
};
const WIDTH = 311;

async function openScene({ motion = true } = {}) {
  const { mountBody } = await vi.importActual<
    typeof import("../src/components/inbody/body3dScene.ts")
  >("../src/components/inbody/body3dScene.ts");
  const frames = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  let now = 0;
  let seen: (visible: boolean) => void = () => {};
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
    frames.set(++lastId, frame);
    return lastId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: motion && query === "(prefers-reduced-motion: no-preference)",
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(report: (entries: Array<{ isIntersecting: boolean }>) => void) {
        seen = (visible) => report([{ isIntersecting: visible }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );

  const box = document.createElement("div");
  Object.defineProperties(box, { clientWidth: { value: WIDTH }, clientHeight: { value: 320 } });
  box.setPointerCapture = () => {};
  const labels = Object.fromEntries(
    INBODY_SEGMENTS.map((s) => [s, document.createElement("span")]),
  ) as Record<InBodySegment, HTMLSpanElement>;
  const live = mountBody({
    canvas: document.createElement("canvas"),
    gl: {} as WebGL2RenderingContext,
    box,
    figure: FIGURE,
    label: (s) => labels[s],
    onLost: () => {},
  });
  live.update(COLOURS);
  return {
    live,
    labels,
    /** The IntersectionObserver's report: the box came into view, or left it. */
    show: (visible: boolean) => seen(visible),
    /** How many frames the scene has asked the screen for. */
    pending: () => frames.size,
    /** The screen's frames for ms, one each 16 ms, as long as the scene asks for them. */
    run(ms: number) {
      for (const end = now + ms; now < end && frames.size > 0; ) {
        now += 16;
        const due = [...frames.values()];
        frames.clear();
        for (const frame of due) frame(now);
      }
    },
    /** One finger on the figure: a pointer event at x px, at t ms. */
    finger(type: string, x: number, t: number) {
      const event = new PointerEvent(type, {
        pointerId: 1,
        isPrimary: true,
        pointerType: "touch",
        clientX: x,
      });
      Object.defineProperty(event, "timeStamp", { value: t });
      box.dispatchEvent(event);
    },
  };
}

/** The figure's turn in the last frame drawn, radians; 0 faces the viewer. */
const turned = () => gpu.angles.at(-1) ?? Number.NaN;
/** A label's centre across the box, px, as the scene places it. */
const across = (el: HTMLElement) =>
  Number.parseFloat(/translate\(([-\d.]+)px/.exec(el.style.transform)?.[1] ?? "");

it("lets a tap, or a scroll that starts on the figure, leave the opening turn to end facing front", async () => {
  const page = await openScene();
  try {
    page.show(true);
    // A third of the way round, the figure is side on: its arm and leg labels have faded out.
    page.run(2400);
    expect(Math.abs(Math.cos(turned()))).toBeLessThan(0.3);
    expect(page.labels.leftArm.style.opacity).toBe("0");

    // A tap: the turn waits under the finger, then goes on.
    page.finger("pointerdown", 150, 2400);
    page.finger("pointerup", 150, 2480);
    page.run(800);

    // A scroll: the finger drifts a few px sideways, then the browser takes the touch over.
    page.finger("pointerdown", 150, 3300);
    page.run(16);
    const held = turned();
    page.finger("pointermove", 156, 3316);
    page.run(16);
    expect(turned()).toBe(held);
    page.finger("pointercancel", 156, 3330);

    page.run(7000);
    expect(turned()).toBe(0);
    for (const s of INBODY_SEGMENTS)
      expect(page.labels[s].style.opacity).toBe(s === "trunk" ? "" : "1");
    // Front on, the person's left is on the screen's right.
    expect(across(page.labels.leftArm)).toBeGreaterThan(WIDTH / 2);
    expect(across(page.labels.rightArm)).toBeLessThan(WIDTH / 2);
    expect(page.pending()).toBe(0);
  } finally {
    page.live.dispose();
  }
});

it("turns with the finger once it goes 8 px sideways, which ends the opening turn there", async () => {
  const page = await openScene();
  try {
    page.show(true);
    page.run(1000);
    page.finger("pointerdown", 100, 1000);
    page.run(16);
    const from = turned();
    page.finger("pointermove", 108, 1016); // 8 px: still a tap
    page.run(16);
    expect(turned()).toBe(from);
    page.finger("pointermove", 140, 1032); // past it: 0.012 rad a px, from where it went down
    page.run(16);
    expect(turned()).toBeCloseTo(from + 40 * 0.012);
    page.finger("pointerup", 140, 1200); // lifted after a pause: it stays, no turn left to end
    expect(page.pending()).toBe(0);
    page.run(7000);
    expect(turned()).toBeCloseTo(from + 40 * 0.012);

    // A flick, lifted while moving, glides on and slows down; then the frames stop.
    page.finger("pointerdown", 140, 9000);
    page.finger("pointermove", 200, 9016);
    page.finger("pointerup", 200, 9024);
    page.run(5000);
    expect(turned()).toBeGreaterThan(from + 100 * 0.012 + 1);
    expect(page.pending()).toBe(0);
  } finally {
    page.live.dispose();
  }
});

it("asks for no frame off screen or in a hidden tab, and goes on when back (battery)", async () => {
  const page = await openScene();
  try {
    // Mounted below the fold: one still frame for the colours, then nothing.
    expect(gpu.angles).toEqual([0]);
    expect(page.pending()).toBe(0);

    page.show(true);
    page.run(1000);
    const onScreen = gpu.angles.length;
    expect(onScreen).toBeGreaterThan(50);

    // Scrolled away mid-turn: the frame already asked for is the last.
    page.show(false);
    page.run(1000);
    expect(gpu.angles.length).toBe(onScreen + 1);
    expect(page.pending()).toBe(0);

    // Back on screen, then another app in front.
    page.show(true);
    const hidden = vi.spyOn(Document.prototype, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    page.run(1000);
    expect(gpu.angles.length).toBe(onScreen + 2);
    expect(page.pending()).toBe(0);

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    page.run(7000);
    expect(turned()).toBe(0);
    expect(page.pending()).toBe(0);
  } finally {
    page.live.dispose();
  }
});

it("with Reduce Motion on, makes no opening turn and no glide", async () => {
  const page = await openScene({ motion: false });
  try {
    page.show(true);
    expect(page.pending()).toBe(0);
    expect(gpu.angles).toEqual([0]);
    // The flick that glides with motion on stops where the finger lifts.
    page.finger("pointerdown", 100, 0);
    page.finger("pointermove", 130, 16);
    page.finger("pointerup", 130, 24);
    page.run(1000);
    expect(turned()).toBeCloseTo(30 * 0.012);
    expect(page.pending()).toBe(0);
  } finally {
    page.live.dispose();
  }
});
