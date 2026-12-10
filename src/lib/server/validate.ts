import "server-only";
import { z } from "zod";
import { CATEGORY_IDS } from "../types";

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
  source: z.enum(["ai", "rule", "user"]),
  edited: z.boolean(),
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
});

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** Small in-memory limiter, per server instance. */
export function limiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) hits.clear();
    return recent.length > limit;
  };
}
