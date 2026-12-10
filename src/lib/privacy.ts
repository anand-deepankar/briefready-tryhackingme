// ---------------------------------------------------------------------------
// Contact-detail masking (privacy: these never reach the AI provider or browser storage)
// ---------------------------------------------------------------------------

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?<![\w])(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}(?![\w])/g;

export function maskContacts(text: string): { text: string; count: number } {
  let count = 0;
  const masked = text
    .replace(EMAIL_RE, () => {
      count++;
      return "[email hidden]";
    })
    .replace(PHONE_RE, (m) => {
      const digits = m.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 13) return m;
      count++;
      return "[phone hidden]";
    });
  return { text: masked, count };
}

