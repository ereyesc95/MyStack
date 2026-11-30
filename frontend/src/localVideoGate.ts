/** Tiny pub/sub so idle/screensaver can yield while in-app video is open. */

let open = false;
const listeners = new Set<() => void>();

export function setLocalVideoOpen(next: boolean) {
  if (open === next) return;
  open = next;
  for (const fn of listeners) fn();
}

export function isLocalVideoOpen() {
  return open;
}

export function subscribeLocalVideoOpen(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
