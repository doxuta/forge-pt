import { INBODY_SEGMENTS, type InBodySegment } from "@forge/engine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { Body3D, bandOf, FIGURE, type SegmentReadings } from "../src/components/inbody/Body3D.tsx";
import type { Body3DPart } from "../src/components/inbody/body3dFit.ts";
import type {
  BodyAssets,
  Pick,
  SceneColours,
  SceneInput,
} from "../src/components/inbody/body3dScene.ts";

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

/**
 * Body3D under the app's queries, already answered: the profile (172 cm, male) and the Số đo
 * series (two days of each of three sites; the newer reading must win). Null data: the query
 * failed (offline on a first visit).
 */
function render(
  ui: ReactElement,
  data: { profile?: unknown; body?: unknown; week?: unknown } = {
    profile: { profile: { heightCm: 172, sex: "male" } },
    body: {
      series: {
        chest: [
          { day: "2026-11-02", cm: 82 },
          { day: "2026-10-20", cm: 83 },
        ],
        waist: [{ day: "2026-11-02", cm: 73 }],
        arm: [
          { day: "2026-10-20", cm: 30.5 },
          { day: "2026-11-02", cm: 31 },
        ],
      },
    },
  },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  if (data.profile) client.setQueryData(["profile"], data.profile);
  if (data.body) client.setQueryData(["body"], data.body);
  if (data.week) client.setQueryData(["week"], data.week);
  const wrap = (node: ReactElement) => (
    <QueryClientProvider client={client}>{node}</QueryClientProvider>
  );
  const out = rtlRender(wrap(ui));
  return { ...out, rerender: (next: ReactElement) => out.rerender(wrap(next)) };
}

// three.js stands behind this module: the flag says whether Body3D ever imported it.
const scene = vi.hoisted(() => ({ imported: false, mount: vi.fn() }));
vi.mock("../src/components/inbody/body3dScene.ts", () => {
  scene.imported = true;
  return { mountBody: scene.mount };
});

// The scene's own tests (at the end) load the real module through vi.importActual, on real
// three.js but for the renderer: jsdom has no WebGL. The stand-in draws nothing and keeps the
// figure's turn at each frame it is asked to draw.
const gpu = vi.hoisted(() => ({
  angles: [] as number[],
  distances: [] as number[],
  cameraZ: [] as number[],
  /** The scene last drawn: what is in it, and what shows. */
  drawn: null as import("three").Scene | null,
}));
vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<typeof import("three")>();
  class WebGLRenderer {
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render(drawn: import("three").Scene, camera: import("three").Camera) {
      gpu.angles.push(drawn.getObjectByProperty("type", "Group")?.rotation.y ?? Number.NaN);
      // How close the view looks; the camera itself stays put (cameraZ), the lens zooms.
      gpu.distances.push(camera.position.z / (camera as import("three").PerspectiveCamera).zoom);
      gpu.cameraZ.push(camera.position.z);
      gpu.drawn = drawn;
    }
    dispose() {}
    forceContextLoss() {}
    initTexture() {}
    compileAsync() {
      return Promise.resolve();
    }
  }
  // The room light is rendered on the GPU: a plain texture stands in.
  class PMREMGenerator {
    fromScene() {
      return { texture: new three.Texture() };
    }
    dispose() {}
  }
  return { ...three, WebGLRenderer, PMREMGenerator };
});

beforeEach(() => {
  scene.mount.mockReset();
  gpu.angles.length = 0;
  gpu.distances.length = 0;
  gpu.cameraZ.length = 0;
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
const fakeScene = (ready: Promise<void> = Promise.resolve()) => ({
  ready,
  update: vi.fn(),
  fit: vi.fn(),
  selectSite: vi.fn(),
  setPose: vi.fn(),
  dispose: vi.fn(),
});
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
  // No plate: a label stands on the card, and could never hide muscle.
  expect(label("trunk")).not.toHaveClass("bg-card");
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

it("shades fat by band in three distinct colours: the owner's, all under the band, in grey", () => {
  render(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  for (const s of ["rightArm", "leftArm", "rightLeg", "leftLeg"])
    expect(classesOf(s)).toEqual(Array(3).fill("fill-tile-gray"));
  expect(classesOf("trunk")).toEqual(["fill-tile-gray"]);
  expect(label("trunk")).toHaveTextContent("Thân1,9 kg46,5%Dưới chuẩn");
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
    "Mỡ từng vùng. Tay phải: 0,2 kg, 41,9%, dưới chuẩn. Tay trái: 0,2 kg, 35,7%, dưới chuẩn. " +
      "Thân: 1,9 kg, 46,5%, dưới chuẩn. Chân phải: 1,1 kg, 67%, dưới chuẩn. " +
      "Chân trái: 1,1 kg, 66%, dưới chuẩn.",
  );
  expect(screen.getByText("Chuẩn là 80–160% lượng mỡ bình thường.")).toBeInTheDocument();
  // Within the band in the light green, above it in the orange: never a warning for normal fat.
  const some: SegmentReadings = {
    ...FAT,
    trunk: { kg: 4, pct: 120 },
    rightLeg: { kg: 4, pct: 190 },
  };
  render(<Body3D lean={LEAN} fat={some} mode="fat" hidden={false} />);
  expect(classesOf("trunk")).toContain("fill-zone-lowish");
  expect(classesOf("rightLeg")).toContain("fill-zone-watch");
  // The legend's dots carry a hairline ring: pale ones still show on the white card.
  for (const dot of within(screen.getAllByRole("list")[0] as HTMLElement).getAllByRole("listitem"))
    expect(dot.querySelector("span")).toHaveClass("ring-1");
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
  let loaded: () => void = () => {};
  const live = fakeScene(new Promise((resolve) => (loaded = resolve)));
  scene.mount.mockReturnValue(live);
  const { unmount } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  // While the model loads: a line saying so, no figure (the capsule stand-in is gone), and the
  // numbers already where the flat figure puts them.
  expect(screen.getByText("Đang tải mô hình…")).toBeInTheDocument();
  expect(document.querySelector("svg")).toBeNull();
  expect(label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%Chuẩn");
  expect(Number.parseFloat(label("leftArm")?.style.marginLeft ?? "")).toBeGreaterThan(0);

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
    mode: "lean",
    dark: false,
    layer: "muscle",
    colours: {
      segments: {
        rightArm: "#34c759",
        leftArm: "#34c759",
        trunk: "#34c759",
        rightLeg: "#0098a8",
        leftLeg: "#0098a8",
      },
      neutral: "#d9d9d9",
      levels: { rightArm: 1, leftArm: 1, trunk: 1, rightLeg: 2, leftLeg: 2 },
    },
    // The waist's tape is inside its standard: its ring in the green. The chest and arm have no
    // standard without a wrist to size it by, so their rings stay plain.
    rings: { waist: "#34c759" },
    // No site under its standard, and no week read yet.
    edges: {},
  });
  // Still loading until the scene says it is ready.
  expect(screen.getByText("Đang tải mô hình…")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();

  act(() => loaded());
  await waitFor(() => expect(screen.queryByText("Đang tải mô hình…")).toBeNull());
  // The scene places the labels it is handed.
  expect(input.label("leftArm")).toHaveTextContent("Tay trái2,71 kg101,5%Chuẩn");
  expect(input.label("trunk")).toBe(label("trunk"));
  // The model's credit, as CC BY asks: title, author, linked to the source, that it was changed,
  // and the licence, linked to its text.
  const credit = screen.getByRole("link", { name: /Male Full Body Ecorche.*Diego Luján García/ });
  expect(credit).toHaveTextContent("(diegoluga), đã chỉnh sửa");
  expect(credit.getAttribute("href")).toMatch(
    /^https:\/\/sketchfab\.com\/3d-models\/male-full-body-ecorche-/,
  );
  expect(screen.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );
  expect(screen.getByText(/Kéo để xoay, chụm hai ngón để phóng to/)).toBeInTheDocument();

  unmount();
  expect(live.dispose).toHaveBeenCalledTimes(1);
});

it("sizes the body to the profile height, the latest tape of each site and the scan", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  await waitFor(() => expect(live.fit).toHaveBeenCalled());
  // Both segment blocks, whichever the view shows: the fit uses the lean and the fat mass.
  expect(live.fit).toHaveBeenLastCalledWith({
    heightCm: 172,
    sex: "male",
    girths: { chest: 82, waist: 73, arm: 31 },
    lean: LEAN,
    fat: FAT,
  });
  expect(live.fit).toHaveBeenCalledTimes(1);
});

it("fits to what there is when the profile and the tape cannot be read", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  // Failed queries (offline on a first visit): no height, no girths; the fit falls back.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
  );
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {});
  await waitFor(() => expect(live.fit).toHaveBeenCalled());
  const numbers = live.fit.mock.calls[0]?.[0];
  expect(numbers).toMatchObject({ sex: "male", girths: {}, lean: LEAN, fat: FAT });
  expect(Number.isNaN(numbers.heightCm)).toBe(true);
});

