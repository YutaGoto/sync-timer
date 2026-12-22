import type { StopwatchState, TimerItem } from '../types/timer';

export function getStopwatchElapsedMs(sw: StopwatchState, serverNow: number): number {
  if (sw.status === 'running' && sw.startedAt !== null) {
    return sw.accumulatedMs + Math.max(0, serverNow - sw.startedAt);
  }
  return sw.accumulatedMs;
}

export function getTimerRemainingMs(timer: TimerItem, serverNow: number): number {
  if (timer.status === 'running' && timer.endAt !== null) {
    return Math.max(0, timer.endAt - serverNow);
  }
  return timer.remainingMs;
}

export function formatMs(ms: number): string {
  const totalCentiseconds = Math.floor(ms / 10);
  const cs = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
