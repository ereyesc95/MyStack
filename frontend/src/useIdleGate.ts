import { useEffect, useRef, useState } from "react";

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
  "scroll",
];

type Options = {
  /** Idle ms before firing (screensaver / hub profile). */
  idleMs: number;
  enabled: boolean;
  /** When true, countdown is frozen (modal, visualizer, video, …). */
  paused?: boolean;
};

/**
 * Fires `idle` after `idleMs` without activity. Any activity clears idle
 * and restarts the timer. Does not touch playback.
 */
export function useIdleGate({ idleMs, enabled, paused = false }: Options) {
  const [idle, setIdle] = useState(false);
  const timer = useRef<number | null>(null);
  const idleRef = useRef(false);

  useEffect(() => {
    idleRef.current = idle;
  }, [idle]);

  useEffect(() => {
    if (!enabled) {
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = null;
      if (idleRef.current) setIdle(false);
      return;
    }

    const clearTimer = () => {
      if (timer.current != null) {
        window.clearTimeout(timer.current);
        timer.current = null;
      }
    };

    const arm = () => {
      clearTimer();
      if (paused) return;
      timer.current = window.setTimeout(() => {
        setIdle(true);
      }, idleMs);
    };

    const onActivity = () => {
      if (idleRef.current) setIdle(false);
      arm();
    };

    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, onActivity, { passive: true, capture: true });
    }
    document.addEventListener("visibilitychange", onActivity, true);

    if (!paused) arm();
    else clearTimer();

    return () => {
      clearTimer();
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, onActivity, true);
      }
      document.removeEventListener("visibilitychange", onActivity, true);
    };
  }, [enabled, idleMs, paused]);

  return idle;
}