const PEC: Body3DPart = {
  id: 7,
  code: "PM",
  vi: "Cơ ngực lớn",
  en: "Pectoralis major",
  la: "M. pectoralis major",
  abbr: "PM",
  group: "chest",
  kind: "muscle",
  segment: "trunk",
  side: "R",
  shell: "Object_23:4",
};

it("names a tapped muscle and its group, and a tapped tape ring's girth, hidden under Ẩn số", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { rerender } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(screen.getAllByRole("link").length).toBeGreaterThan(0));
  const callout = () => document.querySelector<HTMLElement>("[data-callout]");
  const spoken = () => document.querySelector("[aria-live]")?.textContent;
  // jsdom lays nothing out: a phone card's box.
  const box = screen.getByRole("img");
  Object.defineProperties(box, { clientWidth: { value: 358 }, clientHeight: { value: 448 } });

  act(() => inputOf().onPick?.({ kind: "part", part: PEC, x: 120, y: 150 }));
  expect(callout()).toHaveTextContent("Cơ ngực lớnPectoralis majorNhóm ngực");
  expect(spoken()).toBe("Cơ ngực lớn. Pectoralis major. Nhóm ngực");
  // On the side of the find, at its height when there is room (no figure to dodge here), with a
  // hairline to the point tapped.
  expect(callout()).toHaveAttribute("data-side", "left");
  expect(callout()?.style.left).toBe("6px");
  expect(callout()?.style.top).toBe("150px");
  expect(document.querySelector("polyline")?.getAttribute("points")).toMatch(/ 120,150$/);

  const bone: Body3DPart = { ...PEC, vi: "Xương ức", en: "Sternum", group: null, kind: "bone" };
  act(() => inputOf().onPick?.({ kind: "part", part: bone, x: 200, y: 20 }));
  expect(callout()).toHaveTextContent("Xương ứcSternumXương");
  // Right of centre: the right side, kept inside the box.
  expect(callout()).toHaveAttribute("data-side", "right");
  expect(callout()?.style.top).toBe("50px");
  // A part named the same in English and Latin is named once.
  const trachea: Body3DPart = { ...PEC, vi: "Khí quản", en: "Trachea", la: "Trachea", group: null };

  const waist: Pick = {
    kind: "site",
    site: "waist",
    target: { skinCm: 73, muscleCm: 69.88, fatCm: 0.49, source: "tape" },
    cm: 73.004,
    x: 170,
    y: 180,
  };
  act(() => inputOf().onPick?.(waist));
  // With the site's standard and where the tape sits against it (half of 172 cm).
  expect(callout()).toHaveTextContent("Eo73 cmTốtChuẩn dưới 86 cmSố đo của bạn · Mô hình 73 cm");
  expect(spoken()).toBe("Eo: 73 cm. Chuẩn dưới 86 cm: Tốt. Số đo của bạn. Trên mô hình: 73 cm");
  // Its button under the figure shows it picked.
  expect(screen.getByRole("button", { name: "Eo" })).toHaveAttribute("aria-pressed", "true");
  // The arm's tape is taken flexed; the model says its arm hangs relaxed at that size.
  act(() => inputOf().onPick?.({ ...waist, site: "arm" }));
  expect(callout()).toHaveTextContent("Thả lỏng, to bằng lúc gồng");
  expect(spoken()).toContain("Tay mô hình thả lỏng, to bằng số đo khi gồng");
  act(() => inputOf().onPick?.({ kind: "part", part: trachea, x: 120, y: 150 }));
  expect(spoken()).toBe("Khí quản. Trachea");
  act(() => inputOf().onPick?.(waist));
  rerender(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden />);
  expect(callout()).toHaveTextContent("Eo•••TốtChuẩn dưới •••Số đo của bạn · Mô hình •••");
  expect(callout()).not.toHaveTextContent("73");
  expect(callout()).not.toHaveTextContent("86");
  expect(spoken()).not.toContain("73");

  // A site without a tape says where its girth came from.
  act(() =>
    inputOf().onPick?.({
      ...waist,
      site: "calf",
      target: { skinCm: 73, muscleCm: 69.88, fatCm: 0.49, source: "inbody" },
    }),
  );
  expect(callout()).toHaveTextContent("Bắp chân•••Chưa đo, ước từ InBody");
  // The shoulder ring says so when it was sized from the chest, not taped.
  act(() =>
    inputOf().onPick?.({
      ...waist,
      site: "shoulder",
      cm: 97.2,
      target: { skinCm: 97.25, source: "estimate" },
    }),
  );
  expect(callout()).toHaveTextContent("Vòng vai•••Chưa đo, ước từ vòng ngực");
  expect(callout()).not.toHaveTextContent("Khung vai");
  // Where the model's girdle could not come in to the number, it says its shoulders are the broader.
  act(() =>
    inputOf().onPick?.({
      ...waist,
      site: "shoulder",
      cm: 103.5,
      target: { skinCm: 97.3, source: "tape" },
    }),
  );
  expect(callout()).toHaveTextContent("Khung vai mô hình rộng hơn số đo");
  expect(spoken()).toContain("Khung vai mô hình rộng hơn số đo");

  act(() => inputOf().onPick?.(null));
  expect(callout()).toBeNull();
  expect(spoken()).toBe("");
});

