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
  TESTED: "2. Tested (Delay Logged)",
  CONTACTED: "3. Contacted",
  REPLIED_QUALIFIED: "4. Replied / Qualified",
  DEMO_BOOKED: "5. Demo Booked",
  PILOT_SENT: "6. Pilot Sent",
  CLOSED_WON: "7. Closed Won",
  LOST: "7b. Closed Lost (Revisit 60d)",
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
  "Mystery Shopped - Delay Logged",
  "Replied - Qualified Pain Point",
  "Booked 15-Min Live Demo",
  "Sent Pilot Proposal (50/50 Split)",
  "Receptionist Allied - Booked Doctor Slot",
  "Call Back Later (Quiet Window)",
  "No Answer / Chairside Busy",
  "Lost - Revisit in 60 Days",
  "Skipped - Not ICP (Solo / Corporate)",
] as const;

export const CLINIC_TYPES: Record<string, { label: string; action: string; skip: boolean; note: string }> = {
  growth_specialty: {
    label: "Growth / Specialty (2–5 chairs)",
    action: "Target First (Sweet Spot)",
    skip: false,
    note: "4.3★+, 80+ reviews, implants/RCT/aligners/crowns (₹10k–₹1.5L cases)",
  },
  multi_branch: {
    label: "Multi-Branch Boutique (2–6 branches)",
    action: "High-Ticket Target",
    skip: false,
    note: "High enquiry leakage between branches; MDS/dental couple owner",
  },
  dental_tourism: {
    label: "Dental Tourism Clinic",
    action: "High-Ticket Target",
    skip: false,
    note: "Goa/Kerala/Karnataka/Delhi NCR — NRI & international timezone leads",
  },
  budget_solo: {
    label: "Budget Solo (1 chair, ₹200–300)",
    action: "SKIP (Price-Sensitive)",
    skip: true,
    note: "Compares you to ₹399–₹999/mo basic apps",
  },
  corporate_chain: {
    label: "Large Corporate Chain (50+ loc)",
    action: "SKIP (In-House Tech)",
    skip: true,
    note: "Clove, Apollo Dental, Sabka Dentist — slow corporate approvals",
  },
};

export const MYSTERY_TIERS: Record<string, { label: string; badge: string; pitch: string }> = {
  TIER_1_HOT: {
    label: "Tier 1 (Hot)",
    badge: "Next day / 2+ hrs / No reply",
    pitch: "Message right away quoting exact delay as proof they lose after-hours leads.",
  },
  TIER_2_WARM: {
    label: "Tier 2 (Warm)",
    badge: "15 min – 2 hrs",
    pitch: "Pitch faster triage + 6-month patient recall & quote follow-ups.",
  },
  TIER_3_LOW: {
    label: "Tier 3 (Low)",
    badge: "Under 15 min",
    pitch: "Pitch Tier 2 backend revenue recovery (unfollowed quotes, cancellations, past-patient recalls).",
  },
  UNSET: {
    label: "Not Tested Yet",
    badge: "Send 3 PM & 8:30 PM test",
    pitch: "Send Mystery Shop WhatsApp twice (~3:00 PM chairside & ~8:30 PM closing).",
  },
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
    clinic: "After-hours WhatsApp enquiry leakage, unfollowed RCT/implant quotes & missed 6-month recalls",
    gym: "missed membership renewals, walk-in trial drop-offs & inactive members",
    restaurant: "missed table reservations, slow WhatsApp ordering & repeat diner drop-off",
    ca: "manual GST/ITR document chasing, deadline reminders & client onboarding chaos",
    lawyer: "unqualified consultation leads, manual case status pings & scheduling gaps",
    other: "slow enquiry response time & manual WhatsApp follow-ups",
  };

  return { score, painPoint: painByIndustry[ind] };
}

