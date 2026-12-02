import { DurableObject } from 'cloudflare:workers';
import { PVP_MODES, type PvpMode } from '../src/net/pvpModes';
import { Room, type RoomState } from '../src/net/roomState';
import type { ManualEvent } from '../src/sim/manual';
import { CHAT_INTERVAL_MS, chatContent, chatPhase, normalizeDisplayName, ROOM_CODE, ROOM_WIRE_VERSION, type RoomAction, type RoomPacket } from '../src/net/roomWire';
import { ROOM_RULES } from '../src/net/roomVersion';
import type { BattleSide } from '../src/sim/types';
import { admin, rankedIdentity, type RankedEnv } from './ranked';

interface Env extends RankedEnv {
  ROOMS: DurableObjectNamespace<PvpRoom>;
  QUEUE: DurableObjectNamespace<PvpQueue>;
  WEB_ORIGINS: string;
  PVP_LIMIT: RateLimit;
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeFor = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => alphabet[n & 31]).join('');
const validMode = (mode: string): mode is PvpMode => Object.hasOwn(PVP_MODES, mode);
const tokenFrom = (request: Request) => request.headers.get('sec-websocket-protocol')?.split(',').map((item) => item.trim()).find((item) => item.startsWith('seat.'))?.slice(5);
const send = (ws: WebSocket, packet: RoomPacket) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(packet));
};
const openSocket = (ctx: DurableObjectState, attachment: unknown) => {
  const { 0: client, 1: server } = new WebSocketPair();
  ctx.acceptWebSocket(server);
  server.serializeAttachment(attachment);
  return {
    server,
    response: new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'jobwars' } }),
  };
};

async function createRoom(env: Env, action: 'create' | 'pair', params: URLSearchParams, request?: Request, headers?: HeadersInit) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = codeFor();
    const response = await env.ROOMS.getByName(code).fetch(`https://room/${action}/${code}?${params}`, request ?? { headers });
    if (response.status !== 409) return response;
  }
  return new Response('Could not reserve a room. Try again.', { status: 503 });
}

interface RoomSocket { team: BattleSide; code: string; token?: string; lastChatAt?: number }

export class PvpRoom extends DurableObject<Env> {
  private room?: Room;
  private scheduled: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = ctx.storage.kv.get<RoomState>('room');
      if (saved) {
        this.room = Room.restore(saved);
        if (PVP_MODES[this.room.mode].manual) {
          this.room.inputs = Array.from(ctx.storage.kv.list<ManualEvent>({ prefix: `input:${this.room.match}:` }), ([, value]) => value);
        }
      }
      this.scheduled = await ctx.storage.getAlarm();
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const [, action, code] = url.pathname.split('/');
    const now = Date.now();
    const mmr = Number(url.searchParams.get('mmr'));
    const name = url.searchParams.get('name') ?? undefined;
    if (action === 'create' || action === 'pair') {
      if (this.room) return new Response(null, { status: 409 });
      const mode = url.searchParams.get('mode') ?? '';
      if (!validMode(mode)) return new Response('Unknown mode.', { status: 400 });
      if (action === 'pair' && PVP_MODES[mode].royale) return new Response('Battle Royale requires an invite lobby.', { status: 400 });
      const room = new Room(mode, now);
      const hostId = request.headers.get('x-jw-host-id') ?? undefined;
      const guestId = request.headers.get('x-jw-guest-id') ?? undefined;
      room.ranked = action === 'pair' && !!hostId && !!guestId && !PVP_MODES[mode].manual;
      const host = room.sit(mmr, now, undefined, name, room.ranked ? hostId : undefined);
      const guest = action === 'pair'
        ? room.sit(Number(url.searchParams.get('rival')), now, undefined, url.searchParams.get('rivalName') ?? undefined, room.ranked ? guestId : undefined)
        : undefined;
      if (host === null || guest === null) return new Response('Invalid display name.', { status: 400 });
      this.room = room;
      if (action === 'pair') {
        await this.save();
        return Response.json({ code, tokens: room.seats.map((seat) => seat!.token) });
      }
      const socket = openSocket(this.ctx, { team: 0, code, token: room.seats[0]!.token } satisfies RoomSocket);
      await this.save();
      this.broadcast(socket.server);
      return socket.response;
    }