it("puts a callout where the figure leaves room, its hairline at the ring's edge, and moves covered labels aside", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(screen.getAllByRole("link").length).toBeGreaterThan(0));
  const box = screen.getByRole("img");
  Object.defineProperties(box, { clientWidth: { value: 326 }, clientHeight: { value: 448 } });
  // A figure with hands out to 70 px either side of the middle, but only 23 px from the top 100 px
  // (the head) and 35 px from 340 px down (the shins).
  const body = {
    rowPx: 8,
    rows: Array.from({ length: 57 }, (_, r): [number, number] => {
      const half = r * 8 < 100 ? 23 : r * 8 >= 340 ? 35 : 70;
      return [163 - half, 163 + half];
    }),
  };
  const waist: Pick = {
    kind: "site",
    site: "waist",
    target: { skinCm: 73, muscleCm: 70, fatCm: 0.5, source: "tape" },
    cm: 73,
    x: 170,
    y: 180,
    body,
    ends: { left: [120, 182], right: [206, 178] },
  };
  const trunk = label("trunk");
  const legs = label("leftLeg");
  if (!trunk || !legs) throw new Error("no labels");
  const rect = (el: HTMLElement, left: number, top: number) => {
    el.getBoundingClientRect = () =>
      ({ left, right: left + 60, top, bottom: top + 50, width: 60, height: 50 }) as DOMRect;
  };
  rect(trunk, 6, 20);
  rect(legs, 260, 300);
  const card = (HTMLDivElement.prototype as HTMLElement).getBoundingClientRect;
  HTMLDivElement.prototype.getBoundingClientRect = function () {
    return this.hasAttribute("data-callout")
      ? ({ left: 6, right: 126, top: 6, bottom: 94 } as DOMRect)
      : card.call(this);
  };
  try {
    act(() => inputOf().onPick?.(waist));
    const callout = document.querySelector<HTMLElement>("[data-callout]");
    // 120 + 6 + 4 px don't fit beside the arms: it rises beside the head, the nearest room.
    expect(callout).toHaveAttribute("data-side", "right");
    const top = Number.parseFloat(callout?.style.top ?? "");
    expect(top).toBeLessThanOrEqual(56);
    // The hairline runs down the room outside the figure (past its 70 px hands), then across to
    // the ring's edge on that side, not over the body.
    const points = document.querySelector("polyline")?.getAttribute("points")?.split(" ") ?? [];
    expect(points.at(-1)).toBe("206,178");
    expect(Number(points[0]?.split(",")[0])).toBeGreaterThan(163 + 70);
    expect(points[1]).toBe(`${points[0]?.split(",")[0]},178`);
    // The label it covers steps aside, the other stays; both come back when it goes.
    expect(trunk.style.visibility).toBe("hidden");
    expect(legs.style.visibility).toBe("");
    act(() => inputOf().onPick?.(null));
    expect(trunk.style.visibility).toBe("");
  } finally {
    HTMLDivElement.prototype.getBoundingClientRect = card;
  }
});

it("opens each tape's girth from a row of buttons, for a finger, VoiceOver or a keyboard", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  const row = await screen.findByRole("group", { name: "Vòng đo" });
  const buttons = within(row).getAllByRole("button");
  expect(buttons.map((b) => b.textContent)).toEqual([
    "Ngực",
    "Eo",
    "Mông",
    // The shoulder ring: here sized from the chest's tape, so it has a ring to open.
    "Vòng vai",
    "Bắp tay (gồng)",
    "Cẳng tay",
    "Cổ tay",
    "Cổ",
    "Đùi",
    "Bắp chân",
    "Cổ chân",
  ]);
  for (const b of buttons) expect(b).toHaveClass("min-h-11");
  act(() => within(row).getByRole("button", { name: "Cổ tay" }).click());
  expect(live.selectSite).toHaveBeenLastCalledWith("wrist");
  // Picked (the scene answers through onPick), a second press lets it go.
  act(() =>
    inputOf().onPick?.({
      kind: "site",
      site: "wrist",
      target: { skinCm: 15, muscleCm: 13.8, fatCm: 0.19, source: "tape" },
      cm: 15.01,
      x: 120,
      y: 300,
    }),
  );
  // Picked, in the token with white text at 5.18:1 in both schemes (never bg-ink: 2.2:1 in dark).
  expect(within(row).getByRole("button", { name: "Cổ tay" })).toHaveClass("bg-tint", "text-white");
  expect(within(row).getByRole("button", { name: "Cổ" })).toHaveClass("bg-fill-3", "text-text");
  act(() => within(row).getByRole("button", { name: "Cổ tay" }).click());
  expect(live.selectSite).toHaveBeenLastCalledWith(null);
});

it("offers three poses by keyboard, standing first, and keeps the tape sites to standing", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  const poses = await screen.findByRole("group", { name: "Tư thế" });
  const buttons = within(poses).getAllByRole("button");
  expect(buttons.map((b) => b.textContent)).toEqual(["Đứng", "Gồng tay", "Mở xô"]);
  for (const b of buttons) {
    expect(b).toHaveClass("min-h-11");
    // Real buttons: focus and Enter or Space come with them.
    expect(b.tagName).toBe("BUTTON");
  }
  const pressed = () => buttons.map((b) => b.getAttribute("aria-pressed"));
  expect(pressed()).toEqual(["true", "false", "false"]);
  expect(screen.getByRole("group", { name: "Vòng đo" })).toBeInTheDocument();
  expect(live.setPose).not.toHaveBeenCalled();

  act(() => buttons[1]?.click());
  expect(live.setPose).toHaveBeenLastCalledWith("biceps");
  expect(pressed()).toEqual(["false", "true", "false"]);
  // The chips and rings are the standing body's, and the page says so.
  expect(screen.queryByRole("group", { name: "Vòng đo" })).toBeNull();
  expect(screen.getByText(/Vòng đo chỉ hiện khi đứng/)).toBeInTheDocument();

  act(() => buttons[2]?.click());
  expect(live.setPose).toHaveBeenLastCalledWith("lats");
  act(() => buttons[0]?.click());
  expect(live.setPose).toHaveBeenLastCalledWith("stand");
  expect(screen.getByRole("group", { name: "Vòng đo" })).toBeInTheDocument();
  expect(screen.queryByText(/chỉ hiện khi đứng/)).toBeNull();
});

it("shows the skeleton without the scan's numbers: no labels, no legend, no tape chips", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { rerender } = render(
    <Body3D lean={LEAN} fat={FAT} mode="lean" layer="skeleton" hidden={false} />,
  );
  await screen.findByRole("group", { name: "Tư thế" });
  // The scene is told, and gets no band colours: the numbers are about muscle and fat.
  expect(live.update).toHaveBeenLastCalledWith(
    expect.objectContaining({
      layer: "skeleton",
      colours: expect.objectContaining({ levels: null }),
    }),
  );
  expect(screen.getByRole("img")).toHaveAccessibleName(
    "Bộ xương của mô hình: cơ mờ đi, xương và sụn hiện rõ.",
  );
  expect(label("trunk")).toBeNull();
  expect(screen.queryByText(/Chuẩn là/)).toBeNull();
  expect(screen.queryByText("Lần đo này không có số từng vùng.")).toBeNull();
  expect(screen.queryByRole("group", { name: "Vòng đo" })).toBeNull();
  expect(screen.getByText(/Chạm vào một xương để xem tên/)).toBeInTheDocument();
  // The atlas the bones come from is credited beside the sculpt, with its own licence.
  expect(screen.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  // Back to the muscles: the numbers and the chips return.
  rerender(<Body3D lean={LEAN} fat={FAT} mode="lean" layer="muscle" hidden={false} />);
  expect(live.update).toHaveBeenLastCalledWith(expect.objectContaining({ layer: "muscle" }));
  expect(label("trunk")).not.toBeNull();
  expect(screen.getByRole("group", { name: "Vòng đo" })).toBeInTheDocument();
});

it("offers the shoulder ring only when it has one: a shoulder tape, or a chest tape to size it from", async () => {
  withWebGl();
  scene.mount.mockReturnValue(fakeScene());
  const first = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {
    profile: { profile: { heightCm: 172, sex: "male" } },
    body: { series: { waist: [{ day: "2026-11-02", cm: 73 }] } },
  });
  const row = await screen.findByRole("group", { name: "Vòng đo" });
  expect(within(row).queryByRole("button", { name: "Vòng vai" })).toBeNull();
  expect(within(row).getAllByRole("button")).toHaveLength(10);
  first.unmount();

  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {
    profile: { profile: { heightCm: 172, sex: "male" } },
    body: { series: { shoulder: [{ day: "2026-11-04", cm: 97.3 }] } },
  });
  const taped = await screen.findByRole("group", { name: "Vòng đo" });
  act(() => within(taped).getByRole("button", { name: "Vòng vai" }).click());
  expect(live.selectSite).toHaveBeenLastCalledWith("shoulder");
});

