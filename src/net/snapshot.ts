import type { Phase, Player } from '../sim/types';
import type { World } from '../sim/World';

/** Compact host state: entity lists are flat number arrays of active slots only. */
export interface Snapshot {
  time: number;
  phase: Phase;
  level: number;
  xp: number;
  kills: number;
  players: (Omit<Player, 'input'> | null)[];
  enemies: number[]; // slot, kind, x, y, flashing
  projectiles: number[]; // slot, x, y
  gems: number[]; // slot, x, y
}

export function encodeSnapshot(w: World): Snapshot {
  const enemies: number[] = [];
  w.enemies.forEach((e, i) => {
    if (e.active) enemies.push(i, e.kind, Math.round(e.x), Math.round(e.y), e.flash > 0 ? 1 : 0);
  });
  const points = (list: readonly { active: boolean; x: number; y: number }[]) => {
    const out: number[] = [];
    list.forEach((o, i) => {
      if (o.active) out.push(i, Math.round(o.x), Math.round(o.y));
    });
    return out;
  };
  return {
    time: w.time,
    phase: w.phase,
    level: w.level,
    xp: w.xp,
    kills: w.kills,
    players: w.players.map(({ input: _, ...p }) => (p.active ? p : null)),
    enemies,
    projectiles: points(w.projectiles),
    gems: points(w.gems),
  };
}

/** Writes a snapshot into a client's mirror World (which is never stepped). */
export function applySnapshot(w: World, s: Snapshot): void {
  Object.assign(w, { time: s.time, phase: s.phase, level: s.level, xp: s.xp, kills: s.kills });
  s.players.forEach((p, i) => {
    if (p) Object.assign(w.players[i], p);
    else w.players[i].active = w.players[i].alive = false;
  });

  for (const e of w.enemies) e.active = false;
  const n = s.enemies;
  for (let i = 0; i < n.length; i += 5) {
    Object.assign(w.enemies[n[i]], {
      active: true, kind: n[i + 1], x: n[i + 2], y: n[i + 3], flash: n[i + 4],
    });
  }
  for (const [list, data] of [[w.projectiles, s.projectiles], [w.gems, s.gems]] as const) {
    for (const o of list) o.active = false;
    for (let i = 0; i < data.length; i += 3) {
      Object.assign(list[data[i]], { active: true, x: data[i + 1], y: data[i + 2] });
    }
  }
}
