import Link from "next/link";
import { BriefReadyApp } from "@/components/BriefReadyApp";
import { HistoryButton } from "@/components/HistoryModal";
import { MessageWidget } from "@/components/MessageWidget";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Home() {
  return (
    <>
      <div className="ambient" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="relative z-[2] flex min-h-screen flex-col">
      <header className="border-b border-gold-300/15 bg-mahogany-950/40 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="focus-gold gold-text rounded font-display text-[30px] font-bold leading-none tracking-tight">
            BriefReady
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-sm text-ivory-100/60 md:block">Every fact quoted. Every gap asked. Nothing assumed.</span>
            <HistoryButton />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <BriefReadyApp />
      </main>

      <footer className="border-t border-gold-300/15 bg-mahogany-950/50 backdrop-blur-md">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm leading-relaxed text-ivory-100/65 sm:grid-cols-3">
          <div className="reveal">
            <h2 className="mb-1.5 font-display text-xl font-semibold text-gold-200">How it works</h2>
            <p>
              Built-in rules and an AI model read the request. Code then checks that every quoted phrase really appears in it,
              and looks for the decisions that kind of project needs (a store needs payments and delivery, an app needs
              logins and app-store publishing). Anything not stated is marked Missing, never guessed. English, Hinglish and Hindi.
            </p>
          </div>
          <div className="reveal">
            <h2 className="mb-1.5 font-display text-xl font-semibold text-gold-200">Privacy</h2>
            <p>
              No accounts. Contact details, ID and bank numbers, passwords, and names or addresses you label are hidden
              before analysis. Text is read by Groq. BriefReady keeps a request only if you add it to the shared history. Answer
              links keep only the questions and the client’s answers, for 30 days.
            </p>
          </div>
          <div className="reveal">
            <h2 className="mb-1.5 font-display text-xl font-semibold text-gold-200">About</h2>
            <p>
              Built by team Byte by Byte for the TryHackingMe Hackathon. AI analysis uses openai/gpt-oss-120b on Groq.{" "}
              <a
                className="focus-gold rounded font-semibold text-gold-300 underline underline-offset-2"
                href="https://github.com/anand-deepankar/briefready-tryhackingme"
              >
                Source code
              </a>
            </p>
          </div>
        </div>
      </footer>
      <MessageWidget />
      </div>
    </>
  );
}
