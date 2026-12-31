import Phaser from 'phaser';
import { keepRunningWhenHidden } from './game/backgroundTicker';
import { LocalSession } from './game/Session';
import { GameScene, VIEW_H, VIEW_W } from './render/GameScene';
import { MAX_ENEMIES } from './sim/config';
import { Hud } from './ui/Hud';
import { showMenu } from './ui/menu';
import './style.css';

const stress = Math.min(MAX_ENEMIES, Number(new URLSearchParams(location.search).get('stress')) || 0);
const session = stress ? new LocalSession(stress) : await showMenu();
if (session.role !== 'solo') keepRunningWhenHidden(session);
const hud = new Hud(
  (id) => session.choose(id),
  () => session.restart(),
);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#0b0a0d',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: new GameScene(session, hud),
});

if (import.meta.env.DEV) Object.assign(window, { __dc: { game, session } });
