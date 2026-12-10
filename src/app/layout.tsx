import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: turn a vague request into a brief you can trust",
  description:
    "Paste a vague project request. BriefReady separates what the client said from what is unclear or missing, builds an editable brief and checklist, and writes the questions to ask.",
};

export const viewport: Viewport = {
  themeColor: "#3730a3",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">{children}</body>
    </html>
  );
}
