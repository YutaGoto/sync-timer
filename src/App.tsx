import { useEffect, useMemo, useState } from 'react';
import { formatMs, getStopwatchElapsedMs, getTimerRemainingMs } from './lib/clock';
import { getOrCreateRoomId } from './lib/room';
import { useRoomSync } from './hooks/useRoomSync';

export function App() {
  const roomId = useMemo(() => getOrCreateRoomId(), []);
  const { state, dispatch, clockOffsetMs } = useRoomSync(roomId);
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  const [minutes, setMinutes] = useState(5);
  const [label, setLabel] = useState('作業');

  const isAnyRunning =
    state.stopwatch.status === 'running' || state.timers.some((t) => t.status === 'running');

  useEffect(() => {
    if (!isAnyRunning) return;
    let rafId = 0;
    const tick = () => {
      setNow(Date.now() + clockOffsetMs);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isAnyRunning, clockOffsetMs]);

  useEffect(() => {
    if (!isAnyRunning || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    navigator.wakeLock
      .request('screen')
      .then((s) => {
        sentinel = s;
      })
      .catch(() => {});
    return () => {
      sentinel?.release().catch(() => {});
    };
  }, [isAnyRunning]);

  const swElapsed = getStopwatchElapsedMs(state.stopwatch, now);

  const copyShareUrl = async () => {
    await navigator.clipboard.writeText(window.location.href);
  };

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 24, fontFamily: 'sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Sync Timer</h1>
          <small style={{ opacity: 0.7 }}>Room: {roomId.slice(0, 8)}…</small>
        </div>
        <button onClick={copyShareUrl}>URLをコピー</button>
      </header>

      <section style={{ marginTop: 24, padding: 16, border: '1px solid #444', borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>Stopwatch</h2>
        <div style={{ fontSize: 40, fontVariantNumeric: 'tabular-nums' }}>{formatMs(swElapsed)}</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          {state.stopwatch.status !== 'running' ? (
            <button onClick={() => dispatch({ type: 'SW_START' })}>Start</button>
          ) : (
            <button onClick={() => dispatch({ type: 'SW_PAUSE' })}>Pause</button>
          )}
          <button onClick={() => dispatch({ type: 'SW_LAP' })}>Lap</button>
          <button onClick={() => dispatch({ type: 'SW_RESET' })}>Reset</button>
        </div>
        {state.stopwatch.laps.length > 0 && (
          <ol style={{ marginTop: 12 }}>
            {state.stopwatch.laps.map((lap, idx) => (
              <li key={`${lap}-${idx}`}>{formatMs(lap)}</li>
            ))}
          </ol>
        )}
      </section>

      <section style={{ marginTop: 24, padding: 16, border: '1px solid #444', borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>Timers</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            dispatch({ type: 'TIMER_ADD', label, durationMs: Math.max(1, minutes) * 60 * 1000 });
          }}
          style={{ display: 'flex', gap: 8, marginBottom: 16 }}
        >
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="ラベル" />
          <input
            type="number"
            min={1}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            style={{ width: 72 }}
          />
          <button type="submit">追加</button>
        </form>

        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 12 }}>
          {state.timers.map((t) => {
            const rem = getTimerRemainingMs(t, now);
            return (
              <li
                key={t.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  border: '1px solid #555',
                  borderRadius: 8,
                }}
              >
                <div>
                  <strong>{t.label}</strong>
                  <div style={{ fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>
                    {formatMs(rem)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {t.status !== 'running' ? (
                    <button onClick={() => dispatch({ type: 'TIMER_START', id: t.id })}>Start</button>
                  ) : (
                    <button onClick={() => dispatch({ type: 'TIMER_PAUSE', id: t.id })}>Pause</button>
                  )}
                  <button onClick={() => dispatch({ type: 'TIMER_RESET', id: t.id })}>Reset</button>
                  <button onClick={() => dispatch({ type: 'TIMER_DELETE', id: t.id })}>Del</button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

export default App;
