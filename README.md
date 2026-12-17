# Stone Age Dash

A retro sky-runner set in the prehistoric age, made with plain HTML5 Canvas and vanilla JavaScript.
There are no frameworks and no build step. All the characters (the hero, his pterosaur, the baby buddy, the enemies,
the boss, the animals on the land and the plesiosaur) are pictures in `art/`, loaded by `src/images.js`. The scenery,
items and interface are smooth cartoon vector graphics drawn in code with curves and gradients (`src/vector.js`),
painted once at high resolution when the game starts. The game renders at the screen's real resolution, so everything stays sharp on any display; on a slow device
it steps the resolution down a little by itself to stay smooth.
The interface uses the Fredoka font (SIL Open Font License, `fonts/OFL.txt`).
Music and sound effects are CC0 (public domain) recordings in `audio/`; see `audio/CREDITS.txt`.
The game fills any window shape, with no black bars, and the first flight has a short tutorial.

## How to run

- **Easiest:** double-click `index.html` to open it in a browser (Chrome, Edge, Firefox or Safari).
- **Or** in VS Code, right-click `index.html` and choose **Open with Live Server** (this needs the Live Server extension).

The game works straight from the file because it uses plain `<script>` tags rather than ES modules.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Fly up / down / left / right | Arrow keys or W A S D | Drag anywhere (like a joystick) |
| Club attack (throws fireballs with the torch) | Space / X / J | Tap |
| Pause | P | Pause button in the top-right corner |
| Mute | M or the speaker button (top-right) | Speaker button |
| Start / Retry | Space / Enter | Tap |

## The game

The caveman rides a big pterosaur through the sky while the camera flies behind him. The land passes far below,
with a winding river and herds of brontosaurus, stegosaurus, mammoths, triceratops and raptors.
Steer around tall columns, fly over or under rope bridges and ropes, weave between hanging vines,
and club or dodge whatever flies at you.

The track goes through five biomes. Each lasts about 45–60 seconds, and then it loops faster:

1. **Jungle**: giant trees with rope bridges and hanging vines, and a smoking volcano on the horizon.
2. **Mountains**: snowy rock spires, floating boulders and mammoths below. The **Sky Tyrant** boss chases you here once per loop: a red ring marks where it's about to grab, so move away!
3. **Ocean Coast**: sea stacks rising from the water, flocks of birds, and a plesiosaur on the horizon.
4. **Rope Bridges**: a deep canyon full of bridges and ropes.
5. **Crystal Caves**: it's dark except around the hero and the glowing crystals. Dodge stalactites, cave columns and bat swarms.

**Weather:** the first jungle is calm. After that every zone has its own weather: a snowstorm with lightning in the
mountains, a thunderstorm with rain at sea, an erupting volcano with falling ash over the rope bridges, and tremors that
shake dust loose in the caves. From the second loop the jungle gets rain, thunder and its volcano erupts too.
The weather is only for show: it never hurts the hero.

**Enemies:** pterodactyls swoop at you, and red flying dinosaurs with big hands hover in front of you, then lunge to grab.
Giant dragonflies weave about, and there are bird flocks and bat swarms.

**Power-ups:** the dino egg gives you a baby dino buddy that takes one hit for you. The fire torch makes your club
throw fireballs, the feather gives you swift wings (faster steering plus a coin magnet), and meat restores a heart.

**Score** = distance (metres) + coins × 10 + enemies × 25. The amber gem is worth 50 coins. Your high score is saved in your browser.

## Files

```
index.html        page + script order
style.css         centring and scaling
src/platform.js   CrazyGames / Playgama SDK integration (one object, safe without an SDK)
src/main.js       CONFIG (all tuning values), game loop, states, input, HUD, screens, particles, lighting
src/player.js     the flying hero: steering, attack, damage, the torch flame
src/images.js     loads the character pictures from art/ - IMAGE_ART lists each file, its poses and its size in the game
art/              the character pictures (one row of poses per character); art/source = the big sheets they were cut from
tools/cut_art.py  cuts the sheets in art/source into the pictures in art/ and lines the poses up
src/enemies.js    ENEMY_TYPES list + the Sky Tyrant boss
src/coins.js      coin patterns (lines, rings, waves, zigzags, spirals) and the amber gem
src/powerups.js   POWERUP_TYPES list + fireballs
src/biomes.js     BIOMES list, HAZARDS list (columns, bridges, ropes, vines...), world generation, the pseudo-3D renderer
src/weather.js    storms, rain, lightning, the erupting volcano, cave tremors (each zone's "weather" line in BIOMES turns them on)
src/vector.js     the art drawn in code: items, scenery, clouds, logo (one function per sprite in ART)
src/sprites.js    shared drawing helpers: the sprite-sheet table, canvases, the text helper
src/font.js       the Fredoka font, embedded so it also works when the game is opened from the folder
fonts/            the font file and its licence (OFL.txt)
src/audio.js      plays the sound effects and one music track per biome from audio/; makes the weather sounds (thunder, rain, wind) in code
src/tutorial.js   the first-flight tutorial (TUTORIAL_STEPS)
audio/            CC0 music and sound effects (mp3) + CREDITS.txt
```

