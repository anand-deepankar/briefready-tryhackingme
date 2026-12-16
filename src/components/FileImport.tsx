"use client";

import { useId, useRef } from "react";
import { chatText, importText, MAX_FILE_BYTES, type ImportedFile } from "@/lib/importFile";

/** Reads a dropped or picked file in the browser. Nothing is uploaded. */
export async function readImport(file: File): Promise<ImportedFile> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is over 2 MB. Export the chat without media, or paste the text instead.");
  if (/\.zip$/i.test(file.name) || file.type === "application/zip")
    throw new Error("That's a zip file. In WhatsApp, export the chat “Without media” to get a .txt file.");
  if (/\.(pdf|docx?|jpe?g|png|heic|mp4|opus|ogg)$/i.test(file.name))
    throw new Error("BriefReady reads text files: a WhatsApp chat export (.txt), an email (.eml) or a plain .txt file.");
  const raw = await file.text();
  if (raw.includes("\u0000")) throw new Error("That file isn't text. Try a WhatsApp export (.txt) or an email (.eml).");
  const f = importText(raw, file.name);
  if (!f.text.trim()) throw new Error("There's no text in that file to review.");
  return f;
}

export function FileImportButton({
  onImported,
  onError,
  label = "Upload a chat or email",
  className = "btn-glass text-sm",
}: {
  onImported: (f: ImportedFile, name: string) => void;
  onError: (msg: string) => void;
  label?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={input}
        id={id}
        type="file"
        accept=".txt,.eml,.md,text/plain,message/rfc822"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onImported(await readImport(file), file.name);
          } catch (err) {
            onError(err instanceof Error ? err.message : "That file couldn't be read.");
          }
        }}
      />
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {label}
      </button>
    </>
  );
}

/** For a chat with several people: whose messages are the request. */
export function ChatPicker({
  file,
  chosen,
  onChoose,
}: {
  file: ImportedFile;
  chosen: string | null;
  onChoose: (name: string | null, text: string) => void;
}) {
  const id = useId();
  if (file.kind !== "whatsapp" || file.people.length < 2) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-gold-300/20 bg-white/5 px-3 py-2 text-sm text-ivory-100/85">
      <label htmlFor={id}>From a WhatsApp chat. Whose messages are the client’s?</label>
      <select
        id={id}
        value={chosen ?? ""}
        onChange={(e) => {
          const name = e.target.value || null;
          onChoose(name, chatText(file.messages, name));
        }}
        className="field-dark px-2 py-1 text-sm"
      >
        {file.people.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name} ({p.words} words)
          </option>
        ))}
        <option value="">Everyone</option>
      </select>
    </div>
  );
}
