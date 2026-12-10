import type { CategoryId } from "./types";

export interface Decision {
  id: CategoryId;
  label: string;
  /** 1 = changes scope, price or timeline. 2 = delivery risk. 3 = preference or setup. */
  tier: 1 | 2 | 3;
  /** Asked when nothing in the request covers this decision. */
  missingQuestion: string;
  /** Asked when the request mentions it vaguely. {terms} is replaced by the client's words. */
  unclearQuestion: string;
  /** Short description used in the AI prompt. */
  hint: string;
}

/** The 12 decisions every project brief must settle, in display order. */
export const DECISIONS: Decision[] = [
  {
    id: "deliverable",
    label: "Deliverable",
    tier: 1,
    missingQuestion:
      "What exactly should we build: a website, a mobile app, a design, or something else?",
    unclearQuestion: "You mentioned {terms}. What exactly should the finished deliverable be?",
    hint: "what is being made (website, mobile app, logo, landing page, store, dashboard…)",
  },
  {
    id: "size",
    label: "Size (pages, screens)",
    tier: 1,
    missingQuestion: "Which pages or screens do you need? A rough list is enough.",
    unclearQuestion: "You mentioned {terms}. Roughly how many pages, screens or items should it have?",
    hint: "how big it is: pages, screens, sections, number of products or items",
  },
  {
    id: "features",
    label: "Features and functions",
    tier: 1,
    missingQuestion:
      "What should visitors or users be able to do, for example contact you, book, pay or log in?",
    unclearQuestion: "You mentioned {terms}. Which specific features does that include?",
    hint: "what users can do: forms, booking, payments, login, ordering, search, reminders…",
  },
  {
    id: "content",
    label: "Content and assets",
    tier: 2,
    missingQuestion: "Who will provide the text, images and logo, and when will they be ready?",
    unclearQuestion: "You mentioned {terms}. Who will provide the text, images and logo, and when?",
    hint: "who supplies text, photos, logo, product data, and when",
  },
  {
    id: "style",
    label: "Style direction",
    tier: 3,
    missingQuestion: "Could you share 2–3 examples you like the look of, and what you like about them?",
    unclearQuestion:
      "You mentioned {terms}. Could you share 2–3 examples you like the look of, and what you like about them?",
    hint: "look and feel, brand, examples, colours",
  },
  {
    id: "platforms",
    label: "Platforms and devices",
    tier: 3,
    missingQuestion:
      "Which devices or platforms must it work on, for example phones, desktop, Android or iOS?",
    unclearQuestion: "You mentioned {terms}. Which devices or platforms must it work on?",
    hint: "devices and platforms: mobile, desktop, Android, iOS, browsers",
  },
  {
    id: "deadline",
    label: "Deadline and milestones",
    tier: 1,
    missingQuestion: "What date does this need to be live, and is that date fixed?",
    unclearQuestion: "You mentioned {terms}. What date does this need to be ready, and is that date fixed?",
    hint: "dates, deadlines, launch timing, milestones",
  },
  {
    id: "budget",
    label: "Budget",
    tier: 1,
    missingQuestion: "What budget range do you have in mind for this project?",
    unclearQuestion: "You mentioned {terms}. What budget range do you have in mind?",
    hint: "money: amounts, ranges, payment terms",
  },
  {
    id: "responsibilities",
    label: "Responsibilities and approvals",
    tier: 2,
    missingQuestion: "Who on your side will review and approve the work?",
    unclearQuestion: "You mentioned {terms}. Who exactly will review and approve the work?",
    hint: "who does what, who reviews and approves",
  },
  {
    id: "technical",
    label: "Technical setup",
    tier: 3,
    missingQuestion:
      "Do you already have a domain name, hosting or any existing system this must connect to?",
    unclearQuestion: "You mentioned {terms}. What specific technical requirements does that mean for you?",
    hint: "domain, hosting, existing systems, integrations, security or performance needs",
  },
  {
    id: "done",
    label: "Definition of done",
    tier: 2,
    missingQuestion: "How will we agree the work is finished, and how many rounds of changes are included?",
    unclearQuestion: "You mentioned {terms}. How will we agree the work is finished?",
    hint: "acceptance criteria, revision rounds, sign-off",
  },
  {
    id: "after_launch",
    label: "After launch",
    tier: 3,
    missingQuestion: "Will you need support, updates or training after launch?",
    unclearQuestion: "You mentioned {terms}. What support do you expect after launch?",
    hint: "maintenance, support, updates, training after delivery",
  },
];

export const DECISION_BY_ID: Record<CategoryId, Decision> = Object.fromEntries(
  DECISIONS.map((d) => [d.id, d]),
) as Record<CategoryId, Decision>;

export const CATEGORY_ORDER: Record<CategoryId, number> = Object.fromEntries(
  DECISIONS.map((d, i) => [d.id, i]),
) as Record<CategoryId, number>;

export function unclearQuestionFor(category: CategoryId, terms: string[]): string {
  const quoted = terms
    .filter(Boolean)
    .map((t) => `“${t}”`)
    .filter((t, i, all) => all.indexOf(t) === i);
  const joined =
    quoted.length <= 1
      ? (quoted[0] ?? "this")
      : `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
  return DECISION_BY_ID[category].unclearQuestion.replace("{terms}", joined);
}