export function buildPlaybookScripts(input: {
  name: string;
  contactPerson?: string;
  city?: string;
  testDelayLabel?: string;
}) {
  const clinic = input.name || "[Clinic Name]";
  const docRaw = (input.contactPerson || "").trim().replace(/^dr\.?\s*/i, "");
  const doc = docRaw ? `Dr. ${docRaw}` : "Dr. [Doctor Name]";
  const area = (input.city || "").trim() || "[Area]";
  const delay = (input.testDelayLabel || "").trim() || "[X hours later / next morning]";

  return {
    mysteryTestMsg: "Hi, do you offer single-sitting RCT and dental implants? Looking for an evening appointment slot this week.",
    scriptA: `Hi ${doc} / ${clinic} team — this is Dhanvant. Quick heads-up: I sent a test patient enquiry on your WhatsApp around [3:00 PM / 8:30 PM] asking about an evening RCT slot, and the reply came ${delay}. Totally normal when staff is busy chairside—but high-ticket implant/RCT leads usually move to the next clinic on Google Maps within 15 minutes.\n\nWith the new Oct 2026 NDC rules tightening discount ads and before/after reels, fast replies + past-patient recalls are now the safest way to fill chairs. I recorded a 60-second demo using ${clinic}'s name showing how enquiries get captured in English/Hinglish in seconds—without replacing Practo or your current system.\n\nOkay if I send the short video here?`,
    scriptB: `Hi [Name / ma'am], Dhanvant here—I work with dental clinics in ${area} on reducing repeated WhatsApp enquiries while you're assisting Doctor chairside. Quick question, not a long pitch: when patients message after 8 PM or while you're inside with a patient, how do you usually catch up on those messages—next morning? [Listen & note frustration]\n\nGot it—that's exactly what we automate so messages get logged cleanly and pause the second you step in. When is the best 2-minute window to speak with ${doc}, around lunch (1:30–2:30 PM) or right before evening OPD (4:15–4:45 PM)?`,
    scriptC: `Hi ${doc}, Dhanvant here—I have just 30 seconds. I'm helping specialty clinics keep implant and RCT chairs full by capturing after-hours WhatsApp leads in under a minute and automatically following up on pending quotes and 6-month recalls—without changing your current software. Yesterday your WhatsApp took ${delay} to reply to a test slot enquiry. Worth a quick 15-minute screen-share this week so I can show you how it works live?`,
    scriptD: `Hi, I'm Dhanvant—I live nearby in ${area}. I noticed ${doc}'s clinic (${clinic}) has strong reviews on Google. I build simple WhatsApp follow-up and patient-recall systems for dental clinics so reception doesn't lose evening enquiries. Is the doctor free for 2 minutes, or could I leave this 1-page summary and follow up on WhatsApp?`,
    day3: `Hi ${doc}, just bubbling this up in case it got buried between patients. Want me to drop the 60-sec clip showing how past-patient recalls + instant WhatsApp replies work for ${clinic}?`,
    day5: `Quick thought—if ${clinic} has ~1,500 past patients and automated 6-month reminders bring back just 2–3% over 90 days, that's 30–45 booked visits with zero extra ad spend (compliant with NDC Oct 2026 rules). Happy to show the exact flow in 10–15 mins if useful.`,
    day7: `Hi ${doc} / reception team—quick friendly check-in. Open for a 15-min live WhatsApp demo on Thursday/Saturday at 1:45 PM or 4:30 PM?`,
    day14: `Hi ${doc}, I won't keep pinging you—timing probably isn't right. Whenever you want to automate after-hours WhatsApp enquiries or reactivate your old patient list, just reply 'DEMO' and I'll send a link. Wishing you a great week ahead!`,
  };
}

