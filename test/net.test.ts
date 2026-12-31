import { describe, expect, it } from 'vitest';
import { ClientSession } from '../src/game/ClientSession';
import { CHOICE_TIMEOUT_MS, HostSession, PEER_TIMEOUT_MS } from '../src/game/HostSession';
import type { Link } from '../src/net/protocol';
import { MAX_PLAYERS, REVIVE, SIM_DT, xpForLevel } from '../src/sim/config';

/** Synchronous in-memory link pair; JSON copy stands in for the wire. */
function pipe() {
  const ends = [0, 1].map(() => ({ msg: (_: any) => {}, close: () => {} }));
  let open = true;
  const link = (me: number): Link<any, any> => ({
    send: (m) => open && ends[1 - me].msg(JSON.parse(JSON.stringify(m))),
    onMessage: (cb) => void (ends[me].msg = cb),
    onClose: (cb) => void (ends[me].close = cb),
    close: () => {
      if (!open) return;
      open = false;
      ends[1 - me].close();
    },
    congested: false,
  });
  return [link(0), link(1)];
}

const still = { mx: 0, my: 0 };
function setup() {
  let time = 0;
  const now = () => time;
  const host = new HostSession(now);
  const join = () => {
    const [h, c] = pipe();
    host.connect(h);
    const client = new ClientSession(c, 'ABCDE', now);
    client.ready.catch(() => {});
    return { client, link: c };
  };
  const run = (seconds: number, clients: ClientSession[] = [], input = still) => {
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
      time += SIM_DT * 1000;
      for (const c of clients) c.update(SIM_DT, input);
      host.update(SIM_DT, still);
    }
  };
  return { host, join, run, advance: (ms: number) => (time += ms) };
}

describe('co-op sessions', () => {
  it('seats a client and moves it from its input', async () => {
    const { host, join, run } = setup();
    const { client } = join();
    await client.ready;
    expect(client.localSlot).toBe(1);
    const x = host.world.players[1].x;
    run(1, [client], { mx: 1, my: 0 });
    expect(host.world.players[1].x - x).toBeGreaterThan(80);
    expect(client.view.players[1].x).toBeCloseTo(host.world.players[1].x, -2);
  });

  it('rejects a player beyond the limit', async () => {
    const { join } = setup();
    for (let i = 1; i < MAX_PLAYERS; i++) await join().client.ready;
    const extra = join().client;
    await expect(extra.ready).rejects.toThrow('full');
  });

  it('applies a client pick once, even if sent twice', () => {
    const { host, join, run } = setup();
    const { client } = join();
    host.world.gainXp(xpForLevel(1) + xpForLevel(2));
    run(0.2, [client]);
    client.choose('chambers');
    client.choose('chambers'); // still looking at the old offer
    expect(host.world.players[1].bolts).toBe(2);
    expect(host.world.phase).toBe('levelup');
  });

  it('auto-picks for an idle player', () => {
    const { host, join, run, advance } = setup();
    const { client } = join();
    host.world.gainXp(xpForLevel(1));
    run(0.1, [client]);
    host.choose('plasma');
    advance(CHOICE_TIMEOUT_MS - 1000);
    for (let i = 0; i < 40; i++) run(0.5, [client]);
    expect(host.world.phase).toBe('playing');
  });

  it('removes a player who leaves or goes silent', () => {
    const { host, join, run, advance } = setup();
    const a = join();
    join(); // never updates again
    a.link.close();
    expect(host.world.players[1].active).toBe(false);
    advance(PEER_TIMEOUT_MS + 1);
    run(0.1);
    expect(host.world.players[2].active).toBe(false);
  });

  it('tells the client when the host goes quiet', () => {
    const { join, advance } = setup();
    const { client } = join();
    advance(PEER_TIMEOUT_MS + 1);
    client.update(SIM_DT, still);
    expect(client.error).toContain('Lost contact');
  });

  it('revives a fallen squadmate and keeps the squad on restart', () => {
    const { host, join, run } = setup();
    const { client } = join();
    const fallen = host.world.players[1];
    Object.assign(fallen, { alive: false, hp: 0 });
    fallen.x = host.world.players[0].x;
    run(REVIVE.time + 0.1, [client]);
    expect(fallen.alive).toBe(true);
    host.restart();
    expect(host.world.players[1].active).toBe(true);
  });
});
