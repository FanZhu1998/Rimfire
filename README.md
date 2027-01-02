# Rimfire

**[Play it now in your browser](https://fan-zhu.com/Rimfire/)**, on a phone or a computer. Nothing to install.

A 3D jet fighter game. Pick one of five jets and one of four battlefields, fight through three groups of enemies, then face the ace waiting behind them.

![A J-20 flying low over water between dark red cliffs, the sun low ahead and violet flames behind it](docs/hero.jpg)

<p>
  <img src="docs/menu.jpg" width="24%" alt="The menu, with an F-22 over the Grand Canyon and the four battlefields to choose from">
  <img src="docs/canyon.jpg" width="24%" alt="An F-22 firing a missile at a J-35A above the Grand Canyon, with tall clouds on both sides">
  <img src="docs/redrock.jpg" width="24%" alt="A J-20 heading for a dark thunderhead over the buttes of the Red Rocks">
  <img src="docs/colorado.jpg" width="24%" alt="A J-35A in a steep turn over the snowy peaks of the Colorado Mountains, with white clouds beside it">
</p>

## The jets

| Jet | In a fight | Special weapon |
|---|---|---|
| F-22 Raptor | Turns inside anything here | **Quad lock:** four missiles, four targets, one press |
| F-35A Lightning II | Sees all the way round | **All-round sight:** missiles that hit targets on any side, even behind |
| J-20 Mighty Dragon 威龙 | Long, fast and heavy | **Long spear:** three very fast missiles with twice the reach |
| J-35A Cloud Dragon 云龙 | Light, and the hardest to hold in sight | **Ghost:** every lock on you breaks, and stays broken for eight seconds |
| J-16 Hidden Dragon 潜龙 | Two seats and a wing full of missiles | **Full salvo:** eight missiles, one after another |

Take an American jet and you fight Chinese ones. Take a Chinese jet and you fight American ones.

## The battlefields

| Place | Light | The ace | If you fly American | If you fly Chinese |
|---|---|---|---|---|
| Grand Canyon | Last light | Ember, in black | J-20 | F-22 |
| Colorado Mountains | Morning after the first snow | Whiteout, in white | J-35A | F-35A |
| Red Rocks, Arizona | Afternoon, with a storm building | Brass, in gold | J-16 | F-35A |
| Utah Desert | First light | Nocturne, in violet | J-20 | F-22 |

## Controls

| | Phone | Keyboard and mouse | Gamepad |
|---|---|---|---|
| Steer | Drag on the left | Mouse, W A S D or arrows | Left stick |
| Gun | Gun | Space or left click | Right trigger |
| Missile | Missile | E or right click | Right bumper |
| Special weapon | The button with its name | Q | Left bumper |
| Evade: flares and a roll | Evade | F | B |
| Boost | Boost | Shift | A |
| Brake, for a tighter turn | Brake | C | Left trigger |
| Pick a target | Tap it | Tab | Y |
| Autopilot | Autopilot | T | X |
| Change view | The eye, top left | V | Press the right stick |
| Pause | Top left | P or Esc | Start |

The settings have an easier difficulty, aim help, a guard against hitting the ground, and a faster picture for older phones.

## Maneuvers

Seven classics have no button of their own. Hold Brake or Boost and flick the stick the same way twice, quickly.

| | Phone and gamepad | Keyboard | What it does |
|---|---|---|---|
| **Pugachev's Cobra** | Brake + up, up | C + W W | The jet rears up and stands on its tail. Whoever is behind flies past |
| **Kulbit** | The same, and keep holding up | The same, and keep holding W | The nose goes all the way round |
| **J-turn** | Brake + left, left or right, right | C + A A or D D | Turns around on the spot |
| **Falling leaf** | Brake + down, down | C + S S | Drops flat and turns once around, so the guns sweep the whole sky |
| **Barrel roll** | Boost + left, left or right, right | Shift + A A or D D | A corkscrew around its own path |
| **Immelmann turn** | Boost + up, up | Shift + W W | Half a loop up and half a roll: higher, and heading back |
| **Split-S** | Boost + down, down | Shift + S S | Over on its back and down through half a loop |

<p>
  <img src="docs/cobra.jpg" width="32.6%" alt="An F-22 standing on its tail in a Cobra above the Red Rocks, its wings wrapped in white vapor">
  <img src="docs/jturn.jpg" width="32.6%" alt="A J-20 swinging around on its tail in a J-turn">
  <img src="docs/barrel.jpg" width="32.6%" alt="A J-35A upside down at the top of a barrel roll, trailing vapor and flame">
</p>

Any of them can make a missile lose you. The game teaches them as you fly, and the pause screen lists them all. The falling leaf and the Split-S need a lot of air below. The autopilot flies them too, and so do the aces.

![The game on a phone: a J-20 in the middle of a Cobra among red cliffs, with the stick on the left and the touch buttons on the right](docs/phone.jpg)

## What's in it

<p>
  <img src="docs/jet.jpg" width="49%" alt="An F-22 up close over snowy mountains, with panel lines and scratches in its paint and the pilot under a glass canopy">
  <img src="docs/water.jpg" width="49%" alt="A J-20 just above a mountain lake, tearing up the water behind it">
  <img src="docs/boom.jpg" width="49%" alt="An F-22 breaking the sound barrier in the Grand Canyon, wrapped in mist, with a ring of vapor opening around it">
  <img src="docs/cockpit.jpg" width="49%" alt="The view from the front seat of a J-16, with round dials, green screens and a thunderhead ahead">
</p>

- **Jets worth a close look.** Panel lines, rivets, scratches, soot and heat-colored metal, and a pilot strapped in under a glass canopy.
- **Flight you can feel.** Jolt Physics moves the jets and their wreckage. Pull hard and the edges of your view darken and blur.
- **The sound barrier.** Hold boost and the air around the jet turns to cloud, then it bursts through with a double boom.
- **Five cockpits**, each with its own layout, worn metal and cloth, live screens, and a head-up display that lines up with the real horizon.
- **Land shaped by water.** Erosion noise cuts gullies and ridges into the slopes, dressed in scanned rock, sand and meadow with physically based materials.
- **Rivers and lakes** with waves, sun glitter and reflections of the cliffs above them. Fly low and the jet tears up the water behind it.
- **Skies with depth.** Light scatters through the air. The clouds were grown in a small weather simulation, and you can fly right through them.
- **Fire and smoke.** Effekseer drives the engine flames, missiles and explosions, and burning wrecks send up volumetric smoke.
- **A cinematic picture.** Motion blur, glowing lights and a color grade for each battlefield.
- **Voices on the radio** and an original score that picks up speed when an ace arrives.

![An enemy jet blowing up in front of a red cliff, with burning pieces trailing sparks in every direction](docs/blast.jpg)

## Run it yourself

```sh
git clone https://github.com/FanZhu1998/Rimfire.git
cd Rimfire
python3 -m http.server 8000
```

Then open <http://localhost:8000>. To play on a phone, put it on the same Wi-Fi and use your computer's address instead of `localhost`.

Opening `index.html` straight from the folder won't work, because browsers block the game's own files there. You need a browser with WebGL 2, which any recent one has. Everything the game uses is in this repo.

## How it's built

Plain JavaScript modules with no build step: edit a file in `js/` and reload.

| Folder | What's in it |
|---|---|
| `js/` | The game: flight, enemy pilots, missions, land, water, sky, effects, sound and picture |
| `jets/`, `pit/` | The five jets and their cockpits: 3D models and their paint |
| `land/`, `tex/` | The shape of each battlefield, and the scanned ground that covers it |
| `sky/`, `cloud/`, `fx/`, `efk/` | Skies, clouds, fireballs and Effekseer effects |
| `snd/` | Music, sound effects and voices |
| `ui/` | Fonts, styles, icons and menu pictures |
| `lib/` | [three.js](https://threejs.org), [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) and [Effekseer](https://github.com/effekseer/Effekseer), all MIT, with their licenses |
| `workshop/` | The scripts that made the land, jets, cockpits, clouds, ground, effects, music and voices |

## Credits

[CREDITS.txt](CREDITS.txt) lists every library, material, font and paper behind the game. The ground was scanned by [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) and is in the public domain.

The jets are modelled on real aircraft. This is a fan-made game with no connection to their makers or to any air force.
