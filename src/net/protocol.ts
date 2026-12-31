/** Wire messages between host and clients. */
import type { PlayerInput } from '../sim/types';
import type { UpgradeId } from '../sim/upgrades';
import type { Snapshot } from './snapshot';

export const PROTOCOL_VERSION = 2;
export const SNAPSHOT_HZ = 20;

export type ClientMessage =
  | { t: 'hello'; v: number }
  | ({ t: 'input' } & PlayerInput)
  | { t: 'choose'; id: UpgradeId; seq: number };

/** A connection to one peer, independent of the transport (PeerJS, or in-memory in tests). */
export interface Link<In = unknown, Out = unknown> {
  send(msg: Out): void;
  onMessage(cb: (msg: In) => void): void;
  onClose(cb: () => void): void;
  close(): void;
  /** True while earlier data is still queued; skip snapshots rather than pile up lag. */
  readonly congested: boolean;
}

export type HostMessage =
  | { t: 'welcome'; v: number; slot: number }
  | { t: 'reject'; reason: 'full' | 'version' }
  | { t: 'snap'; s: Snapshot };
