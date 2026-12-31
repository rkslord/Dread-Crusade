/** All gameplay tuning. Distances in world pixels, times in seconds. */
export const SIM_DT = 1 / 60;

export const MAX_PLAYERS = 4;
export const MAX_ENEMIES = 600;
export const MAX_PROJECTILES = 256;
export const MAX_GEMS = 600;

export const PLAYER = {
  speed: 95,
  hp: 100,
  radius: 10,
  invulnTime: 0.5,
  pickupRadius: 14,
  magnetRadius: 56,
};

export const REVIVE = { radius: 24, time: 3, hpFraction: 0.5 };

export const WEAPON = {
  cooldown: 0.6,
  minCooldown: 0.12,
  damage: 10,
  speed: 260,
  range: 300,
  ttl: 1.4,
  radius: 4,
  spread: 0.18, // radians between extra bolts
  maxBolts: 8,
};

export const ENEMY_KINDS = [
  { name: 'cultist', hp: 10, speed: 42, radius: 6, damage: 6, xp: 1 },
  { name: 'brute', hp: 70, speed: 26, radius: 10, damage: 18, xp: 5 },
] as const;

export const SPAWN = {
  radius: 400,
  despawnRadius: 720, // stragglers past this are pulled back to the ring
  baseRate: 1.4, // enemies per second
  rateGrowth: 0.06, // extra enemies/s per elapsed second
  bruteAfter: 30,
  hpGrowthTime: 180, // enemy hp doubles after this long
  perExtraPlayer: 0.6, // spawn rate bonus per additional player
};

export const GEM_SPEED = 220;
export const FLASH_TIME = 0.08;

export const xpForLevel = (level: number): number => 5 + (level - 1) * 4;