export function generateIcebreakers(
  lead: { name: string; contactPerson?: string; city: string; category: string; reviewCount: number; googleRating: number | null; testDelayLabel?: string },
  landingUrl: string,
  brandName: string
): { whatsapp: string; email: string } {
  const ind = normalizeIndustry(lead.category);
  const city = lead.city || "your area";
  const scripts = buildPlaybookScripts({
    name: lead.name,
    contactPerson: lead.contactPerson,
    city: lead.city,
    testDelayLabel: lead.testDelayLabel,
  });

  if (ind === "clinic") {
    return {
      whatsapp: scripts.scriptA,
      email: `Subject: Reducing after-hours enquiry delays & filling chairs at ${lead.name} (${city})\n\nHi ${lead.contactPerson || lead.name + " Team"},\n\nUnder the Oct 2026 NDC advisory restricting discount ads and before/after reels, specialty dental clinics get their safest ROI by replying to existing WhatsApp enquiries within seconds and recalling past patients.\n\nHappy to show a live 15-minute screen-share (Patient WhatsApp + Reception Google Sheet/Calendar) tailored to ${lead.name} without replacing Practo or your billing software.\n\nBest,\nDhanvant Kumar • ${brandName}`,
    };
  }

  return {
    whatsapp: `Hi ${lead.name} team! ${city} mein aapke ${lead.reviewCount} reviews dekhe. ${brandName} 60-second AI WhatsApp lead reply, follow-up & calendar booking automate karta hai (${landingUrl}).`,
    email: `Subject: Automating follow-ups & bookings at ${lead.name} (${city})\n\nHi ${lead.name} Team,\n\nWe help ${industryLabel(ind)} teams in ${city} eliminate manual WhatsApp chasing and missed bookings in 72 hours.\n\nBest,\nDhanvant Kumar • ${brandName}`,
  };
}

export const PLAYBOOK_TIERS: Record<
  string,
  { name: string; setupInr: number; setupRange: string; retainerInr: number; retainerRange: string; bestFor: string; deliverables: string[] }
