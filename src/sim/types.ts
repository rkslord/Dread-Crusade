import type { UpgradeId } from './upgrades';

export type Phase = 'playing' | 'levelup' | 'gameover';

/** Movement intent, each axis in [-1, 1]. The only thing a client sends per frame. */
export interface PlayerInput {
  mx: number;
  my: number;
}

export interface Player {
  active: boolean;
  alive: boolean;
  /** -1 left, 1 right. */
  facing: number;
  /** Seconds a squadmate has spent reviving this player. */
  revive: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  input: PlayerInput;
  cooldown: number;
  invuln: number;
  flash: number;
  damage: number;
  fireInterval: number;
  bolts: number;
  /** Upgrades on offer; null when this player has nothing to pick. */
  offer: UpgradeId[] | null;
  /** Counts offers, so a late duplicate pick can't spend the next one. */
  offerSeq: number;
}

// Pooled entities: the array index is the stable slot id used by rendering and networking.
export interface Enemy {
  active: boolean;
  kind: number;
  x: number;
  y: number;
  hp: number;
  flash: number;
}

export interface Projectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  damage: number;
}

export interface Gem {
  active: boolean;
  x: number;
  y: number;
  value: number;
  /** Player slot pulling this gem, or -1. */
  target: number;
}

/** Everything a renderer may read. The host's World and a client mirror both satisfy it. */
export interface WorldView {
  readonly time: number;
  readonly phase: Phase;
  readonly level: number;
  readonly xp: number;
  readonly kills: number;
  readonly players: readonly Readonly<Player>[];
  readonly enemies: readonly Readonly<Enemy>[];
  readonly projectiles: readonly Readonly<Projectile>[];
  readonly gems: readonly Readonly<Gem>[];
}
