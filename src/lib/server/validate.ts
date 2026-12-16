import "server-only";
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { z } from "zod";
import { createLimiter, memoryStore, type CounterStore, type Limiter } from "../ratelimit";
import { CATEGORY_IDS, LANGS, PROJECT_TYPES } from "../types";

const str = (max: number) => z.string().max(max);

const Item = z.object({
  id: str(60),
  category: z.enum(CATEGORY_IDS),
  label: z.enum(["confirmed", "unclear", "missing"]),
  statement: str(400),
  quote: str(400).nullable(),
  span: z.tuple([z.number().int().min(0), z.number().int().min(0)]).nullable(),
  reason: str(400),
  question: str(600),
  source: z.enum(["ai", "rule", "user", "reply"]),
  edited: z.boolean(),
  replyId: str(60).optional(),
});

const Proposal = z.object({
  key: str(120),
  replyId: str(60),
  category: z.enum(CATEGORY_IDS),
  label: z.enum(["confirmed", "unclear", "open"]),
  statement: str(400),
  quote: str(400),
  reason: str(400),
  question: str(800).nullable(),
});

const Reply = z.object({ id: str(60), via: z.enum(["link", "paste"]), at: z.number().int().min(0), text: str(8000) });

const QuoteLine = z.object({
  id: str(60),
  text: str(300),
  qty: z.number().min(0).max(100_000),
  rate: z.number().min(0).max(1_000_000_000).nullable(),
  from: str(60).nullable(),
});

const Change = z.object({
  at: z.number().int().min(0),
  category: z.enum(CATEGORY_IDS).nullable(),
  label: str(120),
  from: str(3000),
  to: str(3000),
  via: z.enum(["reply", "you", "type"]),
});

/** The parts of a session the owner may change. The analysed request itself is kept from the server copy. */
export const SessionEdits = z.object({
  items: z.array(Item).max(80),
  briefEdits: z.partialRecord(z.enum(CATEGORY_IDS), str(2000)),
  checklist: z.object({
    edits: z.record(str(80), str(600)),
    done: z.record(str(80), z.boolean()),
    removed: z.array(str(80)).max(200),
    custom: z.array(z.object({ id: str(80), kind: z.enum(["deliver", "confirm"]), text: str(600) })).max(60),
  }),
  questions: z.object({
    edits: z.record(str(80), str(800)),
    removed: z.array(str(80)).max(200),
    custom: z.array(z.object({ id: str(80), text: str(800) })).max(40),
    order: z.array(str(80)).max(200).nullable(),
  }),
  progress: z
    .object({ dueAt: z.number().int().min(0).max(4_102_444_800_000).nullable() })
    .optional(),
  projectType: z.enum(PROJECT_TYPES).nullable().optional(),
  questionLang: z.enum(LANGS).nullable().optional(),
  replies: z.array(Reply).max(12).optional(),
  pendingProposals: z.array(Proposal).max(60).optional(),
  handledProposals: z.array(str(120)).max(300).optional(),
  replyLink: z
    .object({ id: str(40), createdAt: z.number().int().min(0), questions: z.number().int().min(0).max(40) })
    .nullable()
    .optional(),
  quote: z
    .object({ lines: z.array(QuoteLine).max(40), gst: z.boolean(), notes: str(2000) })
    .nullable()
    .optional(),
  changes: z.array(Change).max(100).optional(),
});

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/**
 * Rate limits shared by every server instance through Redis, falling back to
 * this instance's memory. Keys are hashed, so no IP addresses are stored.
 */
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
// Fail fast if Redis is unreachable: a slow limiter would slow every request, and the memory fallback still protects.
const redis = url && token ? new Redis({ url, token, retry: { retries: 1, backoff: () => 100 } }) : null;

const redisStore: CounterStore | null = redis && {
  async incr(key, ttlMs) {
    const [n] = await redis.pipeline().incr(key).pexpire(key, ttlMs).exec<[number, number]>();
    return Number(n);
  },
  async get(key) {
    return Number((await redis.get<number | string>(key)) ?? 0);
  },
};

const g = globalThis as unknown as { __brRate?: CounterStore };
const fallback = (g.__brRate ??= memoryStore());

export function limiter(name: string, limit: number, windowMs: number): Limiter {
  const inner = createLimiter({ primary: redisStore, fallback }, name, limit, windowMs);
  const hashed = (key: string) => createHash("sha256").update(`${name}:${key}`).digest("hex").slice(0, 24);
  return {
    hit: (key) => inner.hit(hashed(key)),
    blocked: (key) => inner.blocked(hashed(key)),
  };
}