it("grades each tape against its standard: the ring's colour, the chip's dot and the callout's line", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const day = "2026-11-08";
  const tape = (cm: number) => [{ day, cm }];
  // The owner's tape of 2026-11-08.
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {
    profile: { profile: { heightCm: 172, sex: "male" } },
    body: {
      series: {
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
      },
    },
  });
  const row = await screen.findByRole("group", { name: "Vòng đo" });
  // Chest and shoulders under their standard (yellow), the rest inside it (green); the forearm
  // and the two bones have none, so their rings stay plain.
  await waitFor(() =>
    expect(live.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        rings: {
          chest: "#ffcc00",
          shoulder: "#ffcc00",
          waist: "#34c759",
          hip: "#34c759",
          arm: "#34c759",
          neck: "#34c759",
          thigh: "#34c759",
          calf: "#34c759",
        },
      }),
    ),
  );
  const chip = (name: string) => within(row).getByRole("button", { name });
  expect(chip("Ngực")).toHaveAttribute("aria-description", "Dưới chuẩn");
  expect(chip("Ngực").querySelector("span")).toHaveClass("bg-zone-low");
  expect(chip("Bắp tay (gồng)")).toHaveAttribute("aria-description", "Vừa");
  expect(chip("Bắp tay (gồng)").querySelector("span")).toHaveClass("bg-zone-ok");
  expect(chip("Cẳng tay")).not.toHaveAttribute("aria-description");
  expect(chip("Cẳng tay").querySelector("span")).toBeNull();

  const box = screen.getByRole("img");
  Object.defineProperties(box, { clientWidth: { value: 358 }, clientHeight: { value: 448 } });
  act(() =>
    inputOf().onPick?.({
      kind: "site",
      site: "chest",
      target: { skinCm: 82, muscleCm: 80, fatCm: 0.3, source: "tape" },
      cm: 82.01,
      x: 170,
      y: 120,
    }),
  );
  const callout = document.querySelector<HTMLElement>("[data-callout]");
  expect(callout).toHaveTextContent("Ngực82 cmDưới chuẩnChuẩn 87,7–93,9 cm");
  expect(document.querySelector("[aria-live]")?.textContent).toContain(
    "Chuẩn 87,7–93,9 cm: Dưới chuẩn",
  );
});

it("marks the lower edge of the standard for a site under it, and says what the dashed ring is", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const tape = (cm: number) => [{ day: "2026-11-08", cm }];
  const { rerender } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {
    profile: { profile: { heightCm: 172, sex: "male" } },
    // Chest under its standard (87,7 to 93,9 cm for his wrist), waist and arm inside theirs.
    body: { series: { chest: tape(82), waist: tape(73), arm: tape(31), wrist: tape(15) } },
  });
  await screen.findByRole("group", { name: "Vòng đo" });
  // The chest's ring, 87,7 / 82 as wide: where the tape would lie at the standard's low end.
  await waitFor(() =>
    expect(live.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ edges: { chest: expect.closeTo(87.7 / 82, 3) } }),
    ),
  );
  expect(screen.getByText("Vòng mờ: mép dưới của chuẩn.")).toBeInTheDocument();
  // The rings go in a pose and on the skeleton, and the line with them.
  const poses = screen.getByRole("group", { name: "Tư thế" });
  act(() => within(poses).getByRole("button", { name: "Gồng tay" }).click());
  expect(screen.queryByText("Vòng mờ: mép dưới của chuẩn.")).toBeNull();
  act(() => within(poses).getByRole("button", { name: "Đứng" }).click());
  expect(screen.getByText("Vòng mờ: mép dưới của chuẩn.")).toBeInTheDocument();
  rerender(<Body3D lean={LEAN} fat={FAT} mode="lean" layer="skeleton" hidden={false} />);
  expect(screen.queryByText("Vòng mờ: mép dưới của chuẩn.")).toBeNull();
});

it("says nothing of a dashed ring when no site is under its standard", async () => {
  withWebGl();
  scene.mount.mockReturnValue(fakeScene());
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await screen.findByRole("group", { name: "Vòng đo" });
  expect(screen.queryByText(/Vòng mờ/)).toBeNull();
});

const WEEK = {
  volume: [
    { muscle: "chest", done: 6, planned: 6, min: 10, max: 20 },
    { muscle: "quads", done: 12, planned: 0, min: 10, max: 20 },
    { muscle: "lats", done: 0, planned: 10, min: 10, max: 20 },
  ],
};

it("tints the muscles by the week's training on Tuần này, in place of the scan's view", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { rerender } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />, {
    profile: { profile: { heightCm: 172, sex: "male" } },
    body: { series: { waist: [{ day: "2026-11-02", cm: 73 }] } },
    week: WEEK,
  });
  const colours = await screen.findByRole("group", { name: "Màu trên cơ" });
  const choice = (name: string) => within(colours).getByRole("button", { name });
  // It opens on the scan, with the week's shares already in the scene's hands.
  expect(choice("Lần đo")).toHaveAttribute("aria-pressed", "true");
  expect(choice("Tuần này")).toHaveAttribute("aria-pressed", "false");
  expect(live.update).toHaveBeenLastCalledWith(expect.objectContaining({ layer: "muscle" }));

  act(() => choice("Tuần này").click());
  expect(choice("Tuần này")).toHaveAttribute("aria-pressed", "true");
  // Each group's share of its week done, in training's blue; a group with no set is left out
  // (grey). The scan's bands go: no band colour on the outline, no labels, no tape chips.
  expect(live.update).toHaveBeenLastCalledWith(
    expect.objectContaining({
      layer: "week",
      week: { shares: { chest: 0.5, quads: 1 }, colour: "#0088ff" },
      colours: expect.objectContaining({ levels: null }),
    }),
  );
  expect(label("trunk")).toBeNull();
  expect(screen.queryByRole("group", { name: "Vòng đo" })).toBeNull();
  expect(screen.queryByText(/Chuẩn là/)).toBeNull();
  expect(screen.queryByText("Lần đo này không có số từng vùng.")).toBeNull();
  // The colours in words: under the figure, and in its name for VoiceOver. Facts only.
  for (const word of ["Chưa tập", "Đã tập một phần", "Đã tập đủ"])
    expect(screen.getByText(word)).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAccessibleName(
    "Cơ tô màu theo các buổi tập của tuần này. Ngực: đã tập 6 trên 12 hiệp. Đùi trước: đã tập 12 trên 12 hiệp. Xô: đã tập 0 trên 10 hiệp.",
  );
  expect(screen.getByText(/Chạm vào một cơ để xem\.$/)).toBeInTheDocument();
  // The poses stay.
  expect(screen.getByRole("group", { name: "Tư thế" })).toBeInTheDocument();

  // Another of the card's views (fat) is a new choice: the scan's view again.
  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  expect(live.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ layer: "muscle", mode: "fat" }),
  );
  expect(choice("Lần đo")).toHaveAttribute("aria-pressed", "true");
  expect(label("trunk")).not.toBeNull();
  // And back by its own button.
  act(() => choice("Tuần này").click());
  act(() => choice("Lần đo").click());
  expect(live.update).toHaveBeenLastCalledWith(expect.objectContaining({ layer: "muscle" }));
  expect(screen.getByRole("group", { name: "Vòng đo" })).toBeInTheDocument();
  // The skeleton has no muscles to tint.
  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" layer="skeleton" hidden={false} />);
  expect(screen.queryByRole("group", { name: "Màu trên cơ" })).toBeNull();
});

it("offers no week layer without a week to read (no programme yet, or offline)", async () => {
  withWebGl();
  scene.mount.mockReturnValue(fakeScene());
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await screen.findByRole("group", { name: "Tư thế" });
  expect(screen.queryByRole("group", { name: "Màu trên cơ" })).toBeNull();
});

