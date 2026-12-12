# Nebula Siege

The title screen shows a different name each time it appears: Milky Way Marauders, Cosmic Claim Jumpers, Constellation Conquistadors, Pickle People from Planet X, Lean Green Invading Machines, Night Sky Ne'er-do-wells, or Middle-Sized Green Men What Want to Take Over the Planet and Drink All Your Beer (edit `NS.TITLES` in `js/config.js` to change the list).

An original arcade space shooter in the "descending alien armada" genre. It runs in any modern browser with no build step, no server and no downloads.

## Play

Open `index.html` in a browser. That's it.

If your browser blocks local storage on `file://` pages (high scores and settings won't save), serve the folder instead:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Or turn on GitHub Pages for this repo (Settings > Pages > Deploy from branch `main`, root folder) and play it online.

## Default controls

| Action | Keys |
| --- | --- |
| Move | ← → or A D |
| Fire | Space or ↑ |
| Stasis freeze (stops the aliens) | F or Left Shift |
| Smart bomb | B or E |
| Pause | P or Esc |
| Player 2 (co-op) | J L to move, I to fire (or numpad 4 6 8) |

Every key can be remapped on the **Controls** screen. Gamepads work (stick or d-pad, A/B fire, X bomb, Y freeze, Start pause; a second gamepad drives Player 2). On touch screens, on-screen buttons appear during play.

## Options

All options are saved in your browser.

**Mode**
- Game mode: Endless, or Campaign (win by clearing 10 waves)
- Two-player co-op on one keyboard, with a shared ship reserve

**Gameplay**
- Difficulty: Easy, Normal, Hard, Insane (scores are multiplied x0.5 to x2)
- Starting lives (1 to 9), game speed (0.5x to 2x), starting wave (1 to 10)
- Alien rows (3 to 7) and aliens per row (5 to 13)
- Shield bunkers (0 to 6), rebuild shields each wave, moving shields (stationary, slow or fast) that slide all the same way or with neighbours going opposite ways
- Defender cannon: single turret or triple turret
- Shots on screen (1 to 5) and hold-to-auto-fire
- Bonus life threshold (never, 1,000, 1,500, 3,000 or 5,000 points)
- Overseer mothership on or off
- Power-ups on or off, with rare, normal or frequent drops
- Boss waves (the Hive Queen shows up every 5th wave)
- Alien visibility: visible, flickering (glimpsed on each march step) or invisible (the armada flashes into view only when you hit one)
- Zigzag alien bombs
- Combo multiplier (on by default): each hit in a row builds a chain, and every 5 hits raises the score multiplier, up to x5. A volley that hits nothing, or losing a ship, resets it
- Alien mutations: every few seconds a surviving alien grows armor (one extra hit per layer, up to 3) or splits into a twin in an empty neighbouring spot
- Mothership area bombs: the Overseer drops slow bombs that blast shields and defenders in a wide radius when they land (shoot them to detonate early)

**Defender abilities**
- Stasis freeze: on or off, freeze length (1 to 8 s) and recharge time (5 to 60 s)
- Smart bombs per game (0 to 9)
- Permanent rapid fire and permanent piercing laser
- Wingman drone: a small drone hovers above your cannon, lines up under the nearest alien and fires on its own

**Audio**: sound effects, march beat, volume (all sounds are synthesized live with the Web Audio API)

**Visuals**: 7 color themes, starfield, explosion particles, screen shake, CRT scanlines, FPS counter

**Testing**: Invulnerable mode (shots can't hurt you and an invasion just pushes the aliens back up; scores from these games aren't saved)

## Power-ups

| Badge | Power-up | Effect |
| --- | --- | --- |
| R | Rapid Fire | Faster cannon and two extra shots in the air (10 s) |
| S | Tri-Shot | Every shot splits into three (10 s) |
| P | Piercer | Shots punch straight through aliens (8 s) |
| T | Time Warp | Aliens and their shots move at half speed (8 s) |
| D | Deflector | A bubble that absorbs one hit |
| N | Nova Bomb | Wipes out enemy shots and the lowest alien row |
| F | Force Field | Personal energy shield: no shot can touch you (6 s) |
| W | Wingmen | Two extra defenders fly beside you and fire with you (12 s) |
| + | Extra Life | One more ship in reserve |

## Scoring

| Enemy | Points |
| --- | --- |
| Glorp Scout (top row) | 30 |
| Crested Drone | 20 |
| Blob Grunt | 10 |
| Overseer mothership | 50 to 300 |
| Hive Queen boss | 1,000 x boss number |

Clearing a wave adds a 50 x wave bonus. The top 10 scores are kept in local storage with name, wave, mode and date.

## Code layout

```
index.html        screens and markup
css/style.css     layout, menus and themes
js/config.js      settings, option list, themes, difficulty tables, storage
js/audio.js       procedural Web Audio sound effects
js/sprites.js     original pixel-art sprites rendered to cached canvases
js/input.js       keyboard remapping, gamepads and touch
js/game.js        game simulation and canvas rendering
js/main.js        menus, options UI, high scores and the main loop
```

All art, sounds and names are original.