    const room = this.room;
    if (!room || room.phase === 'closed') return new Response('Lobby is no longer available.', { status: 404 });
    if (room.elapse(now)) await this.changed();
    if (this.room !== room) return new Response('Lobby is no longer available.', { status: 404 });
    const token = tokenFrom(request);
    let team: BattleSide | null;
    if (token) {
      const index = room.seats.findIndex((seat) => seat?.token === token);
      if (index < 0) return new Response('Invalid reconnect token.', { status: 403 });
      team = index as BattleSide;
    } else {
      team = room.sit(mmr, now, undefined, name);
      if (team === null) return new Response('This lobby is full.', { status: 409 });
      await this.save();
    }
    const prior = this.ctx.getWebSockets().find((ws) => this.attachment(ws).team === team && ws.readyState === WebSocket.OPEN);
    const lastChatAt = prior ? this.attachment(prior).lastChatAt : undefined;
    if (prior) prior.close(4001, 'Replaced by a newer connection');
    const socket = openSocket(this.ctx, { team, code, token: room.seats[team]!.token, lastChatAt } satisfies RoomSocket);
    this.broadcast(socket.server);
    return socket.response;
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 512 || !this.room) return;
    let action: { t?: string; sent?: number; match?: number };
    try { action = JSON.parse(raw); } catch { return; }
    if (!action || typeof action.t !== 'string') return;
    if (action.t === 'ping' && Number.isFinite(action.sent)) {
      send(ws, { t: 'pong', sent: action.sent!, now: Date.now() });
      return;
    }
    const room = this.room;
    const now = Date.now();
    if (action.t === 'chat') {
      const content = chatContent(action);
      if (!content || action.match !== room.match || !chatPhase(room.phase) || !this.connected(ws, room)) return;
      const sender = this.attachment(ws);
      if (now - (sender.lastChatAt ?? -Infinity) < CHAT_INTERVAL_MS) return;
      ws.serializeAttachment({ ...sender, lastChatAt: now });
      for (const socket of this.ctx.getWebSockets()) {
        if (this.connected(socket, room)) {
          send(socket, { t: 'chat', match: room.match, team: sender.team, name: room.seats[sender.team]?.displayName ?? `Player ${sender.team + 1}`, ...content });
        }
      }
      return;
    }
    if (room.elapse(now)) await this.changed();
    if (this.room !== room || !this.connected(ws, room)) return;
    const { team } = this.attachment(ws);
    const present = action.t === 'start' ? this.presence(room, this.ctx.getWebSockets()) : undefined;
    const priorMatch = room.match;
    if (room.act(team, action as RoomAction, now, present)) {
      if (action.t === 'input') {
        const input = room.inputs.at(-1)!;
        const index = String(room.inputs.length).padStart(5, '0');
        this.ctx.storage.kv.put(`input:${room.match}:${index}`, input);
        for (const socket of this.ctx.getWebSockets()) {
          if (this.connected(socket, room)) send(socket, { t: 'input', match: room.match, input });
        }
        return;
      }
      if (PVP_MODES[room.mode].manual && room.match !== priorMatch) {
        for (const [key] of this.ctx.storage.kv.list({ prefix: `input:${priorMatch}:` })) this.ctx.storage.kv.delete(key);
      }
      if (action.t === 'leave' && room.phase !== 'closed') ws.close(1000, 'Left lobby');
      await this.changed();
    }
  }

  webSocketClose(ws: WebSocket) {
    ws.close();
    this.broadcast();
  }

  async alarm() {
    this.scheduled = null;
    if (this.room?.elapse(Date.now())) await this.changed();
    else if (this.room?.settlement && this.room.settlement.status !== 'settled' && (this.room.settleAt ?? Infinity) <= Date.now()) {
      await this.settle();
      await this.save();
      this.broadcast();
    }
    else if (this.room) await this.schedule();
  }

  private attachment(ws: WebSocket) { return ws.deserializeAttachment() as RoomSocket; }

  private connected(ws: WebSocket, room: Room) {
    const { team, token } = this.attachment(ws);
    const seat = room.seats[team];
    return ws.readyState === WebSocket.OPEN && !!seat && (token === seat.token || (!token && !PVP_MODES[room.mode].royale));
  }

  private presence(room: Room, sockets: WebSocket[]) {
    const present = room.seats.map(() => false);
    for (const ws of sockets) if (this.connected(ws, room)) present[this.attachment(ws).team] = true;
    return present;
  }

  private broadcast(fresh?: WebSocket) {
    const room = this.room;
    if (!room) return;
    const sockets = this.ctx.getWebSockets().filter((ws) => this.connected(ws, room));
    const present = this.presence(room, sockets);
    const now = Date.now();
    for (const ws of sockets) {
      const { team, code } = this.attachment(ws);
      send(ws, { t: 'state', code, token: fresh === ws ? room.seats[team]?.token : undefined, now, room: room.view(team, present) });
    }
  }

  private async changed() {
    if (this.room?.phase === 'closed') {
      this.broadcast();
      this.room = undefined;
      this.scheduled = null;
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'Lobby closed');
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.save();
    await this.settle();
    if (this.room) await this.save();
    this.broadcast();
  }

  private async settle() {
    const room = this.room;
    if (!room?.ranked || room.phase !== 'result' || !room.result || room.settlement?.status === 'settled') return;
    const [first, second] = room.seats;
    if (!first?.userId || !second?.userId) throw new Error('Ranked seats lack account identity.');
    try {
      const { data, error } = await admin(this.env).rpc('settle_ranked_match', {
        p_id: room.id, p_mode: room.mode, p_user_0: first.userId, p_user_1: second.userId,
        p_winner: room.result.winner, p_tick: room.result.tick, p_hash: room.result.hash,
      });
      if (error || !Array.isArray(data) || data.length !== 2 || !data.every((r) => Number.isSafeInteger(r.before) && Number.isSafeInteger(r.after))) throw error ?? new Error('Invalid settlement response.');
      room.settlement = { status: 'settled', ratings: data };
      room.settleAt = null;
    } catch (error) {
      console.error('Ranked settlement failed', error);
      room.settlement = { status: 'failed' };
      room.settleAt = Date.now() + 5000;
    }
  }

  private async save() {
    this.ctx.storage.kv.put('room', { ...this.room!, inputs: [] });
    await this.schedule();
  }

  private async schedule() {
    const at = this.room!.alarmAt;
    if (at === this.scheduled) return;
    this.scheduled = at;
    await this.ctx.storage.setAlarm(at);
  }
}

