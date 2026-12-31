import { SIM_DT } from '../sim/config';
import type { PlayerInput, WorldView } from '../sim/types';
import type { UpgradeId } from '../sim/upgrades';
import { World } from '../sim/World';

/** What the presentation layer talks to: solo, co-op host, or co-op client. */
export interface Session {
  readonly view: WorldView;
  readonly localSlot: number;
  readonly role: 'solo' | 'host' | 'client';
  readonly roomCode: string;
  /** Set once the session can no longer continue. */
  readonly error: string;
  update(dt: number, input: PlayerInput): void;
  choose(id: UpgradeId): void;
  restart(): void;
}

export class LocalSession implements Session {
  readonly localSlot = 0;
  readonly role: Session['role'] = 'solo';
  roomCode = '';
  readonly error = '';
  world!: World;
  private accumulator = 0;

  constructor(private stress = 0) {
    this.restart();
  }

  get view(): WorldView {
    return this.world;
  }

  restart(): void {
    // Carry the current squad into the new run.
    const slots = this.world
      ? this.world.players.flatMap((p, i) => (p.active ? [i] : []))
      : [this.localSlot];
    this.world = new World(Date.now());
    for (const slot of slots) this.world.addPlayer(slot);
    this.accumulator = 0;
    // ?stress=N: perf test with N enemies on screen and an unkillable player.
    for (let i = 0; i < this.stress; i++) this.world.spawnAtRing(i % 10 === 0 ? 1 : 0, 60 + (i % 200));
  }

  update(dt: number, input: PlayerInput): void {
    this.world.setInput(this.localSlot, input);
    // Fixed timestep; the cap avoids a spiral after a stall or background tab.
    this.accumulator = Math.min(this.accumulator + dt, SIM_DT * 5);
    while (this.accumulator >= SIM_DT) {
      if (this.stress) this.world.players[this.localSlot].invuln = 1;
      this.world.step(SIM_DT);
      this.accumulator -= SIM_DT;
    }
  }

  choose(id: UpgradeId): void {
    this.world.chooseUpgrade(this.localSlot, id);
  }
}