## Game portals (CrazyGames, Playgama)

All portal code is in `src/platform.js`. The game only talks to its `Platform` object, which works with:
- the [CrazyGames SDK v3](https://docs.crazygames.com/sdk/intro/)
- [Playgama Bridge](https://wiki.playgama.com/playgama/bridge-sdk/api)
- no SDK at all (opened locally, offline, ad blocker), where saving falls back to localStorage and "ads" finish instantly

| | CrazyGames | Playgama |
|---|---|---|
| Ready | `loadingStart` / `loadingStop` | `game_ready` message |
| Gameplay | `gameplayStart` / `gameplayStop` (not on tab blur) | n/a |
| Saving (high score) | `SDK.data` | `bridge.storage` (loaded once at start) |
| Mute | `settings.muteAudio` | `isAudioEnabled` + `AUDIO_STATE_CHANGED` |
| Pause | n/a | `PAUSE_STATE_CHANGED` pauses the game and its sound |
| Ad on Game Over → Retry | `requestAd('midgame')` | `showInterstitial()` |
| Celebration | `happytime` (new high score, boss beaten) | n/a |

During an ad, input is blocked and sound is muted only while the ad really plays. If no ad comes, the game just continues.

### Building the upload zips

`index.html` has a `PORTAL_SDK` placeholder comment instead of an SDK script, so the plain folder runs anywhere.
The packaging script makes one zip per portal, each loading only that portal's SDK. The Playgama zip also includes the required `playgama-bridge-config.json`:

```
powershell -ExecutionPolicy Bypass -File tools\package.ps1
```

The zips are written to `dist/stone-age-dash-crazygames.zip` and `dist/stone-age-dash-playgama.zip`, with `index.html` at the top level.
The script uses `tar.exe` so folder paths use forward slashes. Windows PowerShell's `Compress-Archive` writes backslashes, which break on some servers.

## Tweaking and extending

- **Tuning:** every number is in the commented `CONFIG` object at the top of `src/main.js`.
  - `CONFIG.flight`: steering speed and how high, low and wide you can fly.
  - `CONFIG.track`: the camera (`camAbove`, `camBehind`, `focal` zoom, `horizon`) and how far below the land is (`groundDepth`).
  - `renderScale`: set automatically from the window size (pixels per game unit; the game is 180 units tall).
- **Changing a character's picture (hero, pterosaur, baby, enemy, boss, animal, plesiosaur):** replace its sheet in `art/source/` with a new one that has the same poses in the same order on a transparent background, run `python tools/cut_art.py` (needs `pip install pillow numpy`), and copy the `cell` / `anchor` numbers it prints into `IMAGE_ART` in `src/images.js`. `width` there is how big the character is in the game.
- **Where the hero sits on the pterosaur:** `HERO_LAYOUT` at the top of `src/player.js`.
- **Editing an item or a piece of scenery:** each one is one function in `ART` in `src/vector.js`, drawn with the small `V` helpers (`V.blob`, `V.ell`, `V.shine`...). Sizes are in game units; `S` is how many pixels are painted per unit.
- **Changing the land in a biome:** each entry in `BIOMES` has `clumps` (groups of scenery sprites: `[sprite, how many, size]`), `clumpDensity` (0 = bare, 1 = covered), `patches` (flat meadows and ponds: `[colour, how common, rim colour for a pond]`), `haze` (the colour distant land fades into) and `sun`.
- **Adding an enemy:** add its sheet to `SHEETS` in `tools/cut_art.py` and its pictures to `IMAGE_ART` in `src/images.js` with new `sheet` names (the flying poses, and one knocked-out pose), add an entry to `ENEMY_TYPES` in `src/enemies.js` (`sprite` and `out` are those two sheet names), then put its name in a biome's `spawns` list.
- **Adding a sky obstacle:** add an entry to `HAZARDS` in `src/biomes.js`, draw it in `World.drawObstacle`, and add it to a biome's `spawns`.
- **Adding an animal on the land:** add its picture (side view, facing right, 2 walking steps) to `SHEETS` in `tools/cut_art.py` and to `IMAGE_ART` in `src/images.js` with `flip: true`, then add its name to `ANIMAL_SIZE` and to a biome's `animals` list (both in `src/biomes.js`).
- **Changing the weather:** each entry in `BIOMES` has a `weather` line: `gloom` (how dark the sky gets), `clouds`, `rain`, `snow`, `thunder`, `eruption`, `tremor`, `tint` (the storm's colour) and `fromLoop` (the first loop that has it); delete the line for a calm zone. How often lightning strikes, how hard it rains and how bright the flash is are in `WEATHER` at the top of `src/weather.js`. The thunder and rain sounds are made in code at the end of `src/audio.js`.
- **Adding a biome:** add an object to `BIOMES` in `src/biomes.js`, and its music file to `MUSIC_FILES` in `src/audio.js`.
- **Changing a sound:** drop an mp3 into `audio/` and point `SFX_FILES` in `src/audio.js` at it. Keep `audio/CREDITS.txt` up to date.
- **Adding a power-up:** add an entry to `POWERUP_TYPES` in `src/powerups.js`.
