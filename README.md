# Stone Age Dash

A retro sky-runner set in the prehistoric age, made with plain HTML5 Canvas and vanilla JavaScript.
There are no frameworks, no build step and no image or sound files. Every sprite is a pixel array in code
(smoothed with the Scale2x algorithm so it doesn't look blocky), and every sound is generated live with the Web Audio API.

## How to run

- **Easiest:** double-click `index.html` to open it in a browser (Chrome, Edge, Firefox or Safari).
- **Or** in VS Code, right-click `index.html` and choose **Open with Live Server** (this needs the Live Server extension).

The game works straight from the file because it uses plain `<script>` tags rather than ES modules.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Fly up / down / left / right | Arrow keys or W A S D | Drag anywhere (like a joystick) |
| Club attack (throws fireballs with the torch) | Space / X / J | Tap |
| Pause | P / Escape | Pause button in the top-right corner |
| Mute | M | — |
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

**Enemies:** pterodactyls swoop at you, and red flying dinosaurs with big hands hover in front of you, then lunge to grab.
Giant dragonflies weave about, and there are bird flocks and bat swarms.

**Power-ups:** the dino egg gives you a baby dino buddy that takes one hit for you. The fire torch makes your club
throw fireballs, the feather gives you swift wings (faster steering plus a coin magnet), and meat restores a heart.

**Score** = distance (metres) + coins × 10 + enemies × 25. The amber gem is worth 50 coins. Your high score is saved in your browser.

## Files

```
index.html        page + script order
style.css         centring and scaling
src/main.js       CONFIG (all tuning values), game loop, states, input, HUD, screens, particles, lighting
src/player.js     the flying hero: steering, attack, damage, drawing
src/enemies.js    ENEMY_TYPES list + the Sky Tyrant boss
src/coins.js      coin patterns (lines, rings, waves, zigzags, spirals) and the amber gem
src/powerups.js   POWERUP_TYPES list + fireballs
src/biomes.js     BIOMES list, HAZARDS list (columns, bridges, ropes, vines...), world generation, the pseudo-3D renderer
src/sprites.js    all pixel art (palette-letter arrays), the Scale2x smoothing, text and the logo
src/audio.js      sound effects and a drum + bass loop per biome
```

## CrazyGames

The game uses the [CrazyGames SDK v3](https://docs.crazygames.com/sdk/intro/), with all calls in `src/crazygames.js`.
If the SDK isn't available (opened locally, offline, ad blocker), the game works normally and saves to localStorage.

- **Gameplay events:** `gameplayStart` when a run starts or you resume, and `gameplayStop` on pause and Game Over. Pausing because the tab lost focus sends nothing, as the docs ask.
- **Loading:** `loadingStart` / `loadingStop` while the game starts up.
- **Celebrations:** `happytime` on a new high score and when you escape the Sky Tyrant.
- **Saving:** the high score goes through `SDK.data` (cloud save for logged-in players).
- **Mute:** CrazyGames' mute setting overrides the game's own M toggle.
- **Ads:** a midgame ad plays when you press Retry on the Game Over screen. Input is blocked until it ends, sound is muted only while it actually plays, and if there's no ad the game just continues.

To make the upload zip (`index.html` must be at the top level):

```
cd BrowserGame
tar.exe -a -c -f ..\stone-age-dash.zip index.html style.css src
```

Don't use PowerShell's `Compress-Archive` for this: in Windows PowerShell 5.1 it writes paths with backslashes, which can break the folders on the server.

## Tweaking and extending

- **Tuning:** every number is in the commented `CONFIG` object at the top of `src/main.js`.
  - `CONFIG.flight`: steering speed and how high, low and wide you can fly.
  - `CONFIG.track`: the camera (`camAbove`, `camBehind`, `focal` zoom, `horizon`) and how far below the land is (`groundDepth`).
  - `renderScale`: the drawing resolution (3 = 960×540).
- **Editing a sprite:** in `src/sprites.js`, each letter is one pixel and maps to a colour in that sprite's palette (`PAL`). A `.` is transparent. Dark outlines and smoothing are added automatically.
- **Adding an enemy:** draw it in `SPRITE_DEFS`, add an entry to `ENEMY_TYPES` in `src/enemies.js`, then put its name in a biome's `spawns` list.
- **Adding a sky obstacle:** add an entry to `HAZARDS` in `src/biomes.js`, draw it in `World.drawObstacle`, and add it to a biome's `spawns`.
- **Adding an animal on the land:** draw it (side view), add it to `ANIMAL_SIZE` and to a biome's `animals` list.
- **Adding a biome:** add an object to `BIOMES` in `src/biomes.js`, and a matching music pattern to `MUSIC` in `src/audio.js`.
- **Adding a power-up:** add an entry to `POWERUP_TYPES` in `src/powerups.js`.
