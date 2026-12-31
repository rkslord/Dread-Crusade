import type { PlayerInput } from '../sim/types';

const RADIUS = 56; // px of thumb travel for full speed
const DEAD_ZONE = 0.18;

/**
 * Floating thumbstick: touch anywhere on the game and drag. Mouse is ignored.
 * Returns a getter for the current movement, each axis in [-1, 1].
 */
export function createTouchStick(area: HTMLElement): () => PlayerInput {
  const base = document.createElement('div');
  base.id = 'stick';
  base.hidden = true;
  const knob = document.createElement('div');
  base.append(knob);
  document.body.append(base);

  let finger: number | null = null;
  let originX = 0;
  let originY = 0;
  let value: PlayerInput = { mx: 0, my: 0 };

  const release = () => {
    finger = null;
    value = { mx: 0, my: 0 };
    base.hidden = true;
  };

  area.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || finger !== null) return;
    finger = e.pointerId;
    originX = e.clientX;
    originY = e.clientY;
    base.style.left = `${originX}px`;
    base.style.top = `${originY}px`;
    knob.style.transform = '';
    base.hidden = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    const dx = e.clientX - originX;
    const dy = e.clientY - originY;
    const d = Math.hypot(dx, dy);
    const clamp = d > RADIUS ? RADIUS / d : 1;
    knob.style.transform = `translate(${dx * clamp}px, ${dy * clamp}px)`;
    // Rounded so a co-op client doesn't send a message for every pixel of wobble.
    const axis = (v: number) => (d / RADIUS < DEAD_ZONE ? 0 : Math.round((v * clamp * 10) / RADIUS) / 10);
    value = { mx: axis(dx), my: axis(dy) };
  });
  for (const type of ['pointerup', 'pointercancel'] as const)
    window.addEventListener(type, (e) => e.pointerId === finger && release());
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => document.hidden && release());

  return () => value;
}
