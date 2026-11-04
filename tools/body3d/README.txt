FORGE BODY3D: THE ANATOMICAL BODY'S DATA PIPELINE
=================================================

What it makes
-------------
From ~/Downloads/male_full_body_ecorche.zip (diegoluga "Male Full Body Ecorche", CC BY 4.0, see CREDITS.txt)
to what the InBody screen loads, in apps/web/public/body3d/ (6.3 MB in all, none of it precached):

  ecorche.glb    4.0 MB  the whole sculpt at full resolution: 640,470 triangles, 348,656 vertices, 16 meshes
                         (one per sculpt subtool), its own UVs, normals and tangents; meshopt-compressed
                         (EXT_meshopt_compression + KHR_mesh_quantization: three's GLTFLoader reads it with
                         the MeshoptDecoder from three/examples/jsm/libs, no extra wasm file). Its materials
                         link the sculpt's own maps (tex/*.webp, EXT_texture_webp) by relative URI, so
                         GLTFLoader shows the original look ("Thật", the quality floor) with no extra code.
  tex/*.webp     1.9 MB  the sculpt's 14 baseColor and 14 normal maps, 1024 px, WebP q86 / q92.
  skin.glb       0.3 MB  the skin envelope (70,000 triangles): one closed smooth surface over the sculpt, for
                         the translucent fat-and-skin shell the fit sizes to the tape girths.
  body3d.json    80 kB   parts and their labels, the rig (centre lines, joints, the 10 tape sites), the list
                         of maps, the credit line, the bundle's content version and file sizes (the app keeps
                         the files in Cache Storage under that version: one download, works offline).
                         Types: Body3DManifest in body3dFit.ts.

Two attributes beside the standard ones (GLTFLoader names them _part and _limb):
  _PART  VEC2 uint16    [part id: index into body3d.json parts (65535 on the skin),
                         segment code: 0 trunk, 1 leftArm, 2 rightArm, 3 leftLeg, 4 rightLeg, 5 head and neck]
  _LIMB  VEC4 uint8 n.  the fit's weights of the leftArm, rightArm, leftLeg, rightLeg fields (the trunk's is
                         what they leave)
The frame: metres, y up, soles at y = 0, the figure faces +z, its left at +x (Body3D.tsx's convention).
The rest model stands 1.7517 m; the fit scales it to the profile height.

Run it
------
  tools/body3d/build.sh [zip]          about 90 s on an M-series Mac
Needs python3 and node. The first run puts a venv (numpy, scipy, pillow, scikit-image) and the node tools
(@gltf-transform 4.5.1, meshoptimizer 1.3.0) in ~/.cache/forge-3d (FORGE3D_CACHE), nothing in the repo.
The zip is checked against its sha256. Then:  cd apps/web && npx vitest run test/body3dFit.test.ts

Stages (intermediates in ~/.cache/forge-3d/build)
-------------------------------------------------
  source.py          reads scene.gltf (numpy), in the sculpt's Z-up frame the labels were keyed in
  shells.py          welded shells: 283 sculpted pieces, numbered exactly as v2 numbered them
  labels.py          parts from labels.json (+ bone names, the v2b splits: deltoid heads by angle round the
                     shoulder joint, cranium cap into frontalis / galea / occipitalis, the thoracolumbar fascia
                     out of the lat), each part's InBody segment
  build_model.py     the model in the app's frame; chains (trunk and limb centre lines, from hull centroids
                     of level slices); joints from the bones; the 10 tape sites; the limb weights
  build_skin.py      the skin envelope: each body part (trunk with head, each arm, each leg) voxelised at
                     4 mm, closed (2.4 cm) and filled on its own (so arms never web to the flanks), united,
                     surfaced at the zero of a signed distance to the sculpt's vertices (marching cubes),
                     Taubin-smoothed, then pushed out along its normals until the sculpt lies at least 1 mm inside
                     (smoothing had pulled it in over sharp folds such as the pec's lower border)
  simplify_skin.mjs  meshoptimizer's simplifier, 334k -> 70k triangles (0.3 mm error)
  build_assets.py    raw GLBs, the WebP maps, body3d.json (with each site's rest girth, muscle and skin, and
                     the skin area per InBody segment)
  pack.mjs           meshopt compression, then links the maps into the sculpt's materials

Labels (labels.json)
--------------------
The v2 hand labels (2026-10-29), restored from the agent transcripts on 2026-11-04 and completed by the v2
build's own steps (R twins mirrored from their curated L shells, Object_29 = bone): 283 of 283 shells, 102
curated by hand from contact sheets, 93 mirrored, 88 bone. Each code has vi / en / Latin / abbreviation,
Forge group (one of the 16 engine muscles, or none) and kind (muscle, tendon, aponeurosis, bone, eye,
other). Bones are named by position here (labels.py BONE_SHELLS). Uncertain, as v2 noted: Object_31:12
(FDS or PL), Object_21:12 (EI or the ECRL tendon), Object_21:7/8/9 (which thumb tendon is which).
Segments: arm and leg muscles by code and side (the deltoid with the arm, TFL with the leg, the glutes with
the trunk); head and neck have none (drawn neutral, as Body3D draws them); bones, retinacula and loose
tendons take their neighbours' segment.

The tape sites (Forge's guide, packages/content SITE_HOW_VI; limbs on the right)
-------------------------------------------------------------------------------
  chest    level at the nipple line, 0.724 of stature (Drillis & Contini; the sculpt's suprasternale sits at
           their 0.815), arms out of the tape
  waist    level, the iliac crest (top of the hip-bone shell) + 3.5 cm, just above the navel: the narrowest rest
           girth. The guide says midway between the lowest rib and the crest, but the sculpt has no ribs, so that
           midpoint cannot be checked (the lowest serratus digitation suggests it may sit 1-2 cm lower)
  hip      level, at the buttocks' most protruding point seen from the side (deepest gluteus maximus)
  neck     just under the laryngeal prominence, sloping 15 degrees down to the front. The sculpt has no thyroid
           cartilage; the prominence is the front-most point of the sternohyoid under the hyoid (rest y 1.509, a proxy,
           about +-1 cm). The plane's front midline point sits 1 cm under it; its origin on the centre line follows
  arm      the largest upper-arm girth between 40 and 85 % of shoulder -> elbow (the biceps peak; the
           sculpt's arm is relaxed, the tape is flexed: the fit sizes the relaxed arm to the flexed number)
  forearm  the largest girth in the upper half of the forearm, near the elbow
  wrist    at the styloid tips, as the guide's "just under the bump" asks: the plane through the mean of the radius and
           ulna tips along the forearm axis (about 0.55 cm hand side of the radial tip; the sculpt's ulnar tip lies about
           1.1 cm past its radial tip). The sculpt's carpal bulge makes it 19.3 cm at rest there. Above it the sculpt
           thins for 11 cm; the fit floors that span (see The fit)
  thigh    midway between the groin crease (bottom of the pubic symphysis) and the top of the kneecap
  calf     the largest girth between knee and ankle
  ankle    the smallest girth just above the malleoli
Limb tapes are perpendicular to the bone (shoulder -> elbow, elbow -> wrist, hip -> knee, knee -> ankle).
Each tape is the perimeter of the convex hull of the section (as a tape lies on the skin), counting only
the classes it goes round (trunk tapes never round the arms; limb tapes only their own limb). The left
limbs carry twins of the six limb sites ("armL" ...).

Rest girths at 1.75 m, muscle / skin, cm: chest 103.6 / 105.4, waist 75.3 / 76.4, hip 90.3 / 91.2,
neck 33.6 / 34.7, arm 37.0 / 37.8, forearm 27.1 / 27.8, wrist 19.3 / 20.1, thigh 49.8 / 50.5,
calf 35.7 / 36.4, ankle 19.4 / 20.2.

The fit (apps/web/src/components/inbody/body3dFit.ts)
-----------------------------------------------------
Pure typed-array code, no three.js. Every point moves level, toward or away from its chain's centre line
by that chain's scale at its height: the stature never changes (the height is one uniform scale), and a
site's tape scales with its own scale. Scales are set at the sites, flat across each tape plane, monotone
cubic between them. Above the chest tape the trunk goes back toward its rest size: the shoulder joints take
a fifth of the chest's change (biacromial breadth is bone, about 0.22 of stature in men; holding the
chest's scale up there gave the owner 0.18). Front to back the chest scales about a point three quarters of
the way from its centre line to its front, so a smaller chest keeps its front ahead of the belly. An arm
moves with the shoulder at its joint and with the chest wall from the armpit down (a lean of the upper arm),
so the skin under it never tears. Past the wrist tape's own plane the forearm is held at 1.01 x the wrist's tape up to the forearm site
(the sculpt's distal forearm is slimmest some 11 cm above its wrist; rest girths measured every 5 mm there
floor the scale, and each pass of the fit lifts the whole span by one factor until they read it, since a
tilted plane also cuts lower heights). Within that plane it may dip a little under the tape, as a real
forearm does just above the styloids: 0.22 cm for the owner, 0.24 cm for the big body. The head keeps its size, the hands and feet go halfway back to 1. Limbs take the
trunk's scale and move at their root; _LIMB blends the fields over the shoulders and hips (a Gaussian of
the plain weights on a 1 cm grid, sigma 3 cm, within 12-24 cm of the joint; on the skin also smoothed over
the surface). Four to seven passes of measure-and-correct bring every site within 0.005 cm (about 1 s for both layers on an M-series Mac, in the worker).
The shoulder ring (body3dFit.ts shoulderTarget, fit-only, no rig site, the model files do not change): ANSUR's
shoulder circumference, level, the convex hull of trunk and both upper arms, the largest reading of five levels 0.5
to 6.5 cm under the shoulder joints. Left alone it read 111.4 cm on the owner (chest 82, ratio 1.36; ANSUR II lean
men: median 1.186, max 1.276). A shoulder tape pins it; else a chest tape estimates it as chest x 1.186 (a population
figure, kept within 0.56-0.80 of stature); with neither nothing changes, to the byte. The pin is a level warp over all
classes: the far side of the deltoids moves in by a solved amount, spread nearly evenly across the width, between the
chest tape (on the trunk) or the arm tape (on an arm) and the acromions; depth goes with it at 3 per metre of the move,
5 more at the deltoids (rounding the hull's corners), running on over the acromions up to the neck. Costs: the owner's
deltoid is narrowest at the ring's lower levels and about 1 cm wider per side at the acromions (the bone stays above
0.21 of stature, so the top cannot come in further), and about 12 % of shoulder cap edges are over 20 % shorter than
the sculpt's: a 97 cm ring asks about a fifth off a sculpt this broad.
The skin shell is sized to the tape; the muscles to the tape minus 2 pi x (skin 0.15 cm + the segment's
InBody subcutaneous fat over its skin area, weighted per site). The skin is fitted after the muscles and
takes their limb moves (one skeleton), so the shell stays round the muscles. Then a clearance pass
(body3dFit.ts clear()): each muscle point is held against its nearest skin point of its own segment, the skin
pushed out to keep it 2 mm inside, the push spread as a slope and limited per edge, nothing within 2 cm of a
tape's ring moved; the tapes are read again after it. It takes the rear deltoid (2.5-4.4 mm out before it) inside:
ray parity on the fitted shell, three rays per point, finds 0 of 1183 sampled deltoid points outside on all
three test bodies. By nearest face (false hits in folds included), visible muscle more than 2 mm outside the
shell: 0.06 % (owner), 0.05 % (slim), 0.15 % (big), no deltoid point on the owner or the slim body. Missing girths come from the
InBody segment's volume against the device's standard body; with neither, a standard body of the profile
height. Test: apps/web/test/body3dFit.test.ts (the shipped asset loaded in node as the app loads it, a
tape of its own, the owner's numbers and a slim and a big body).

Checked by eye: WebKit A/B of the raw scene.gltf against the packed ecorche.glb, both through GLTFLoader
(mean pixel difference 0.2 to 1.7 of 255), and renders of the fitted bodies; both in
~/.cache/forge-3d/shots/data/.
