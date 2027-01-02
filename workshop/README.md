# Workshop

The scripts that made the game's land, jets, cockpits, skies, effects and sound. You don't need any of this to play or change the game: everything they make is already in the repo.

`./make.sh` lists the parts, and `./make.sh land` (or any other part) makes that part again and puts it where the game reads it.

`ground`, `jets`, `cockpits`, `effects`, `effekseer`, `sound` and `voice` give exactly the files in this repo, and so does `land` for every battlefield but the Grand Canyon. The canyon, the clouds, the far skies and the fireballs come out alike but not the same, because their scripts changed a little after those files were made. For that reason `./make.sh land` leaves the canyon alone; `./make.sh canyon` makes a new one.

| Part | What it makes | How |
|---|---|---|
| `land` | The four battlefields, in `land/` | Rivers cut down through rising rock, then an erosion filter adds gullies and loose stone settles at its angle |
| `clouds` | The volumetric clouds, in `cloud/` | Warm, damp air rises in a small weather model and turns to cloud. The best ones are cut out, sunlight is followed as it bounces around inside them, and they are hung in each sky. Growing them takes an hour or two |
| `far` | The far clouds, cloud puffs and fireballs, in `sky/` and `fx/` | Clouds are lit by a computed sky; fireballs come from a small fluid simulation |
| `ground` | The rock, sand, meadow and snow, in `tex/` | Public domain scans, reworked for the ground shader, plus a few layers drawn by code |
| `jets` | The five jets and their paint, in `jets/` | Built from cross-sections, with a pilot in each cockpit, baked in Blender, and painted panel by panel at true scale |
| `cockpits` | The five cockpits, in `pit/` | Painted in millimetres with height, wear and metal, wrapped around solids, and shaded by tracing what blocks the light |
| `effects` | Engine flames, missiles and explosions, in `efk/` | Effekseer projects written by a script and exported |
| `effekseer` | The effect engine, `lib/effekseer.js` and `.wasm` | Effekseer from GitHub with small changes, compiled for the browser |
| `sound` | Music and sound effects, in `snd/` | Everything is made from sines, saws and noise |
| `voice` | Radio and cockpit voices, in `snd/` | Spoken by the Kokoro 82M voice model, then put through a radio |

## What you need

- Python 3 with `numpy`, `scipy`, `numba` and `Pillow`. The jets and cockpits also need `bpy` (Blender as a Python module). The jets use the DejaVu fonts, and the cockpits use Liberation Sans and Noto Sans CJK, all of which most Linux systems have or can install. The voices need `soundfile`, `kokoro-onnx` and `misaki[zh]`.
- `g++` with OpenMP for the land and clouds, and `ffmpeg` for the sound.
- [Emscripten](https://emscripten.org) for `effekseer`, and the .NET SDK for `effects`.
- For `voice`, the two Kokoro model files, `kokoro.onnx` and `voices.bin`, in `voice/`.

The ground scans and Effekseer's source are downloaded from GitHub when they are needed.
