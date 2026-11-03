import { INBODY_SEGMENTS, type InBodySegment } from "@forge/engine";
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Figure, Piece } from "./Body3D.tsx";

/**
 * Body3D's three.js figure, loaded only when it shows, so three.js stays out of the main bundle. A
 * mannequin of rounded primitives under one soft light, coloured per segment and drawn on demand:
 * frames run only while it turns (a drag, the glide after it, or one slow turn when first seen),
 * never off screen or in a hidden tab. Sized for an iPhone X: under 5k triangles, Lambert shading,
 * no shadows, no post-processing, at most 2× pixels.
 */

/** Solid "#rrggbb" colours: each segment's, and the neutral of the head and neck. */
export interface SceneColours {
  segments: Record<InBodySegment, string>;
  neutral: string;
}

export interface SceneInput {
  /** A canvas of the caller's, with its WebGL 2 context (three.js needs 2). */
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  /** The figure's box: its size, the surface to drag, and where the canvas goes. */
  box: HTMLElement;
  figure: Figure;
  /** A segment's HTML label, placed over its anchor at each frame; null when not shown. */
  label: (segment: InBodySegment) => HTMLElement | null;
  /** The GPU dropped the context: the caller draws the flat figure instead. */
  onLost: () => void;
}

export interface Body3DScene {
  /** Colours the figure (new data, mode, or light/dark) and draws it. Nothing shows before. */
  update(colours: SceneColours): void;
  dispose(): void;
}

const FOV = 30; // degrees, vertical
const TURN_MS = 7000; // the one slow turn when first seen
const RAD_PER_PX = 0.012; // a drag across a phone's card turns it about half way round
const GLIDE_MS = 320; // how fast a flick's spin dies down
const MAX_SPIN = 0.0125; // radians per ms: two turns a second
const SLOP_PX = 8; // sideways travel before a touch turns the figure: less is a tap or a scroll
const EDGE = { x: 34, y: 34 }; // px: about half a label, so a label stays inside the box
const CAP_STEPS = 4; // segments of each rounded end
const UP = new Vector3(0, 1, 0);

/** A limb from b to a, round at both ends: a lathe of two quarter circles turned around b→a. */
function limb({ a, b, ra, rb }: Piece, material: MeshLambertMaterial): Mesh {
  const top = new Vector3(...a);
  const bottom = new Vector3(...b);
  const length = top.distanceTo(bottom);
  const profile: Vector2[] = [];
  for (let i = 0; i <= CAP_STEPS; i++) {
    const t = ((i / CAP_STEPS - 1) * Math.PI) / 2;
    profile.push(new Vector2(rb * Math.cos(t), rb * Math.sin(t)));
  }
  for (let i = 0; i <= CAP_STEPS; i++) {
    const t = ((i / CAP_STEPS) * Math.PI) / 2;
    profile.push(new Vector2(ra * Math.cos(t), length + ra * Math.sin(t)));
  }
  const mesh = new Mesh(new LatheGeometry(profile, 14), material);
  mesh.position.copy(bottom);
  mesh.quaternion.setFromUnitVectors(UP, top.sub(bottom).normalize());
  return mesh;
}

