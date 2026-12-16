import type { CategoryId, Lang, ProjectType, ReviewItem } from "./types";

/** A question in each language clients write in. */
export type Phrased = Record<Lang, string>;

export interface Decision {
  id: CategoryId;
  label: string;
  /** 1 = changes scope, price or timeline. 2 = delivery risk. 3 = preference or setup. */
  tier: 1 | 2 | 3;
  /** Asked when nothing in the request covers this decision. */
  question: Phrased;
  /** Asked after quoting a vague word, when the missing-point question wouldn't fit (e.g. “fast” is not about the domain). */
  clarify?: Phrased;
  /** Short description used in the AI prompt. */
  hint: string;
}

// ---------------------------------------------------------------------------
// Every decision, with its general wording
// ---------------------------------------------------------------------------

const BASE: Record<CategoryId, Decision> = {
  deliverable: {
    id: "deliverable",
    label: "Deliverable",
    tier: 1,
    hint: "what is being made (website, online store, mobile app, logo or other design, landing page…)",
    question: {
      en: "What exactly should we build: a website, an online store, a mobile app, a design, or something else?",
      hinglish: "Aapko exactly kya banwana hai: website, online store, mobile app, design, ya kuch aur?",
      hi: "आपको ठीक-ठीक क्या बनवाना है: वेबसाइट, ऑनलाइन स्टोर, मोबाइल ऐप, डिज़ाइन, या कुछ और?",
    },
  },
  size: {
    id: "size",
    label: "Size",
    tier: 1,
    hint: "how big it is: pages, screens, number of products, number of concepts or pieces",
    question: {
      en: "Roughly how big is it: which pages or screens, or how many items?",
      hinglish: "Kitna bada hai: kaun se pages ya screens, ya kitne items?",
      hi: "यह कितना बड़ा है: कौन से पेज या स्क्रीन, या कितने आइटम?",
    },
  },
  features: {
    id: "features",
    label: "Features and functions",
    tier: 1,
    hint: "what users can do: contact forms, booking, ordering, search, reminders, blog…",
    question: {
      en: "What should visitors or users be able to do, for example contact you, book, order or search?",
      hinglish: "Visitors ya users kya-kya kar sakein? Jaise contact karna, booking, order ya search.",
      hi: "विज़िटर या यूज़र क्या-क्या कर सकें? जैसे संपर्क करना, बुकिंग, ऑर्डर या सर्च।",
    },
  },
  content: {
    id: "content",
    label: "Content and assets",
    tier: 2,
    hint: "who supplies text, photos, logo, product data, and when",
    question: {
      en: "Who will provide the text, images and logo, and when will they be ready?",
      hinglish: "Text, photos aur logo kaun dega, aur kab tak ready honge?",
      hi: "टेक्स्ट, फ़ोटो और लोगो कौन देगा, और कब तक तैयार होंगे?",
    },
  },
  style: {
    id: "style",
    label: "Style direction",
    tier: 3,
    hint: "look and feel, brand colours, example sites or designs they like",
    question: {
      en: "Could you share 2–3 examples you like the look of, and what you like about them?",
      hinglish: "Kya aap 2–3 examples share kar sakte hain jinka look aapko pasand hai, aur unme kya achha laga?",
      hi: "क्या आप 2–3 उदाहरण भेज सकते हैं जिनका लुक आपको पसंद है, और उनमें क्या अच्छा लगा?",
    },
  },
  platforms: {
    id: "platforms",
    label: "Platforms and devices",
    tier: 3,
    hint: "devices and platforms: phones, desktop, tablets, Android, iOS, browsers",
    question: {
      en: "Which devices must it work on, for example phones, tablets and desktop?",
      hinglish: "Kin devices par chalna chahiye? Jaise phone, tablet aur desktop.",
      hi: "किन डिवाइस पर चलना चाहिए? जैसे फ़ोन, टैबलेट और डेस्कटॉप।",
    },
  },
  deadline: {
    id: "deadline",
    label: "Deadline and milestones",
    tier: 1,
    hint: "dates, deadlines, launch timing, durations, milestones",
    question: {
      en: "What date does this need to be ready, and is that date fixed?",
      hinglish: "Ye kis date tak ready chahiye, aur kya wo date fixed hai?",
      hi: "यह किस तारीख तक तैयार चाहिए, और क्या वह तारीख पक्की है?",
    },
  },
  budget: {
    id: "budget",
    label: "Budget",
    tier: 1,
    hint: "money: amounts, ranges, payment terms for the project",
    question: {
      en: "What budget range do you have in mind for this project?",
      hinglish: "Is project ke liye aapka budget range kya hai?",
      hi: "इस प्रोजेक्ट के लिए आपका बजट लगभग कितना है?",
    },
  },
  responsibilities: {
    id: "responsibilities",
    label: "Responsibilities and approvals",
    tier: 2,
    hint: "who does what, who reviews and approves",
    question: {
      en: "Who on your side will review and approve the work?",
      hinglish: "Aapki taraf se kaam ko review aur approve kaun karega?",
      hi: "आपकी तरफ़ से काम को कौन देखेगा और मंज़ूरी देगा?",
    },
  },
  technical: {
    id: "technical",
    label: "Technical setup",
    tier: 3,
    hint: "domain, hosting, platform, existing systems and integrations, security or performance needs",
    question: {
      en: "Do you already have a domain name, hosting or any existing system this must connect to?",
      hinglish: "Kya aapke paas pehle se domain, hosting ya koi system hai jisse ise connect karna hai?",
      hi: "क्या आपके पास पहले से डोमेन, होस्टिंग या कोई सिस्टम है जिससे इसे जोड़ना है?",
    },
    clarify: {
      en: "What should that mean in practice, and how will we check it? For example, pages open in under 3 seconds on a phone, or the site shows up on Google for your business name.",
      hinglish:
        "Iska practically kya matlab hai, aur hum kaise check karenge? Jaise phone par page 3 second mein khule, ya Google par aapke business ke naam se site dikhe.",
      hi: "इसका असल में क्या मतलब है, और हम इसे कैसे जाँचेंगे? जैसे फ़ोन पर पेज 3 सेकंड में खुले, या Google पर आपके बिज़नेस के नाम से साइट दिखे।",
    },
  },
  done: {
    id: "done",
    label: "Definition of done",
    tier: 2,
    hint: "acceptance criteria, revision rounds, sign-off",
    question: {
      en: "How will we agree the work is finished, and how many rounds of changes are included?",
      hinglish: "Kaam complete kab maana jayega, aur kitne rounds ke changes included hain?",
      hi: "काम कब पूरा माना जाएगा, और कितने राउंड के बदलाव शामिल हैं?",
    },
  },
  after_launch: {
    id: "after_launch",
    label: "After launch",
    tier: 3,
    hint: "maintenance, support, updates or training after delivery",
    question: {
      en: "Will you need support, updates or training after launch?",
      hinglish: "Launch ke baad support, updates ya training chahiye hogi?",
      hi: "लॉन्च के बाद सपोर्ट, अपडेट या ट्रेनिंग चाहिए होगी?",
    },
  },
  payments: {
    id: "payments",
    label: "Payments",
    tier: 2,
    hint: "how customers pay: UPI, cards, cash on delivery, payment gateway such as Razorpay",
    question: {
      en: "Which payment methods do you need (UPI, cards, cash on delivery), and do you have a payment gateway account such as Razorpay?",
      hinglish:
        "Kaun-kaun se payment methods chahiye (UPI, card, cash on delivery), aur kya Razorpay jaisa payment gateway account hai?",
      hi: "कौन-कौन से पेमेंट तरीके चाहिए (UPI, कार्ड, कैश ऑन डिलीवरी), और क्या Razorpay जैसा पेमेंट गेटवे अकाउंट है?",
    },
  },
  shipping: {
    id: "shipping",
    label: "Delivery and shipping",
    tier: 2,
    hint: "where and how orders are delivered, delivery areas, shipping charges",
    question: {
      en: "Where will you deliver, and how should delivery be charged?",
      hinglish: "Delivery kahan-kahan karenge, aur delivery charge kaise lagega?",
      hi: "डिलीवरी कहाँ-कहाँ करेंगे, और डिलीवरी चार्ज कैसे लगेगा?",
    },
  },
  returns: {
    id: "returns",
    label: "Returns and refunds",
    tier: 2,
    hint: "return, refund, exchange and cancellation policy",
    question: {
      en: "What is your return, refund and cancellation policy?",
      hinglish: "Return, refund aur cancellation ki policy kya hai?",
      hi: "रिटर्न, रिफ़ंड और कैंसिलेशन की पॉलिसी क्या है?",
    },
  },
  accounts: {
    id: "accounts",
    label: "User accounts",
    tier: 2,
    hint: "who signs up and logs in, and how (phone OTP, email, Google), members areas",
    question: {
      en: "Will users sign up and log in? If so, how: phone OTP, email or Google?",
      hinglish: "Kya users sign up aur login karenge? Agar haan, to kaise: phone OTP, email ya Google?",
      hi: "क्या यूज़र साइन अप और लॉगिन करेंगे? अगर हाँ, तो कैसे: फ़ोन OTP, ईमेल या Google?",
    },
  },
  admin: {
    id: "admin",
    label: "Admin and data",
    tier: 2,
    hint: "admin panel or CMS, who manages users, content or orders, where the data lives",
    question: {
      en: "Do you need an admin panel to manage users, content or orders?",
      hinglish: "Kya users, content ya orders manage karne ke liye admin panel chahiye?",
      hi: "क्या यूज़र, कंटेंट या ऑर्डर संभालने के लिए एडमिन पैनल चाहिए?",
    },
  },
  app_store: {
    id: "app_store",
    label: "App store publishing",
    tier: 2,
    hint: "publishing on Google Play or the App Store, whose developer accounts",
    question: {
      en: "Whose Google Play and App Store developer accounts will the app be published under?",
      hinglish: "App kiske Google Play aur App Store developer account se publish hoga?",
      hi: "ऐप किसके Google Play और App Store डेवलपर अकाउंट से पब्लिश होगा?",
    },
  },
  formats: {
    id: "formats",
    label: "File formats",
    tier: 2,
    hint: "file types and sizes needed: PNG, SVG, PDF, print-ready, source files",
    question: {
      en: "Which file formats and sizes do you need, for print, web or social media?",
      hinglish: "Kaun se file formats aur sizes chahiye: print, website ya social media ke liye?",
      hi: "कौन से फ़ाइल फ़ॉर्मेट और साइज़ चाहिए: प्रिंट, वेबसाइट या सोशल मीडिया के लिए?",
    },
  },
  usage_rights: {
    id: "usage_rights",
    label: "Usage and ownership",
    tier: 2,
    hint: "where the design will be used, who owns it, rights and source files",
    question: {
      en: "Where will the design be used, and should you get full ownership and the source files?",
      hinglish: "Design kahan-kahan use hoga, aur kya aapko full ownership aur source files chahiye?",
      hi: "डिज़ाइन कहाँ-कहाँ इस्तेमाल होगा, और क्या आपको पूरा मालिकाना हक़ और सोर्स फ़ाइलें चाहिए?",
    },
  },
};