it("says the fat layer also waits for standing, in the fat view only", async () => {
  withWebGl();
  scene.mount.mockReturnValue(fakeScene());
  render(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  const poses = await screen.findByRole("group", { name: "Tư thế" });
  act(() => within(poses).getByRole("button", { name: "Mở xô" }).click());
  expect(screen.getByText(/Vòng đo và lớp mỡ chỉ hiện khi đứng/)).toBeInTheDocument();
});

it("falls back to the flat figure when the model cannot load", async () => {
  const { loseContext } = withWebGl();
  const live = fakeScene(Promise.reject(new Error("offline")));
  scene.mount.mockReturnValue(live);
  render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(classesOf("rightLeg")).toEqual(Array(3).fill("fill-body")));
  expect(live.dispose).toHaveBeenCalledTimes(1);
  expect(loseContext).not.toHaveBeenCalled(); // the scene's dispose lets its context go
  expect(screen.queryByText("Đang tải mô hình…")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
});

it("recolours the 3D figure for a new mode and when the page turns dark", async () => {
  withWebGl();
  const live = fakeScene();
  scene.mount.mockReturnValue(live);
  const { rerender } = render(<Body3D lean={LEAN} fat={FAT} mode="lean" hidden={false} />);
  await waitFor(() => expect(screen.getAllByRole("link").length).toBeGreaterThan(0));

  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden={false} />);
  // Fat Under: neutral grey, its shell the thinnest.
  expect(live.update).toHaveBeenLastCalledWith(
    expect.objectContaining({
      mode: "fat",
      colours: expect.objectContaining({
        segments: expect.objectContaining({ trunk: "#8e8e93" }),
        levels: { rightArm: 0, leftArm: 0, trunk: 0, rightLeg: 0, leftLeg: 0 },
      }),
    }),
  );
  expect(inputOf().label("trunk")).toHaveTextContent("Thân1,9 kg46,5%Dưới chuẩn");

  rerender(<Body3D lean={LEAN} fat={FAT} mode="fat" hidden />);
  expect(inputOf().label("trunk")).toHaveTextContent("Thân•••Dưới chuẩn");
  const updates = live.update.mock.calls.length;

  document.documentElement.classList.add("dark");
  try {
    await waitFor(() => expect(live.update).toHaveBeenCalledTimes(updates + 1));
    expect(live.update).toHaveBeenLastCalledWith(expect.objectContaining({ dark: true }));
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
    expect(live.update.mock.lastCall?.[0].colours).toEqual({
      segments: {
        rightArm: "#ffcc00",
        leftArm: "#34c759",
        trunk: "#34c759",
        rightLeg: "#00d2e0",
        leftLeg: "#00d2e0",
      },
      // White at 15 % on the dark card.
      neutral: "#3e3e40",
      levels: { rightArm: 0, leftArm: 1, trunk: 1, rightLeg: 2, leftLeg: 2 },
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
  levels: { rightArm: 1, leftArm: 1, trunk: 1, rightLeg: 2, leftLeg: 2 },
};
const WIDTH = 311;

async function openScene({
  motion = true,
  assets = new Promise<BodyAssets>(() => {}),
  onPick = () => {},
  onLost = () => {},
}: {
  motion?: boolean;
  assets?: Promise<BodyAssets>;
  onPick?: (pick: Pick | null) => void;
  onLost?: () => void;
} = {}) {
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
  const canvas = document.createElement("canvas");
  const live = mountBody({
    canvas,
    gl: {} as WebGL2RenderingContext,
    box,
    figure: FIGURE,
    label: (s) => labels[s],
    onLost,
    onPick,
    // Unless a test hands it the model, it never arrives: the controls are what they drive.
    assets,
  });
  live.update({ mode: "lean", colours: COLOURS, dark: false });
  return {
    live,
    labels,
    canvas,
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
    box,
    /** One finger on the figure: a pointer event at x px (and y), at t ms; id 2 is a second one. */
    finger(type: string, x: number, t: number, { id = 1, y = 160 } = {}) {
      const event = new PointerEvent(type, {
        pointerId: id,
        isPrimary: id === 1,
        pointerType: "touch",
        clientX: x,
        clientY: y,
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
    for (const s of INBODY_SEGMENTS) expect(page.labels[s].style.opacity).toBe("");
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

it("zooms with two fingers about their midpoint, fading the labels, and back out to the whole body", async () => {
  const page = await openScene({ motion: false });
  try {
    page.show(true);
    const whole = gpu.distances.at(-1) ?? 0;
    expect(whole).toBeGreaterThan(3);
    // Two fingers 40 px apart, spread to 160 px: four times closer.
    page.finger("pointerdown", 135, 0, { id: 1 });
    page.finger("pointerdown", 175, 10, { id: 2 });
    page.finger("pointermove", 75, 30, { id: 1 });
    page.finger("pointermove", 235, 40, { id: 2 });
    page.run(32);
    expect(gpu.distances.at(-1)).toBeCloseTo(whole / 4);
    // With the lens, not by moving in: moving in bends the body's proportions.
    expect(gpu.cameraZ.at(-1)).toBeCloseTo(whole);
    // A pinch is no turn, and closer in the labels give way.
    expect(turned()).toBe(0);
    expect(page.labels.trunk.style.opacity).toBe("0");
    // One finger now pans up and down: the page must not scroll under it.
    expect(page.box.style.touchAction).toBe("none");
    page.finger("pointerup", 235, 60, { id: 2 });
    page.finger("pointerup", 75, 70, { id: 1 });

    page.finger("pointerdown", 95, 100, { id: 1 });
    page.finger("pointerdown", 215, 110, { id: 2 });
    page.finger("pointermove", 150, 130, { id: 1 });
    page.finger("pointermove", 160, 140, { id: 2 });
    page.run(32);
    // Never further out than the whole body, which is centred again.
    expect(gpu.distances.at(-1)).toBeCloseTo(whole);
    expect(page.labels.trunk.style.opacity).toBe("");
    expect(page.box.style.touchAction).toBe("");
  } finally {
    page.live.dispose();
  }
});

it("keeps each label in the gutter on its side at any turn, swapping sides as the body turns round", async () => {
  const page = await openScene({ motion: false });
  try {
    page.show(true);
    page.run(16);
    // Front on, the person's left arm on the screen's right.
    expect(page.labels.leftArm.dataset.side).toBe("right");
    expect(page.labels.rightArm.dataset.side).toBe("left");
    expect(page.labels.trunk.dataset.side).toBe("left");
    const place = (el: HTMLElement) => across(el);
    const gutters = () => [place(page.labels.rightArm), place(page.labels.leftArm)];
    const front = gutters();
    // Three quarters round: still in the same two columns, in full view.
    const turnTo = (rad: number, t: number) => {
      page.finger("pointerdown", 100, t);
      page.finger("pointermove", 100 + rad / 0.012, t + 500);
      page.finger("pointerup", 100 + rad / 0.012, t + 1000);
      page.run(16);
    };
    turnTo(Math.PI / 4, 1000);
    expect(page.labels.rightArm.dataset.side).toBe("left");
    expect(gutters()).toEqual(front);
    expect(page.labels.rightArm.style.opacity).toBe("");
    // Side on, all fade, to swap unseen.
    turnTo(Math.PI / 4, 3000);
    expect(Number(page.labels.rightArm.style.opacity)).toBeLessThan(0.1);
    // Round to the back: each label has swapped columns.
    turnTo(Math.PI / 2, 5000);
    expect(page.labels.rightArm.dataset.side).toBe("right");
    expect(page.labels.leftArm.dataset.side).toBe("left");
    expect(gutters()).toEqual([front[1], front[0]]);
  } finally {
    page.live.dispose();
  }
});

it("rides out a lost GPU context: back on the restore, flat only if it never comes or goes again soon", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const onLost = vi.fn();
  const page = await openScene({ motion: false, onLost });
  const lose = () => {
    const e = new Event("webglcontextlost", { cancelable: true });
    page.canvas.dispatchEvent(e);
    return e;
  };
  try {
    page.show(true);
    page.run(16);
    vi.advanceTimersByTime(61_000);
    // Lost: the browser must be told it may restore it, and no frame asks for the dead context.
    expect(lose().defaultPrevented).toBe(true);
    const drawn = gpu.angles.length;
    page.live.update({ mode: "fat", colours: COLOURS, dark: false });
    page.run(32);
    expect(onLost).not.toHaveBeenCalled();
    // Restored within the 5 s: the 3D goes on, no flat figure, and it draws again.
    vi.advanceTimersByTime(4000);
    page.canvas.dispatchEvent(new Event("webglcontextrestored"));
    vi.advanceTimersByTime(10_000);
    expect(onLost).not.toHaveBeenCalled();
    page.run(32);
    expect(gpu.angles.length).toBeGreaterThan(drawn);
    // A second loss within the minute: give up.
    lose();
    expect(onLost).toHaveBeenCalledTimes(1);
    onLost.mockClear();
    page.canvas.dispatchEvent(new Event("webglcontextrestored"));
    // A later loss whose restore never comes: flat after 5 s in view...
    vi.advanceTimersByTime(61_000);
    lose();
    vi.advanceTimersByTime(4999);
    expect(onLost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLost).toHaveBeenCalledTimes(1);
    onLost.mockClear();
    page.canvas.dispatchEvent(new Event("webglcontextrestored"));
    // ...but not while the page is in the background, where iOS holds the restore back.
    vi.advanceTimersByTime(61_000);
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    lose();
    vi.advanceTimersByTime(60_000);
    expect(onLost).not.toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(5000);
    expect(onLost).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    vi.useRealTimers();
    page.live.dispose();
  }
});

// The scene with the shipped model (public/body3d) loaded as the app loads it, minus the maps
// (jsdom decodes no images), and fitted to the owner: what a broken fit, ring or pick would break.

const PUBLIC = `${import.meta.dirname}/../public/body3d/`;

/** A .glb without its links to the WebP maps, in this realm's ArrayBuffer. */
function geometryOnly(buf: Buffer): ArrayBuffer {
  const jsonLen0 = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen0).toString("utf8"));
  for (const key of ["images", "textures", "samplers"]) delete json[key];
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.pbrMetallicRoughness?.baseColorTexture;
  }
  for (const key of ["extensionsUsed", "extensionsRequired"])
    json[key] = json[key]?.filter((e: string) => e !== "EXT_texture_webp");
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(text.length / 4) * 4;
  const bin = buf.subarray(20 + jsonLen0);
  const out = new ArrayBuffer(20 + jsonLen + bin.length);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.byteLength, true);
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  const bytes = new Uint8Array(out);
  bytes.fill(0x20, 20, 20 + jsonLen);
  bytes.set(text, 20);
  bytes.set(bin, 20 + jsonLen);
  return out;
}

async function shippedAssets(): Promise<BodyAssets> {
  const { readFileSync } = await import("node:fs");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
  const { fitMeshOf, partIdsOf } = await import("../src/components/inbody/body3dAsset.ts");
  const { createFitter, fitBody } = await import("../src/components/inbody/body3dFit.ts");
  const { createPoseRig } = await import("../src/components/inbody/body3dPose.ts");
  const manifest = JSON.parse(readFileSync(`${PUBLIC}body3d.json`, "utf8"));
  const meshes = async (file: string) => {
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(geometryOnly(readFileSync(`${PUBLIC}${file}`)), "");
    const out: import("three").Mesh[] = [];
    gltf.scene.traverse((o) => {
      if ((o as import("three").Mesh).isMesh) out.push(o as import("three").Mesh);
    });
    return out;
  };
  const muscle = await meshes(manifest.files.muscle);
  const skin = await meshes(manifest.files.skin);
  const rest = muscle.map(fitMeshOf);
  const fitters = {
    muscle: createFitter(manifest.rig, rest),
    skin: createFitter(manifest.rig, skin.map(fitMeshOf)),
  };
  return {
    manifest,
    muscle,
    skin,
    parts: new Map(manifest.parts.map((p: Body3DPart) => [p.id, p])),
    fit: async (numbers) => fitBody(manifest.rig, fitters, numbers),
    pose: async () => createPoseRig(manifest.rig, manifest.parts, rest, muscle.map(partIdsOf)),
  };
}

const OWNER = {
  heightCm: 172,
  sex: "male" as const,
  girths: {
    neck: 36.5,
    chest: 82,
    arm: 31,
    forearm: 24,
    wrist: 15,
    waist: 73,
    hip: 89,
    thigh: 51,
    calf: 33.5,
    ankle: 20,
  },
  lean: LEAN,
  fat: FAT,
};

it("fits the shipped model to the owner, shows it only then, and names its rings and muscles", async () => {
  const picks: Array<Pick | null> = [];
  const assets = shippedAssets();
  const page = await openScene({
    motion: false,
    assets,
    onPick: (p) => picks.push(p),
  });
  try {
    page.show(true);
    page.live.fit(OWNER);
    await page.live.ready;
    page.run(32);
    // Drawn, the body standing his height in view.
    expect(gpu.angles.length).toBeGreaterThan(1);
    const loaded = await assets;
    /** The drawn meshes' top and bottom, m. */
    const span = () => {
      let [lo, hi] = [Infinity, -Infinity];
      for (const m of [...loaded.muscle, ...loaded.skin]) {
        const p = m.geometry.getAttribute("position").array;
        expect(m.matrix.elements[5]).toBe(1); // no scale left on the mesh: its arrays are the body
        for (let i = 1; i < p.length; i += 3) {
          lo = Math.min(lo, p[i] ?? 0);
          hi = Math.max(hi, p[i] ?? 0);
        }
      }
      return [lo, hi] as const;
    };
    // What shows is the fit, not the sculpt: each mesh's arrays are the fit's, skin and muscle.
    const fit = await loaded.fit(OWNER);
    loaded.muscle.forEach((m, i) => {
      expect(m.geometry.getAttribute("position").array).toEqual(fit.muscle.meshes[i]?.position);
    });
    loaded.skin.forEach((m, i) => {
      expect(m.geometry.getAttribute("position").array).toEqual(fit.skin?.meshes[i]?.position);
    });
    expect(Math.abs((span()[1] ?? 0) - 1.72)).toBeLessThan(0.005);
    expect(Math.abs(span()[0] ?? 1)).toBeLessThan(0.005);
    // The camera and the labels go by that height: a 190 cm body stands 190 and is framed whole.
    const y172 = /translate\([-\d.]+px, ([-\d.]+)px/.exec(page.labels.leftLeg.style.transform)?.[1];
    const d172 = gpu.distances.at(-1) ?? 0;
    page.live.fit({ ...OWNER, heightCm: 190 });
    await vi.waitFor(() => expect(Math.abs(span()[1] - 1.9)).toBeLessThan(0.005), {
      timeout: 30_000,
    });
    page.run(32);
    expect(gpu.distances.at(-1)).toBeCloseTo((d172 * 190) / 172, 3);
    const y190 = /translate\([-\d.]+px, ([-\d.]+)px/.exec(page.labels.leftLeg.style.transform)?.[1];
    // Same framing, scaled: an anchor at the same share of the height stays put on the screen, so
    // what moves is the world under it; the shipped figure's anchors scale with the body.
    // Same share of the height; only the last float digit may differ with the longer lens.
    expect(Number(y190)).toBeCloseTo(Number(y172), 6);
    page.live.fit(OWNER);
    await vi.waitFor(() => expect(Math.abs(span()[1] - 1.72)).toBeLessThan(0.005), {
      timeout: 30_000,
    });
    page.run(32);

    // The waist's button: the callout at the ring's front, its girth his tape.
    page.live.selectSite("waist");
    const ring = picks.at(-1);
    if (ring?.kind !== "site") throw new Error("no waist pick");
    expect(ring.site).toBe("waist");
    expect(Math.abs(ring.cm - 73)).toBeLessThan(0.3);
    expect(ring.target).toMatchObject({ skinCm: 73, source: "tape" });

    // A tap on that point picks the same ring.
    page.finger("pointerdown", ring.x, 1000, { y: ring.y });
    page.finger("pointerup", ring.x, 1080, { y: ring.y });
    expect(picks.at(-1)).toMatchObject({ kind: "site", site: "waist" });

    // A tap on the right pec (the screen's left of the chest ring's front, above it) names it.
    page.live.selectSite("chest");
    const chest = picks.at(-1);
    if (chest?.kind !== "site") throw new Error("no chest pick");
    // The shoulder ring lies above it: no tape of its own here, so it is sized from the chest's
    // (82 × 1.186) and says so.
    page.live.selectSite("shoulder");
    const shoulder = picks.at(-1);
    if (shoulder?.kind !== "site") throw new Error("no shoulder pick");
    expect(shoulder.site).toBe("shoulder");
    expect(shoulder.target).toMatchObject({ source: "estimate" });
    expect(Math.abs(shoulder.target.skinCm - 82 * 1.186)).toBeLessThan(0.01);
    // The sculpt's shoulder girdle is broad and comes in only so far (the fit's cap): the model
    // reads over a lean man's shoulder, and the callout shows both numbers.
    expect(shoulder.cm).toBeGreaterThan(shoulder.target.skinCm + 1);
    expect(shoulder.cm - shoulder.target.skinCm).toBeLessThan(8);
    // Above both rings (more than a ring's reach from the shoulder's), the tap is on the muscle.
    page.finger("pointerdown", chest.x - 14, 2000, { y: shoulder.y - 10 });
    page.finger("pointerup", chest.x - 14, 2080, { y: shoulder.y - 10 });
    const pec = picks.at(-1);
    expect(pec?.kind === "part" && pec.part.en).toBe("Pectoralis major");

    // Letting a site go clears the callout.
    page.live.selectSite(null);
    expect(picks.at(-1)).toBeNull();
  } finally {
    page.live.dispose();
  }
}, 120_000);

it("draws a standard's lower edge as a faint band no tap picks, and no tape on the week layer", async () => {
  const picks: Array<Pick | null> = [];
  const page = await openScene({
    motion: false,
    assets: shippedAssets(),
    onPick: (p) => picks.push(p),
  });
  try {
    page.show(true);
    page.live.fit(OWNER);
    await page.live.ready;
    const marks = () => {
      const all: import("three").Mesh[] = [];
      gpu.drawn?.traverse((o) => {
        if ((o as import("three").Mesh).isMesh && o.userData.site)
          all.push(o as import("three").Mesh);
      });
      return all;
    };
    page.run(32);
    // No site under its standard: the tapes alone.
    expect(marks().filter((m) => m.userData.edge)).toEqual([]);
    const tapes = marks().length;

    // The calf's standard three times its tape (far more than any real one, to tell them apart
    // on a 320 px figure): one more ring, on the calf.
    const look = {
      mode: "lean",
      colours: COLOURS,
      dark: false,
      rings: { calf: "#ffcc00" },
    } as const;
    page.live.update({ ...look, edges: { calf: 3 } });
    page.run(32);
    const edges = marks().filter((m) => m.userData.edge);
    expect(edges.map((m) => m.userData.site)).toEqual(["calf"]);
    expect(marks()).toHaveLength(tapes + 1);
    const [edge] = edges;
    const tape = marks().find((m) => m.userData.site === "calf" && !m.userData.edge);
    if (!edge || !tape) throw new Error("no calf rings");
    // A faint film, plain whatever the tape's grade, seen from inside and out, and never hiding
    // what is behind it.
    const material = edge.material as import("three").MeshBasicMaterial;
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBeLessThan(0.5);
    expect(material.depthWrite).toBe(false);
    expect(material.color.getHexString()).toBe("6c6c70");
    expect(material).not.toBe(tape.material);
    // Three times as wide as the tape (whose tube adds its own thickness), round it.
    edge.geometry.computeBoundingBox();
    tape.geometry.computeBoundingBox();
    const [wide, own] = [edge.geometry.boundingBox, tape.geometry.boundingBox];
    if (!wide || !own) throw new Error("no bounds");
    expect((wide.max.x - wide.min.x) / (own.max.x - own.min.x)).toBeCloseTo(3, 0);
    // A band about a centimetre tall across the tape's plane (the calf's tape is nearly level).
    const tall = wide.max.y - wide.min.y - 3 * (own.max.y - own.min.y);
    expect(tall).toBeGreaterThan(0);
    expect(tall).toBeLessThan(0.02);
    for (const axis of ["x", "z"] as const) {
      expect(wide.min[axis]).toBeLessThan(own.min[axis]);
      expect(wide.max[axis]).toBeGreaterThan(own.max[axis]);
    }

    // A tap on the tape picks the calf; one on the faint ring, out in the air beside it, nothing.
    page.live.selectSite("calf");
    const calf = picks.at(-1);
    if (calf?.kind !== "site" || !calf.ends) throw new Error("no calf pick");
    const { left, right } = calf.ends;
    const outer = (left[0] + right[0]) / 2 + 3 * (left[0] - (left[0] + right[0]) / 2);
    expect(left[0] - outer).toBeGreaterThan(10);
    page.finger("pointerdown", left[0], 1000, { y: left[1] });
    page.finger("pointerup", left[0], 1080, { y: left[1] });
    expect(picks.at(-1)).toMatchObject({ kind: "site", site: "calf" });
    page.finger("pointerdown", outer, 2000, { y: left[1] });
    page.finger("pointerup", outer, 2080, { y: left[1] });
    expect(picks.at(-1)).toBeNull();
    // The picked tape takes the ink; its standard's edge stays as it was.
    page.live.selectSite("calf");
    expect(edge.material).toBe(material);
    expect(tape.material).not.toBe(material);

    // The edge gone from the look: the ring goes too.
    page.live.update(look);
    expect(marks().filter((m) => m.userData.edge)).toEqual([]);

    // The week layer is training alone: the tapes hide, a tap where one was names the muscle
    // under it, and a site's button opens nothing.
    page.live.update({
      ...look,
      layer: "week",
      edges: { calf: 3 },
      week: { shares: { calves: 0.5 }, colour: "#0088ff" },
    });
    page.run(32);
    const shown = (o: import("three").Object3D | null): boolean =>
      !o || (o.visible && shown(o.parent));
    expect(marks().length).toBeGreaterThan(0);
    for (const m of marks()) expect(shown(m)).toBe(false);
    // The change of layer let the picked tape go.
    expect(picks.at(-1)).toBeNull();
    const before = picks.length;
    page.live.selectSite("calf");
    expect(picks).toHaveLength(before);
    page.finger("pointerdown", (left[0] + right[0]) / 2, 3000, { y: left[1] });
    page.finger("pointerup", (left[0] + right[0]) / 2, 3080, { y: left[1] });
    expect(picks.at(-1)).toMatchObject({ kind: "part" });
    // Back on the scan's view they show again.
    page.live.update({ ...look, edges: { calf: 3 } });
    page.run(32);
    for (const m of marks()) expect(shown(m)).toBe(true);
  } finally {
    page.live.dispose();
  }
}, 120_000);

it("poses the shipped model: taps name what is there now, the tapes stay as they were", async () => {
  const picks: Array<Pick | null> = [];
  const assets = shippedAssets();
  const page = await openScene({ motion: false, assets, onPick: (p) => picks.push(p) });
  try {
    page.show(true);
    page.live.fit(OWNER);
    await page.live.ready;
    page.run(32);
    const loaded = await assets;
    const fit = await loaded.fit(OWNER);
    const k = 320 / FIGURE.view.height;
    const at = (hM: number, xM: number) => ({
      x: WIDTH / 2 + xM * k,
      y: 160 - (hM - FIGURE.view.y) * k,
    });
    const tap = (hM: number, xM: number, t: number) => {
      const { x, y } = at(hM, xM);
      page.finger("pointerdown", x, t, { y });
      page.finger("pointerup", x, t + 80, { y });
    };
    // Standing: the right wrist hangs here.
    const hanging = fit.muscle.sites.wrist.origin;
    tap(hanging[1], hanging[0], 1000);
    expect(picks.at(-1)).not.toBeNull();

    page.live.setPose("biceps");
    await vi.waitFor(
      () => {
        page.run(32);
        // In the pose (Reduce Motion here: at once), the hand has left and the raised arm is hit.
        tap(hanging[1], hanging[0], 2000);
        expect(picks.at(-1)).toBeNull();
      },
      { timeout: 30_000 },
    );
    tap(1.39, -0.33, 3000);
    const arm = picks.at(-1);
    expect(arm?.kind === "part" && arm.part.segment).toBe("rightArm");
    // A pose moves nothing the numbers read: the meshes keep the fit, the sites stay out of reach.
    loaded.muscle.forEach((m, i) => {
      expect(m.geometry.getAttribute("position").array).toEqual(fit.muscle.meshes[i]?.position);
    });
    const count = picks.length;
    page.live.selectSite("waist");
    expect(picks.length).toBe(count);

    // Standing again, the rings answer.
    page.live.setPose("stand");
    page.run(32);
    page.live.selectSite("waist");
    expect(picks.at(-1)).toMatchObject({ kind: "site", site: "waist" });
  } finally {
    page.live.dispose();
  }
}, 120_000);

it("packs a loaded mesh for the fit worker and unpacks it the same", async () => {
  const { fitMeshOf, pack, unpack } = await import("../src/components/inbody/body3dAsset.ts");
  const { muscle, skin } = await shippedAssets();
  for (const mesh of [...muscle, ...skin]) {
    const a = fitMeshOf(mesh);
    const b = fitMeshOf(unpack(pack(mesh)));
    expect(b.position).toEqual(a.position);
    expect(b.cls).toEqual(a.cls);
    expect(b.limb).toEqual(a.limb);
    expect(b.index).toEqual(a.index);
  }
}, 120_000);

it("downloads the model once into a cache named by its version, reads it offline, and drops old ones", async () => {
  const { cachedFiles, readManifest } = await vi.importActual<
    typeof import("../src/components/inbody/body3dScene.ts")
  >("../src/components/inbody/body3dScene.ts");
  const stores = new Map<string, Map<string, Response>>([
    ["body3d-old", new Map()],
    ["other-app", new Map()],
  ]);
  vi.stubGlobal("caches", {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (url: string) => store.get(url)?.clone(),
        put: async (url: string, r: Response) => void store.set(url, r),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  });
  const manifest = {
    bundle: { version: "v1", sizes: { "a.glb": 3, "tex/b.webp": 2 } },
  } as unknown as BodyAssets["manifest"];
  const net = vi.fn(async (url: string) => {
    if (String(url).endsWith("body3d.json")) return Response.json(manifest);
    return new Response(new Uint8Array(String(url).includes("a.glb") ? 3 : 2));
  });
  vi.stubGlobal("fetch", net);
  // jsdom's Blob is no use to Node's Response.
  vi.stubGlobal("Blob", (await import("node:buffer")).Blob);
  const made = vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
  try {
    // The first launch: both files fetched at their versioned URLs; each maps to a blob.
    const urls = await cachedFiles(manifest);
    expect(net.mock.calls.map(([u]) => u).sort()).toEqual([
      "/body3d/a.glb?v=v1",
      "/body3d/tex/b.webp?v=v1",
    ]);
    expect(urls?.get(new URL("/body3d/a.glb", location.href).href)).toBe("blob:x");
    expect(made).toHaveBeenCalledTimes(2);
    // Older bundles' caches go, no other app's.
    expect([...stores.keys()].sort()).toEqual(["body3d-v1", "other-app"]);
    // The next launch: nothing downloaded.
    net.mockClear();
    await cachedFiles(manifest);
    expect(net).not.toHaveBeenCalled();
    // A newer manifest is taken when the network answers; offline, the copy kept with the cache.
    net.mockImplementationOnce(async () => Response.json({ bundle: { version: "v2", sizes: {} } }));
    expect((await readManifest()).bundle?.version).toBe("v2");
    net.mockImplementationOnce(async () => {
      throw new Error("offline");
    });
    expect((await readManifest()).bundle?.version).toBe("v1");
  } finally {
    vi.unstubAllGlobals();
    made.mockRestore();
  }
});

it("fits in the worker exactly as on the main thread, tape and all", async () => {
  const { pack } = await import("../src/components/inbody/body3dAsset.ts");
  const { manifest, muscle, skin, fit } = await shippedAssets();
  const direct = await fit(OWNER);
  const sent: Array<{ id: number; result?: Awaited<ReturnType<typeof fit>>; error?: string }> = [];
  const scope: { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: never) => void } =
    {
      onmessage: null,
      postMessage: (m) => sent.push(m),
    };
  vi.stubGlobal("self", scope);
  try {
    vi.resetModules();
    await import("../src/components/inbody/body3dFit.worker.ts");
    const post = (data: unknown) => scope.onmessage?.({ data } as MessageEvent);
    post({ type: "init", rig: manifest.rig, muscle: muscle.map(pack), skin: skin.map(pack) });
    post({ type: "fit", id: 7, numbers: OWNER });
    const answer = sent.at(-1);
    expect(answer?.error).toBeUndefined();
    expect(answer?.id).toBe(7);
    const r = answer?.result;
    if (!r?.skin || !direct.skin) throw new Error("no skin fit");
    for (const key of Object.keys(direct.skin.sites) as Array<keyof typeof direct.skin.sites>)
      expect(r.skin.sites[key].cm).toBeCloseTo(direct.skin.sites[key].cm, 3);
    // The tape reached it: his 15 cm wrist, not the sculpt's own.
    expect(Math.abs(r.skin.sites.wrist.cm - 15)).toBeLessThan(0.3);
    r.skin.meshes.forEach((m, i) => {
      expect(m.position).toEqual(direct.skin?.meshes[i]?.position);
    });
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
}, 120_000);

it("gives up on a fit worker that failed: later fits fail at once, a hung one times out", async () => {
  const { fitterFor } = await vi.importActual<
    typeof import("../src/components/inbody/body3dScene.ts")
  >("../src/components/inbody/body3dScene.ts");
  const workers: Array<{ onerror: (() => void) | null; terminate: () => void }> = [];
  vi.stubGlobal(
    "Worker",
    class {
      onmessage = null;
      onerror: (() => void) | null = null;
      constructor() {
        workers.push(this);
      }
      postMessage() {}
      terminate() {}
    },
  );
  const manifest = { rig: {} } as unknown as BodyAssets["manifest"];
  // It could not start (a 404, out of memory): the waiting fit and every later one fail.
  const fit = fitterFor(manifest, [], []);
  const first = fit(OWNER);
  workers[0]?.onerror?.();
  await expect(first).rejects.toThrow("body3d fit worker failed");
  await expect(fit(OWNER)).rejects.toThrow("body3d fit worker failed");

  // One that never answers: the fit fails after a minute, not never.
  vi.useFakeTimers();
  try {
    const hung = fitterFor(manifest, [], [])(OWNER);
    const failed = expect(hung).rejects.toThrow("timed out");
    vi.advanceTimersByTime(60_000);
    await failed;
  } finally {
    vi.useRealTimers();
  }
});
