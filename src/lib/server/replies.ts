import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Redis } from "@upstash/redis";
import type { CategoryId, Lang } from "../types";

/**
 * Answer links: the client answers the open questions on a private page.
 * Two secrets are made when a link is created: an answer key that goes in the
 * link for the client, and an owner key that stays in the creator's browser.
 * Only hashes of the keys are stored. The review itself never leaves the
 * creator's browser; the server keeps the questions and the answers only, with
 * personal details hidden, for 30 days.
 */

export interface LinkQuestion {
  id: string;
  category: CategoryId | null;
  text: string;
  english: string | null;
}

export interface ReplyLink {
  id: string;
  ownerKeyHash: string;
  answerKeyHash: string;
  title: string;
  lang: Lang;
  questions: LinkQuestion[];
  answers: Record<string, string>;
  note: string;
  createdAt: number;
  updatedAt: number;
  answeredAt: number | null;
  /** Times the client has sent answers. */
  version: number;
}

/** What either party sees. */
export type LinkView = Omit<ReplyLink, "ownerKeyHash" | "answerKeyHash"> & { role: "client" | "owner" };

const TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_LINKS_IN_MEMORY = 500;
const KEY = (id: string) => `br:reply:${id}`;

export const LINK_ID = /^[a-f0-9]{16}$/;

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const g = globalThis as unknown as { __brReplies?: Map<string, ReplyLink> };
const memory = (g.__brReplies ??= new Map<string, ReplyLink>());

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

function matches(storedHash: string, key: string): boolean {
  const a = Buffer.from(storedHash, "hex");
  const b = Buffer.from(hash(key), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Which key this is: the client's, the owner's, or neither. */
export function roleFor(link: ReplyLink, key: string | null): "client" | "owner" | null {
  if (!key || key.length > 100) return null;
  if (matches(link.ownerKeyHash, key)) return "owner";
  if (matches(link.answerKeyHash, key)) return "client";
  return null;
}

export function view(link: ReplyLink, role: LinkView["role"]): LinkView {
  const { ownerKeyHash, answerKeyHash, ...rest } = link;
  void ownerKeyHash;
  void answerKeyHash;
  return { ...rest, role };
}

export async function getLink(id: string): Promise<ReplyLink | null> {
  if (!LINK_ID.test(id)) return null;
  if (!redis) {
    const link = memory.get(id) ?? null;
    if (link && Date.now() - link.createdAt > TTL_SECONDS * 1000) {
      memory.delete(id);
      return null;
    }
    return link;
  }
  return (await redis.get<ReplyLink>(KEY(id))) ?? null;
}

export async function saveLink(link: ReplyLink): Promise<void> {
  if (!redis) {
    memory.set(link.id, link);
    if (memory.size > MAX_LINKS_IN_MEMORY) {
      const oldest = [...memory.values()].sort((a, b) => a.updatedAt - b.updatedAt)[0];
      memory.delete(oldest.id);
    }
    return;
  }
  // The link expires 30 days after it was made, however often it is answered.
  const left = Math.max(60, TTL_SECONDS - Math.floor((Date.now() - link.createdAt) / 1000));
  await redis.set(KEY(link.id), link, { ex: left });
}

export async function deleteLink(id: string): Promise<boolean> {
  if (!redis) return memory.delete(id);
  return (await redis.del(KEY(id))) > 0;
}

export async function createLink(input: {
  title: string;
  lang: Lang;
  questions: LinkQuestion[];
}): Promise<{ link: ReplyLink; ownerKey: string; answerKey: string }> {
  const now = Date.now();
  const ownerKey = randomBytes(24).toString("base64url");
  const answerKey = randomBytes(18).toString("base64url");
  const link: ReplyLink = {
    id: randomBytes(8).toString("hex"),
    ownerKeyHash: hash(ownerKey),
    answerKeyHash: hash(answerKey),
    title: input.title,
    lang: input.lang,
    questions: input.questions,
    answers: {},
    note: "",
    createdAt: now,
    updatedAt: now,
    answeredAt: null,
    version: 0,
  };
  await saveLink(link);
  return { link, ownerKey, answerKey };
}
