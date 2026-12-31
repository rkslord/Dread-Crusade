import { ClientSession } from '../game/ClientSession';
import { HostSession } from '../game/HostSession';
import { LocalSession, type Session } from '../game/Session';
import { CODE_LENGTH, hostRoom, joinRoom } from '../net/peer';

/** Title screen; resolves with the chosen session once it is ready to play. */
export function showMenu(): Promise<Session> {
  const menu = document.getElementById('menu')!;
  const status = document.getElementById('status')!;
  const code = document.getElementById('code') as HTMLInputElement;
  const buttons = menu.querySelectorAll('button');
  code.maxLength = CODE_LENGTH;
  menu.hidden = false;
  // Some privacy builds and settings remove WebRTC; only solo can work then.
  if (typeof RTCPeerConnection === 'undefined') {
    for (const b of buttons) b.disabled = b.id !== 'solo';
    code.disabled = true;
    status.textContent = 'Co-op needs WebRTC, which is off in this browser. Solo still works.';
  }

  return new Promise((resolve) => {
    const start = async (make: () => Promise<Session> | Session, waiting: string) => {
      buttons.forEach((b) => (b.disabled = true));
      status.textContent = waiting;
      try {
        const session = await make();
        menu.hidden = true;
        resolve(session);
      } catch (e) {
        status.textContent = e instanceof Error && e.message ? e.message : 'Connection failed.';
        buttons.forEach((b) => (b.disabled = false));
      }
    };

    document.getElementById('solo')!.onclick = () => start(() => new LocalSession(), '');
    document.getElementById('host')!.onclick = () =>
      start(async () => {
        const session = new HostSession();
        session.roomCode = await hostRoom((link) => session.connect(link));
        return session;
      }, 'Opening a warp gate…');
    document.getElementById('join')!.onsubmit = (e) => {
      e.preventDefault();
      const room = code.value.trim().toUpperCase();
      if (room.length !== CODE_LENGTH) {
        status.textContent = `Codes are ${CODE_LENGTH} characters.`;
        return;
      }
      void start(async () => {
        const session = new ClientSession(await joinRoom(room), room);
        await session.ready;
        return session;
      }, 'Joining…');
    };
  });
}
