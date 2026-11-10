#!/usr/bin/env bash
# Forge body3d: the diegoluga ecorche zip -> apps/web/public/body3d (see README.txt).
#   tools/body3d/build.sh [path/to/male_full_body_ecorche.zip]
# Tools and intermediates live in $FORGE3D_CACHE (default ~/.cache/forge-3d), never in the repo.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
ZIP="${1:-$HOME/Downloads/male_full_body_ecorche.zip}"
SHA256=59d1bec5dab34380b42b422e0fa6db8cd3083adb205d1c499652eb37a77dffa1
export FORGE3D_CACHE="${FORGE3D_CACHE:-$HOME/.cache/forge-3d}"
export FORGE3D_NODE="$FORGE3D_CACHE/node"
export FORGE3D_PUBLIC="${FORGE3D_PUBLIC:-$ROOT/apps/web/public/body3d}"
BUILD="$FORGE3D_CACHE/build"
PY="$FORGE3D_CACHE/venv/bin/python"

# 0. Pipeline-only tools, pinned, in the cache.
if [ ! -x "$PY" ]; then
  python3 -m venv "$FORGE3D_CACHE/venv"
fi
"$PY" -c "import numpy, scipy, PIL, skimage, igl, trimesh, embreex" 2>/dev/null ||
  "$FORGE3D_CACHE/venv/bin/pip" install -q numpy==2.4.6 scipy==1.17.1 pillow==13.0.0 scikit-image==0.26.0 \
    libigl==2.6.3 trimesh==5.2.0 embreex
if [ ! -d "$FORGE3D_NODE/node_modules/@gltf-transform/functions" ]; then
  mkdir -p "$FORGE3D_NODE"
  (cd "$FORGE3D_NODE" && npm install --no-audit --no-fund --save-exact \
    @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 \
    meshoptimizer@1.3.0)
fi

# 1. The source, checked, unpacked into its own folder.
echo "$SHA256  $ZIP" | shasum -a 256 -c -
mkdir -p "$FORGE3D_CACHE/src" "$BUILD" "$FORGE3D_PUBLIC"
unzip -q -o "$ZIP" -d "$FORGE3D_CACHE/src"

# 2. Stages (each reads the previous one's output in $BUILD).
"$PY" -I -B "$HERE/build_model.py"            # parts, segments, chains, the 10 sites, limb weights
"$PY" -I -B "$HERE/build_detail.py"           # per vertex: fibre coordinates, occlusion, relief
"$PY" -I -B "$HERE/build_skin.py"             # skin envelope (voxel closing + marching cubes)
node "$HERE/simplify_skin.mjs" "$BUILD"     # ... simplified to 70k triangles
"$PY" -I -B "$HERE/build_assets.py"           # raw GLBs, WebP maps, body3d.json

# 3. The bones the sculpt lacks, from Z-Anatomy (CC BY-SA 4.0, see CREDITS.txt): the atlas is fetched once and
#    read with Blender (scripts off: the .blend carries one), then placed, thinned and added to the manifest.
ATLAS="$FORGE3D_CACHE/src-zanatomy"
ATLAS_SHA256=e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736
BLENDER="${BLENDER:-blender}"
if [ ! -f "$BUILD/zanatomy.npz" ] || [ ! -f "$BUILD/zanatomy_marks.npz" ]; then
  mkdir -p "$ATLAS"
  [ -f "$ATLAS/Z-Anatomy.zip" ] ||
    curl -sL -o "$ATLAS/Z-Anatomy.zip" https://github.com/Z-Anatomy/Models-of-human-anatomy/raw/master/Z-Anatomy.zip
  echo "$ATLAS_SHA256  $ATLAS/Z-Anatomy.zip" | shasum -a 256 -c -
  unzip -q -o "$ATLAS/Z-Anatomy.zip" "Z-Anatomy/Startup.blend" -d "$ATLAS"
  "$BLENDER" -b --disable-autoexec "$ATLAS/Z-Anatomy/Startup.blend" \
    --python "$HERE/blender/zanatomy_export.py" -- "$BUILD/zanatomy.npz" >/dev/null
  "$BLENDER" -b --disable-autoexec "$ATLAS/Z-Anatomy/Startup.blend" \
    --python "$HERE/blender/zanatomy_marks.py" -- "$BUILD/zanatomy_marks.npz" >/dev/null
fi
"$PY" -I -B "$HERE/build_skeleton.py"         # each bone placed by the sculpt's own bones round it
node "$HERE/simplify_skeleton.mjs" "$BUILD" # ... thinned to about 110k triangles
"$PY" -I -B "$HERE/build_skeleton_assets.py"  # skeleton.raw.glb, its parts and joints in body3d.json

node "$HERE/pack.mjs" "$BUILD" "$FORGE3D_PUBLIC"  # meshopt-compressed GLBs

du -sh "$FORGE3D_PUBLIC"
echo "Check it: cd apps/web && npx vitest run test/body3dFit.test.ts"
