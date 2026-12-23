/** PavitraAI CRM helpers: multi-industry scoring, Hinglish outreach, quotes, Google Calendar & n8n JSONs. */

export const CRM_STAGES = [
  "NEW_LEAD",
  "TESTED",
  "CONTACTED",
  "REPLIED_QUALIFIED",
  "DEMO_BOOKED",
  "PILOT_SENT",
  "CLOSED_WON",
  "LOST",
] as const;

export const STAGE_LABELS: Record<string, string> = {
  NEW_LEAD: "1. New Lead",
  TESTED: "2. Ready to Pitch",
  CONTACTED: "3. Contacted",
  REPLIED_QUALIFIED: "4. Replied",
  DEMO_BOOKED: "5. Demo Booked",
  PILOT_SENT: "6. Proposal Sent",
  CLOSED_WON: "7. Closed Won",
  LOST: "7b. Not Now (60d)",
};

export function normalizeStage(raw: string): string {
  const s = String(raw || "").trim().toUpperCase();
  if ((CRM_STAGES as readonly string[]).includes(s)) return s;
  if (s === "NEW") return "NEW_LEAD";
  if (s === "ATTEMPTED") return "CONTACTED";
  if (s === "CONNECTED") return "REPLIED_QUALIFIED";
  if (s === "DEMO_SCHEDULED") return "DEMO_BOOKED";
  if (s === "PROPOSAL_SENT" || s === "NEGOTIATION") return "PILOT_SENT";
  return "NEW_LEAD";
}

export const CALL_DISPOSITIONS = [
  "Spoke to Owner / Doctor — Interested",
  "Booked 10-Min Live Demo",
  "Requested Proposal & Pricing",
  "Spoke to Front Desk — Call Back Later",
  "No Answer / Busy",
  "Not Now — Revisit in 60 Days",
  "Not a Fit (Small / Chain)",
] as const;

export const CLINIC_TYPES: Record<string, { label: string; action: string; skip: boolean; note: string }> = {
  growth_specialty: {
    label: "Growth Clinic / Studio (Target First)",
    action: "Target First",
    skip: false,
    note: "2–5 chairs / active studio, 4.3★+, 80+ Google reviews",
  },
  multi_branch: {
    label: "Multi-Branch Brand (2–6 Branches)",
    action: "High-Ticket Target",
    skip: false,
    note: "Single owner/couple managing multiple busy locations",
  },
  dental_tourism: {
    label: "Premium / NRI Clientele",
    action: "High-Ticket Target",
    skip: false,
    note: "Enquiries arrive late evening across time zones",
  },
  budget_solo: {
    label: "Small Budget Setup (1 Chair / Low Fee)",
    action: "Skip (Low Budget)",
    skip: true,
    note: "Too price-sensitive for automation retainers",
  },
  corporate_chain: {
    label: "Large Corporate Chain (50+ Locations)",
    action: "Skip (Slow Approvals)",
    skip: true,
    note: "Already has an internal software/marketing team",
  },
};

export const MYSTERY_TIERS: Record<string, { label: string; badge: string; pitch: string }> = {
  TIER_1_HOT: { label: "Priority A (Hot)", badge: "High Volume / Busy Desk", pitch: "Reach out directly with 2-way WhatsApp opener." },
  TIER_2_WARM: { label: "Priority B (Warm)", badge: "Steady Flow", pitch: "Follow up during quiet afternoon/evening window." },
  TIER_3_LOW: { label: "Priority C", badge: "Smaller Fit", pitch: "Keep in secondary follow-up list." },
  UNSET: { label: "Standard", badge: "Ready", pitch: "Start with short 2-way WhatsApp message or call." },
};

export function classifyMysteryDelay(rawDelay: string, presetTier?: string): string {
  if (presetTier && ["TIER_1_HOT", "TIER_2_WARM", "TIER_3_LOW"].includes(presetTier)) return presetTier;
  const t = String(rawDelay || "").trim().toLowerCase();
  if (!t) return "UNSET";
  if (/no reply|next day|next morning|2\+|hour|hr|hrs|\b[2-9]\d*\s*h/.test(t)) return "TIER_1_HOT";
  const minMatch = t.match(/(\d+)\s*m/);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins >= 120) return "TIER_1_HOT";
    if (mins >= 15) return "TIER_2_WARM";
    return "TIER_3_LOW";
  }
  if (/15|30|45|60|90|1\s*h/.test(t)) return "TIER_2_WARM";
  return "TIER_1_HOT";
}

export const INDUSTRIES = ["clinic", "gym", "restaurant", "ca", "lawyer", "other"] as const;
export type IndustrySlug = (typeof INDUSTRIES)[number];

export const OUTREACH_HALT_STAGES = new Set<string>([
  "REPLIED_QUALIFIED",
  "DEMO_BOOKED",
  "PILOT_SENT",
  "CLOSED_WON",
  "LOST",
]);

export function nowIstDate(): Date {
  return new Date(Date.now() + 330 * 60 * 1000);
}

export function nowIstIso(): string {
  return nowIstDate().toISOString().replace("Z", "+05:30").slice(0, 19) + "+05:30";
}

export function todayIstYmd(): string {
  return nowIstDate().toISOString().slice(0, 10);
}

export function currentIstYm(): string {
  return nowIstDate().toISOString().slice(0, 7);
}

function normalizeSinglePhoneChunk(chunk: string): string {
  const digits = String(chunk || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length === 13 && digits.startsWith("910")) return `+91${digits.slice(3)}`;
  if (digits.length === 13 && digits.startsWith("091")) return `+91${digits.slice(3)}`;
  return `+${digits}`;
}

