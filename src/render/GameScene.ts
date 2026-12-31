import Phaser from 'phaser';
import type { Session } from '../game/Session';
import { MAX_ENEMIES, MAX_GEMS, MAX_PLAYERS, MAX_PROJECTILES, ENEMY_KINDS } from '../sim/config';
import type { Hud } from '../ui/Hud';
import { createTouchStick } from '../ui/touchStick';

export const VIEW_W = 640;
export const VIEW_H = 360;

type Sprite = Phaser.GameObjects.Image;

/** Per-slot armour tint: iron, blood, warp, gold. */
const SQUAD_TINT = [0xffffff, 0xff9090, 0x90ffa8, 0xffdc70];
const FALLEN_TINT = 0x505058;

/** Draws the session's WorldView. Contains no game rules. */
export class GameScene extends Phaser.Scene {
  private stick!: ReturnType<typeof createTouchStick>;
  private floor!: Phaser.GameObjects.TileSprite;
  private players!: Sprite[];
  private enemies!: Sprite[];
  private shots!: Sprite[];
  private gems!: Sprite[];
  private keys!: Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'LEFT' | 'DOWN' | 'RIGHT', Phaser.Input.Keyboard.Key>;

  constructor(
    private session: Session,
    private hud: Hud,
  ) {
    super('game');
  }

  preload(): void {
    for (const name of ['floor', 'player', 'plasma', 'crystal', ...ENEMY_KINDS.map((k) => k.name)])
      this.load.image(name, `assets/${name}.png`);
  }

  create(): void {
    this.stick = createTouchStick(this.game.canvas.parentElement!);
    // Stop moving on the host too when this tab is hidden.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.session.update(0, { mx: 0, my: 0 });
    });
    this.floor = this.add.tileSprite(0, 0, VIEW_W + 64, VIEW_H + 64, 'floor').setDepth(0);
    this.gems = this.makePool('crystal', MAX_GEMS, 1);
    this.enemies = this.makePool(ENEMY_KINDS[0].name, MAX_ENEMIES, 2);
    this.players = this.makePool('player', MAX_PLAYERS, 3);
    this.shots = this.makePool('plasma', MAX_PROJECTILES, 4);
    for (const s of this.shots) s.setBlendMode(Phaser.BlendModes.ADD);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT') as GameScene['keys'];
    // Don't keep walking if the window loses focus mid-keypress.
    this.game.events.on(Phaser.Core.Events.BLUR, () => this.input.keyboard!.resetKeys());
  }

  /** Fixed-size pool; sprite index matches the simulation slot. */
  private makePool(texture: string, size: number, depth: number): Sprite[] {
    const group = this.add.group({ classType: Phaser.GameObjects.Image, maxSize: size });
    group.createMultiple({ key: texture, quantity: size, active: false, visible: false });
    group.setDepth(depth, 0);
    return group.getChildren() as Sprite[];
  }

  override update(_time: number, deltaMs: number): void {
    const k = this.keys;
    const mx = Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown);
    const my = Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown);
    // Keys win; otherwise the touch stick.
    this.session.update(deltaMs / 1000, mx || my ? { mx, my } : this.stick());
    const view = this.session.view;

    const own = view.players[this.session.localSlot];
    // While fallen, follow a living squadmate.
    const me = own.alive ? own : (view.players.find((p) => p.alive) ?? own);
    const cam = this.cameras.main;
    cam.centerOn(Math.round(me.x), Math.round(me.y));
    this.floor.setPosition(Math.round(me.x), Math.round(me.y));
    this.floor.setTilePosition(Math.round(me.x), Math.round(me.y));

    view.players.forEach((p, i) => {
      const s = this.players[i];
      s.setVisible(p.active);
      if (!p.active) return;
      s.setPosition(p.x, p.y).setFlipX(p.facing < 0).setAngle(p.alive ? 0 : 90);
      // A reviving body brightens as the timer fills.
      this.tint(s, p.flash > 0, p.alive || p.revive % 0.4 > 0.2 ? SQUAD_TINT[i] : FALLEN_TINT);
    });

    view.enemies.forEach((e, i) => {
      const s = this.enemies[i];
      s.setVisible(e.active);
      if (!e.active) return;
      const key = ENEMY_KINDS[e.kind].name;
      if (s.texture.key !== key) s.setTexture(key);
      s.setPosition(e.x, e.y).setFlipX(e.x > me.x);
      this.tint(s, e.flash > 0);
    });

    view.projectiles.forEach((b, i) => {
      const s = this.shots[i];
      s.setVisible(b.active);
      if (b.active) s.setPosition(b.x, b.y);
    });

    view.gems.forEach((g, i) => {
      const s = this.gems[i];
      s.setVisible(g.active);
      if (g.active) s.setPosition(g.x, g.y);
    });

    this.hud.render(this.session);
  }

  /** White hit-flash, otherwise the base tint. */
  private tint(s: Sprite, flashing: boolean, base = 0xffffff): void {
    if (flashing) s.setTintFill(0xffffff);
    else s.setTint(base);
  }
}
