/**
 * Reading a request from a file: a WhatsApp chat export (.txt) or an email (.eml),
 * or any plain text file. Everything runs in the browser; the file isn't uploaded.
 */

export interface ChatMessage {
  name: string;
  text: string;
}

export interface ImportedFile {
  kind: "whatsapp" | "email" | "text";
  /** The text to review (for a chat: everyone's messages until a person is picked). */
  text: string;
  /** For a chat: who wrote, with how many words, in order of first message. */
  people: { name: string; words: number }[];
  messages: ChatMessage[];
}

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

// "17/12/26, 10:15 pm - Priya: text" (Android) or "[17/12/26, 10:15:32 PM] Priya: text" (iPhone).
const LINE =
  /^‎?\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[  ]?[ap]\.?\s?m\.?)?)\]?\s*(?:[-–]\s*)?([^:\n]{1,60}?):\s([\s\S]*)$/i;
const SYSTEM = /^‎?\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}[:.]\d{2}/;
const SKIP =
  /^(?:<media omitted>|<attached:.*>|image omitted|video omitted|audio omitted|sticker omitted|document omitted|gif omitted|this message was deleted|you deleted this message|null|messages and calls are end-to-end encrypted.*|<this message was edited>)$/i;

export function parseWhatsApp(raw: string): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    const m = line.match(LINE);
    if (m) {
      const text = m[4].replace(/‎/g, "").replace(/\s*<This message was edited>$/i, "").trim();
      messages.push({ name: m[3].replace(/‎/g, "").trim(), text: SKIP.test(text) ? "" : text });
    } else if (SYSTEM.test(line)) {
      // A system line ("Priya added you", "Messages are end-to-end encrypted"): not anyone's words.
      continue;
    } else if (messages.length && line.trim()) {
      // A message that runs over several lines.
      const last = messages[messages.length - 1];
      last.text = last.text ? `${last.text}\n${line.trim()}` : line.trim();
    }
  }
  return messages.filter((m) => m.text);
}

function people(messages: ChatMessage[]) {
  const map = new Map<string, number>();
  for (const m of messages) map.set(m.name, (map.get(m.name) ?? 0) + m.text.split(/\s+/).length);
  return [...map.entries()].map(([name, words]) => ({ name, words }));
}

/** One person's messages (or everyone's, without names) as a request. */
export function chatText(messages: ChatMessage[], name: string | null): string {
  return messages
    .filter((m) => name === null || m.name === name)
    .map((m) => m.text)
    .join("\n");
}

const decodeQP = (s: string) =>
  decodeBytes(
    s
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))),
  );

function decodeBytes(binary: string): string {
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0) & 0xff);
  return new TextDecoder("utf-8").decode(bytes);
}

const decodeB64 = (s: string) => {
  try {
    return decodeBytes(atob(s.replace(/\s+/g, "")));
  } catch {
    return "";
  }
};

function headerValue(headers: string, name: string): string {
  const m = headers.match(new RegExp(`^${name}:[ \\t]*([^\\n]*(?:\\n[ \\t][^\\n]*)*)`, "im"));
  return m ? m[1].replace(/\n[ \t]+/g, " ").trim() : "";
}

/** Decodes "=?utf-8?B?...?=" and "=?utf-8?Q?...?=" in a header. */
function decodeWords(v: string): string {
  return v.replace(/=\?[^?]+\?([BQ])\?([^?]*)\?=/gi, (_, enc: string, data: string) =>
    enc.toUpperCase() === "B" ? decodeB64(data) : decodeQP(data.replace(/_/g, " ")),
  );
}

function bodyOf(part: string): { type: string; text: string } {
  const split = part.search(/\r?\n\r?\n/);
  const headers = split >= 0 ? part.slice(0, split).replace(/\r/g, "") : "";
  let body = split >= 0 ? part.slice(split).replace(/^\r?\n\r?\n/, "") : part;
  const type = headerValue(headers, "Content-Type").toLowerCase() || "text/plain";
  const boundary = type.match(/boundary="?([^";]+)"?/i)?.[1];
  if (type.startsWith("multipart/") && boundary) {
    const parts = body.split(`--${boundary}`).slice(1).filter((p) => !p.startsWith("--"));
    const decoded = parts.map(bodyOf);
    return (
      decoded.find((d) => d.type.startsWith("text/plain") && d.text.trim()) ??
      decoded.find((d) => d.type.startsWith("text/html") && d.text.trim()) ?? { type: "text/plain", text: "" }
    );
  }
  const enc = headerValue(headers, "Content-Transfer-Encoding").toLowerCase();
  if (enc === "base64") body = decodeB64(body);
  else if (enc === "quoted-printable") body = decodeQP(body);
  if (type.startsWith("text/html")) {
    body = body
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"');
  }
  return { type, text: body };
}

/** The new part of an email: no quoted earlier messages, no signature. */
function trimEmail(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) continue;
    if (/^On .+wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message\s*-{2,}/i.test(line.trim()) || /^From: .+/.test(line.trim()) && out.length > 2)
      break;
    if (/^-- ?$/.test(line)) break;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function looksLikeEmail(raw: string): boolean {
  const head = raw.slice(0, 4000);
  return /^(?:from|to|subject|date|received|mime-version|return-path|delivered-to|message-id):/im.test(head) && /\r?\n\r?\n/.test(head);
}

export function parseEmail(raw: string): string {
  const split = raw.search(/\r?\n\r?\n/);
  const headers = raw.slice(0, split).replace(/\r/g, "");
  const subject = decodeWords(headerValue(headers, "Subject"));
  const { text } = bodyOf(raw);
  const body = trimEmail(text);
  return subject ? `${subject}\n\n${body}` : body;
}

/** Reads a file's text into something to review. */
export function importText(raw: string, fileName = ""): ImportedFile {
  const text = raw.replace(/^﻿/, "");
  const messages = parseWhatsApp(text);
  if (messages.length >= 2 || (messages.length === 1 && /whatsapp/i.test(fileName))) {
    return { kind: "whatsapp", text: chatText(messages, null), people: people(messages), messages };
  }
  if (/\.eml$/i.test(fileName) || looksLikeEmail(text)) {
    return { kind: "email", text: parseEmail(text), people: [], messages: [] };
  }
  return { kind: "text", text: text.trim(), people: [], messages: [] };
}
