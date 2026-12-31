# Networking & State Schema (protocol v2)

- Host runs `World`; clients keep a never-stepped mirror filled by `applySnapshot`, lerped over 50 ms. No local prediction.
- PeerJS public broker, peer id `dread-crusade-<CODE>` (5 chars). Reliable channel, BinaryPack; max 4 players.
- Client → host: `hello{v}`, `input{mx,my}` (on change + every 0.5 s, clamped), `choose{id,seq}` (`seq` = `offerSeq`, blocks double picks).
- Host → client: `welcome{v,slot}`, `reject{reason:full|version}`, `snap{s}` at 20 Hz (skipped while the link is congested).
- `Snapshot`: time, phase, level, xp, kills, players[4] (no input); active slots only: enemies `[slot,kind,x,y,flash]`, projectiles/gems `[slot,x,y]`.
