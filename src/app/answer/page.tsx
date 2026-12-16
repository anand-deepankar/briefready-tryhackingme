import type { Metadata } from "next";
import { AnswerForm } from "@/components/AnswerForm";

export const metadata: Metadata = {
  title: "A few questions about your project",
  description: "Answer a few questions so your quote is based on what you actually need.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The client's answer page. The link's id and key come after the # so they never reach the server's logs. */
export default function AnswerPage() {
  return (
    <div className="relative z-[2] min-h-screen px-4 py-8 sm:py-12">
      <AnswerForm />
    </div>
  );
}
