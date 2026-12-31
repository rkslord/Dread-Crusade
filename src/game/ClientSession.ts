import { PROTOCOL_VERSION, SNAPSHOT_HZ, type ClientMessage, type HostMessage, type Link } from '../net/protocol';
import { applySnapshot, type Snapshot } from '../net/snapshot';
import type { PlayerInput, WorldView } from '../sim/types';
import type { UpgradeId } from '../sim/upgrades';
import { World } from '../sim/World';
import { PEER_TIMEOUT_MS } from './HostSession';
import type { Session } from './Session';

interface Body {
  active: boolean;
  x: number;
  y: number;
  kind?: number;
}

/** Further than this between snapshots means a reused slot or a teleport: don't slide. */
const SNAP_DISTANCE = 64;
const KEEPALIVE = 0.5;

/** Smooths one pool's positions between the last two snapshots. */
class Lerp {
  private from: Float64Array;
  private to: Float64Array;
  private was: { active: boolean; kind?: number }[] = [];

  constructor(private bodies: Body[]) {
    this.from = new Float64Array(bodies.length * 2);
    this.to = new Float64Array(bodies.length * 2);
  }

  /** Call before applying a snapshot: remembers where things are drawn now. */
  capture(): void {
    this.bodies.forEach((b, i) => {
      this.was[i] = { active: b.active, kind: b.kind };
      this.from[i * 2] = b.x;
      this.from[i * 2 + 1] = b.y;
    });
  }

  /** Call after applying a snapshot. */
  retarget(): void {
    this.bodies.forEach((b, i) => {
      const x = i * 2;
      this.to[x] = b.x;
      this.to[x + 1] = b.y;
      const same =
        this.was[i].active && this.was[i].kind === b.kind &&
        Math.hypot(b.x - this.from[x], b.y - this.from[x + 1]) < SNAP_DISTANCE;
      if (!same) {
        this.from[x] = b.x;
        this.from[x + 1] = b.y;
      }
    });
    this.blend(0);
  }

  blend(a: number): void {
    this.bodies.forEach((b, i) => {
      if (!b.active) return;
      const x = i * 2;
      b.x = this.from[x] + (this.to[x] - this.from[x]) * a;
      b.y = this.from[x + 1] + (this.to[x + 1] - this.from[x + 1]) * a;
    });
  }
}

/** Sends input to the host and draws what it sends back. Never steps the simulation. */
export class ClientSession implements Session {
  readonly role = 'client';
  localSlot = -1;
  error = '';
  private mirror = new World();
  private lerps = [this.mirror.players, this.mirror.enemies, this.mirror.projectiles, this.mirror.gems].map(
    (pool) => new Lerp(pool),
  );
  private sinceSnapshot = 0;
  private sinceSend = 0;
  private sent: PlayerInput = { mx: 0, my: 0 };
  private lastHeard: number;
  private onReady?: () => void;
  /** Resolves once the host has accepted us and sent the world. */
  readonly ready: Promise<void>;

  constructor(
    private link: Link<unknown, ClientMessage>,
    readonly roomCode = '',
    private now: () => number = () => performance.now(),
  ) {
    this.lastHeard = now();
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail('The host did not answer.'), PEER_TIMEOUT_MS);
      this.onReady = () => {
        clearTimeout(timer);
        if (this.error) reject(new Error(this.error));
        else resolve();
      };
    });
    link.onMessage((msg) => this.receive(msg as HostMessage));
    link.onClose(() => this.fail('The host has left the crusade.'));
    link.send({ t: 'hello', v: PROTOCOL_VERSION });
  }

  get view(): WorldView {
    return this.mirror;
  }

  private fail(reason: string): void {
    if (this.error) return;
    this.error = reason;
    this.link.close();
    this.onReady?.();
  }

  private receive(msg: HostMessage): void {
    if (this.error) return;
    this.lastHeard = this.now();
    if (msg.t === 'welcome') this.localSlot = msg.slot;
    else if (msg.t === 'reject')
      this.fail(msg.reason === 'full' ? 'That crusade is full.' : 'Game versions differ. Reload the page.');
    else if (msg.t === 'snap' && this.localSlot >= 0) {
      this.apply(msg.s);
      this.onReady?.();
    }
  }

  private apply(s: Snapshot): void {
    for (const l of this.lerps) l.capture();
    applySnapshot(this.mirror, s);
    for (const l of this.lerps) l.retarget();
    this.sinceSnapshot = 0;
  }

  update(dt: number, input: PlayerInput): void {
    if (this.error) return;
    if (this.now() - this.lastHeard > PEER_TIMEOUT_MS) return this.fail('Lost contact with the host.');

    this.sinceSend += dt;
    if (input.mx !== this.sent.mx || input.my !== this.sent.my || this.sinceSend >= KEEPALIVE) {
      this.sent = { mx: input.mx, my: input.my };
      this.sinceSend = 0;
      this.link.send({ t: 'input', ...this.sent });
    }

    this.sinceSnapshot += dt;
    const a = Math.min(1, this.sinceSnapshot * SNAPSHOT_HZ);
    for (const l of this.lerps) l.blend(a);
  }

  choose(id: UpgradeId): void {
    const seq = this.mirror.players[this.localSlot].offerSeq;
    this.link.send({ t: 'choose', id, seq });
  }

  /** Only the host restarts a run. */
  restart(): void {}
}
