# 3D body: a real skeleton, and a studio to work on the model

Date: 2026-11-11. Owner's words: "xem luôn mô hình 3d đẹp chưa, chuẩn chưa, cần cải thiệt hệ xương khớp,
cơ thì cải thiện luôn, chuẩn bị tất cả môi trường để dựng và vẽ thoài mái", then "đây là app dùng riêng
mình tôi, thoải mái mà múa đi". Full autonomy: every decision below is mine, none was put to him first.

## What was looked at

The body card on the sim, with his real tape girths and InBody scan, shot from six sides, sixteen
close-ups and both poses (`tools/body3d/studio/shoot-app.mjs`).

- The muscle layer standing: good. Fibres, tendons, crisp borders; his proportions read as his.
- Skeleton: the sculpt has its own skull, clavicles, scapulae, forearm, hand, hip, shin and foot bones
  under the muscles, but no ribs, no vertebrae (a smooth rod), no sacrum, no humerus, no femur shaft.
  Nothing in the app showed bones at all.
- Joints: the pose rig turned the arm about a point 1.5 cm medial of where the humerus's head belongs
  and an elbow guessed from the forearm's top.
- Muscles in a pose: the shoulder is the weak spot (the deltoid flattens, the armpit folds thin out).
  Not fixed here; see "Left for later".

## What was built

1. **The missing bones**, from Z-Anatomy (106 parts, 112k triangles, 0.5 MB), each placed by the
   sculpt's own bones round it. How, and the checks, are in `tools/body3d/README.txt`, "The skeleton".
2. **A skeleton view** in the card: the scan's control becomes Cơ | Mỡ | Xương. In Xương the muscles
   are a faint film, bones and cartilage solid, a tap names a bone (Vietnamese, then English or Latin).
   The scan's numbers and the tape rings step aside there: they are about muscle and fat.
3. **Joints from the bones**: the pose rig pivots on the placed humerus's head and hinge; the humerus,
   ribs, vertebrae and sternum move as rigid bones (no flex bulge on bone).
4. **A studio**: Blender scripts to open any source and render any layers, the app shooter, contact
   sheets, the sim stack in the repo (`tools/sim`, `docs/ops/sim.md`).

## Decisions

- **Z-Anatomy is CC BY-SA 4.0.** The earlier rule "no CC BY-SA asset" is lifted for this one file:
  `skeleton.glb` is a separate file, itself shared under CC BY-SA 4.0, credited in the card and in
  CREDITS.txt; the sculpt's file stays CC BY 4.0. Cost if wrong: delete one file and the view.
- **Keep the sculpt's own bones** where it has them (they match its muscles); take from the atlas only
  what is missing. In the skeleton view the sculpt's stand-ins (rod, sternum, first ribs, knee blocks)
  are hidden and the atlas bones shown.
- **The bones ride the fit, with no say in it** (`FitMesh.passive`): the fit is byte for byte what it
  was, with or without the skeleton. A test holds that.
- **One list of meshes**: the skeleton's meshes are appended to the sculpt's, so the fit, the pose and
  the tap need no second code path.
- **A long bone takes its length from the joints and its thickness from its neighbours' scale**: the
  sculpt's arms are long for its build, and a humerus scaled whole stood out of the elbow.
- **Bone ends still proud of the skin are tucked under it** (at most 8 mm, at the medial epicondyle),
  the move spread over the bone so nothing dents.

## Added the same night, at the owner's word

- "vòng vai đâu": the shoulder girth is drawn as an eleventh ring with its own chip. The model reads
  103.5 cm against his 97.3: the sculpt's girdle comes in only so far, and the callout says so.
- "không cần làm thêm mục cơ sâu ... chỉ cần mục cơ nó đủ real đủ chi tiết từng sợi cơ": a deep-muscle
  view was built (73 atlas muscles) and taken out again at this word (commit 619332b has it). The
  effort went into the muscle view instead: fibre coordinates, occlusion and relief baked per vertex
  (`tools/body3d/README.txt`, "The detail") and a shader that draws strands along every muscle's own
  fibres, finer the closer the view, at the phone's full pixel density.
- A tapped muscle now says what its group trained this week and links to its lifts; the views change
  with a grain-by-grain peel; a raised arm's deltoid takes a flexed shape.

## Left for later

- The shoulder in a pose. The honest fix is skinning each muscle from its origin's bone to its
  insertion's (the atlas has both, as "Muscular insertions"), plus a contracted shape for the deltoid.
- Legs, spine and neck have no pose joints yet; the femur's head and knee hinge are already in
  `body3d.json` for when they do.
- Ligaments and joint capsules (the atlas has 400 of them) are not shipped.
