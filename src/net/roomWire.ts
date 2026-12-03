import type { ManualEvent, ManualInput } from '../sim/manual';
import type { ArenaId, ArenaChoice } from '../data/arenas';
import type { Pick } from '../modes/gacha';
import type { BattleSide } from '../sim/types';
import type { PvpMode } from './pvpModes';

export const ROOM_WIRE_VERSION = 1;
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{5}$/;
export const MAX_DISPLAY_NAME_LENGTH = 24;
export const CHAT_LIMIT = 120;
export const CHAT_INTERVAL_MS = 1000;

export function normalizeChat(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > CHAT_LIMIT ||
    /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(value)) return null;
  const text = value.normalize('NFC').trim();
  return text && text.length <= CHAT_LIMIT ? text : null;
}

export const CHAT_EMOTES = {
  gg: 'Good game', hello: 'Hello', wow: 'Wow', laugh: 'Laugh', sorry: 'Sorry', cheer: 'Let’s go',
  slow: 'Too slow', niceTry: 'Nice try', all: 'Is that all?',
} as const;
export type ChatEmote = keyof typeof CHAT_EMOTES;
export type ChatContent = { text: string; emote?: never } | { emote: ChatEmote; text?: never };

export function chatContent(value: unknown): ChatContent | null {
  if (typeof value !== 'object' || !value) return null;
  const { text, emote } = value as { text?: unknown; emote?: unknown };
  if (text !== undefined && emote === undefined) {
    const cleaned = normalizeChat(text);
    return cleaned ? { text: cleaned } : null;
  }
  if (text === undefined && typeof emote === 'string' && Object.hasOwn(CHAT_EMOTES, emote)) {
    return { emote: emote as ChatEmote };
  }
  return null;
}

export const chatPhase = (phase: Phase) => phase === 'fight' || phase === 'draft' || phase === 'result';

export function normalizeDisplayName(value: unknown): string | null {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(value)) return null;
  const name = value.normalize('NFC').trim().replace(/\p{Zs}+/gu, ' ');
  return name && Array.from(name).length <= MAX_DISPLAY_NAME_LENGTH ? name : null;
}

export type Phase = 'waiting' | 'picks' | 'arena' | 'draft' | 'fight' | 'result' | 'closed';
export interface Checkpoint {
  tick: number;
  hash: string;
}
export interface RepairCheckpoint extends Checkpoint {
  pick?: number;
}
export interface Outcome extends Checkpoint {
  winner: BattleSide | -1;
}
export interface LiveDraft {
  applyTick: number;
  closeAt: number;
}

export interface RoomView {
  match: number;
  mode: PvpMode;
  team: BattleSide;
  phase: Phase;
  at: number;
  tick: number;
  boundary: number;
  pick: number;
  seed: number;
  arena: ArenaId;
  arenaChoice?: ArenaChoice;
  mine: string[];
  pickingSlates?: string[][];
  lineups: string[][] | null;
  ready: boolean[];
  playerNames: string[];
  present: boolean[];
  rematch: boolean[];
  occupied?: boolean[];
  eligible?: BattleSide[];
  live?: LiveDraft | null;
  auto?: BattleSide[];
  rivalMmr: number;
  log: Pick[];
  rerolls: number;
  chosen: boolean;
  inputs?: ManualEvent[];
  reported: number | null;
  result: Outcome | null;
  repair: RepairCheckpoint | null;
}
export type RoomAction =
  | ({ t: 'input'; match: number } & ManualInput)
  | { t: 'start'; match: number }
  | { t: 'arena'; match: number; choice: ArenaChoice }
  | { t: 'preview'; match: number; ids: string[] }
  | { t: 'lock'; match: number; ids: string[] }
  | { t: 'unlock'; match: number }
  | { t: 'reroll'; match: number; pick: number; reroll: number }
  | { t: 'card'; match: number; pick: number; reroll: number; id: string }
  | { t: 'report'; match: number; tick: number; hash: string; winner?: BattleSide | -1 }
  | { t: 'rematch'; match: number }
  | { t: 'leave'; match: number };

export type RoomPacket =
  | ({ t: 'chat'; match: number; team: BattleSide; name: string } & ChatContent)
  | { t: 'input'; match: number; input: ManualEvent }
  | { t: 'state'; code: string; token?: string; now: number; room: RoomView }
  | { t: 'pong'; sent: number; now: number }
  | { t: 'match'; code: string; token: string }
  | { t: 'error'; message: string };
