import "server-only";
import { Redis } from "@upstash/redis";
import { summarise, type HistoryEntry, type HistorySummary, type StorageMode } from "../history";

/**
 * Shared request history.
 * - With Upstash Redis connected (Vercel → Storage), entries are shared and durable.
 * - Without it, entries live in this server's memory only and can disappear.
 */

const MAX_ENTRIES = 200;
const KEY_ENTRY = (id: string) => `br:req:${id}`;
const KEY_SUMMARIES = "br:summaries";
const KEY_INDEX = "br:index";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

export const storageMode: StorageMode = redis ? "shared" : "temporary";

const g = globalThis as unknown as { __brMemory?: Map<string, HistoryEntry> };
const memory = (g.__brMemory ??= new Map<string, HistoryEntry>());

export const ID_PATTERN = /^[a-z0-9]{8,40}$/;

export async function listEntries(): Promise<HistorySummary[]> {
  if (!redis) {
    return [...memory.values()].map(summarise).sort((a, b) => b.createdAt - a.createdAt);
  }
  const all = (await redis.hgetall<Record<string, HistorySummary>>(KEY_SUMMARIES)) ?? {};
  return Object.values(all).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getEntry(id: string): Promise<HistoryEntry | null> {
  if (!redis) return memory.get(id) ?? null;
  return (await redis.get<HistoryEntry>(KEY_ENTRY(id))) ?? null;
}

export async function saveEntry(entry: HistoryEntry): Promise<void> {
  if (!redis) {
    memory.set(entry.id, entry);
    if (memory.size > MAX_ENTRIES) {
      const oldest = [...memory.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
      memory.delete(oldest.id);
    }
    return;
  }
  await redis.set(KEY_ENTRY(entry.id), entry);
  await redis.hset(KEY_SUMMARIES, { [entry.id]: summarise(entry) });
  await redis.zadd(KEY_INDEX, { score: entry.createdAt, member: entry.id });
  const total = await redis.zcard(KEY_INDEX);
  if (total > MAX_ENTRIES) {
    const old = await redis.zrange<string[]>(KEY_INDEX, 0, total - MAX_ENTRIES - 1);
    for (const id of old) await deleteEntry(id);
  }
}

export async function deleteEntry(id: string): Promise<boolean> {
  if (!redis) return memory.delete(id);
  const removed = await redis.del(KEY_ENTRY(id));
  await redis.hdel(KEY_SUMMARIES, id);
  await redis.zrem(KEY_INDEX, id);
  return removed > 0;
}
