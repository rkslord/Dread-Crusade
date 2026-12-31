import { describe, expect, it } from 'vitest';
import { applySnapshot, encodeSnapshot } from '../src/net/snapshot';
import { MAX_ENEMIES, SIM_DT, xpForLevel } from '../src/sim/config';
import { World } from '../src/sim/World';

const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds / SIM_DT; i++) w.step(SIM_DT);
};
const solo = (seed = 7) => {
  const w = new World(seed);
  w.addPlayer(0);
  return w;
};

describe('World', () => {
  it('auto-fires, kills and drops XP', () => {
    const w = solo();
    w.spawnEnemy(0, 80, 0);
    run(w, 0.6);
    expect(w.kills).toBe(1);
    expect(w.gems.filter((g) => g.active)).toHaveLength(1);
  });

  it('freezes until every living player has chosen, one level at a time', () => {
    const w = solo();
    w.addPlayer(1);
    w.gainXp(xpForLevel(1) + xpForLevel(2));
    w.step(SIM_DT);
    expect(w.phase).toBe('levelup');
    const t = w.time;
    w.step(SIM_DT);
    expect(w.time).toBe(t);
    w.chooseUpgrade(0, 'plasma');
    expect(w.phase).toBe('levelup');
    w.chooseUpgrade(1, 'chambers');
    expect(w.players[0].offer).not.toBeNull(); // second queued level
    w.chooseUpgrade(0, 'litany');
    w.chooseUpgrade(1, 'litany');
    expect(w.phase).toBe('playing');
  });

  it('is deterministic for a seed', () => {
    const [a, b] = [solo(), solo()];
    run(a, 10);
    run(b, 10);
    expect(encodeSnapshot(a)).toEqual(encodeSnapshot(b));
  });

  it('ends when the last player dies', () => {
    const w = solo();
    w.players[0].hp = 1;
    w.players[0].cooldown = 99;
    w.spawnEnemy(0, 5, 0);
    w.step(SIM_DT);
    expect(w.phase).toBe('gameover');
  });

  it('never exceeds its pools', () => {
    const w = solo();
    for (let i = 0; i < MAX_ENEMIES; i++) w.spawnAtRing(0);
    expect(w.spawnAtRing(0)).toBe(false);
  });

  it('round-trips a snapshot into a mirror world', () => {
    const w = solo();
    run(w, 8);
    const mirror = new World();
    applySnapshot(mirror, JSON.parse(JSON.stringify(encodeSnapshot(w))));
    expect(encodeSnapshot(mirror)).toEqual(encodeSnapshot(w));
  });
});
