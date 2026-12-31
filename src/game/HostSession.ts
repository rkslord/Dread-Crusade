import { SNAPSHOT_HZ, PROTOCOL_VERSION, type ClientMessage, type HostMessage, type Link } from '../net/protocol';
import { encodeSnapshot } from '../net/snapshot';
import { MAX_PLAYERS } from '../sim/config';
import type { PlayerInput } from '../sim/types';
import { LocalSession } from './Session';

export const PEER_TIMEOUT_MS = 10_000;
/** An idle player can't stall the squad's level-up forever. */
export const CHOICE_TIMEOUT_MS = 30_000;

interface Client {
  link: Link<unknown, HostMessage>;
  /** -1 until a valid hello. */
  slot: number;
  lastSeen: number;
}

/** Runs the true simulation and mirrors it to every client. */
export class HostSession extends LocalSession {
  override readonly role = 'host';
  private clients = new Set<Client>();
  private sinceSnapshot = 0;
  private choosingSince = 0;

  constructor(private now: () => number = () => performance.now()) {
    super();
  }

  connect(link: Link<unknown, HostMessage>): void {
    const client: Client = { link, slot: -1, lastSeen: this.now() };
    this.clients.add(client);
    link.onMessage((msg) => this.receive(client, msg));
    link.onClose(() => this.drop(client));
  }

  private receive(client: Client, raw: unknown): void {
    if (!this.clients.has(client) || typeof raw !== 'object' || !raw) return;
    const msg = raw as ClientMessage;
    client.lastSeen = this.now();
    if (msg.t === 'hello') {
      if (client.slot >= 0) return;
      if (msg.v !== PROTOCOL_VERSION) return this.reject(client, 'version');
      const slot = this.world.players.findIndex((p) => !p.active);
      if (slot < 0 || slot >= MAX_PLAYERS) return this.reject(client, 'full');
      client.slot = slot;
      this.world.addPlayer(slot);
      client.link.send({ t: 'welcome', v: PROTOCOL_VERSION, slot });
      client.link.send({ t: 'snap', s: encodeSnapshot(this.world) });
    } else if (client.slot < 0) {
      return;
    } else if (msg.t === 'input') {
      this.world.setInput(client.slot, { mx: Number(msg.mx), my: Number(msg.my) });
    } else if (msg.t === 'choose') {
      if (msg.seq === this.world.players[client.slot].offerSeq) this.world.chooseUpgrade(client.slot, msg.id);
    }
  }

  private reject(client: Client, reason: 'full' | 'version'): void {
    client.link.send({ t: 'reject', reason });
    // The client closes on receipt; closing now could discard the message.
    this.clients.delete(client);
  }

  private drop(client: Client): void {
    if (!this.clients.delete(client)) return;
    client.link.close();
    if (client.slot >= 0) this.world.removePlayer(client.slot);
  }

  override update(dt: number, input: PlayerInput): void {
    const now = this.now();
    for (const c of this.clients) if (now - c.lastSeen > PEER_TIMEOUT_MS) this.drop(c);

    if (this.world.phase !== 'levelup') this.choosingSince = 0;
    else if (!this.choosingSince) this.choosingSince = now;
    else if (now - this.choosingSince > CHOICE_TIMEOUT_MS) {
      this.world.players.forEach((p, i) => p.offer && this.world.chooseUpgrade(i, p.offer[0]));
      this.choosingSince = 0;
    }

    super.update(dt, input);

    this.sinceSnapshot += dt;
    if (this.sinceSnapshot < 1 / SNAPSHOT_HZ) return;
    this.sinceSnapshot %= 1 / SNAPSHOT_HZ;
    let msg: HostMessage | undefined;
    for (const c of this.clients) {
      if (c.slot < 0 || c.link.congested) continue;
      c.link.send((msg ??= { t: 'snap', s: encodeSnapshot(this.world) }));
    }
  }
}
