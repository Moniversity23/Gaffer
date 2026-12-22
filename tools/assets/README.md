# Rebuilding the art and audio

The files in `public/assets` are already built. You only need this folder to change them.

| Step | Script | Input |
| --- | --- | --- |
| Bodies, heads, faces, crowd sprites | `mh.py`, `human.py`, `raw.py`, `textures.py` | MakeHuman / MPFB2 base mesh and targets (CC0), HumanForge skins and hair (CC0) |
| Movement | `mocap.py` | CMU motion capture BVH files |
| Packing | `pack.mjs`, `build.sh` | output of the steps above |
| Voices | `../voices.py`, then `audio.py <folder of wavs>` | Kokoro-82M text to speech (Apache 2.0), lines in `src/data/commentary.json` |
| Crowd, whistle, kicks, chants | `audio.py` | nothing, they are synthesised |
| Icons and title art | `icons.py <screenshot>` | a goal-camera screenshot from `dev/match.html` |
