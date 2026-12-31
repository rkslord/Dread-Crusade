import type { Session } from '../game/Session';
import { xpForLevel } from '../sim/config';
import { UPGRADES, type UpgradeId } from '../sim/upgrades';

const $ = (id: string) => document.getElementById(id)!;

/** DOM overlay: bars, timer, level-up and death screens. */
export class Hud {
  private shown = '';

  constructor(
    private onChoose: (id: UpgradeId) => void,
    private onRestart: () => void,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const buttons = $('modal').querySelectorAll('button');
      if (e.key >= '1' && e.key <= '9') buttons[Number(e.key) - 1]?.click();
      else if (e.key.toLowerCase() === 'r' && this.shown === 'gameover') this.onRestart();
    });
  }

  render(session: Session): void {
    const view = session.view;
    const p = view.players[session.localSlot];
    $('hp').style.width = `${(100 * p.hp) / p.maxHp}%`;
    $('xp').style.width = `${(100 * view.xp) / xpForLevel(view.level)}%`;
    const t = Math.floor(view.time);
    $('stats').textContent =
      `LVL ${view.level}  ·  ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}  ·  ${view.kills} purged` +
      (!p.alive && view.phase === 'playing' ? '  ·  FALLEN: a squadmate can raise you' : '');
    const squad = view.players.filter((o) => o.active).length;
    $('room').textContent = session.roomCode ? `ROOM ${session.roomCode}  ·  ${squad}/${view.players.length}` : '';

    // Rebuild the modal only when what it shows changes.
    const want = session.error
      ? 'error'
      : view.phase === 'gameover'
        ? 'gameover'
        : view.phase !== 'levelup'
          ? ''
          : p.offer
            ? `levelup-${p.offerSeq}`
            : 'waiting';
    if (want === this.shown) return;
    this.shown = want;

    const modal = $('modal');
    modal.replaceChildren();
    modal.hidden = !want;
    if (!want) return;

    const title = document.createElement('h2');
    title.textContent =
      want === 'error'
        ? session.error
        : want === 'gameover'
          ? 'THE CRUSADE ENDS'
          : want === 'waiting'
            ? 'AWAITING YOUR SQUAD'
            : 'CHOOSE YOUR BLESSING';
    modal.append(title);

    const button = (name: string, desc: string, onClick: () => void) => {
      const b = document.createElement('button');
      const strong = document.createElement('strong');
      strong.textContent = name;
      const span = document.createElement('span');
      span.textContent = desc;
      b.append(strong, span);
      b.onclick = () => {
        b.blur();
        onClick();
      };
      modal.append(b);
    };

    if (want === 'error') button('Return', 'Back to the title screen', () => location.reload());
    else if (want === 'gameover') {
      if (session.role === 'client') title.textContent += ': awaiting the host';
      else button('Rise again', 'Press R', this.onRestart);
    } else
      p.offer?.forEach((id, i) =>
        button(`${i + 1}. ${UPGRADES[id].name}`, UPGRADES[id].desc, () => this.onChoose(id)),
      );
  }
}