export function mountBody({ canvas, gl, box, figure, label, onLost }: SceneInput): Body3DScene {
  // three's types still name the WebGL 1 context; since r163 it takes (and needs) WebGL 2.
  const renderer = new WebGLRenderer({
    canvas,
    context: gl as unknown as WebGLRenderingContext,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0); // the card shows through

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 20);
  const distance = figure.view.height / 2 / Math.tan(MathUtils.degToRad(FOV / 2));
  camera.position.set(0, figure.view.y, distance);
  camera.lookAt(0, figure.view.y, 0);

  const scene = new Scene();
  // One soft setup: sky over ground for the fill, a key light from the front, high and right.
  scene.add(new HemisphereLight(0xffffff, 0x8d8d8d, 2.6));
  const key = new DirectionalLight(0xffffff, 1.75);
  key.position.set(1.5, 2.6, 3);
  scene.add(key);

  const neutral = new MeshLambertMaterial();
  const paint = Object.fromEntries(
    INBODY_SEGMENTS.map((s) => [s, new MeshLambertMaterial()]),
  ) as Record<InBodySegment, MeshLambertMaterial>;

  const body = new Group();
  const torso = new Mesh(
    new LatheGeometry(
      figure.torso.map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    paint.trunk,
  );
  torso.scale.z = figure.depth;
  const head = new Mesh(new SphereGeometry(figure.head.r, 20, 14), neutral);
  head.position.y = figure.head.y;
  head.scale.set(1, 1.15, 1.08);
  body.add(
    torso,
    head,
    ...figure.pieces.map((p) => limb(p, p.segment ? paint[p.segment] : neutral)),
  );
  scene.add(body);

  let width = 0;
  let height = 0;
  let painted = false; // nothing is drawn before the first colours
  let angle = 0; // radians about the vertical; 0 faces the viewer
  let velocity = 0; // radians per ms, while a flick glides
  const reduced = !window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  let turn = reduced ? 1 : 0; // the opening turn's progress; 1 = done
  // The finger on the figure: where it went down, where and when it last moved, and whether it
  // has gone far enough sideways to turn the figure.
  let drag: { id: number; from: number; x: number; t: number; turning: boolean } | null = null;
  let dirty = false;
  let visible = false;
  let raf = 0;
  let last = -1; // the last frame's time; -1 when the frames start again
  const at = new Vector3();

  function resize() {
    width = box.clientWidth;
    height = box.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  function draw() {
    if (!painted || !width || !height) return;
    body.rotation.y = angle;
    renderer.render(scene, camera);
    // Side on, an arm's or a leg's label would sit on its pair's: those fade out, then back.
    const fade = MathUtils.smoothstep(Math.abs(Math.cos(angle)), 0.3, 0.7);
    for (const s of INBODY_SEGMENTS) {
      const el = label(s);
      if (!el) continue;
      const [x, y] = figure.anchors[s];
      at.set(x, y, 0).applyAxisAngle(UP, angle).project(camera);
      const left = MathUtils.clamp(((at.x + 1) / 2) * width, EDGE.x, width - EDGE.x);
      const top = MathUtils.clamp(((1 - at.y) / 2) * height, EDGE.y, height - EDGE.y);
      el.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
      el.style.opacity = s === "trunk" ? "" : `${fade}`;
    }
  }

  const gliding = () => !drag && (velocity !== 0 || turn < 1);
  const wanted = () => visible && !document.hidden && (dirty || gliding());

  /** Starts the frames again after a rest; while they run, each frame asks for the next. */
  function kick() {
    if (raf || !wanted()) return;
    last = -1;
    raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    // The first frame after a rest steps one nominal frame; the others, the time since the last.
    const dt = last < 0 ? 16 : MathUtils.clamp(now - last, 0, 50);
    last = now;
    if (!drag && turn < 1) {
      turn = Math.min(1, turn + dt / TURN_MS);
      angle = turn < 1 ? Math.PI * (1 - Math.cos(Math.PI * turn)) : 0; // eased, once round
    } else if (!drag && velocity) {
      angle += velocity * dt;
      velocity *= Math.exp(-dt / GLIDE_MS);
      if (Math.abs(velocity) < 2e-5) velocity = 0;
    }
    dirty = false;
    draw();
    raf = wanted() ? requestAnimationFrame(frame) : 0;
  }

  // A touch stops a glide and holds the opening turn (frame() waits while a finger is down). Only
  // a finger that goes SLOP_PX sideways ends that turn: after a tap, or a scroll the browser takes
  // over (pointercancel), the turn goes on and ends facing front, every label in view.
  function down(e: PointerEvent) {
    if (drag || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, from: e.clientX, x: e.clientX, t: e.timeStamp, turning: false };
    velocity = 0;
    box.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.turning) {
      if (Math.abs(e.clientX - drag.from) <= SLOP_PX) return;
      drag.turning = true;
      turn = 1; // the finger turns it now: the opening turn ends where it is
    }
    const step = (e.clientX - drag.x) * RAD_PER_PX;
    // Smoothed, over at least half a frame and at most two turns a second: moves that arrive in a
    // burst must not fling it.
    const speed = (0.7 * step) / Math.max(e.timeStamp - drag.t, 8) + 0.3 * velocity;
    velocity = MathUtils.clamp(speed, -MAX_SPIN, MAX_SPIN);
    angle += step;
    drag.x = e.clientX;
    drag.t = e.timeStamp;
    dirty = true;
    kick();
  }

  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    // No glide after a pause, when a scroll took the touch over, or with Reduce Motion on.
    if (reduced || e.type !== "pointerup" || e.timeStamp - drag.t > 80) velocity = 0;
    drag = null;
    kick();
  }

  const pointer = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", up],
    ["lostpointercapture", up],
  ] as const;
  for (const [type, handler] of pointer) box.addEventListener(type, handler);

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    kick();
  });
  seen.observe(box);
  const sized = new ResizeObserver(() => {
    resize();
    draw();
  });
  sized.observe(box);
  document.addEventListener("visibilitychange", kick);
  canvas.addEventListener("webglcontextlost", onLost);

  resize();
  canvas.className = "absolute inset-0 size-full";
  box.prepend(canvas);

  return {
    update(colours) {
      for (const s of INBODY_SEGMENTS) paint[s].color.set(colours.segments[s]);
      neutral.color.set(colours.neutral);
      painted = true;
      draw();
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", kick);
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const [type, handler] of pointer) box.removeEventListener(type, handler);
      body.traverse((node) => {
        if (node instanceof Mesh) node.geometry.dispose();
      });
      for (const material of [neutral, ...Object.values(paint)]) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
