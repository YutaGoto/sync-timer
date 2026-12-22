export type StopwatchState = {
  status: 'idle' | 'running' | 'paused';
  startedAt: number | null;
  accumulatedMs: number;
  laps: number[];
};

export type TimerItem = {
  id: string;
  label: string;
  durationMs: number;
  status: 'idle' | 'running' | 'paused' | 'finished';
  endAt: number | null;
  remainingMs: number;
};

export type RoomState = {
  stopwatch: StopwatchState;
  timers: TimerItem[];
};

export type RoomAction =
  | { type: 'SW_START' }
  | { type: 'SW_PAUSE' }
  | { type: 'SW_RESET' }
  | { type: 'SW_LAP' }
  | { type: 'TIMER_ADD'; label: string; durationMs: number }
  | { type: 'TIMER_START'; id: string }
  | { type: 'TIMER_PAUSE'; id: string }
  | { type: 'TIMER_RESET'; id: string }
  | { type: 'TIMER_DELETE'; id: string };
