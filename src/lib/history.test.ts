import { expect, test } from "vitest";
import { analyseRequest } from "./analyse";
import { newSession } from "./session";
import { titleFor } from "./history";

const cases: Array<[string, string]> = [
  ["Hi, I'm Priya from Glow Studio, a beauty salon in Indiranagar. We need a website where clients can see our services and prices and book appointments online. Around 4 pages.", "Website for Glow Studio"],
  ["Namaste, mera naam Rohit hai. Meri coaching class hai (Class 10 aur 12 ke liye) aur mujhe ek website chahiye, jaldi.", "Coaching class website"],
  ["We run Mitti Organics, a small organic grocery shop in Pune. We want an Android app where customers can order vegetables and pay by UPI.", "Android app for Mitti Organics"],
  ["Hi! We need a modern website for our bakery, quickly please. It should show our menu.", "Bakery website"],
  ["We will send photos from Google Drive. Need a landing page for our yoga studio.", "Yoga studio landing page"],
];
test.each(cases)("title for %s", async (text, expected) => {
  const result = await analyseRequest(text, { apiKey: undefined });
  expect(titleFor(newSession(result))).toBe(expected);
});
