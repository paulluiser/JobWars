import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Room } from '../src/net/roomState';
import type { RoomPacket, RoomView } from '../src/net/roomWire';

class TestSocket extends EventTarget {
  static OPEN = 1;
  static sockets: TestSocket[] = [];
  readyState = TestSocket.OPEN;
  sent: { t: string }[] = [];
  onclose?: (event: { code: number }) => void;
  onmessage?: (event: MessageEvent<string>) => void;

  constructor(readonly url: URL, readonly protocols: string | string[] = '') {
    super();
    TestSocket.sockets.push(this);
  }

  send(raw: string) { this.sent.push(JSON.parse(raw)); }

  snapshot(room: RoomView) {
    const packet: RoomPacket = { t: 'state', code: 'KC77N', token: 'blue', now: 1000, room };
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(packet) }));
  }

  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1006 });
  }
}

describe('room reconnect', () => {
  beforeEach(() => {
    TestSocket.sockets = [];
    vi.useFakeTimers();
    vi.stubEnv('VITE_PVP_ROOM_URL', 'https://pvp.example.test');
    vi.stubGlobal('WebSocket', TestSocket);
    vi.stubGlobal('document', new EventTarget());
    vi.stubGlobal('sessionStorage', { setItem() {}, removeItem() {} });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([false, true])('drops the superseded lock on reconnect when the server lock is %s', async (accepted) => {
    const { RoomClient } = await import('../src/net/roomClient');
    const now = 1000;
    const room = new Room('classic1', now);
    room.sit(1000, now, 'blue', 'Tía Luz');
    room.sit(1000, now, 'red', 'Rival');
    const open = RoomClient.open({ mode: 'classic1', mmr: 1000, displayName: 'Tía Luz' }, new AbortController().signal, () => {});
    const first = TestSocket.sockets[0];
    expect(first.url.searchParams.get('name')).toBe('Tía Luz');
    first.snapshot(room.view(0));
    const client = await open;

    const lock = { t: 'lock', match: 1, ids: ['chef'] } as const;
    client.send({ ...lock, ids: [...lock.ids] });
    if (accepted) room.act(0, { ...lock, ids: [...lock.ids] }, now);
    first.close();
    client.unlock();
    await vi.advanceTimersByTimeAsync(400);
    const resumed = TestSocket.sockets[1];
    expect(resumed.url.searchParams.has('name')).toBe(false);
    resumed.snapshot(room.view(0));
    await vi.advanceTimersByTimeAsync(0);
    expect(resumed.sent.map((action) => action.t)).toEqual(accepted ? ['ping', 'unlock'] : ['ping']);
    client.close(false);
  });

  it('keeps the account token out of URLs and saved room seats', async () => {
    const saved: string[] = [];
    vi.stubGlobal('sessionStorage', { setItem: (_key: string, value: string) => saved.push(value), removeItem() {} });
    const { RoomClient } = await import('../src/net/roomClient');
    const opening = RoomClient.open({ mode: 'classic1', mmr: 1000, tier: 2, accessToken: 'jwt.token.value' }, new AbortController().signal, () => {});
    const queue = TestSocket.sockets[0];
    expect(queue.url.search).not.toContain('jwt.token.value');
    expect(queue.protocols).toEqual(['jobwars', 'auth.jwt.token.value']);
    queue.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ t: 'match', code: 'KC77N', token: 'seat-token' }) }));
    await Promise.resolve();
    const roomSocket = TestSocket.sockets[1];
    expect(roomSocket.protocols).toEqual(['jobwars', 'seat.seat-token']);
    const room = new Room('classic1', 1000);
    room.sit(1000, 1000, 'seat-token');
    roomSocket.snapshot(room.view(0));
    const client = await opening;
    expect(saved.every((item) => !item.includes('jwt.token.value'))).toBe(true);
    client.close(false);
  });

  it('receives current-round chat and never replays it when reconnecting', async () => {
    const { RoomClient } = await import('../src/net/roomClient');
    const room = new Room('classic1', 1000);
    room.sit(1000, 1000, 'blue');
    room.sit(1000, 1000, 'red');
    const open = RoomClient.open({ mode: 'classic1', mmr: 1000 }, new AbortController().signal, () => {});
    const first = TestSocket.sockets[0];
    room.act(0, { t: 'lock', match: 1, ids: ['chef'] }, 1000);
    room.act(1, { t: 'lock', match: 1, ids: ['nurse'] }, 1000);
    first.snapshot(room.view(0));
    const client = await open;
    const receive = vi.fn();
    client.onChat = receive;
    expect(client.sendChat({ emote: 'hello' })).toBe(true);
    expect(first.sent.at(-1)).toEqual({ t: 'chat', match: 1, emote: 'hello' });

    const chat = { t: 'chat', match: 1, team: 1, name: 'Rival', text: 'Good game!' } as const;
    for (const packet of [{ ...chat, match: 0 }, { ...chat, text: '' }, chat]) {
      first.onmessage?.(new MessageEvent('message', { data: JSON.stringify(packet) }));
    }
    expect(receive).toHaveBeenCalledExactlyOnceWith(chat);
    first.close();
    expect(client.sendChat({ text: 'Trying while disconnected' })).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    const resumed = TestSocket.sockets[1];
    resumed.snapshot(room.view(0));
    await vi.advanceTimersByTimeAsync(0);
    expect(resumed.sent.map(({ t }) => t)).toEqual(['ping']);
    client.close(false);
  });
});
