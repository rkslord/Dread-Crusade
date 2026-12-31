# Dread Crusade: living project memory
Grimdark Vampire Survivors-like. Phaser 3.90 (not 4) + TypeScript + Vite, static (GitHub Pages), Tauri later.

**Rule:** after every task, feature or architectural change, update this file, or the `docs/` file that covers it. Keep entries concise.

**Privacy:** this repo is shared. Never record details about anyone's machine, network, devices, software or identity in files or commit messages.

Commands: `npm run dev` · `npm test` · `npm run build` · `npm run sprites`

## 1. Architecture & Folder Map
| Path | What / why |
|---|---|
| `src/sim/` | Authoritative game logic. **No Phaser/DOM imports.** `World.ts` (step + state), `config.ts` (all tuning), `types.ts` (`WorldView`), `upgrades.ts`, `spatialHash.ts` |
| `src/net/` | `protocol.ts` (messages, `Link` transport interface), `snapshot.ts` (encode/apply), `peer.ts` (PeerJS, room codes) |
| `src/game/` | `Session.ts` (interface + solo `LocalSession`, 60 Hz), `HostSession`, `ClientSession` (interpolates), `backgroundTicker` (keeps co-op running when frames stall) |
| `src/render/GameScene.ts` | Draws a `WorldView`, reads keys. No rules |
| `src/ui/` | `menu.ts` (solo / host / join), `Hud.ts` (bars, level-up 1-3, death R, errors), `touchStick.ts` (floating thumbstick, touch/pen only) |
| `tools/gen-sprites.mjs` | Source of all art |
| `test/` | Vitest: sim, and host/client over an in-memory `Link` |
| `.github/workflows/deploy.yml` | Push to `main` → test, build, deploy to Pages |

- Pools are fixed arrays; **array index = entity id** = sprite index (Phaser `Group` with `maxSize`). Enemies 600, bolts 256, gems 600, players 4.
- `vite.config.ts` uses `base: './'` (Pages subpath and Tauri). Keep asset URLs relative.
- Dev helpers: `?stress=N` (N enemies, unkillable); `window.__dc` in dev builds.

## 2. Detailed docs (read before touching that area)
| File | Read before |
|---|---|
| [docs/gameplay.md](docs/gameplay.md) | Changing game rules: XP, level-up picks, revive, spawning, restart, joining, timeouts |
| [docs/networking.md](docs/networking.md) | Changing `src/net/`, the host/client sessions or snapshot contents (protocol v2) |
| [docs/assets.md](docs/assets.md) | Changing art. `npm run sprites` overwrites replaced PNGs in `public/assets/` |
| [docs/changelog.md](docs/changelog.md) | Revisiting a past decision; add new decisions there |

## 3. Current Status & Next Steps
**Works:** solo loop (tested in browser); co-op over real PeerJS, desktop host + phone join on LAN; tests and build pass.
**Live:** https://rkslord.github.io/Dread-Crusade/ (deploys on push to `main`).
**Troubleshooting:** VPN or security software can block the direct link; the join error shows an `[ice ...]` summary.
**Unverified:** play across the internet (PeerJS default TURN returned no relay address, so strict NATs may fail), a long co-op session, 60 FPS with 500+ (`?stress=550`), balance, snapshot bandwidth.

**Next**
1. Test over the internet, add a TURN server in `peer.ts` if it fails (needs an account).
2. Later: local-player prediction, binary snapshots if needed, more weapons/upgrades (random 3), enemies, boss, audio, pause, Tauri.
