// 사건 목록을 localStorage 에 두고, 다른 창이 바꾸면 storage 사건으로 받아 합친다. 서버는 없다.
import { useSyncExternalStore } from "react";
import { type Action, byTime, DAY, type Event, HOUR, type PersonId, personIds, reduce, type State } from "./core";

const KEY = "ops-desk:1";
const READ_KEY = "ops-desk:read:1";
const ME_KEY = "ops-desk:me";

interface Log { start: number; events: Event[] }
type Reads = Record<string, number>; // "사람|대화" → 마지막으로 읽은 때

interface Snapshot { state: State; start: number; now: number; me: PersonId; reads: Reads; typing: Record<string, PersonId | undefined>; saved: boolean }

function readJson<T>(key: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}
let saved = true;
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    saved = false; // 저장이 막힌 브라우저: 이 창 안에서만 기억한다
  }
}

const isLog = (v: unknown): v is Log => !!v && typeof (v as Log).start === "number" && Array.isArray((v as Log).events);

function merge(a: Log, b: Log): Log {
  if (a.start !== b.start) return a.start > b.start ? a : b; // 처음 상태로 되돌린 쪽이 새 것
  const all = new Map([...a.events, ...b.events].map((e) => [e.id, e]));
  return { start: a.start, events: [...all.values()].sort(byTime) };
}

function firstLog(): Log {
  const old = readJson<Log>(KEY);
  // 한참 전에 열어 보기만 한 기록이면 새로 시작한다
  if (isLog(old) && (old.events.length > 0 || Date.now() - old.start < DAY)) return old;
  const fresh = { start: Date.now(), events: [] };
  writeJson(KEY, fresh);
  return fresh;
}

function firstMe(): PersonId {
  const asked = new URLSearchParams(location.search).get("as");
  if (personIds.includes(asked as PersonId)) return asked as PersonId;
  try {
    const kept = sessionStorage.getItem(ME_KEY);
    if (personIds.includes(kept as PersonId)) return kept as PersonId;
  } catch {}
  return "minji";
}

let log = firstLog();
let reads: Reads = readJson<Reads>(READ_KEY) ?? {};
let me = firstMe();
let typing: Snapshot["typing"] = {};
const listeners = new Set<() => void>();
let snapshot = build();

function build(): Snapshot {
  return { state: reduce(log.start, log.events), start: log.start, now: Date.now(), me, reads, typing, saved };
}
function emit() {
  snapshot = build();
  for (const l of listeners) l();
}

export const useDesk = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => snapshot);

/** 사건을 더하고 번호를 돌려준다. 규칙에 맞지 않으면 undefined */
export function act(action: Action): string | undefined {
  const event = { ...action, id: crypto.randomUUID(), at: Date.now(), by: me } as Event;
  const stored = readJson<Log>(KEY);
  if (isLog(stored)) log = merge(log, stored);
  const next = { start: log.start, events: [...log.events, event] };
  if (reduce(next.start, next.events).rejected.includes(event.id)) {
    emit();
    return undefined;
  }
  log = next;
  writeJson(KEY, log);
  emit();
  return event.id;
}

export function reset() {
  log = { start: Date.now(), events: [] };
  reads = {};
  writeJson(KEY, log);
  writeJson(READ_KEY, reads);
  emit();
}

export const readKey = (who: PersonId, channel: string) => `${who}|${channel}`;
export const readAt = (d: Snapshot, channel: string) => d.reads[readKey(d.me, channel)] ?? d.start - HOUR;
export function markRead(channel: string, at: number) {
  const key = readKey(me, channel);
  if ((reads[key] ?? 0) >= at) return;
  reads = { ...readJson<Reads>(READ_KEY), ...reads, [key]: at };
  writeJson(READ_KEY, reads);
  emit();
}

export function setMe(who: PersonId) {
  me = who;
  try {
    sessionStorage.setItem(ME_KEY, who);
  } catch {}
  const url = new URL(location.href);
  if (url.searchParams.has("as")) {
    url.searchParams.set("as", who);
    history.replaceState(null, "", url);
  }
  emit();
}

const wire = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("ops-desk:typing");
const timers: Record<string, ReturnType<typeof setTimeout>> = {};
function showTyping(channel: string, who: PersonId | undefined) {
  clearTimeout(timers[channel]);
  typing = { ...typing, [channel]: who };
  if (who) timers[channel] = setTimeout(() => showTyping(channel, undefined), 2500);
  emit();
}
let lastSent = 0;
export function sendTyping(channel: string, on: boolean) {
  if (on && Date.now() - lastSent < 1000) return;
  lastSent = on ? Date.now() : 0;
  wire?.postMessage({ channel, who: on ? me : undefined });
}
wire?.addEventListener("message", (e: MessageEvent<{ channel: string; who?: PersonId }>) => {
  if (e.data.who !== me) showTyping(e.data.channel, e.data.who);
});

addEventListener("storage", (e) => {
  if (e.key === KEY) {
    const other = readJson<Log>(KEY);
    if (!isLog(other)) return;
    const merged = merge(log, other);
    // 두 창이 같은 순간에 써서 한쪽이 덮였으면 합친 것을 다시 저장한다
    if (merged.start === other.start && merged.events.length > other.events.length) writeJson(KEY, merged);
    log = merged;
    emit();
  } else if (e.key === READ_KEY) {
    reads = readJson<Reads>(READ_KEY) ?? {};
    emit();
  }
});
setInterval(emit, 60_000);
