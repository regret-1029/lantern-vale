# Lantern Vale

![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/regret-1029/lantern-vale/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/regret-1029/lantern-vale/reward.svg)

An original open-world exploration game built for the
[make.fun best open world game bounty](https://make.fun/c/best-open-world-game-20261224-0000).

You are the lantern child of a mountain village. At dusk you walk out across
one continuous valley — flooded terraces, bamboo groves, a river with a
single stone bridge, tea gardens and pine ridges up to a summit lookout —
lighting **twelve stone lantern towers** before the night fog closes over
the rim. Then you come home to the village gate, where the great lantern
answers. A full crossing takes about five minutes.

## Play

Serve the `game/` folder with any static HTTP server and open it in a desktop
browser — no build step, no network requests, everything is local:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

| Action | Keys |
| --- | --- |
| Walk the valley | WASD or arrow keys (touch: virtual joystick) |
| Sprint (burns lantern oil) | Shift |
| Light a tower / talk | E (touch: LIGHT button) |
| Valley map | M |
| Pause | P or Esc |
| Restart the evening | R (on pause / results) |

## The world

- **One map, crossed on foot** — a 2400×1600 valley with a smooth follow
  camera, a parallax ridge horizon, and a sun that sets as you work.
- **A route you choose** — the old lantern route is worn into the dirt and
  dotted gold on the map; a firefly trail hints at the nearest dark tower,
  but the order is yours. Towers are placed near → far → high.
- **Landmarks** — village gate and stilt houses, sunset terraces, the bamboo
  grove, the stone bridge (the ford is slow and wet), the abandoned tea
  house, and the summit tower under the northern ridge.
- **A task with teeth** — each tower lit deepens the dusk; the night fog
  ring closes in from the rim, slowing your feet outside it. If night fully
  closes with towers still dark, the fog puts you back at the last tower
  you lit, progress kept.
- **Systems** — lantern oil spent sprinting and refilled by gathering
  fireflies (which drift along the route, teaching the way), wind gusts
  that bend the bamboo, three villagers with directions, best crossing in
  `localStorage`, and an S/A/B/C rank on the results screen.
- **Sound** — wind, river, footsteps, tower chimes and a sparse night
  pluck, all synthesized with WebAudio. Zero assets, zero libraries.

## Layout

- `game/index.html` + `game/src/{config,world,audio,input,render,shots,main}.js`
  — the game, native Canvas 2D.
- `main.ts` — the make.fun hand-in program; copies `game/` + `screenshots/`
  to the output directory and writes `dossier.json` via
  `vendor/makefun-game.ts` (kit copy, unchanged).
- `screenshots/` — real renders staged with `game/?shot=vale|map|night|home&seed=7`.

MIT licensed — see `LICENSE`.
