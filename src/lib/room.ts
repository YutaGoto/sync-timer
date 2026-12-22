const HISTORY_KEY = 'sync-timer:rooms';

export function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    try {
      return globalThis.crypto.randomUUID();
    } catch {
      // Fall through for browsers that expose randomUUID without supporting it.
    }
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
}

export function getOrCreateRoomId(): string {
  const url = new URL(window.location.href);
  let roomId = url.searchParams.get('room');

  if (!roomId) {
    roomId = createId();
    url.searchParams.set('room', roomId);
    window.history.replaceState({}, '', url.toString());
  }

  saveRoomHistory(roomId);
  return roomId;
}

export function saveRoomHistory(roomId: string): void {
  const current = getRoomHistory();
  const next = [roomId, ...current.filter((id) => id !== roomId)].slice(0, 10);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function getRoomHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}
