#!/bin/sh
# Rebuilds every generated asset. Needs MPFB2, HumanForge assets and CMU BVH files (see tools/assets/README.md).
set -e
O=${O:-/home/claude/src/out}; HFA=${HFA:-/home/claude/src/humanforge/assets/human}
python3 tools/assets/human.py $O > $O/human.log; python3 tools/assets/raw.py $O; node tools/assets/pack.mjs $O
python3 tools/assets/mocap.py $O > $O/mocap.log; python3 tools/assets/textures.py $O $HFA
