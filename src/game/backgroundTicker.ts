import type { Session } from './Session';

/** No animation frame for this long means the render loop has stalled. */
const STALL_MS = 100;

/**
 * Browsers stop animation frames in hidden or covered tabs, which would freeze the whole
 * squad if the host alt-tabbed. A worker timer is not throttled that way, so it takes over.
 */
export function keepRunningWhenHidden(session: Session): void {
  const src = 'setInterval(() => postMessage(0), 1000 / 60);';
  const worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const idle = { mx: 0, my: 0 };
  let last = performance.now();
  let lastFrame = last;
  const onFrame = () => {
    lastFrame = performance.now();
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
  worker.onmessage = () => {
    const now = performance.now();
    if (now - lastFrame > STALL_MS) session.update((now - last) / 1000, idle);
    last = now;
  };
}
