import {
  ENEMY_KINDS, FLASH_TIME, GEM_SPEED, MAX_ENEMIES, MAX_GEMS, MAX_PLAYERS, MAX_PROJECTILES,
  PLAYER, REVIVE, SPAWN, WEAPON, xpForLevel,
} from './config';
import { SpatialHash } from './spatialHash';
import type { Enemy, Gem, Phase, Player, PlayerInput, Projectile, WorldView } from './types';
import { UPGRADES, UPGRADE_IDS, type UpgradeId } from './upgrades';

const pool = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);
const MAX_ENEMY_RADIUS = Math.max(...ENEMY_KINDS.map((k) => k.radius));

/** The authoritative simulation. Pure TypeScript: no Phaser, no DOM. */
export class World implements WorldView {
  time = 0;
  phase: Phase = 'playing';
  level = 1;
  xp = 0;
  kills = 0;
  /** Level-ups earned but not yet offered. */
  private queuedLevels = 0;
  private spawnBudget = 0;
  private rngState: number;
  private hash = new SpatialHash();

  readonly players: Player[] = pool(MAX_PLAYERS, () => ({
    active: false, alive: false, facing: 1, revive: 0, offerSeq: 0, x: 0, y: 0, hp: 0, maxHp: 0, input: { mx: 0, my: 0 },
    cooldown: 0, invuln: 0, flash: 0, damage: 0, fireInterval: 0, bolts: 0, offer: null,
  }));
  readonly enemies: Enemy[] = pool(MAX_ENEMIES, () => ({
    active: false, kind: 0, x: 0, y: 0, hp: 0, flash: 0,
  }));
  readonly projectiles: Projectile[] = pool(MAX_PROJECTILES, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, ttl: 0, damage: 0,
  }));
  readonly gems: Gem[] = pool(MAX_GEMS, () => ({
    active: false, x: 0, y: 0, value: 0, target: -1,
  }));

  constructor(seed = 1) {
    this.rngState = seed >>> 0;
  }

  /** mulberry32, seeded so runs are reproducible. */
  private random(): number {
    let t = (this.rngState = (this.rngState + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  addPlayer(slot: number): Player {
    const p = this.players[slot];
    const ally = this.players.find((o) => o !== p && o.alive);
    Object.assign(p, {
      active: true, alive: true, facing: 1, revive: 0,
      x: (ally?.x ?? 0) + (ally ? 24 : slot * 24), y: ally?.y ?? 0, hp: PLAYER.hp, maxHp: PLAYER.hp,
      cooldown: 0, invuln: 0, flash: 0, damage: WEAPON.damage, fireInterval: WEAPON.cooldown,
      bolts: 1, offer: null,
    });
    p.input.mx = p.input.my = 0;
    return p;
  }

  removePlayer(slot: number): void {
    const p = this.players[slot];
    p.active = p.alive = false;
    p.offer = null;
    this.resumeIfAllChosen();
  }

  setInput(slot: number, input: PlayerInput): void {
    const p = this.players[slot];
    // Clamp: remote input is untrusted.
    p.input.mx = Math.max(-1, Math.min(1, input.mx || 0));
    p.input.my = Math.max(-1, Math.min(1, input.my || 0));
  }

  chooseUpgrade(slot: number, id: UpgradeId): void {
    const p = this.players[slot];
    if (!p.offer?.includes(id)) return;
    UPGRADES[id].apply(p);
    p.offer = null;
    this.resumeIfAllChosen();
  }

  step(dt: number): void {
    if (this.phase !== 'playing') return;
    this.time += dt;
    this.movePlayers(dt);
    this.spawnEnemies(dt);
    this.moveEnemies(dt);
    this.fireWeapons(dt);
    this.moveProjectiles(dt);
    this.touchPlayers();
    this.moveGems(dt);
    this.revivePlayers(dt);

    if (!this.players.some((p) => p.alive)) this.phase = 'gameover';
    else if (this.queuedLevels > 0) this.offerUpgrades();
  }

  spawnEnemy(kind: number, x: number, y: number): boolean {
    const e = this.enemies.find((e) => !e.active);
    if (!e) return false;
    e.active = true;
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.hp = ENEMY_KINDS[kind].hp * (1 + this.time / SPAWN.hpGrowthTime);
    e.flash = 0;
    return true;
  }

  /** Spawns on a ring just outside the view of a random living player. */
  spawnAtRing(kind: number, radius: number = SPAWN.radius): boolean {
    const alive = this.players.filter((p) => p.alive);
    if (!alive.length) return false;
    const p = alive[Math.floor(this.random() * alive.length)];
    const a = this.random() * Math.PI * 2;
    return this.spawnEnemy(kind, p.x + Math.cos(a) * radius, p.y + Math.sin(a) * radius);
  }

  private movePlayers(dt: number): void {
    for (const p of this.players) {
      if (!p.alive) continue;
      const { mx, my } = p.input;
      const len = Math.max(1, Math.hypot(mx, my)); // no faster diagonals
      if (mx) p.facing = Math.sign(mx);
      p.x += (mx / len) * PLAYER.speed * dt;
      p.y += (my / len) * PLAYER.speed * dt;
      p.invuln = Math.max(0, p.invuln - dt);
      p.flash = Math.max(0, p.flash - dt);
    }
  }

  private spawnEnemies(dt: number): void {
    const squad = this.players.filter((p) => p.active).length;
    const scale = 1 + SPAWN.perExtraPlayer * Math.max(0, squad - 1);
    this.spawnBudget += (SPAWN.baseRate + SPAWN.rateGrowth * this.time) * scale * dt;
    while (this.spawnBudget >= 1) {
      this.spawnBudget -= 1;
      const bruteChance =
        this.time < SPAWN.bruteAfter ? 0 : Math.min(0.15, 0.04 + (this.time - SPAWN.bruteAfter) / 1500);
      this.spawnAtRing(this.random() < bruteChance ? 1 : 0);
    }
  }

  private nearestPlayer(x: number, y: number): Player | null {
    let best: Player | null = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private moveEnemies(dt: number): void {
    this.hash.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      e.flash = Math.max(0, e.flash - dt);
      const p = this.nearestPlayer(e.x, e.y);
      if (!p) continue;
      const k = ENEMY_KINDS[e.kind];
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > SPAWN.despawnRadius) {
        e.x = p.x - (dx / d) * SPAWN.radius;
        e.y = p.y - (dy / d) * SPAWN.radius;
      } else if (d > k.radius) {
        e.x += (dx / d) * k.speed * dt;
        e.y += (dy / d) * k.speed * dt;
      }
      this.hash.insert(i, e.x, e.y);
    }
    this.separate();
  }

  /** Soft push so the swarm spreads instead of stacking; capped neighbours per enemy. */
  private separate(): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      const r = ENEMY_KINDS[e.kind].radius;
      let checked = 0;
      this.hash.query(e.x, e.y, r, (j) => {
        if (j === i) return;
        const o = this.enemies[j];
        const min = r + ENEMY_KINDS[o.kind].radius;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.15;
          e.x += dx * push;
          e.y += dy * push;
        }
        return ++checked >= 8;
      });
    }
  }

  private fireWeapons(dt: number): void {
    for (const p of this.players) {
      if (!p.alive) continue;
      p.cooldown -= dt;
      if (p.cooldown > 0) continue;
      let target: Enemy | null = null;
      let best = WEAPON.range ** 2;
      for (const e of this.enemies) {
        if (!e.active) continue;
        const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
        if (d < best) {
          best = d;
          target = e;
        }
      }
      if (!target) {
        p.cooldown = 0;
        continue;
      }
      p.cooldown = p.fireInterval;
      const aim = Math.atan2(target.y - p.y, target.x - p.x);
      for (let i = 0; i < p.bolts; i++) {
        const b = this.projectiles.find((b) => !b.active);
        if (!b) break;
        const a = aim + (i - (p.bolts - 1) / 2) * WEAPON.spread;
        b.active = true;
        b.x = p.x;
        b.y = p.y;
        b.vx = Math.cos(a) * WEAPON.speed;
        b.vy = Math.sin(a) * WEAPON.speed;
        b.ttl = WEAPON.ttl;
        b.damage = p.damage;
      }
    }
  }

  private moveProjectiles(dt: number): void {
    for (const b of this.projectiles) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.ttl -= dt;
      if (b.ttl <= 0) {
        b.active = false;
        continue;
      }
      this.hash.query(b.x, b.y, WEAPON.radius + MAX_ENEMY_RADIUS, (i) => {
        const e = this.enemies[i];
        if (!e.active) return;
        const min = WEAPON.radius + ENEMY_KINDS[e.kind].radius;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > min * min) return;
        b.active = false;
        this.damageEnemy(e, b.damage);
        return true;
      });
    }
  }

  private damageEnemy(e: Enemy, amount: number): void {
    e.hp -= amount;
    e.flash = FLASH_TIME;
    if (e.hp > 0) return;
    e.active = false;
    this.kills++;
    this.dropGem(e.x, e.y, ENEMY_KINDS[e.kind].xp);
  }

  private dropGem(x: number, y: number, value: number): void {
    const g = this.gems.find((g) => !g.active);
    if (!g) {
      // Pool exhausted: fold the XP into an existing shard so none is lost.
      this.gems[Math.floor(this.random() * this.gems.length)].value += value;
      return;
    }
    g.active = true;
    g.x = x;
    g.y = y;
    g.value = value;
    g.target = -1;
  }

  private touchPlayers(): void {
    for (const p of this.players) {
      if (!p.alive || p.invuln > 0) continue;
      this.hash.query(p.x, p.y, PLAYER.radius + MAX_ENEMY_RADIUS, (i) => {
        const e = this.enemies[i];
        if (!e.active) return;
        const k = ENEMY_KINDS[e.kind];
        const min = PLAYER.radius + k.radius;
        if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 > min * min) return;
        p.hp = Math.max(0, p.hp - k.damage);
        p.invuln = PLAYER.invulnTime;
        p.flash = FLASH_TIME;
        if (p.hp === 0) p.alive = false;
        return true;
      });
    }
  }

  private moveGems(dt: number): void {
    for (const g of this.gems) {
      if (!g.active) continue;
      if (g.target < 0 || !this.players[g.target].alive) {
        g.target = this.players.findIndex(
          (p) => p.alive && (p.x - g.x) ** 2 + (p.y - g.y) ** 2 < PLAYER.magnetRadius ** 2,
        );
        if (g.target < 0) continue;
      }
      const p = this.players[g.target];
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d <= PLAYER.pickupRadius) {
        g.active = false;
        this.gainXp(g.value);
      } else {
        const move = Math.min(d, GEM_SPEED * dt);
        g.x += (dx / d) * move;
        g.y += (dy / d) * move;
      }
    }
  }

  private revivePlayers(dt: number): void {
    for (const p of this.players) {
      if (!p.active || p.alive) continue;
      const helped = this.players.some(
        (o) => o.alive && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < REVIVE.radius ** 2,
      );
      p.revive = helped ? p.revive + dt : 0;
      if (p.revive < REVIVE.time) continue;
      p.alive = true;
      p.revive = 0;
      p.hp = p.maxHp * REVIVE.hpFraction;
      p.invuln = 2;
    }
  }

  /** XP and level are shared by the whole squad. */
  gainXp(amount: number): void {
    this.xp += amount;
    while (this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      this.level++;
      this.queuedLevels++;
    }
  }

  private offerUpgrades(): void {
    this.queuedLevels--;
    this.phase = 'levelup';
    for (const p of this.players) {
      if (!p.alive) continue;
      p.offer = [...UPGRADE_IDS];
      p.offerSeq++;
    }
  }

  private resumeIfAllChosen(): void {
    if (this.phase !== 'levelup' || this.players.some((p) => p.offer)) return;
    this.phase = 'playing';
    if (this.queuedLevels > 0) this.offerUpgrades();
  }
}