export function parseIndianPhones(raw: string): string[] {
  const text = String(raw || "").trim();
  if (!text) return [];
  const rawParts = text
    .split(/[;,|\n\r/]+|\s{2,}|(?=\+)/)
    .map((p) => p.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const part of rawParts) {
    const digits = part.replace(/\D/g, "");
    if (!digits) continue;
    if (digits.length <= 13) {
      const norm = normalizeSinglePhoneChunk(digits);
      if (norm) out.push(norm);
    } else {
      // Split concatenated Indian numbers such as 911149046847919953125367 or 9101126498395...
      const matches = digits.match(/(?:0?910?\d{10}|91\d{10}|0\d{10}|\d{10})/g);
      if (matches && matches.length) {
        for (const m of matches) {
          const norm = normalizeSinglePhoneChunk(m);
          if (norm) out.push(norm);
        }
      } else {
        out.push(`+${digits}`);
      }
    }
  }

  const unique = Array.from(new Set(out));
  // Prioritize 10-digit Indian mobile numbers (+91[6-9]...) first for calling & WhatsApp
  unique.sort((a, b) => {
    const aMob = /^\+91[6-9]\d{9}$/.test(a) ? 0 : 1;
    const bMob = /^\+91[6-9]\d{9}$/.test(b) ? 0 : 1;
    return aMob - bMob;
  });
  return unique;
}

export function normalizeIndianPhone(raw: string): string {
  const list = parseIndianPhones(raw);
  return list[0] || "";
}

export function formatStoredPhones(raw: string): string {
  const list = parseIndianPhones(raw);
  return list.join(" | ");
}

export function slugify(input: string): string {
  const cleaned = String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `client-${crypto.randomUUID().slice(0, 6)}`;
}

export function normalizeIndustry(raw: string): IndustrySlug {
  const t = String(raw || "").trim().toLowerCase();
  if (/clinic|dental|dentist|doctor|hospital|physio|derma|health/.test(t)) return "clinic";
  if (/gym|fitness|crossfit|yoga|pilates|workout|strength/.test(t)) return "gym";
  if (/restaurant|cafe|bakery|hotel|food|cloud kitchen|dining|bistro/.test(t)) return "restaurant";
  if (/\bca\b|chartered|accountant|tax|audit|gst|finance/.test(t)) return "ca";
  if (/lawyer|legal|advocate|law firm|attorney|court/.test(t)) return "lawyer";
  return "other";
}

export function industryLabel(slug: string): string {
  const labels: Record<string, string> = {
    clinic: "Clinic / Healthcare",
    gym: "Gym & Fitness Studio",
    restaurant: "Restaurant & Café",
    ca: "Chartered Accountant (CA)",
    lawyer: "Lawyer / Law Firm",
    other: "Local / Service Business",
  };
  return labels[slug] || "Business";
}

export function scoreLead(input: {
  category: string;
  googleRating: number | null;
  reviewCount: number;
  website: string;
  clinicType?: string;
  mysteryTier?: string;
}): { score: number; painPoint: string } {
  const ind = normalizeIndustry(input.category);
  const cType = input.clinicType || "growth_specialty";
  if (cType === "budget_solo" || cType === "corporate_chain") {
    return {
      score: cType === "budget_solo" ? 2 : 1,
      painPoint:
        cType === "budget_solo"
          ? "SKIP ICP: Budget 1-chair solo clinic (price-sensitive)"
          : "SKIP ICP: Large corporate chain (in-house tech team)",
    };
  }

  let score = ind === "clinic" ? 3 : 2;
  if (cType === "multi_branch" || cType === "dental_tourism") score += 2;

  if (input.reviewCount >= 150) score += 2;
  else if (input.reviewCount >= 80) score += 2;
  else if (input.reviewCount >= 25) score += 1;

  if (input.googleRating !== null && !Number.isNaN(input.googleRating) && input.googleRating >= 4.3) score += 1;
  else if (input.googleRating === null) score += 1;

  if (input.mysteryTier === "TIER_1_HOT") score += 3;
  else if (input.mysteryTier === "TIER_2_WARM") score += 1;
  else {
    const site = String(input.website || "").trim().toLowerCase();
    if (!site || ["instagram.com", "facebook.com", "practo.com", "linktr.ee"].some((h) => site.includes(h))) score += 1;
  }

  score = Math.max(1, Math.min(10, score));

  const painByIndustry: Record<IndustrySlug, string> = {
    clinic: "Missed evening WhatsApp enquiries, appointment no-shows & forgotten patient check-up reminders",
    gym: "Missed trial enquiries, forgotten monthly membership renewals & inactive members dropping off",
    restaurant: "Missed weekend table enquiries & repeat diner follow-ups",
    ca: "Manual document reminders & monthly filing follow-ups",
    lawyer: "Unfiltered client enquiries & consultation scheduling delays",
    other: "Slow WhatsApp replies & manual follow-ups",
  };

  return { score, painPoint: painByIndustry[ind] };
}

