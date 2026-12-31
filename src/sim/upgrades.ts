import { WEAPON } from './config';
import type { Player } from './types';

export type UpgradeId = 'plasma' | 'litany' | 'chambers';

export const UPGRADES: Record<UpgradeId, { name: string; desc: string; apply(p: Player): void }> = {
  plasma: {
    name: 'Overcharged Plasma Coil',
    desc: '+5 bolt damage. The machine spirit screams.',
    apply: (p) => {
      p.damage += 5;
    },
  },
  litany: {
    name: 'Litany of Haste',
    desc: '15% faster fire, +15 max HP restored.',
    apply: (p) => {
      p.fireInterval = Math.max(WEAPON.minCooldown, p.fireInterval * 0.85);
      p.maxHp += 15;
      p.hp = Math.min(p.maxHp, p.hp + 15);
    },
  },
  chambers: {
    name: 'Warpforged Chambers',
    desc: '+1 bolt per volley.',
    apply: (p) => {
      p.bolts = Math.min(WEAPON.maxBolts, p.bolts + 1);
    },
  },
};

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
