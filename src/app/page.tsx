import Link from "next/link";
import { BriefReadyApp } from "@/components/BriefReadyApp";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-xl font-extrabold tracking-tight text-indigo-900">
            Brief<span className="text-indigo-600">Ready</span>
          </Link>
          <span className="hidden text-sm text-slate-500 sm:block">Every fact quoted. Every gap asked. Nothing assumed.</span>
        </div>
      </header>

      <main className="flex-1">
        <BriefReadyApp />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 text-sm text-slate-600 sm:grid-cols-3">
          <div>
            <h2 className="mb-1 font-semibold text-slate-800">How it works</h2>
            <p>
              Built-in rules and an AI model read the request. Code then checks that every quoted phrase really appears in it,
              and looks for 12 key project decisions. Anything not stated is marked Missing, never guessed.
            </p>
          </div>
          <div>
            <h2 className="mb-1 font-semibold text-slate-800">Privacy</h2>
            <p>
              No accounts and no database. Emails and phone numbers are hidden before analysis. Text is sent to Groq to be read
              and is not stored by BriefReady. Your results stay in this browser.
            </p>
          </div>
          <div>
            <h2 className="mb-1 font-semibold text-slate-800">About</h2>
            <p>
              Built by team Byte by Byte for the TryHackingMe Hackathon. AI analysis uses openai/gpt-oss-120b on Groq.{" "}
              <a
                className="font-medium text-indigo-700 underline"
                href="https://github.com/anand-deepankar/briefready-tryhackingme"
              >
                Source code
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