/** Every decision in display order (the order of CATEGORY_IDS). */
export const DECISIONS: Decision[] = Object.values(BASE);

// ---------------------------------------------------------------------------
// Decision maps: which decisions each kind of project must settle, and how
// the questions are worded for it
// ---------------------------------------------------------------------------

type Override = Partial<Pick<Decision, "label" | "tier" | "question">>;

export interface ProjectMap {
  type: ProjectType;
  label: string;
  /** What the countdown calls the finished thing. */
  noun: string;
  /** Decisions that must be settled, in display order. Anything missing becomes a Missing point. */
  required: CategoryId[];
  overrides: Partial<Record<CategoryId, Override>>;
}

export const PROJECT_MAPS: Record<ProjectType, ProjectMap> = {
  website: {
    type: "website",
    label: "Website",
    noun: "website",
    required: [
      "deliverable",
      "size",
      "features",
      "content",
      "style",
      "platforms",
      "deadline",
      "budget",
      "responsibilities",
      "technical",
      "done",
      "after_launch",
    ],
    overrides: {
      size: {
        label: "Pages",
        question: {
          en: "Which pages do you need? A rough list is enough.",
          hinglish: "Kaun-kaun se pages chahiye? Ek rough list kaafi hai.",
          hi: "कौन-कौन से पेज चाहिए? एक मोटी लिस्ट काफ़ी है।",
        },
      },
      technical: { label: "Domain and hosting" },
    },
  },
  store: {
    type: "store",
    label: "Online store",
    noun: "online store",
    required: [
      "deliverable",
      "size",
      "payments",
      "shipping",
      "features",
      "content",
      "style",
      "deadline",
      "budget",
      "returns",
      "responsibilities",
      "technical",
      "done",
      "after_launch",
    ],
    overrides: {
      size: {
        label: "Products and categories",
        question: {
          en: "Roughly how many products and categories will the store have at launch?",
          hinglish: "Launch ke time store mein lagbhag kitne products aur categories honge?",
          hi: "लॉन्च के समय स्टोर में लगभग कितने प्रोडक्ट और कैटेगरी होंगी?",
        },
      },
      payments: { tier: 1 },
      shipping: { tier: 1 },
      features: {
        tier: 2,
        label: "Shopper features",
        question: {
          en: "Besides browsing and checkout, what else should shoppers be able to do, for example accounts, reviews, wishlist or order tracking?",
          hinglish:
            "Browsing aur checkout ke alawa shoppers aur kya kar sakein? Jaise account, reviews, wishlist ya order tracking.",
          hi: "ब्राउज़िंग और चेकआउट के अलावा खरीदार और क्या कर सकें? जैसे अकाउंट, रिव्यू, विशलिस्ट या ऑर्डर ट्रैकिंग।",
        },
      },
      content: {
        label: "Product content",
        question: {
          en: "Who will provide product photos, descriptions and prices, and when?",
          hinglish: "Product photos, description aur prices kaun dega, aur kab tak?",
          hi: "प्रोडक्ट की फ़ोटो, विवरण और कीमतें कौन देगा, और कब तक?",
        },
      },
      technical: {
        label: "Platform and domain",
        question: {
          en: "Do you prefer a platform such as Shopify or WooCommerce, and do you already have a domain?",
          hinglish: "Kya aap Shopify ya WooCommerce jaisa koi platform chahte hain, aur kya domain pehle se hai?",
          hi: "क्या आप Shopify या WooCommerce जैसा कोई प्लेटफ़ॉर्म चाहते हैं, और क्या डोमेन पहले से है?",
        },
      },
      after_launch: {
        label: "Running the store",
        question: {
          en: "After launch, who will add new products and manage orders, and will you need training?",
          hinglish: "Launch ke baad naye products kaun add karega aur orders kaun manage karega? Training chahiye?",
          hi: "लॉन्च के बाद नए प्रोडक्ट कौन जोड़ेगा और ऑर्डर कौन संभालेगा? क्या ट्रेनिंग चाहिए?",
        },
      },
    },
  },
  app: {
    type: "app",
    label: "Mobile app",
    noun: "app",
    required: [
      "deliverable",
      "platforms",
      "size",
      "features",
      "accounts",
      "admin",
      "content",
      "style",
      "deadline",
      "budget",
      "app_store",
      "responsibilities",
      "technical",
      "done",
      "after_launch",
    ],
    overrides: {
      platforms: {
        label: "Android, iOS and offline use",
        tier: 1,
        question: {
          en: "Should the app be on Android, iPhone (iOS) or both? And does any part need to work without internet?",
          hinglish: "App Android pe chahiye, iPhone (iOS) pe, ya dono pe? Aur kya koi hissa bina internet ke bhi chalna chahiye?",
          hi: "ऐप एंड्रॉइड पर चाहिए, आईफ़ोन (iOS) पर, या दोनों पर? और क्या कोई हिस्सा बिना इंटरनेट के भी चलना चाहिए?",
        },
      },
      size: {
        label: "Screens",
        question: {
          en: "Which screens does the app need? A rough list is enough.",
          hinglish: "App mein kaun-kaun si screens chahiye? Ek rough list kaafi hai.",
          hi: "ऐप में कौन-कौन सी स्क्रीन चाहिए? एक मोटी लिस्ट काफ़ी है।",
        },
      },
      features: {
        question: {
          en: "What are the main things users should be able to do in the app?",
          hinglish: "Users app mein mainly kya-kya kar sakenge?",
          hi: "यूज़र ऐप में मुख्य रूप से क्या-क्या कर सकेंगे?",
        },
      },
      accounts: { tier: 1 },
      technical: {
        label: "Integrations",
        question: {
          en: "Does the app need to connect to any existing website, software or database?",
          hinglish: "Kya app ko kisi existing website, software ya database se connect karna hai?",
          hi: "क्या ऐप को किसी मौजूदा वेबसाइट, सॉफ़्टवेयर या डेटाबेस से जोड़ना है?",
        },
      },
      after_launch: {
        label: "Updates and support",
        question: {
          en: "After launch, who will handle updates, bug fixes and app store reviews?",
          hinglish: "Launch ke baad updates, bug fixes aur app store reviews kaun handle karega?",
          hi: "लॉन्च के बाद अपडेट, बग ठीक करना और ऐप स्टोर रिव्यू कौन संभालेगा?",
        },
      },
    },
  },
  design: {
    type: "design",
    label: "Branding or design",
    noun: "design",
    required: ["deliverable", "size", "style", "content", "formats", "usage_rights", "deadline", "budget", "responsibilities", "done"],
    overrides: {
      deliverable: {
        question: {
          en: "What exactly should we design: a logo, menu card, brochure, social media posts, or something else?",
          hinglish: "Exactly kya design karna hai: logo, menu card, brochure, social media posts, ya kuch aur?",
          hi: "ठीक-ठीक क्या डिज़ाइन करना है: लोगो, मेनू कार्ड, ब्रोशर, सोशल मीडिया पोस्ट, या कुछ और?",
        },
      },
      size: {
        label: "Concepts and pieces",
        question: {
          en: "How many concepts should we show, and which pieces do you need (for example logo, business card, social posts)?",
          hinglish: "Kitne concepts dikhane hain, aur kaun-kaun se pieces chahiye (jaise logo, visiting card, social posts)?",
          hi: "कितने कॉन्सेप्ट दिखाने हैं, और कौन-कौन से पीस चाहिए (जैसे लोगो, विज़िटिंग कार्ड, सोशल पोस्ट)?",
        },
      },
      style: { tier: 1 },
      content: {
        label: "Text and brand assets",
        question: {
          en: "What text should appear in the design, and will you send your existing logo or brand colours?",
          hinglish: "Design mein kya text aana chahiye, aur kya aap apna current logo ya brand colours bhejenge?",
          hi: "डिज़ाइन में कौन सा टेक्स्ट आना चाहिए, और क्या आप अपना मौजूदा लोगो या ब्रांड कलर भेजेंगे?",
        },
      },
      done: {
        label: "Revisions and sign-off",
        question: {
          en: "How many rounds of revisions are included, and who gives the final sign-off?",
          hinglish: "Kitne rounds ke revisions included hain, aur final approval kaun dega?",
          hi: "कितने राउंड के बदलाव शामिल हैं, और अंतिम मंज़ूरी कौन देगा?",
        },
      },
    },
  },
};