export function buildLeadInsights(input: {
  name?: string;
  category?: string;
  clinicType?: string;
  chairsCount?: number;
  googleRating?: number | null;
  reviewCount?: number;
  website?: string;
  score?: number;
  city?: string;
}): {
  automation_gaps: string;
  recommended_ai_offer: string;
  qualification_reason: string;
} {
  const ind = normalizeIndustry(input.category || "clinic");
  const cType = input.clinicType || "growth_specialty";
  const reviews = Number(input.reviewCount || 0);
  const rating = input.googleRating !== undefined && input.googleRating !== null && !Number.isNaN(Number(input.googleRating))
    ? Number(input.googleRating)
    : null;
  const chairs = Number(input.chairsCount || 3);
  const score = Number(input.score || 6);
  const site = String(input.website || "").trim().toLowerCase();
  const hasRealSite = Boolean(site && !["instagram.com", "facebook.com", "practo.com", "linktr.ee"].some((h) => site.includes(h)));
  const area = String(input.city || "").trim() || "local area";

  let automation_gaps = "";
  if (ind === "clinic") {
    const busyNote = reviews >= 80
      ? `High enquiry volume (${reviews} Google reviews) means front desk staff can miss incoming WhatsApps while chairside.`
      : "Evening WhatsApp enquiries after 8 PM sit unanswered until the next morning.";
    const siteGap = hasRealSite
      ? "Static website without an instant 24/7 WhatsApp slot-booking flow."
      : "No dedicated website booking engine — relies heavily on manual phone/WhatsApp replies.";
    automation_gaps = `${busyNote} ${siteGap} Missing automated 6-month patient check-up reminders.`;
  } else if (ind === "gym") {
    const busyNote = reviews >= 80
      ? `Strong local demand (${reviews} reviews) with walk-in/Instagram membership enquiries hitting trainers during peak floor hours.`
      : "After-hours fee and free-trial enquiries wait hours for a manual reply.";
    const siteGap = hasRealSite
      ? "Website lacks instant WhatsApp trial booking and Day 3/Day 7 follow-ups."
      : "No automated trial-to-member nurturing or monthly/quarterly renewal reminder sequence.";
    automation_gaps = `${busyNote} ${siteGap}`;
  } else if (ind === "restaurant") {
    automation_gaps = "Peak weekend table booking queries go unanswered on busy evenings; no automated VIP diner offer or review follow-up.";
  } else if (ind === "ca") {
    automation_gaps = "Manual WhatsApp document chasing before GST/ITR deadlines; recurring client reminders handled one-by-one.";
  } else if (ind === "lawyer") {
    automation_gaps = "Unqualified client enquiries mixed with serious consultations; slow after-hours WhatsApp response and scheduling.";
  } else {
    automation_gaps = "Slow replies to after-hours WhatsApp enquiries, manual follow-ups, and no automated repeat-customer check-ins.";
  }

  let recommended_ai_offer = "";
  if (cType === "multi_branch" || cType === "dental_tourism" || chairs >= 6 || reviews >= 220) {
    recommended_ai_offer = ind === "gym"
      ? "Tier 3: Multi-Branch AI Concierge (₹45,000 setup + ₹20,000/mo) — 24/7 Hinglish/English WhatsApp booking, trial converter & automated membership renewals."
      : "Tier 3: Full AI Front Desk (₹45,000 setup + ₹20,000/mo) — 24/7 Hinglish/English WhatsApp booking, smart urgency routing & recall automation.";
  } else if (reviews >= 60 || score >= 7) {
    recommended_ai_offer = ind === "gym"
      ? "Tier 2: Trial Converter & Renewal Pilot (₹25,000 setup [50/50 split] + ₹15,000/mo) — Instant fee replies, 7-day trial follow-ups & expiry reminders."
      : "Tier 2: Follow-Up & Chair-Filler Pilot (₹25,000 setup [50/50 split] + ₹15,000/mo) — Instant evening replies, Day 3 follow-ups & 6-month recall automation.";
  } else {
    recommended_ai_offer = "Tier 1: Starter Instant Reply Assistant (₹15,000 setup + ₹7,500/mo) — 24/7 WhatsApp greeting, fee/timing FAQ replies & lead capture.";
  }

  let qualification_reason = "";
  if (cType === "budget_solo" || cType === "corporate_chain") {
    qualification_reason = cType === "budget_solo"
      ? `Low Priority (${score}/10): Smaller solo setup likely sensitive to monthly retainers — deprioritize until busy clinics/gyms are covered.`
      : `Low Priority (${score}/10): Large corporate chain with centralized tech teams and slow approvals — focus on independent owners first.`;
  } else {
    const ratingPart = rating ? `${rating}★ rating` : "active Google Maps listing";
    const reviewPart = reviews > 0 ? `across ${reviews} reviews in ${area}` : `operating in ${area}`;
    const sitePart = hasRealSite ? "Already invests online, making ROI easy to prove." : "No website booking flow yet, so WhatsApp AI delivers an immediate visible win.";
    const fitLabel = score >= 8 ? "High-Fit Lead" : score >= 5 ? "Qualified Fit" : "Starter Fit";
    qualification_reason = `${fitLabel} (${score}/10): Established ${ind === "gym" ? "fitness studio" : ind === "clinic" ? "clinic" : "business"} (${ratingPart} ${reviewPart}). ${sitePart}`;
  }

  return { automation_gaps, recommended_ai_offer, qualification_reason };
}

function formatPocGreeting(contactPerson: string | undefined, category: string, fallbackTeam: string, bizName?: string): string {
  const raw = String(contactPerson || "").trim();
  if (!raw) {
    const drInBiz = String(bizName || "").match(/\bdr\.?\s+([a-z]{2,20})/i);
    if (drInBiz && drInBiz[1]) {
      const cap = drInBiz[1].charAt(0).toUpperCase() + drInBiz[1].slice(1);
      return `Dr. ${cap}`;
    }
    return fallbackTeam;
  }
  if (category === "clinic") {
    const clean = raw.replace(/^dr\.?\s*/i, "").split(/\s+/)[0];
    return clean ? `Dr. ${clean}` : fallbackTeam;
  }
  const first = raw.split(/\s+/)[0];
  return first ? `${first} ji` : fallbackTeam;
}