> = {
  tier_1: {
    name: "Tier 1: Starter Lead Capture",
    setupInr: 12500,
    setupRange: "₹10,000 – ₹15,000",
    retainerInr: 7000,
    retainerRange: "₹6,000 – ₹8,000/mo",
    bestFor: "1–2 chair clinics getting steady WhatsApp enquiries",
    deliverables: [
      "24/7 Official WhatsApp AI Triage (English + Hinglish)",
      "Approved Clinic FAQ Replies (timings, fees, Google Maps pin, doctors)",
      "Instant Google Sheet Lead Logging + Reception Handover Alert",
      "Zero-Medical-Advice Emergency Escalation + Manual Staff Pause (bot_paused = TRUE)",
      "NDC Oct 2026 Safe Messaging & DPDP Instant STOP Opt-Out Guardrails",
    ],
  },
  tier_2: {
    name: "Tier 2: Recall & Chair-Filler (Best Seller)",
    setupInr: 25000,
    setupRange: "₹20,000 – ₹30,000 (50/50 Pilot Split)",
    retainerInr: 15000,
    retainerRange: "₹12,000 – ₹18,000/mo",
    bestFor: "2–5 chair specialty clinics with 1,000+ past patients",
    deliverables: [
      "Everything in Tier 1 (24/7 WhatsApp Triage, FAQ Sheet, Staff Pause & Pain Guardrails)",
      "Live Google Calendar / Chair Availability + Automated 24h & 2h Patient Reminders",
      "Last-Minute Cancellation Waitlist Filler & Automated Rescheduling",
      "Day 2 / Day 5 / Day 10 Pending RCT, Implant & Aligner Quote Follow-Ups",
      "6-Month & 12-Month Past-Patient Recall Engine + Neutral Review Link + Sunday 8 PM Owner KPI Summary",
    ],
  },
  tier_3: {
    name: "Tier 3: Full AI Front Desk",
    setupInr: 50000,
    setupRange: "₹40,000 – ₹60,000",
    retainerInr: 25000,
    retainerRange: "₹20,000 – ₹30,000/mo",
    bestFor: "High-volume implant/cosmetic & multi-branch boutique clinics",
    deliverables: [
      "Everything in Tier 2 (Full Recall, Waitlist, Pending Quote Drips & Calendar Sync)",
      "AI Voice Agent for Missed Phone Calls During Active Chairside Procedures",
      "Multi-Branch Routing & Full Enquiry-to-Revenue Attribution Dashboard",
      "Week-1 150–200 Past Patient Recall Campaign + 5-Test Staff Handover Sign-Off",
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

  if (ind === "clinic") {
    const splitHalf = Math.round(effectiveSetup / 2);
    return {
      tierKey,
      tierName: tier.name,
      scopeSummary: `${tier.name}: Revenue layer on top of your existing Practo Ray / Dentomate / Calendar setup—capturing after-hours enquiries in seconds, filling cancelled slots, and recalling dormant patients under Oct 2026 NDC rules.`,
      problemStatement: "High-ticket implant, RCT, and aligner leads message after 8 PM or during busy chairside hours and book elsewhere within 15 minutes, while ~1,500+ past patients never receive 6-month cleaning or pending crown recalls.",
      expectedRoi: "1,500 past patients x 3% conservative 90-day recall = ~45 visits; just 3–4 RCT/crown/implant cases (₹20k–₹40k each) = ₹60,000–₹1,60,000 recovered vs ₹" + effectiveSetup.toLocaleString("en-IN") + " one-time setup (zero extra ad spend).",
      deliverables: tier.deliverables,
      roadmap: [
        { phase: "Day 1–2", title: "Collect 4 Assets & Architecture", detail: "Gather FAQ sheet, dedicated WA API number, Calendar access, and 6–24 mo past patient CSV." },
        { phase: "Day 3–7", title: "Build + 5-Test Staff Handover", detail: "Verify (1) clean booking, (2) Hinglish triage, (3) pain escalation, (4) waitlist, (5) manual staff pause." },
        { phase: "Week 1+", title: "150–200 Recall Win & KPI Digest", detail: "Run controlled recall batch + launch automated Sunday 8 PM WhatsApp KPI summary." },
      ],
      termsText: `50/50 Low-Risk Pilot: ₹${splitHalf.toLocaleString("en-IN")} upfront to start setup, remaining ₹${splitHalf.toLocaleString("en-IN")} only after your receptionist signs off all 5 live handover tests (~10 days). Meta WhatsApp API charges billed directly to clinic's own card/Meta account. NDC Oct 2026 & DPDP compliant.`,
      items: [
        { title: `${tier.name} — One-Time Setup (50% Upfront / 50% After Handover)`, description: tier.bestFor, qty: 1, unit_price_inr: effectiveSetup },
        { title: "Monthly AI Automation & Recall Retainer", description: "After 30-day pilot sign-off: hosting, KPI summaries & ongoing tuning", qty: 1, unit_price_inr: effectiveRetainer },
      ],
    };
  }

  return {
    tierKey,
    tierName: tier.name,
    scopeSummary: "Custom AI WhatsApp Lead Qualifier, 60-Second Auto-Responder, Google Calendar Sync & Automated Multi-Touch Follow-Up Pipeline.",
    problemStatement: "Slow response times and inconsistent manual follow-ups cause high-intent leads to go cold while your team is busy serving customers.",
    expectedRoi: "Under 15-second lead response + 2x higher booking and reactivation rate.",
    deliverables: [
      "Custom AI WhatsApp & Web Enquiry Auto-Responder (< 15 sec reply)",
      "Automated Lead Scoring (1-10) & Pain-Point Tagging",
      "Day 1 / Day 3 / Day 5 / Day 7 / Day 14 Multi-Touch Drip Sequencer",
      "Google Calendar Meeting Sync & Automated Reminders",
      "Real-Time CRM Pipeline + Weekly KPI Scorecard",
    ],
    roadmap: [
      { phase: "Day 1", title: "Discovery & Architecture", detail: "Finalize WhatsApp templates, Hinglish/English tone, and connect Calendar/Sheets." },
      { phase: "Day 2", title: "AI & Workflow Build", detail: "Deploy custom workflows, CRM lead scoring, and reminder sequences." },
      { phase: "Day 3", title: "QA Testing & Go-Live", detail: "Run live handover checks with your staff and switch live." },
    ],
    termsText: "50/50 Pilot Split • 100% Client Ownership of Data & Templates • Meta WhatsApp API conversation charges billed at actuals.",
    items: [
      { title: "Custom AI Automation Architecture Setup", description: "End-to-end WhatsApp AI agent, CRM sync & follow-up flows", qty: 1, unit_price_inr: effectiveSetup },
      { title: "Monthly Managed AI Hosting & Optimization", description: "24/7 uptime monitoring, error alerts & KPI report", qty: 1, unit_price_inr: effectiveRetainer },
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
  coreRule: "Do not sell 'AI' or 'software.' Sell booked chairs, faster replies, and recovered patient revenue.",
  ndcHook: "In Oct 2026, the National Dental Commission (NDC) issued an advisory restricting before/after smile photos, patient testimonials, discount offers, and procedure reels. Fast replies + past-patient recalls are now a clinic's safest return.",
  targetZones: ["Noida Sec 18/50/62", "Indirapuram", "Gurugram", "South Delhi", "Bengaluru", "Mumbai", "Pune", "Hyderabad", "Chandigarh"],
  leadSources: [
    { name: "Google Maps (Best Free)", filter: "Search 'dental implant clinic [area]', 'orthodontist [area]', 'clear aligners [area]' — 4.3+ stars, 80+ reviews, WA listed.", signal: "Active reviews, multiple doctors listed", save: "Clinic, Doctor, Phone/WA, Area, Rating, Reviews" },
    { name: "Meta Ad Library", filter: "Search dental clinic, implants, aligners, smile design -> India & Active Ads.", signal: "Already paying for Click-to-WhatsApp ads; delays waste ad spend daily", save: "Ad angle, WA/form link, phone" },
    { name: "Practo", filter: "City/locality + Dentist / Implantologist / Orthodontist -> ₹500–₹1,000+ fee, multi-doctor profiles.", signal: "Comfort paying for online presence", save: "Clinic, specialization, address, hours" },
    { name: "Instagram", filter: "Hashtags #noidadentist, #delhidentist, #dentalimplantsindia -> check bio WA links.", signal: "Actively hunting new patients", save: "Handle, bio WA link, engagement" },
    { name: "Warm Referrals / Labs", filter: "Ask pilot clients after Week 3 for 2 dentist friend intros; partner with dental labs/pharma reps.", signal: "Pre-built trust; fastest conversion", save: "Referring contact, clinic, best time" },
  ],
  timingWindows: [
    { channel: "WhatsApp (Primary)", ist: "1:30–2:30 PM or 9:00–9:30 PM", goal: "Point out reply gap + ask permission for 60-sec demo clip" },
    { channel: "Cold Call", ist: "1:30–2:30 PM (lunch) or 4:15–4:45 PM (pre-OPD)", goal: "Befriend receptionist + lock 15-min doctor demo (never call during peak rush)" },
    { channel: "Walk-In (Local Only)", ist: "1:30–2:30 PM (no patients waiting)", goal: "Hand 1-page summary / show 60-sec phone demo; book later call" },
    { channel: "IG DM / Email Backup", ist: "9:00–10:00 AM", goal: "Backup nudge if WhatsApp unanswered after Day 3" },
  ],
  cadence14Day: [
    { day: 1, channel: "WhatsApp", purpose: "Send Mystery Shop opener (Script A); ask permission for 60-sec demo clip" },
    { day: 3, channel: "Call + WhatsApp", purpose: "Brief lunch-hour call; drop 60-sec clip or short reminder" },
    { day: 5, channel: "WhatsApp", purpose: "Share 1 quick ROI line (~1,500 past patients * 3% recall = 30–45 booked visits)" },
    { day: 7, channel: "Call", purpose: "Friendly receptionist check-in + offer 2 specific 15-min demo times" },
    { day: 14, channel: "WhatsApp", purpose: "Polite breakup note leaving the door open ('reply DEMO')" },
  ],
  discoveryQuestions: [
    { q: "Roughly how many WhatsApp/call enquiries come in per week—and how many after 8 PM?", leak: "After-hours / chairside lead leakage", pointsTo: "Tier 1 (WhatsApp Triage)" },
    { q: "When you give a ₹30k–₹1L implant or aligner quote and the patient says 'I'll think about it,' who follows up on Day 3 and Day 7?", leak: "Lost high-margin pending quotes", pointsTo: "Tier 2 (Quote Follow-Up)" },
    { q: "How many past patients sit in your records who haven't been called for their 6-month cleaning or pending crown?", leak: "Dormant patient database", pointsTo: "Tier 2 (Recall Engine)" },
    { q: "How often does a 1-hour RCT or implant slot cancel at the last minute and sit empty?", leak: "No-show & cancellation losses", pointsTo: "Tier 2 (Waitlist Filler)" },
    { q: "Which software do you use right now—Practo Ray, Google Calendar, or a register?", leak: "Integration path & fear of switching", pointsTo: "Confirm zero disruption" },
  ],
  demoFlow15Min: [
    { slot: "0–2 min", doWhat: "Repeat the doctor's top 2 leaks from discovery verbatim ('evening enquiries + unfollowed aligner quotes').", goal: "Keep attention high" },
    { slot: "2–7 min", doWhat: "Live Unscripted Test (Patient WhatsApp left + Reception Google Sheet right): Doctor types 'Kal shaam RCT slot mil sakta hai kya?' + pain test 'severe swelling, which tablet?'.", goal: "Prove real-life speed & safety" },
    { slot: "7–11 min", doWhat: "Show 1-Line ROI Math: ~1,500 past patients x 3% = ~45 visits -> 3–4 RCT/implants = ₹60k–₹1.6L recovered vs ₹25k setup.", goal: "Shift from expense to return" },
    { slot: "11–15 min", doWhat: "Present Tier 2 as default, explain 50/50 split pilot (₹12,500 now + ₹12,500 after 5 live checks), lock start date.", goal: "Close cleanly without lingering" },
  ],
  objections: [
    { obj: "\"I already pay ₹1,000/mo for Practo Ray / Dentomate.\"", reply: "\"Please keep it—we don't touch your billing or charting. Practo sends basic reminders after a booking; we capture leads before they book and follow up on old patients and pending quotes.\"" },
    { obj: "\"My receptionist already manages WhatsApp.\"", reply: "\"She does great when free—this covers the gap when she's assisting you chairside or at 9:30 PM. It also pauses the second she replies manually, so she stays in full control.\"" },
    { obj: "\"Patients want a real human, not a robotic bot.\"", reply: "\"Agreed—rigid menu bots frustrate people. Ours replies naturally in short Hinglish/English, asks just 1–2 booking details, and hands straight over to your desk.\"" },
    { obj: "\"₹15,000/month feels expensive.\"", reply: "\"Compare it to one implant or two RCT + crown cases—recovering just one or two missed patients a month covers it. If you prefer, start with the Tier 1 pilot for 30 days and decide based on actual bookings.\"" },
    { obj: "\"Is automated WhatsApp allowed under NDC & privacy rules?\"", reply: "\"Yes, when set up cleanly. The Oct 2026 NDC advisory targets discount ads, superlatives, and testimonials—not normal appointment replies or checkup recalls. We also add explicit patient opt-in, instant STOP opt-out, and zero medical advice rules.\"" },
    { obj: "\"Just send me the details on WhatsApp.\"", reply: "\"Sure—sending a 1-page summary and 60-sec video right now. Just so I send the right pricing: are evening enquiries or old patient follow-ups the bigger headache right now?\"" },
  ],
  closingLine: "If this recovers even 2 pending cases or cancels out a few empty chair slots next month, it pays for itself. Want to start with the 50/50 split pilot on Tier 2—₹12,500 today to start setup, and the remaining ₹12,500 only after your receptionist tests and approves all 5 live checks in about 10 days?",
  guardrails: [
    { title: "Zero Medical Advice", rule: "If patient mentions severe pain, swelling, bleeding, prescriptions, or complaint -> bypass AI, send polite escalation, set bot_paused = TRUE, alert staff." },
    { title: "Instant Human Takeover", rule: "Whenever staff replies manually in WhatsApp, pause automation on that thread so bot never talks over staff." },
    { title: "NDC Oct 2026 Safe Messaging", rule: "Never put discount blasts ('50% off'), 'Best dentist' claims, '100% painless' promises, or reposted reviews/before-after photos inside automated templates." },
    { title: "Consent & Opt-Outs (DPDP Act)", rule: "Log explicit opt-in consent for checkup recalls, collect minimal booking data only, and halt all outbound immediately on STOP / Unsubscribe." },
  ],
  weeklyRoutine: [
    { dow: 1, day: "Mon", time: "45 min", task: "Scrape 15–20 specialty clinics (2–5 chairs, 4.3★+, 80+ reviews) from Google Maps / Meta Ad Library." },
    { dow: 2, day: "Tue", time: "30 min", task: "Run 3:00 PM & 8:30 PM WhatsApp Mystery Shop tests; log exact reply delays & Tier 1/2/3 priority." },
    { dow: 3, day: "Wed", time: "60 min", task: "Send Script A WhatsApp openers to slow responders + make lunch-gap calls (1:30–2:30 PM)." },
    { dow: 4, day: "Thu", time: "45 min", task: "Run Day 3 / 5 / 7 / 14 follow-ups and book 15-min live demos." },
    { dow: 5, day: "Fri", time: "90 min (Fri–Sat)", task: "Deliver 2–3 live 15-min WhatsApp+Sheet demos, send 50/50 split pilot proposals, run onboarding." },
    { dow: 6, day: "Sat", time: "90 min (Fri–Sat)", task: "Deliver weekend 15-min live demos, run 5-test staff handovers, trigger Week-1 recall batches." },
    { dow: 0, day: "Sun", time: "20 min", task: "Review CRM stages, check automated Sunday 8 PM client KPI summaries, prep Monday's batch." },
  ],
  benchmarks30Day: [
    { stage: "Clinics Scraped & Mystery-Shopped", target: 60, note: "15–20/wk across affluent zones" },
    { stage: "Slow Responders Contacted", target: 38, note: "~60–65% qualify (35–40 clinics)" },
    { stage: "Live 15-Min Demos Booked", target: 9, note: "~20–25% of contacted (8–10 demos)" },
    { stage: "Paid 50/50 Pilots Closed", target: 3, note: "~25–30% demo-to-pilot (2–3 clinics)" },
  ],
};

export const SAMPLE_MULTI_LEADS = [
  { name: "CloveCare Dental Implant Studio", contact_person: "Dr. Ananya Rao", category: "Clinic", clinic_type: "growth_specialty", chairs_count: 4, phone: "9845098765", email: "care@clovecaredental.in", city: "Noida Sec 50", google_rating: 4.6, review_count: 142, website: "", source: "Google Maps" },
  { name: "Aesthetica Aligners & Ortho", contact_person: "Dr. Vikram & Dr. Neha Mehta", category: "Clinic", clinic_type: "multi_branch", chairs_count: 5, phone: "9811223344", email: "hello@aestheticadental.in", city: "Gurugram DLF Ph-4", google_rating: 4.7, review_count: 215, website: "", source: "Meta Ad Library" },
  { name: "SouthDelhi Endodontics & RCT", contact_person: "Dr. Siddharth Kapur", category: "Clinic", clinic_type: "growth_specialty", chairs_count: 3, phone: "9876501234", email: "drkapur@sdendo.in", city: "South Delhi GK-1", google_rating: 4.5, review_count: 118, website: "https://practo.com", source: "Practo" },
  { name: "Goa Coastal Dental Tourism", contact_person: "Dr. Rohan Deshmukh", category: "Clinic", clinic_type: "dental_tourism", chairs_count: 4, phone: "9820112233", email: "care@goacoastaldental.in", city: "Panjim, Goa", google_rating: 4.8, review_count: 186, website: "", source: "Instagram" },
];