/** A decision as worded for one type of project. */
export function decisionFor(id: CategoryId, type: ProjectType = "website"): Decision {
  const base = BASE[id];
  const o = PROJECT_MAPS[type].overrides[id];
  return o ? { ...base, ...o, question: o.question ?? base.question } : base;
}

export function isRequired(id: CategoryId, type: ProjectType): boolean {
  return PROJECT_MAPS[type].required.includes(id);
}

/** Display position: the type's required decisions first, in its order, then the rest. */
export function categoryRank(id: CategoryId, type: ProjectType = "website"): number {
  const i = PROJECT_MAPS[type].required.indexOf(id);
  return i >= 0 ? i : 100 + DECISIONS.findIndex((d) => d.id === id);
}

/** Decisions to show for a type: its required ones, plus any others the items mention. */
export function decisionsFor(type: ProjectType, items: Pick<ReviewItem, "category">[] = []): Decision[] {
  const extra = DECISIONS.filter((d) => !isRequired(d.id, type) && items.some((i) => i.category === d.id)).map((d) => d.id);
  return [...PROJECT_MAPS[type].required, ...extra].map((id) => decisionFor(id, type));
}

/** What kind of project a deliverable describes. */
export function typeFromText(text: string): ProjectType | null {
  const t = text.toLowerCase();
  if (/online store|online shop|e-?commerce|shopify|woocommerce|\bstore\b|\bshop\b|स्टोर|दुकान|शॉप/.test(t) && !/app store|play store/.test(t))
    return "store";
  if (/(?<!web ?)\bapp\b|\bapps\b|android|\bios\b|iphone|mobile app|application|ऐप|एप/.test(t) && !/web ?app/.test(t))
    return "app";
  if (/logo|menu card|brochure|poster|flyer|visiting card|business card|branding|brand identity|social (?:media )?posts?|mock-?up|ui design|packaging|लोगो/.test(t))
    return "design";
  if (/website|web ?site|\bsite\b|landing page|web ?app|portal|dashboard|blog|वेबसाइट|साइट/.test(t)) return "website";
  return null;
}