export function buildPlaybookScripts(input: {
  name: string;
  contactPerson?: string;
  city?: string;
  category?: string;
  testDelayLabel?: string;
}) {
  const cat = normalizeIndustry(input.category || "clinic");
  const biz = input.name || (cat === "gym" ? "your gym" : "your clinic");
  const area = (input.city || "").trim() || "your area";
  const poc = formatPocGreeting(input.contactPerson, cat, `${biz} team`, biz);

  if (cat === "gym") {
    return {
      scriptA: `Hi ${poc}, Dhanvant here.\n\nQuick question — at ${biz}, how are you currently following up with people who enquire about membership fees or whose plan is expiring this week?`,
      scriptB: `Hi there, Dhanvant here — I work with gyms in ${area}.\n\nQuick question: when people message on Instagram/WhatsApp late evening asking for membership fees, or when renewals are due, do you message everyone manually?\n\nWe help studios reply in seconds and send gentle renewal reminders automatically so trainers stay focused on coaching. When is ${poc} free for 2 mins — around 1 PM or 4 PM?`,
      scriptC: `Hi ${poc}, Dhanvant here — got 20 seconds?\n\nMost busy gyms tell us trainers are busy on the floor while half of trial enquiries and monthly renewals slip through manual WhatsApp follow-ups.\n\nWe set up a simple WhatsApp assistant that handles trial enquiries and polite renewal reminders automatically. Open to a quick 10-min live look this week?`,
      scriptD: `Hi, I'm Dhanvant from nearby. Saw ${biz}'s reviews in ${area}. We help gyms automate fee enquiries and membership renewal reminders on WhatsApp so trainers don't chase people manually. Is ${poc} free for 2 mins?`,
      day3: `Hi ${poc}, just checking if you saw my last message — is following up on trial enquiries & renewals taking up your team's time right now at ${biz}?`,
      day7: `Hi ${poc}, quick thought — even 10–15 extra member renewals saved every month more than covers everything. Worth a 10-min look?`,
      day14: `Hi ${poc}, won't trouble you again — timing might not be right. Whenever you want to automate trial follow-ups & renewals at ${biz}, just reply 'DEMO'. Wishing you a great month!`,
    };
  }

  return {
    scriptA: `Hi ${poc}, Dhanvant here.\n\nQuick question — at ${biz}, how are you currently handling patient enquiries that come on WhatsApp after 8 PM or while you're busy with a patient?`,
    scriptB: `Hi Ma'am, Dhanvant here — I work with clinics in ${area}.\n\nQuick question: when patients message on WhatsApp after closing or while you're assisting Doctor, do you reply the next morning?\n\nWe set up a polite WhatsApp assistant that answers basic timings/booking questions in seconds and steps aside the moment you reply. What's a good 2-min slot for ${poc} — 1:30 PM lunch or 4:15 PM?`,
    scriptC: `Hi ${poc}, Dhanvant here — got 20 seconds?\n\nMost busy clinics lose evening WhatsApp enquiries and pending treatment follow-ups simply because staff is busy with patients.\n\nWe set up instant WhatsApp replies and gentle patient check-up reminders without touching Practo or your current software. Open to a 10-min live demo this week?`,
    scriptD: `Hi, I'm Dhanvant from nearby. Saw ${biz}'s great Google reviews in ${area}. I help clinics reply to evening WhatsApp enquiries automatically so no patient books elsewhere. Is ${poc} free for 2 mins?`,
    day3: `Hi ${poc}, just bubbling this up in case you were busy with patients — is handling after-hours patient WhatsApps something your desk struggles with right now?`,
    day7: `Hi ${poc}, quick thought — gently reminding past patients who haven't visited in 6 months usually brings back 25–40 bookings without extra ads. Happy to show you how in 10 mins.`,
    day14: `Hi ${poc}, won't keep following up — timing might not be right. Whenever you want to automate evening patient replies & reminders at ${biz}, just reply 'DEMO'. Wishing ${biz} a great week!`,
  };
}

export function generateIcebreakers(
  lead: { name: string; contactPerson?: string; city: string; category: string; reviewCount: number; googleRating: number | null; testDelayLabel?: string },
  landingUrl: string,
  brandName: string
): { whatsapp: string; email: string } {
  const ind = normalizeIndustry(lead.category);
  const city = lead.city || "your area";
  const poc = formatPocGreeting(lead.contactPerson, ind, `${lead.name} team`);
  const scripts = buildPlaybookScripts({
    name: lead.name,
    contactPerson: lead.contactPerson,
    city: lead.city,
    category: ind,
  });

  if (ind === "gym") {
    return {
      whatsapp: scripts.scriptA,
      email: `Subject: Following up on membership renewals & trial leads at ${lead.name}\n\nHi ${poc},\n\nQuick note — we help gyms in ${city} reply to fee & trial WhatsApp enquiries in seconds and send polite renewal reminders automatically without manual calling.\n\nHappy to show you a quick 10-minute live demo anytime this week.\n\nBest,\nDhanvant Kumar • ${brandName}`,
    };
  }

  return {
    whatsapp: scripts.scriptA,
    email: `Subject: Quick question about evening WhatsApp enquiries at ${lead.name}\n\nHi ${poc},\n\nQuick note — we help busy businesses in ${city} reply to evening WhatsApp enquiries automatically and send polite appointment & check-up reminders without replacing your current software.\n\nHappy to show a quick 10-minute live demo whenever you have a break.\n\nBest,\nDhanvant Kumar • ${brandName}`,
  };
}

export const PLAYBOOK_TIERS: Record<
  string,
  { name: string; setupInr: number; setupRange: string; retainerInr: number; retainerRange: string; bestFor: string; deliverables: string[] }
> = {
  tier_1: {
    name: "Tier 1: Instant Reply Starter",
    setupInr: 12500,
    setupRange: "₹10,000 – ₹15,000",
    retainerInr: 7000,
    retainerRange: "₹6,000 – ₹8,000/mo",
    bestFor: "1–2 chair clinics or small studios wanting 24/7 WhatsApp replies",
    deliverables: [
      "24/7 Polite WhatsApp Reply Assistant (English + Hinglish)",
      "Answers timings, location, fees & services automatically",
      "Logs every enquiry cleanly into your Google Sheet",
      "Hands over immediately when your staff steps in",
    ],
  },
  tier_2: {
    name: "Tier 2: Growth & Recall Suite (Recommended)",
    setupInr: 25000,
    setupRange: "₹20,000 – ₹30,000 (50/50 Pilot)",
    retainerInr: 15000,
    retainerRange: "₹12,000 – ₹18,000/mo",
    bestFor: "Busy clinics (2–5 chairs) & established gyms (150+ members)",
    deliverables: [
      "Everything in Tier 1 (24/7 Instant Replies & Staff Takeover)",
      "Live Calendar Booking + 24h & 2h Appointment / Trial Reminders",
      "Automatic Day 3 & Day 7 Follow-Ups for pending enquiries",
      "6-Month Patient Recall OR Monthly Gym Renewal & Win-Back Flows",
      "Smart Google Review Booster + Weekly Sunday Owner Summary",
    ],
  },
  tier_3: {
    name: "Tier 3: Multi-Branch Complete Suite",
    setupInr: 50000,
    setupRange: "₹40,000 – ₹60,000",
    retainerInr: 25000,
    retainerRange: "₹20,000 – ₹30,000/mo",
    bestFor: "Multi-branch clinics & fitness chains",
    deliverables: [
      "Everything in Tier 2 across multiple branches",
      "AI Missed-Call WhatsApp / Voice Back-Up during busy hours",
      "Branch-wise tracking dashboard & weekly ROI scorecard",
    ],
  },
};

