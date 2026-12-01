# NOVA SALVAGE — Make the best arcade game

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/zavonlame/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/zavonlame/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

An original arcade game for the [make.fun best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000) ($100, 50 paid places).

## The game

You pilot the salvage tug *Kestrel* through a rogue-drone swarm. The guns
fire on their own — steering is the skill. Shoot drones, bank the glowing
cores they drop, and grow your combo: every core collected within 4 seconds
of the last raises the multiplier, up to ×8. Kills made up close pay the
**DANGER bonus — triple points**. Waves escalate in readable formations
(lines, Vs, columns, brute escorts); every fifth wave a mothership anchors
the formation. Three lives, Nova Bombs to clear the sky, and power-ups for
spread shot, shield, and extra bombs.

- **Steer:** arrow keys / WASD or mouse
- **Nova Bomb:** Space (or Shift / B)
- **Pause:** P or Esc · **Mute:** M
- **Restart:** Space — instant, no menus in the way

## Play it

Serve `game/` with any static server and open `game/index.html`, or run
`node serve.ts` and open http://localhost:8080. It plays offline in desktop
Chrome — no network requests, no build step.

## How it is built

- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded RNG, so screenshot scenes replay exactly
- `game/src/audio.js` — synthesised WebAudio sound effects, no audio files
- `game/src/input.js` — keyboard and pointer input
- `game/src/entities.js` — the tug, its bolts, the drones, cores, power-ups
- `game/src/waves.js` — the wave director and its formations
- `game/src/world.js` — the rules: collisions, score, combo, lives, waves
- `game/src/render.js` — the neon deep-space look, the HUD, the panels
- `game/src/shots.js` — the deterministic screenshot scenes
- `game/src/main.js` — boot and the one game loop
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the kit's vendored library

Screenshots are real renders of the game's own code, taken in Chrome: the
cover is a wave-5 fight with the mothership, then the title screen, a wave-3
fight, and the game-over screen with its itemised final score.

## License

MIT — see [LICENSE](LICENSE).