/** The project type from the confirmed deliverable (website when nothing says otherwise). */
export function detectProjectType(items: Pick<ReviewItem, "category" | "label" | "statement" | "quote">[]): {
  type: ProjectType;
  detected: boolean;
} {
  const deliverables = items.filter((i) => i.category === "deliverable" && i.label !== "missing");
  for (const d of [...deliverables].sort((a, b) => (a.label === "confirmed" ? -1 : 0) - (b.label === "confirmed" ? -1 : 0))) {
    const t = typeFromText(`${d.statement} ${d.quote ?? ""}`);
    if (t) return { type: t, detected: true };
  }
  return { type: "website", detected: false };
}

// ---------------------------------------------------------------------------
// Question wording
// ---------------------------------------------------------------------------

const MENTIONED: Record<Lang, (terms: string) => string> = {
  en: (t) => `You mentioned ${t}.`,
  hinglish: (t) => `Aapne ${t} likha hai.`,
  hi: (t) => `आपने ${t} लिखा है।`,
};
const AND: Record<Lang, string> = { en: "and", hinglish: "aur", hi: "और" };

function joinTerms(terms: string[], lang: Lang): string {
  const quoted = terms
    .filter(Boolean)
    .map((t) => `“${t.trim()}”`)
    .filter((t, i, all) => all.indexOf(t) === i)
    .slice(0, 4);
  if (quoted.length <= 1) return quoted[0] ?? "“this”";
  return `${quoted.slice(0, -1).join(", ")} ${AND[lang]} ${quoted[quoted.length - 1]}`;
}

export function missingQuestionFor(id: CategoryId, type: ProjectType = "website", lang: Lang = "en"): string {
  return decisionFor(id, type).question[lang];
}

/** "You mentioned “quickly”. What date does this need to be ready…?" in the chosen language. */
export function unclearQuestionFor(id: CategoryId, terms: string[], type: ProjectType = "website", lang: Lang = "en"): string {
  const d = decisionFor(id, type);
  return `${MENTIONED[lang](joinTerms(terms, lang))} ${(d.clarify ?? d.question)[lang]}`;
}

export const LANG_LABEL: Record<Lang, string> = { en: "English", hinglish: "Hinglish", hi: "हिन्दी" };
