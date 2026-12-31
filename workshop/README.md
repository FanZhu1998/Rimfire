# Workshop

The scripts that made the game's land, jets, skies, effects and sound. You don't need any of this to play or change the game: everything they make is already in the repo.

`./make.sh` lists the parts, and `./make.sh land` (or any other part) makes that part again and puts it where the game reads it.

`ground`, `jets`, `effects`, `effekseer`, `sound` and `voice` give exactly the files in this repo, and so does `land` for every battlefield but the Grand Canyon. The canyon, the clouds, the far skies and the fireballs come out alike but not the same, because their scripts changed a little after those files were made. For that reason `./make.sh land` leaves the canyon alone; `./make.sh canyon` makes a new one.

| Part | What it makes | How |
|---|---|---|
| `land` | The four battlefields, in `land/` | Rivers cut down through rising rock, then an erosion filter adds gullies and loose stone settles at its angle |
| `clouds` | The volumetric clouds, in `cloud/` | Clouds are grown from rising bubbles, then sunlight is followed as it bounces around inside them |
| `far` | The far clouds, cloud puffs and fireballs, in `sky/` and `fx/` | Clouds are lit by a computed sky; fireballs come from a small fluid simulation |
| `ground` | The rock, sand, meadow and snow, in `tex/` | Public domain scans, reworked for the ground shader, plus a few layers drawn by code |
| `jets` | The five jets and their paint, in `jets/` | Built from cross-sections, painted at true scale, and baked in Blender |
| `effects` | Engine flames, missiles and explosions, in `efk/` | Effekseer projects written by a script and exported |
| `effekseer` | The effect engine, `lib/effekseer.js` and `.wasm` | Effekseer from GitHub with small changes, compiled for the browser |
| `sound` | Music and sound effects, in `snd/` | Everything is made from sines, saws and noise |
| `voice` | Radio and cockpit voices, in `snd/` | Spoken by the Kokoro 82M voice model, then put through a radio |

## What you need

- Python 3 with `numpy`, `scipy`, `numba` and `Pillow`. The jets also need `bpy` (Blender as a Python module) and the DejaVu fonts that most Linux systems have, and the voices need `soundfile`, `kokoro-onnx` and `misaki[zh]`.
- `g++` with OpenMP for the land and clouds, and `ffmpeg` for the sound.
- [Emscripten](https://emscripten.org) for `effekseer`, and the .NET SDK for `effects`.
- For `voice`, the two Kokoro model files, `kokoro.onnx` and `voices.bin`, in `voice/`.

The ground scans and Effekseer's source are downloaded from GitHub when they are needed.
