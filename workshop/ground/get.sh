#!/bin/bash
# get.sh: the scans, all public domain (CC0), from projects on GitHub that carry copies of them.
# ph: Poly Haven. acg, ht and rock023: ambientCG, which used to be called cc0textures.com
set -e; cd "$(dirname "$0")"; mkdir -p scans; cd scans; R=https://raw.githubusercontent.com
g() { [ -s "$1" ] || curl -sfL --retry 3 -o "$1" "$R/$2"; }
P=playcanvas/engine/c76b6ff5c608484d46be0047803697ef97634b68/examples/assets/textures
g ph_rock_face_03_diff.jpg $P/terrain/rock_face_03_diff_1k.jpg; g ph_rock_face_03_nor.jpg $P/terrain/rock_face_03_nor_1k.jpg
g ph_aerial_grass_rock_diff.jpg $P/terrain/aerial_grass_rock_diff_1k.jpg; g ph_aerial_grass_rock_nor.jpg $P/terrain/aerial_grass_rock_nor_1k.jpg
g ph_sparse_grass_diff.jpg $P/terrain/sparse_grass_diff_1k.jpg; g ph_sparse_grass_nor.jpg $P/terrain/sparse_grass_nor_1k.jpg
g ph_rocky_trail_diff.jpg $P/rocky_trail_diff_1k.jpg; g ph_rock_boulder_cracked_diff.jpg $P/rock_boulder_cracked_diff_1k.jpg
T=TokisanGames/Terrain3D/2d1bf6272afee3fc11f05051eb8289544d6cf922/project/demo/assets/textures
g rock023_alb_ht.png $T/rock023_alb_ht.png; g rock023_nrm_rgh.png $T/rock023_nrm_rgh.png
M=pmndrs/market-assets/c9cfa0236a012093edd5affe200808752375bd90/files/materials/rock
for k in AmbientOcclusion Color Displacement Normal Roughness; do g acg_rock020_$k.jpg $M/Rock020_1K_$k.jpg; done
H=Zylann/godot_hterrain_demo/d3e2f78e9fe6b56973b8a92c7384e349a5670e49/addons/zylann.hterrain_demo/textures/ground/src
for k in leaves sand; do for m in albedo depth normal roughness; do g ht_${k}_$m.png $H/$k/${k}_$m.png; done; done
g ht_rocks07_col.png $H/rocks07/Rocks07_col.png; for m in disp nrm rgh; do g ht_rocks07_$m.jpg $H/rocks07/Rocks07_$m.jpg; done
echo "$(ls | wc -l) scans"