interface QueueSocket { mode: PvpMode; tier: number; mmr: number; since: number; name?: string; userId?: string; pairing?: boolean }

export class PvpQueue extends DurableObject<Env> {
  async fetch(request: Request) {
    const params = new URL(request.url).searchParams;
    const mode = params.get('mode') ?? '';
    if (!validMode(mode) || PVP_MODES[mode].royale) return new Response('This mode is unavailable in matchmaking.', { status: 400 });
    const { response } = openSocket(this.ctx, {
      mode, tier: Number(request.headers.get('x-jw-tier') ?? params.get('tier')),
      mmr: Number(request.headers.get('x-jw-mmr') ?? params.get('mmr')), since: Date.now(),
      name: request.headers.get('x-jw-name') ?? params.get('name') ?? undefined,
      userId: request.headers.get('x-jw-user-id') ?? undefined,
    } satisfies QueueSocket);
    await this.ctx.blockConcurrencyWhile(() => this.pair());
    return response;
  }

  async alarm() { await this.ctx.blockConcurrencyWhile(() => this.pair()); }
  webSocketClose(ws: WebSocket) { ws.close(); }

  private async pair() {
    const waiting = this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN)
      .map((ws) => ({ ws, data: ws.deserializeAttachment() as QueueSocket }))
      .filter(({ data }) => !data.pairing).sort((a, b) => a.data.since - b.data.since);
    const now = Date.now();
    while (waiting.length > 1) {
      const host = waiting.shift()!;
      const index = waiting.findIndex(({ data }) => !!data.userId === !!host.data.userId &&
        (!data.userId || data.userId !== host.data.userId) &&
        (data.tier === host.data.tier ||
        (now - Math.min(host.data.since, data.since) >= 20_000 && Math.abs(host.data.tier - data.tier) <= 2)));
      if (index < 0) {
        const widenAt = host.data.since + 20_000;
        const alarm = await this.ctx.storage.getAlarm();
        if (widenAt > now && (!alarm || alarm > widenAt)) await this.ctx.storage.setAlarm(widenAt);
        continue;
      }
      const guest = waiting.splice(index, 1)[0];
      for (const { ws, data } of [host, guest]) ws.serializeAttachment({ ...data, pairing: true });
      try {
        const response = await createRoom(this.env, 'pair', new URLSearchParams({
          mode: host.data.mode, mmr: String(host.data.mmr), rival: String(guest.data.mmr),
          ...(host.data.name === undefined ? {} : { name: host.data.name }),
          ...(guest.data.name === undefined ? {} : { rivalName: guest.data.name }),
        }), undefined, host.data.userId && guest.data.userId ? {
          'x-jw-host-id': host.data.userId, 'x-jw-guest-id': guest.data.userId,
        } : undefined);
        if (!response.ok) throw new Error('Could not create a match.');
        const { code, tokens } = await response.json<{ code: string; tokens: [string, string] }>();
        [host, guest].forEach(({ ws }, index) => {
          send(ws, { t: 'match', code, token: tokens[index] });
          ws.close();
        });
      } catch {
        for (const { ws } of [host, guest]) {
          send(ws, { t: 'error', message: 'Could not create a match. Try again.' });
          ws.close(1011, 'Match unavailable');
        }
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return Response.json({ ok: true, rules: ROOM_RULES });
    const origin = request.headers.get('origin') ?? '';
    if (!env.WEB_ORIGINS.split(',').map((item) => item.trim()).includes(origin)) return new Response('Origin is not allowed.', { status: 403 });
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket required.', { status: 426 });
    if (url.searchParams.get('v') !== String(ROOM_WIRE_VERSION) || url.searchParams.get('rules') !== ROOM_RULES) {
      return new Response('Game version differs. Refresh and try again.', { status: 409 });
    }
    const [, route, code, extra] = url.pathname.split('/');
    const mode = url.searchParams.get('mode') ?? '';
    const mmr = Number(url.searchParams.get('mmr'));
    if (!Number.isSafeInteger(mmr) || mmr < 0 || mmr > 100_000 || extra) return new Response('Invalid lobby request.', { status: 400 });
    const name = url.searchParams.get('name');
    if (name !== null && normalizeDisplayName(name) === null) return new Response('Invalid display name.', { status: 400 });
    if ((route === 'create' || route === 'quick') && !validMode(mode)) return new Response('Unknown mode.', { status: 400 });
    const { success } = await env.PVP_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' });
    if (!success) return new Response('Too many lobby attempts.', { status: 429 });
    if (route === 'create' && !code) return createRoom(env, 'create', url.searchParams, request);
    if (route === 'quick' && !code) {
      if (PVP_MODES[mode as PvpMode].royale) return new Response('Battle Royale requires an invite lobby.', { status: 400 });
      const tier = Number(url.searchParams.get('tier'));
      if (!Number.isInteger(tier) || tier < 0 || tier > 6) return new Response('Invalid rank tier.', { status: 400 });
      const protocols = request.headers.get('sec-websocket-protocol')?.split(',').map((item) => item.trim()) ?? [];
      const credential = protocols.find((item) => item.startsWith('auth.'))?.slice(5);
      let identity;
      if (credential) {
        try { identity = await rankedIdentity(credential, env); }
        catch { return new Response('Invalid or expired account session.', { status: 401 }); }
      }
      const headers = new Headers(request.headers);
      for (const header of ['x-jw-user-id', 'x-jw-mmr', 'x-jw-tier', 'x-jw-name', 'x-jw-host-id', 'x-jw-guest-id']) headers.delete(header);
      headers.set('sec-websocket-protocol', 'jobwars');
      if (identity && !PVP_MODES[mode as PvpMode].manual) {
        headers.set('x-jw-user-id', identity.userId);
        headers.set('x-jw-mmr', String(identity.mmr));
        headers.set('x-jw-tier', String(identity.tier));
        headers.set('x-jw-name', identity.name ?? 'Player');
      }
      return env.QUEUE.getByName(mode).fetch(new Request(request, { headers }));
    }
    if (route === 'room' && ROOM_CODE.test(code ?? '')) {
      return env.ROOMS.getByName(code).fetch(`https://room/join/${code}?${url.searchParams}`, request);
    }
    return new Response('Not found.', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
