import type { Lang } from "./types";

/** A friendly reminder for a client who hasn't answered yet, in their language. */
export function nudgeText(o: { lang: Lang; noun: string; url: string | null; answered: number; total: number }): string {
  const open = Math.max(0, o.total - o.answered);
  const link = o.url ? ` ${o.url}` : "";
  if (o.lang === "hinglish") {
    if (o.answered > 0 && open > 0)
      return `Ab tak ke jawab ke liye shukriya! ${open} sawaal abhi baaki hain. Jab time mile, ek baar dekh lijiye:${link}`;
    return `Namaste! Aapke ${o.noun} ke baare mein kuch sawaal bheje the. Bas 2 minute lagenge, aur jawab milte hi quote bhej diya jayega.${link}`;
  }
  if (o.lang === "hi") {
    if (o.answered > 0 && open > 0)
      return `अब तक के जवाबों के लिए धन्यवाद! ${open} सवाल अभी बाक़ी हैं। जब समय मिले, एक बार देख लीजिए:${link}`;
    return `नमस्ते! आपके प्रोजेक्ट के बारे में कुछ सवाल भेजे थे। बस 2 मिनट लगेंगे, और जवाब मिलते ही कोटेशन भेज दिया जाएगा।${link}`;
  }
  if (o.answered > 0 && open > 0)
    return `Thanks for the answers so far! ${open} question${open === 1 ? " is" : "s are"} still open. Could you take a look when you get a moment?${link}`;
  return `Hi! Just a gentle reminder about the few questions for your ${o.noun}. It takes about 2 minutes, and I can send the quote as soon as I have the answers.${link}`;
}