export function defaultProposalBlueprint(
  category: string,
  setupFeeInr: number,
  retainerInr: number,
  tierKey = "tier_2"
): {
  tierKey: string;
  tierName: string;
  scopeSummary: string;
  problemStatement: string;
  expectedRoi: string;
  deliverables: string[];
  roadmap: Array<{ phase: string; title: string; detail: string }>;
  termsText: string;
  items: Array<{ title: string; description: string; qty: number; unit_price_inr: number }>;
} {
  const ind = normalizeIndustry(category);
  const tier = PLAYBOOK_TIERS[tierKey] || PLAYBOOK_TIERS.tier_2;
  const effectiveSetup = tierKey && PLAYBOOK_TIERS[tierKey] ? tier.setupInr : setupFeeInr;
  const effectiveRetainer = tierKey && PLAYBOOK_TIERS[tierKey] ? tier.retainerInr : retainerInr;
  const splitHalf = Math.round(effectiveSetup / 2);

  if (ind === "gym") {
    return {
      tierKey,
      tierName: tier.name,
      scopeSummary: `${tier.name}: Works alongside your existing gym management software to reply to trial enquiries in seconds, follow up automatically, and remind expiring members politely on WhatsApp.`,
      problemStatement: "Trainers focus on coaching on the floor while Instagram/walk-in fee enquiries go cold overnight and monthly membership renewals slip due to manual calling.",
      expectedRoi: "10–15 recovered monthly renewals & new trial signups per month (₹25,000–₹60,000+/mo added revenue) with zero extra ad spend.",
      deliverables: [
        "Instant Free-Trial & Fee Enquiry Replies on WhatsApp (< 15 sec, English + Hinglish)",
        "Day 1 / Day 3 / Day 7 Trial Follow-Up (automatically stops once they join)",
        "7-Day, 2-Day & Expiry Date Membership Renewal Reminders",
        "14-Day Absent Member Gentle Check-In + Google Review Booster",
        "Live Google Sheet Tracker + Weekly Owner Summary",
      ],
      roadmap: [
        { phase: "Day 1", title: "Simple Setup Inputs", detail: "Collect membership plans, trainer hours, and past member list." },
        { phase: "Day 2", title: "Build & Test Together", detail: "Set up WhatsApp trial replies, renewal pings, and test live with your front desk." },
        { phase: "Day 3", title: "Go Live + Week-1 Win", detail: "Switch live and trigger a polite check-in batch for past/inactive members." },
      ],
      termsText: `50/50 Pilot Offer: ₹${splitHalf.toLocaleString("en-IN")} upfront to begin setup, remaining ₹${splitHalf.toLocaleString("en-IN")} only after your team tests and approves everything live. WhatsApp API charges paid directly at actuals.`,
      items: [
        { title: `${tier.name} — Setup (50% Start / 50% After Testing)`, description: tier.bestFor, qty: 1, unit_price_inr: effectiveSetup },
        { title: "Monthly Managed Retainer", description: "Hosting, ongoing updates, support & weekly KPI report", qty: 1, unit_price_inr: effectiveRetainer },
      ],
    };
  }

  if (ind === "clinic") {
    return {
      tierKey,
      tierName: tier.name,
      scopeSummary: `${tier.name}: Works smoothly alongside Practo / your existing software — replying to after-hours patient WhatsApps in seconds, cutting no-shows, and reminding past patients politely.`,
      problemStatement: "Patients who enquire after 8 PM or while staff is assisting the doctor book elsewhere within 15 minutes, while hundreds of past patients never receive a gentle 6-month check-up reminder.",
      expectedRoi: "Just 2–3 recovered treatments or check-up bookings per month pays for the entire setup (₹40,000–₹1,20,000/mo recovered with zero extra ads).",
      deliverables: tier.deliverables,
      roadmap: [
        { phase: "Day 1", title: "Quick Onboarding", detail: "Collect clinic timings, fee FAQ, Calendar access, and past patient list." },
        { phase: "Day 2", title: "Build & Team Test", detail: "Configure polite Hinglish/English replies & test live with your receptionist." },
        { phase: "Day 3", title: "Go Live + Week-1 Recall", detail: "Go live and invite past patients back for routine check-ups." },
      ],
      termsText: `50/50 Pilot Offer: ₹${splitHalf.toLocaleString("en-IN")} upfront to begin setup, remaining ₹${splitHalf.toLocaleString("en-IN")} only after your receptionist tests and approves everything live. WhatsApp API charges paid directly by clinic.`,
      items: [
        { title: `${tier.name} — Setup (50% Start / 50% After Testing)`, description: tier.bestFor, qty: 1, unit_price_inr: effectiveSetup },
        { title: "Monthly Managed Retainer", description: "Hosting, monitoring, support & weekly owner summary", qty: 1, unit_price_inr: effectiveRetainer },
      ],
    };
  }

  return {
    tierKey,
    tierName: tier.name,
    scopeSummary: "Custom WhatsApp Lead Responder, Google Calendar Sync & Polite Automatic Follow-Up Pipeline.",
    problemStatement: "Slow response times and inconsistent manual follow-ups cause warm leads to go cold while your team is busy.",
    expectedRoi: "Instant lead responses + 2x higher booking and repeat rate.",
    deliverables: tier.deliverables,
    roadmap: [
      { phase: "Day 1", title: "Setup Inputs", detail: "Finalize WhatsApp tone and connect Google Calendar/Sheets." },
      { phase: "Day 2", title: "Build & Test", detail: "Deploy custom flows and test with your staff." },
      { phase: "Day 3", title: "Go Live", detail: "Launch live with weekly performance summaries." },
    ],
    termsText: "50/50 Pilot Split • 100% Data Ownership • WhatsApp API charges paid at actuals.",
    items: [
      { title: "AI Automation Architecture Setup", description: "WhatsApp replies, CRM sync & follow-up flows", qty: 1, unit_price_inr: effectiveSetup },
      { title: "Monthly Managed Retainer", description: "24/7 uptime, monitoring & KPI report", qty: 1, unit_price_inr: effectiveRetainer },
    ],
  };
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  scheduledAtIso: string;
  details: string;
  location?: string;
}): string {
  // Convert IST or ISO string into YYYYMMDDTHHMMSSZ format (45-min default duration)
  const startMs = Date.parse(params.scheduledAtIso) || Date.now() + 86400000;
  const endMs = startMs + 30 * 60 * 1000;
  const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: params.title,
    dates: `${fmt(startMs)}/${fmt(endMs)}`,
    details: params.details,
    location: params.location || "Google Meet / Phone",
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function parseCsvRows(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const clean = csvText.replace(/^\uFEFF/, "");

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/_/g, " "));
  return rows.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
}

