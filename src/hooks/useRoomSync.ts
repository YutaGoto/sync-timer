import { useCallback, useEffect, useRef, useState } from 'react';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase, onValue, ref, set, type Database } from 'firebase/database';
import type { RoomAction, RoomState } from '../types/timer';
import { createId } from '../lib/room';

const INITIAL_STATE: RoomState = {
  stopwatch: { status: 'idle', startedAt: null, accumulatedMs: 0, laps: [] },
  timers: [],
};

type BroadcastPayload =
  | { type: 'STATE'; state: RoomState; senderId: string }
  | { type: 'SYNC_REQUEST'; senderId: string };

function reduceRoomState(prev: RoomState, action: RoomAction, now: number): RoomState {
  switch (action.type) {
    case 'SW_START':
      if (prev.stopwatch.status === 'running') return prev;
      return { ...prev, stopwatch: { ...prev.stopwatch, status: 'running', startedAt: now } };
    case 'SW_PAUSE': {
      if (prev.stopwatch.status !== 'running' || prev.stopwatch.startedAt === null) return prev;
      const elapsed = prev.stopwatch.accumulatedMs + Math.max(0, now - prev.stopwatch.startedAt);
      return {
        ...prev,
        stopwatch: { ...prev.stopwatch, status: 'paused', startedAt: null, accumulatedMs: elapsed },
      };
    }
    case 'SW_RESET':
      return { stopwatch: { status: 'idle', startedAt: null, accumulatedMs: 0, laps: [] }, timers: prev.timers };
    case 'SW_LAP': {
      const elapsed =
        prev.stopwatch.status === 'running' && prev.stopwatch.startedAt !== null
          ? prev.stopwatch.accumulatedMs + Math.max(0, now - prev.stopwatch.startedAt)
          : prev.stopwatch.accumulatedMs;
      return { ...prev, stopwatch: { ...prev.stopwatch, laps: [elapsed, ...prev.stopwatch.laps] } };
    }
    case 'TIMER_ADD':
      return {
        ...prev,
        timers: [
          ...prev.timers,
          {
            id: createId(),
            label: action.label || 'Timer',
            durationMs: action.durationMs,
            status: 'idle',
            endAt: null,
            remainingMs: action.durationMs,
          },
        ],
      };
    case 'TIMER_START':
      return {
        ...prev,
        timers: prev.timers.map((t) =>
          t.id === action.id && t.remainingMs > 0 ? { ...t, status: 'running', endAt: now + t.remainingMs } : t,
        ),
      };
    case 'TIMER_PAUSE':
      return {
        ...prev,
        timers: prev.timers.map((t) =>
          t.id === action.id && t.status === 'running' && t.endAt !== null
            ? { ...t, status: 'paused', endAt: null, remainingMs: Math.max(0, t.endAt - now) }
            : t,
        ),
      };
    case 'TIMER_RESET':
      return {
        ...prev,
        timers: prev.timers.map((t) =>
          t.id === action.id ? { ...t, status: 'idle', endAt: null, remainingMs: t.durationMs } : t,
        ),
      };
    case 'TIMER_DELETE':
      return { ...prev, timers: prev.timers.filter((t) => t.id !== action.id) };
  }
}

function readStoredState(storageKey: string): RoomState {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? normalizeRoomState(JSON.parse(raw)) : INITIAL_STATE;
  } catch {
    return INITIAL_STATE;
  }
}

function normalizeArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([key]) => /^\d+$/.test(key))
      .sort(([a], [b]) => Number(a) - Number(b));
    if (entries.length > 0) return entries.map(([, entry]) => entry);
  }
  return [];
}

function normalizeRoomState(value: unknown): RoomState {
  const room = (value && typeof value === 'object' ? value : {}) as Partial<RoomState>;
  const stopwatch = (room.stopwatch && typeof room.stopwatch === 'object'
    ? room.stopwatch
    : INITIAL_STATE.stopwatch) as Partial<RoomState['stopwatch']>;
  const status =
    stopwatch.status === 'running' || stopwatch.status === 'paused' || stopwatch.status === 'idle'
      ? stopwatch.status
      : 'idle';

  return {
    stopwatch: {
      status,
      startedAt: typeof stopwatch.startedAt === 'number' ? stopwatch.startedAt : null,
      accumulatedMs: typeof stopwatch.accumulatedMs === 'number' ? stopwatch.accumulatedMs : 0,
      laps: normalizeArray(stopwatch.laps).filter((lap): lap is number => typeof lap === 'number'),
    },
    timers: normalizeArray(room.timers).filter(
      (timer): timer is RoomState['timers'][number] =>
        Boolean(timer && typeof timer === 'object' && typeof (timer as { id?: unknown }).id === 'string'),
    ),
  };
}

