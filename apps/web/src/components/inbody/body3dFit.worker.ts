import { fitMeshOf, type PackedMesh, partIdsOf, unpack } from "./body3dAsset.ts";
import {
  type Body3DPart,
  type Body3DRig,
  createFitter,
  type Fitter,
  fitBody,
  type SkeletonJoints,
} from "./body3dFit.ts";
import { createPoseRig } from "./body3dPose.ts";

/**
 * The fit off the main thread (body3dScene.ts starts it): reading the packed meshes into rest
 * shapes, building the fitters and each fit cost from a tenth of a second to a second apiece on a
 * Mac, more on a phone, and the page must keep scrolling meanwhile. "init"
 * hands over the rig and the loaded meshes' raw attributes once; each "fit" answers with
 * fitBody's result, its arrays transferred, not copied. "pose" answers once with the pose's
 * weights, the first time a pose is asked for.
 */

type Message =
  | {
      type: "init";
      rig: Body3DRig;
      parts: Body3DPart[];
      joints?: SkeletonJoints;
      muscle: PackedMesh[];
      skin: PackedMesh[];
    }
  | { type: "fit"; id: number; numbers: Parameters<typeof fitBody>[2] }
  | { type: "pose"; id: number };

// The DOM's types name this scope Window; a worker's postMessage takes a transfer list.
const scope = self as unknown as Worker;
let rig: Body3DRig | null = null;
let fitters: { muscle: Fitter; skin: Fitter } | null = null;
let makePose: (() => ReturnType<typeof createPoseRig>) | null = null;

scope.onmessage = (e: MessageEvent<Message>) => {
  const m = e.data;
  if (m.type === "init") {
    rig = m.rig;
    const rest = (meshes: PackedMesh[]) => meshes.map((p) => fitMeshOf(unpack(p)));
    const muscle = rest(m.muscle);
    const skin = rest(m.skin);
    fitters = { muscle: createFitter(m.rig, muscle), skin: createFitter(m.rig, skin) };
    const ids = m.muscle.map((p) => partIdsOf(unpack(p)));
    makePose = () => createPoseRig(m.rig, m.parts, muscle, ids, m.joints);
    return;
  }
  if (m.type === "pose") {
    try {
      if (!makePose) throw new Error("body3d fit: not started");
      const pose = makePose();
      const arrays = pose.muscle.flatMap((w) => [w.bones, w.weights, w.flex]);
      scope.postMessage(
        { id: m.id, pose },
        arrays.map((a) => a.buffer as ArrayBuffer),
      );
    } catch (error) {
      scope.postMessage({ id: m.id, error: String(error) });
    }
    return;
  }
  try {
    if (!rig || !fitters) throw new Error("body3d fit: not started");
    const r = fitBody(rig, fitters, m.numbers);
    const arrays = [r.muscle, r.skin].flatMap((layer) => [
      ...(layer?.meshes.flatMap((x) => [x.position, x.normal, x.tangent]) ?? []),
      ...Object.values(layer?.sites ?? {}).map((s) => s.ring),
      layer?.shoulder?.ring,
    ]);
    const buffers = new Set(arrays.flatMap((a) => (a ? [a.buffer as ArrayBuffer] : [])));
    scope.postMessage({ id: m.id, result: r }, [...buffers]);
  } catch (error) {
    scope.postMessage({ id: m.id, error: String(error) });
  }
};