export function buildClientN8nWorkflow(params: {
  clientName: string;
  clientSlug: string;
  category: string;
  whatsappPhoneId: string;
  statusCallbackUrl: string;
}): Record<string, unknown> {
  const ind = normalizeIndustry(params.category);
  const pathSlug = `${params.clientSlug}-${ind}-pavitra-ai`;
  const safeName = params.clientName.replace(/'/g, "");
  const messageTemplates: Record<IndustrySlug, string> = {
    clinic: `Namaste {{ $json.body.customer_name }}, ${safeName} se appointment reminder: {{ $json.body.slot_time || 'kal' }}. Confirm karne ke liye YES reply karein.`,
    gym: `Hi {{ $json.body.customer_name }}! ${safeName} se reminder: aapka fitness plan renew hone wala hai. Apna slot reserve karne ke liye YES reply karein!`,
    restaurant: `Hi {{ $json.body.customer_name }}! ${safeName} mein aapki table / enquiry confirmed hai. Timing: {{ $json.body.slot_time || 'aaj shaam' }}.`,
    ca: `Namaste {{ $json.body.customer_name }}, ${safeName} se compliance reminder: kripya is month ke GST/ITR invoices yahan WhatsApp par share karein.`,
    lawyer: `Namaste {{ $json.body.customer_name }}, ${safeName} ke saath aapki legal consultation scheduled hai: {{ $json.body.slot_time || 'upcoming slot' }}.`,
    other: `Hi {{ $json.body.customer_name }}, ${safeName} se quick automated update regarding aapki enquiry.`,
  };

  return {
    name: `PavitraAI - ${params.clientName} (${industryLabel(ind)})`,
    nodes: [
      {
        parameters: { httpMethod: "POST", path: pathSlug, responseMode: "responseNode", options: {} },
        id: "webhook-trigger",
        name: "Client Webhook Trigger",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [220, 300],
      },
      {
        parameters: {
          conditions: {
            string: [
              { value1: "={{ $json.body.phone }}", operation: "isNotEmpty" },
              { value1: "={{ $json.body.customer_name }}", operation: "isNotEmpty" },
            ],
          },
        },
        id: "validate-input",
        name: "Validate Payload",
        type: "n8n-nodes-base.if",
        typeVersion: 1,
        position: [440, 300],
      },
      {
        parameters: {
          method: "POST",
          url: `https://graph.facebook.com/v20.0/${params.whatsappPhoneId}/messages`,
          authentication: "genericCredentialType",
          genericAuthType: "httpBearerAuth",
          sendBody: true,
          specifyBody: "json",
          jsonBody: `={{ JSON.stringify({ messaging_product: 'whatsapp', to: $json.body.phone, type: 'text', text: { body: \`${messageTemplates[ind]}\` } }) }}`,
          options: {},
        },
        id: "send-whatsapp",
        name: "Send WhatsApp Automation",
        type: "n8n-nodes-base.httpRequest",
        typeVersion: 4.2,
        position: [700, 220],
        retryOnFail: true,
        maxTries: 3,
        waitBetweenTries: 5000,
        onError: "continueErrorOutput",
        credentials: {
          httpBearerAuth: { id: "REPLACE_WITH_WHATSAPP_CREDENTIAL_ID", name: "WhatsApp Cloud API Bearer" },
        },
      },
      {
        parameters: {
          respondWith: "json",
          responseBody: `={{ JSON.stringify({ status: 'ok', client: '${safeName}' }) }}`,
          options: { responseCode: 200 },
        },
        id: "respond-ok",
        name: "Respond 200 OK",
        type: "n8n-nodes-base.respondToWebhook",
        typeVersion: 1.1,
        position: [960, 140],
      },
      {
        parameters: {
          respondWith: "json",
          responseBody: '={"error":"validation_error","message":"phone and customer_name are required"}',
          options: { responseCode: 400 },
        },
        id: "respond-400",
        name: "Respond 400 Invalid",
        type: "n8n-nodes-base.respondToWebhook",
        typeVersion: 1.1,
        position: [700, 440],
      },
      {
        parameters: {
          method: "POST",
          url: params.statusCallbackUrl,
          sendBody: true,
          specifyBody: "json",
          jsonBody: `={{ JSON.stringify({ client_name: '${safeName}', workflow_name: '${pathSlug}', status: 'failed', details: $json.error ? ($json.error.message || 'WhatsApp API failure') : 'Upstream failure' }) }}`,
          options: {},
        },
        id: "notify-failure",
        name: "Report Error to PavitraAI CRM",
        type: "n8n-nodes-base.httpRequest",
        typeVersion: 4.2,
        position: [960, 320],
      },
      {
        parameters: {
          respondWith: "json",
          responseBody: '={"error":"upstream_error","message":"WhatsApp API request failed"}',
          options: { responseCode: 502 },
        },
        id: "respond-502",
        name: "Respond 502 Error",
        type: "n8n-nodes-base.respondToWebhook",
        typeVersion: 1.1,
        position: [1180, 320],
      },
    ],
    connections: {
      "Client Webhook Trigger": { main: [[{ node: "Validate Payload", type: "main", index: 0 }]] },
      "Validate Payload": {
        main: [
          [{ node: "Send WhatsApp Automation", type: "main", index: 0 }],
          [{ node: "Respond 400 Invalid", type: "main", index: 0 }],
        ],
      },
      "Send WhatsApp Automation": {
        main: [
          [{ node: "Respond 200 OK", type: "main", index: 0 }],
          [{ node: "Report Error to PavitraAI CRM", type: "main", index: 0 }],
        ],
      },
      "Report Error to PavitraAI CRM": { main: [[{ node: "Respond 502 Error", type: "main", index: 0 }]] },
    },
    settings: { timezone: "Asia/Kolkata", saveExecutionProgress: true },
  };
}

export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export const PLAYBOOK_REFERENCE = {
  ownerName: "Dhanvant Kumar",
  coreRule: "Don't sell 'AI' or technical features — talk about booked chairs, faster WhatsApp replies, and happy returning patients.",
  targetZones: ["Noida Sec 18/50/62", "Indirapuram", "Gurugram", "South Delhi", "Bengaluru", "Mumbai", "Pune", "Hyderabad"],
  whoToTarget: [
    { label: "Busy Specialty Clinics (2–5 chairs)", badge: "Target First", skip: false, note: "4.3★+, 80+ Google reviews — every empty chair hour matters." },
    { label: "Multi-Branch Clinics (2–6 locations)", badge: "High Value", skip: false, note: "Owner wants clean enquiry tracking across branches." },
    { label: "Small Budget Clinics (1 chair / low fee)", badge: "Skip", skip: true, note: "Usually compare against ₹499/mo basic apps." },
    { label: "Big Chains (Clove, Apollo, Sabka)", badge: "Skip", skip: true, note: "In-house teams & slow corporate approvals." },
  ],
  leadSources: [
    { name: "Google Maps", tip: "Search 'dental clinic [area]' — pick clinics with 4.3+ stars & 80+ reviews." },
    { name: "Meta Ad Library", tip: "Clinics already running ads daily lose money every time a reply is late." },
    { name: "Practo & Instagram", tip: "Look for clinics actively investing in online bookings." },
  ],
  timingWindows: [
    { channel: "WhatsApp", ist: "1:30–2:30 PM or 9:00–9:30 PM", goal: "Quiet breaks between patients — high open & reply rate." },
    { channel: "Phone Call", ist: "1:30–2:30 PM or 4:15–4:45 PM", goal: "Lunch gap or just before evening OPD — never call during peak rush." },
  ],
  cadence14Day: [
    { day: 1, channel: "WhatsApp", purpose: "Short 2-way question asking how they handle after-8 PM patient messages." },
    { day: 3, channel: "Call + WA", purpose: "Friendly afternoon call or 1-line WhatsApp check-in." },
    { day: 7, channel: "WhatsApp", purpose: "Share simple math: reminding past patients brings 25–40 bookings cleanly." },
    { day: 14, channel: "WhatsApp", purpose: "Polite closing note leaving the door open." },
  ],
  discoveryQuestions: [
    { q: "Roughly how many WhatsApp enquiries come in after 8 PM or while you're busy with patients?", pointsTo: "Tier 1 (Instant Reply)" },
    { q: "When a patient says 'I'll check and confirm later', does anyone follow up on Day 3?", pointsTo: "Tier 2 (Auto Follow-Up)" },
    { q: "How often do you remind past patients for their 6-month routine check-up?", pointsTo: "Tier 2 (Recall Engine)" },
  ],
  demoFlow10Min: [
    { slot: "0–2 min", doWhat: "Recap their main bottleneck in their own words (evening messages or forgotten follow-ups)." },
    { slot: "2–6 min", doWhat: "Show Patient WhatsApp & Reception Google Sheet side-by-side — send a sample Hinglish message live." },
    { slot: "6–10 min", doWhat: "Show simple ROI (even 2–3 recovered visits cover the cost) & offer the 50/50 risk-free pilot." },
  ],
  objections: [
    { obj: "\"We already use Practo / billing software.\"", reply: "\"Please keep using it! We don't touch your billing — we simply reply to new WhatsApp enquiries before they book and remind old patients.\"" },
    { obj: "\"My receptionist handles WhatsApp.\"", reply: "\"This supports her when she's busy with Doctor or after 8 PM — and it pauses immediately the second she replies manually.\"" },
    { obj: "\"Patients don't like robotic bots.\"", reply: "\"100% agree — ours writes short, natural Hinglish/English replies like a real assistant and passes straight to your desk.\"" },
    { obj: "\"₹15,000/month feels high.\"", reply: "\"Just 2 recovered treatments a month covers it. Plus you can start with our 50/50 pilot and pay the second half only after testing it live.\"" },
  ],
  closingLine: "If this brings back even 2–3 missed patients a month, it pays for itself. Want to start with the 50/50 pilot — pay half to set up in 3 days, and the rest only after your team tests it live?",
  weeklyRoutine: [
    { dow: 1, day: "Mon", time: "45 min", task: "Pull 15–20 busy clinics or gyms from Lead Generator and approve real numbers." },
    { dow: 2, day: "Tue", time: "30 min", task: "Send short personalized 2-way WhatsApp openers during quiet hours (1:30–2:30 PM)." },
    { dow: 3, day: "Wed", time: "60 min", task: "Follow up on replies + call front desk during lunch gap (1:30–2:30 PM)." },
    { dow: 4, day: "Thu", time: "45 min", task: "Run Day 3 / Day 7 friendly check-ins and confirm demo slots." },
    { dow: 5, day: "Fri", time: "90 min", task: "Host 2–3 live 10-min demos and send 50/50 pilot proposals." },
    { dow: 6, day: "Sat", time: "90 min", task: "Weekend demo calls + set up newly closed clinics/gyms." },
    { dow: 0, day: "Sun", time: "20 min", task: "Review CRM stages and plan next week's neighborhood." },
  ],
};

export const GYM_PLAYBOOK_REFERENCE = {
  ownerName: "Dhanvant Kumar",
  coreRule: "Don't sell 'software.' Talk about turning walk-in/Instagram trials into paid members and stopping monthly renewal drop-offs.",
  targetZones: ["Noida Sec 18/50/62", "Indirapuram", "Gurugram", "South Delhi", "Bengaluru", "Mumbai", "Pune"],
  whoToTarget: [
    { label: "Boutique & Mid-Size Gyms (150–600 members)", badge: "Target First", skip: false, note: "Active Instagram/Maps enquiries + recurring monthly & annual plans." },
    { label: "CrossFit, Pilates & Yoga Studios", badge: "High Value", skip: false, note: "High ticket memberships (₹3,000–₹8,000/mo); every missed trial hurts." },
    { label: "Very Low-Budget Gyms (₹500/mo fee)", badge: "Skip", skip: true, note: "Tight margins; manual tracking only." },
    { label: "National Franchises (Gold's / Cult Corporate)", badge: "Skip", skip: true, note: "Centralized corporate teams decide software." },
  ],
  leadSources: [
    { name: "Google Maps", tip: "Search 'gym / fitness studio [area]' — look for 4.2★+ and 100+ reviews." },
    { name: "Instagram & Meta Ads", tip: "Gyms running 'Free Trial / Transformation' ads lose half their leads to slow replies." },
    { name: "Local Walk-Ins & Referrals", tip: "Ask existing gym owners after Month 1 for 2 fellow studio owner intros." },
  ],
  timingWindows: [
    { channel: "WhatsApp", ist: "1:00–3:30 PM or 9:00–9:30 PM", goal: "Between morning & evening gym rush — owners/managers actually read." },
    { channel: "Phone Call", ist: "1:00–3:30 PM", goal: "Afternoon lull when coaches aren't actively taking morning/evening sessions." },
  ],
  cadence14Day: [
    { day: 1, channel: "WhatsApp", purpose: "Simple 2-way question asking how they handle trial leads & monthly renewals." },
    { day: 3, channel: "Call + WA", purpose: "Brief afternoon call or 1-line WhatsApp nudge." },
    { day: 7, channel: "WhatsApp", purpose: "Quick math: saving just 10–15 renewals a month covers the cost 5x over." },
    { day: 14, channel: "WhatsApp", purpose: "Friendly closing message leaving the door open." },
  ],
  discoveryQuestions: [
    { q: "When someone asks for gym fees on Instagram/WhatsApp at 9 PM, how fast do they get a reply?", pointsTo: "Tier 1 (Instant Trial Reply)" },
    { q: "After someone comes for a 1-day trial, who follows up with them on Day 3 & Day 7?", pointsTo: "Tier 2 (Trial Follow-Up)" },
    { q: "How many members don't renew simply because trainers got busy and forgot to ping them?", pointsTo: "Tier 2 (Renewal Engine)" },
  ],
  demoFlow10Min: [
    { slot: "0–2 min", doWhat: "Repeat what they shared (missed fee enquiries, trial drop-offs, or renewal chasing)." },
    { slot: "2–6 min", doWhat: "Show a live Hinglish WhatsApp chat booking a trial slot + auto-stopping once they join." },
    { slot: "6–10 min", doWhat: "Show how 10 saved renewals cover the plan easily, and offer the 50/50 3-day pilot." },
  ],
  objections: [
    { obj: "\"We already use gym billing software.\"", reply: "\"Keep it! Billing software tracks who paid — we handle automatic WhatsApp conversations with people who haven't joined or haven't renewed yet.\"" },
    { obj: "\"Trainers follow up with members manually.\"", reply: "\"Trainers should focus on coaching. This sends polite automated reminders and stops the moment a trainer or owner replies personally.\"" },
    { obj: "\"Does it feel like spam to members?\"", reply: "\"No — short, friendly Hinglish messages like a personal coach check-in, and they can stop anytime.\"" },
    { obj: "\"Seems expensive right now.\"", reply: "\"Saving just 4–5 quarterly renewals recovers the entire monthly fee. Start with our 50/50 pilot and pay the balance only after you see it working.\"" },
  ],
  closingLine: "If this saves just 10 renewals or converts 5 extra trial walk-ins next month, it pays for itself many times over. Shall we start the 50/50 pilot in 3 days?",
};

export const SAMPLE_MULTI_LEADS = [
  { name: "SmileCraft Dental Clinic", contact_person: "Dr. Ananya Rao", category: "Clinic", clinic_type: "growth_specialty", chairs_count: 4, phone: "9845098765", email: "care@smilecraft.in", city: "Noida Sec 50", google_rating: 4.6, review_count: 142, website: "", source: "Google Maps" },
  { name: "IronCore Fitness Studio", contact_person: "Rohit Sharma", category: "Gym", clinic_type: "growth_specialty", chairs_count: 3, phone: "9820112233", email: "owner@ironcore.in", city: "Indirapuram", google_rating: 4.5, review_count: 196, website: "", source: "Google Maps" },
];