function getFirebaseDatabase(): Database | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const databaseURL = import.meta.env.VITE_FIREBASE_DATABASE_URL;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (!apiKey || !databaseURL || !projectId || !appId) return null;

  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey,
          authDomain,
          databaseURL,
          projectId,
          appId,
        });
  return getDatabase(app);
}

export function useRoomSync(roomId: string) {
  const storageKey = `sync-timer:state:${roomId}`;
  const [tabId] = useState(createId);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [clockOffsetMs] = useState(0);
  const [state, setState] = useState<RoomState>(() => readStoredState(storageKey));
  const stateRef = useRef(state);

  useEffect(() => {
    const initial = readStoredState(storageKey);
    stateRef.current = initial;

    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(`sync-timer:${roomId}`);
      channelRef.current = channel;

      channel.onmessage = (event: MessageEvent<BroadcastPayload>) => {
        const msg = event.data;
        if (!msg || msg.senderId === tabId) return;

        if (msg.type === 'SYNC_REQUEST') {
          channel?.postMessage({
            type: 'STATE',
            state: stateRef.current,
            senderId: tabId,
          } satisfies BroadcastPayload);
          return;
        }

        if (msg.type === 'STATE') {
          const normalizedState = normalizeRoomState(msg.state);
          stateRef.current = normalizedState;
          setState(normalizedState);
          try {
            localStorage.setItem(storageKey, JSON.stringify(normalizedState));
          } catch {
            // ignore quota errors
          }
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || !e.newValue) return;
      try {
        const normalizedState = normalizeRoomState(JSON.parse(e.newValue));
        stateRef.current = normalizedState;
        setState(normalizedState);
      } catch {
        // ignore malformed storage value
      }
    };
    window.addEventListener('storage', onStorage);

    let lastPolledValue = localStorage.getItem(storageKey);
    const pollStoredState = window.setInterval(() => {
      const storedValue = localStorage.getItem(storageKey);
      if (storedValue === null || storedValue === lastPolledValue) return;
      lastPolledValue = storedValue;
      try {
        const normalizedState = normalizeRoomState(JSON.parse(storedValue));
        stateRef.current = normalizedState;
        setState(normalizedState);
      } catch {
        // ignore malformed storage value
      }
    }, 250);

    channel?.postMessage({ type: 'SYNC_REQUEST', senderId: tabId } satisfies BroadcastPayload);

    const database = getFirebaseDatabase();
    const unsubscribeFirebase =
      database === null
        ? null
        : onValue(
            ref(database, `rooms/${roomId}/state`),
            (snapshot) => {
              const remoteState = snapshot.val() as unknown;
              if (!remoteState) return;
              const normalizedState = normalizeRoomState(remoteState);
              stateRef.current = normalizedState;
              setState(normalizedState);
              try {
                localStorage.setItem(storageKey, JSON.stringify(normalizedState));
              } catch {
                // ignore quota errors
              }
            },
            (error) => {
              console.error('Failed to synchronize Firebase room state', error);
            },
          );

    return () => {
      unsubscribeFirebase?.();
      window.removeEventListener('storage', onStorage);
      window.clearInterval(pollStoredState);
      channel?.close();
      channelRef.current = null;
    };
  }, [roomId, storageKey, tabId]);

  const dispatch = useCallback(
    (action: RoomAction) => {
      const next = reduceRoomState(stateRef.current, action, Date.now() + clockOffsetMs);
      stateRef.current = next;
      setState(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      channelRef.current?.postMessage({
        type: 'STATE',
        state: next,
        senderId: tabId,
      } satisfies BroadcastPayload);
      const database = getFirebaseDatabase();
      if (database !== null) {
        void set(ref(database, `rooms/${roomId}/state`), next).catch((error: unknown) => {
          console.error('Failed to save Firebase room state', error);
        });
      }
    },
    [clockOffsetMs, roomId, storageKey, tabId],
  );

  return { state, dispatch, clockOffsetMs };
}
