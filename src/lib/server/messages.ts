import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Redis } from "@upstash/redis";

/**
 * Private conversations between a client and the owner.
 * A client proves a conversation is theirs with a secret token kept in their
 * browser; only a hash of it is stored. The owner (signed in) can see every
 * conversation. Nothing here is shown in the public request history.
 */

export interface Message {
  id: string;
  from: "client" | "owner";
  text: string;
  at: number;
}

export interface Thread {
  id: string;
  tokenHash: string;
  name: string;
  contact: string;
  entryId: string | null;
  entryTitle: string | null;
  createdAt: number;
  updatedAt: number;
  unreadForOwner: number;
  unreadForClient: number;
  messages: Message[];
  /** Sent to the demo inbox: the demo owner sees only these; the real owner sees everything. */
  demo?: boolean;
}

export type ThreadSummary = Omit<Thread, "tokenHash" | "messages"> & { last: Message | null };
export type ClientThread = Pick<Thread, "id" | "name" | "entryTitle" | "messages" | "unreadForClient">;

const MAX_THREADS = 300;
const MAX_MESSAGES = 200;
const KEY = (id: string) => `br:thread:${id}`;
const INDEX = "br:threads";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const g = globalThis as unknown as { __brThreads?: Map<string, Thread> };
const memory = (g.__brThreads ??= new Map<string, Thread>());

export const THREAD_ID = /^[a-z0-9]{16}$/;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const newId = () => randomBytes(8).toString("hex");

export function tokenMatches(thread: Thread, token: string): boolean {
  const a = Buffer.from(thread.tokenHash, "hex");
  const b = Buffer.from(hash(token), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function summarise(t: Thread): ThreadSummary {
  const { tokenHash, messages, ...rest } = t;
  void tokenHash;
  return { ...rest, last: messages[messages.length - 1] ?? null };
}

export function clientView(t: Thread): ClientThread {
  return { id: t.id, name: t.name, entryTitle: t.entryTitle, messages: t.messages, unreadForClient: t.unreadForClient };
}

export async function getThread(id: string): Promise<Thread | null> {
  if (!redis) return memory.get(id) ?? null;
  return (await redis.get<Thread>(KEY(id))) ?? null;
}

export async function saveThread(t: Thread): Promise<void> {
  if (!redis) {
    memory.set(t.id, t);
    if (memory.size > MAX_THREADS) {
      const oldest = [...memory.values()].sort((a, b) => a.updatedAt - b.updatedAt)[0];
      memory.delete(oldest.id);
    }
    return;
  }
  await redis.set(KEY(t.id), t);
  await redis.zadd(INDEX, { score: t.updatedAt, member: t.id });
  const total = await redis.zcard(INDEX);
  if (total > MAX_THREADS) {
    const old = await redis.zrange<string[]>(INDEX, 0, total - MAX_THREADS - 1);
    for (const id of old) await deleteThread(id);
  }
}

export async function deleteThread(id: string): Promise<boolean> {
  if (!redis) return memory.delete(id);
  const n = await redis.del(KEY(id));
  await redis.zrem(INDEX, id);
  return n > 0;
}

export async function listThreads(): Promise<ThreadSummary[]> {
  if (!redis) return [...memory.values()].sort((a, b) => b.updatedAt - a.updatedAt).map(summarise);
  const ids = await redis.zrange<string[]>(INDEX, 0, MAX_THREADS - 1, { rev: true });
  if (!ids.length) return [];
  const threads = await redis.mget<(Thread | null)[]>(...ids.map(KEY));
  return threads.filter((t): t is Thread => Boolean(t)).map(summarise);
}

export async function createThread(input: {
  name: string;
  contact: string;
  text: string;
  entryId: string | null;
  entryTitle: string | null;
  demo?: boolean;
}): Promise<{ thread: Thread; token: string }> {
  const now = Date.now();
  const token = randomBytes(24).toString("base64url");
  const thread: Thread = {
    id: newId(),
    tokenHash: hash(token),
    name: input.name,
    contact: input.contact,
    entryId: input.entryId,
    entryTitle: input.entryTitle,
    createdAt: now,
    updatedAt: now,
    unreadForOwner: 1,
    unreadForClient: 0,
    messages: [{ id: newId(), from: "client", text: input.text, at: now }],
    ...(input.demo ? { demo: true } : {}),
  };
  await saveThread(thread);
  return { thread, token };
}

export function addMessage(thread: Thread, from: Message["from"], text: string): Thread {
  const now = Date.now();
  const messages = [...thread.messages, { id: newId(), from, text, at: now }].slice(-MAX_MESSAGES);
  return {
    ...thread,
    messages,
    updatedAt: now,
    unreadForOwner: from === "client" ? thread.unreadForOwner + 1 : thread.unreadForOwner,
    unreadForClient: from === "owner" ? thread.unreadForClient + 1 : thread.unreadForClient,
  };
}
