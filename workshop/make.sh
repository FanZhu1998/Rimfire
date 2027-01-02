#!/bin/bash
# make.sh part... : makes that part of the game again and puts it where the game reads it. README.md says what each part needs
cd "$(dirname "$0")"; C="g++ -O3 -march=native -ffast-math -fopenmp"; P=${PYTHON:-python3}

# the four battlefields. The river code was improved after the canyon was made, so the canyon comes out alike but not the same: it is only made when you ask for it by name (make.sh canyon)
country() { ( set -e; cd land; mkdir -p out; $C $1.cpp -o out/$1.bin; ./out/$1.bin "${@:2}" ); }
canyon() { country canyon 1.15e-6 60 && ( cd land; $P pack.py canyon ); }
land() { for w in rockies redrock slick; do country $w || return 1; done; ( cd land; $P pack.py rockies redrock slick ); }

# clouds near enough to fly past. growing them takes an hour or two, so whatever has been grown into clouds/out before is used again. Colorado's lean on its mountains, so the land must have been made first
clouds() { ( set -e; [ -f land/out/rockies.f32 ] || country rockies; cd clouds; mkdir -p out; for n in puffs heap tall broad giant storm sheet; do [ -f out/$n.json ] || $P sim.py $n; done; $C bake.cpp -o out/bake.bin; $P tiles.py canyon rockies redrock slick ); }

# far clouds, puffs and fireballs
far() { ( set -e; cd far; mkdir -p out; for p in sky dome puff fire; do $C $p.cpp -o out/$p.bin; done
  ./out/sky.bin canyon 13 2 2.6 1.5 .76 1 .93 .80; ./out/dome.bin canyon 214 1500
  ./out/sky.bin rockies 33 3 .8 1.1 .74 1 1 1; ./out/dome.bin rockies 48 3400
  ./out/sky.bin redrock 27 1.8 2.2 1.5 .73 1 .98 1.05; ./out/dome.bin redrock 200 1900
  ./out/sky.bin slick 6.5 1.5 1.8 1.4 .76 1 1.09 1.1; ./out/dome.bin slick 158 1450
  ./out/puff.bin; ./out/fire.bin air2 128 21 0 256 .9; ./out/fire.bin gnd2 128 5 1 256 .9; $P pack.py; $P packfire.py ); }

# rock, sand, meadow and snow: the drawn layers first, then the scans
ground() { ( set -e; cd ground; mkdir -p drawn; ./get.sh; $P drawn.py; $P scan.py; cp scan/1024/* ../../tex/hi/; cp scan/512/* ../../tex/lo/ ); }

# shape, then the markings and strip lights on it. after that the cockpits are cut open, and the paint comes last
jets() { ( set -e; cd jets; $P bake.py shut; $P marks.py; $P strips.py; $P bake.py; $P skin.py ); }

# the pilot's place in each jet: painted, built, then shaded by its own parts
cockpits() { ( cd cockpits; $P build.py f22 f35 j20 j35 j16 ); }

# flames, missiles, explosions, and the engine that plays them
effects() { ( set -e; [ -f effekseer/exporter/out/efkc.dll ] || ./effekseer/exporter/build.sh; cd effects; mkdir -p tex out; $P atlas.py; cp glow.webp ../../efk/; $P make.py; $P pack.py ); }
effekseer() { ./effekseer/build.sh; }

# music and sound effects, radio voices
mp3() { ffmpeg -v error -y -i "$1" -b:a $2 "$3"; }
sound() { ( set -e; cd sound; mkdir -p out; $P sfx.py; $P music.py; for n in fight ace; do mp3 out/$n.wav 128k ../../snd/$n.mp3; done; for n in cruise menu end lost fx; do mp3 out/$n.wav 112k ../../snd/$n.mp3; done; $P list.py ); }
voice() { ( set -e; cd voice; $P lines.py; mp3 voice.wav 56k ../../snd/voice.mp3; $P ../sound/list.py ); }

[ $# = 0 ] && { echo "parts: land canyon clouds far ground jets cockpits effects effekseer sound voice"; exit; }
for p in "$@"; do case $p in land|canyon|clouds|far|ground|jets|cockpits|effects|effekseer|sound|voice) echo "== $p"; $p || { echo "$p did not finish"; exit 1; };; *) echo "no part called $p"; exit 1;; esac; done
