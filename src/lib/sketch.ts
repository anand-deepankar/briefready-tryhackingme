import { businessName } from "./history";
import type { ProjectType, ReviewItem } from "./types";

/**
 * A rough picture of the project, built ONLY from Confirmed points.
 * Anything not confirmed is shown as an open ("to be confirmed") block, never filled in.
 */

export type SketchKind = "website" | "store" | "landing" | "app" | "design" | "unknown";

export type FeatureType =
  | "menu"
  | "ordering"
  | "booking"
  | "payments"
  | "contact"
  | "login"
  | "cart"
  | "gallery"
  | "reviews"
  | "map"
  | "blog"
  | "faq"
  | "pricing"
  | "search"
  | "notifications"
  | "chat"
  | "newsletter"
  | "subscription"
  | "generic";

export interface SketchFeature {
  type: FeatureType;
  label: string;
}

export interface SketchModel {
  kind: SketchKind;
  deliverable: string | null;
  name: string | null;
  sections: string[] | null;
  sizeNote: string | null;
  features: SketchFeature[];
  content: string | null;
  style: { confirmed: string | null; vague: string[] };
  platforms: string | null;
  designPieces: string[];
  open: string[];
}

const FEATURE_RULES: [RegExp, FeatureType][] = [
  [/menu(?! card)/i, "menu"],
  [/\border|ordering/i, "ordering"],
  [/book|appointment|reservation|slot/i, "booking"],
  [/pay|upi|checkout|razorpay|stripe/i, "payments"],
  [/contact|enquiry|inquiry|form/i, "contact"],
  [/log ?in|sign ?up|account|member/i, "login"],
  [/cart/i, "cart"],
  [/gallery|portfolio|photos/i, "gallery"],
  [/review|testimonial|rating/i, "reviews"],
  [/map|location|direction/i, "map"],
  [/blog|article|news/i, "blog"],
  [/faq|question/i, "faq"],
  [/pricing|price|plans/i, "pricing"],
  [/search|filter/i, "search"],
  [/remind|notif|alert/i, "notifications"],
  [/chat|whatsapp/i, "chat"],
  [/newsletter|subscribe to/i, "newsletter"],
  [/subscription|recurring/i, "subscription"],
];

function featureType(text: string): FeatureType {
  for (const [re, type] of FEATURE_RULES) if (re.test(text)) return type;
  return "generic";
}

function kindOf(text: string): SketchKind {
  const t = text.toLowerCase();
  if (/online store|e-?commerce|shop|store/.test(t)) return "store";
  if (/landing page/.test(t)) return "landing";
  if (/\bapp\b|android|ios|mobile app/.test(t) && !/web ?app/.test(t)) return "app";
  if (/logo|menu card|design|brochure|mock-?up|poster|flyer|card/.test(t)) return "design";
  if (/website|site|web ?app|portal|dashboard|blog/.test(t)) return "website";
  return "unknown";
}

const KIND_FOR_TYPE: Record<ProjectType, SketchKind> = { website: "website", store: "store", app: "app", design: "design" };

export function buildSketch(items: ReviewItem[], request: string, projectType?: ProjectType): SketchModel {
  const confirmed = items.filter((i) => i.label === "confirmed");
  const by = (cat: ReviewItem["category"]) => confirmed.filter((i) => i.category === cat);

  const deliverables = by("deliverable");
  const deliverableText = deliverables.map((d) => `${d.statement} ${d.quote ?? ""}`).join(" ");
  const detectedKind = deliverables.length ? kindOf(deliverableText) : "unknown";
  // The chosen project type decides the frame; a landing page stays a landing page within "website".
  const kind: SketchKind =
    projectType && !(projectType === "website" && detectedKind === "landing") ? KIND_FOR_TYPE[projectType] : detectedKind;

  const sizeItems = by("size");
  // A confirmed size like "Sections: hero, features, FAQ" or "5 pages: Home, Menu, Contact" gives the page list.
  const listOf = (s: string) => {
    const after = s.includes(":") ? s.slice(s.indexOf(":") + 1) : s;
    const parts = after
      .split(/,|\band\b/)
      .map((p) => p.trim())
      .filter((p) => p && p.length <= 30);
    return parts.length >= 2 ? parts.slice(0, 8) : null;
  };
  const sectionItem = sizeItems.find((s) => listOf(s.statement));
  const sections = sectionItem ? listOf(sectionItem.statement) : null;
  const sizeNote = sizeItems.find((s) => s !== sectionItem)?.statement ?? null;

  const seen = new Set<string>();
  const features: SketchFeature[] = [];
  for (const f of [...by("features"), ...by("payments"), ...by("accounts"), ...by("shipping")]) {
    const type = featureType(`${f.statement} ${f.quote ?? ""}`);
    const key = type === "generic" ? f.statement.toLowerCase() : type;
    if (seen.has(key)) continue;
    seen.add(key);
    features.push({ type, label: f.statement });
  }

  const designPieces =
    kind === "design" ? deliverables.map((d) => d.statement).filter((s, i, all) => all.indexOf(s) === i) : [];

  const styleConfirmed = by("style")[0]?.statement ?? null;
  const vague = items.filter((i) => i.category === "style" && i.label === "unclear").map((i) => i.quote ?? i.statement);

  const open: string[] = [];
  const isOpen = (cat: ReviewItem["category"]) => !by(cat).length;
  if (kind === "unknown") open.push("What is being built");
  if (isOpen("size") && kind !== "design") open.push(kind === "app" ? "Screens" : kind === "store" ? "Products" : "Pages");
  if (isOpen("style")) open.push("Look and feel");
  if (isOpen("content")) open.push("Who provides text and photos");
  if (isOpen("platforms") && kind !== "design" && kind !== "store") open.push(kind === "app" ? "Android or iOS, offline use" : "Devices");
  if (kind === "store" && isOpen("payments")) open.push("Payments");
  if (kind === "store" && isOpen("shipping")) open.push("Delivery");
  if (kind === "app" && isOpen("accounts")) open.push("Sign-up and login");
  if (kind === "app" && isOpen("admin")) open.push("Admin panel");
  if (kind === "design" && isOpen("formats")) open.push("File formats");
  if (kind === "design" && isOpen("usage_rights")) open.push("Usage rights");
  if (isOpen("deadline")) open.push("Deadline");
  if (isOpen("budget")) open.push("Budget");

  return {
    kind,
    deliverable: deliverables[0]?.statement ?? null,
    name: businessName(request),
    sections,
    sizeNote,
    features,
    content: by("content")[0]?.statement ?? null,
    style: { confirmed: styleConfirmed, vague },
    platforms: by("platforms")[0]?.statement ?? null,
    designPieces,
    open,
  };
}
