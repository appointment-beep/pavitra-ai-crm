/** PavitraAI CRM helpers: multi-industry scoring, Hinglish outreach, quotes, Google Calendar & n8n JSONs. */

export const CRM_STAGES = [
  "NEW",
  "ATTEMPTED",
  "CONNECTED",
  "DEMO_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "CLOSED_WON",
  "LOST",
] as const;

export const CALL_DISPOSITIONS = [
  "Interested - Wants Proposal",
  "Meeting / Demo Scheduled",
  "Call Back Later",
  "No Answer / Busy",
  "Not Interested",
  "Invalid / Wrong Number",
] as const;

export const INDUSTRIES = ["clinic", "gym", "restaurant", "ca", "lawyer", "other"] as const;
export type IndustrySlug = (typeof INDUSTRIES)[number];

export const OUTREACH_HALT_STAGES = new Set<string>([
  "DEMO_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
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
}): { score: number; painPoint: string } {
  const ind = normalizeIndustry(input.category);
  let score = ind === "other" ? 1 : 2;

  if (input.reviewCount >= 150) score += 3;
  else if (input.reviewCount >= 50) score += 2;
  else if (input.reviewCount >= 15) score += 1;

  if (input.googleRating === null || Number.isNaN(input.googleRating)) score += 2;
  else if (input.googleRating < 4.1) score += 3;
  else if (input.googleRating <= 4.5) score += 2;
  else score += 1;

  const site = String(input.website || "").trim().toLowerCase();
  const weakWeb = !site || ["instagram.com", "facebook.com", "justdial.com", "linktr.ee"].some((h) => site.includes(h));
  if (weakWeb) score += 2;

  score = Math.max(1, Math.min(10, score));

  const painByIndustry: Record<IndustrySlug, string> = {
    clinic: "appointment no-shows, 6-month recalls & uncaptured patient reviews",
    gym: "missed membership renewals, walk-in trial drop-offs & inactive members",
    restaurant: "missed table reservations, slow WhatsApp ordering & repeat diner drop-off",
    ca: "manual GST/ITR document chasing, deadline reminders & client onboarding chaos",
    lawyer: "unqualified consultation leads, manual case status pings & scheduling gaps",
    other: "slow enquiry response time & manual WhatsApp follow-ups",
  };

  return { score, painPoint: painByIndustry[ind] };
}

export function generateIcebreakers(
  lead: { name: string; city: string; category: string; reviewCount: number; googleRating: number | null },
  landingUrl: string,
  brandName: string
): { whatsapp: string; email: string } {
  const ind = normalizeIndustry(lead.category);
  const city = lead.city || "your city";
  const ratingNote = lead.googleRating ? `${lead.googleRating} rating` : "Google profile";

  const openers: Record<IndustrySlug, string> = {
    clinic: `Namaste ${lead.name} team! ${city} mein aapke ${lead.reviewCount} reviews (${ratingNote}) dekhe. Busy clinics mein 15-20% patients appointment miss karte hain. ${brandName} 72 hours mein zero-staff WhatsApp Reminder + Google Review AI setup karta hai. Live demo dekhein: ${landingUrl}`,
    gym: `Hi ${lead.name} team! ${city} mein aapka ${ratingNote} (${lead.reviewCount} reviews) zabardast hai. Har month kitne renewals sirf timely WhatsApp follow-up na jaane se miss hote hain? ${brandName} 100% automated Renewal + Trial Follow-up AI setup karta hai. Demo: ${landingUrl}`,
    restaurant: `Hi ${lead.name} team! ${city} mein aapke ${lead.reviewCount}+ reviews dekhe! Weekend rush mein missed calls & table/order enquiries automate karne ke liye ${brandName} WhatsApp AI Concierge + Review Booster deploy karta hai. Live demo: ${landingUrl}`,
    ca: `Namaste ${lead.name} team! Tax/GST season mein clients se documents chase karne mein staff ke hours waste hote hain. ${brandName} CA firms ke liye Automated WhatsApp Document Collector + Deadline Bot setup karta hai. Details: ${landingUrl}`,
    lawyer: `Namaste ${lead.name} team! ${brandName} law firms ke liye 24/7 AI WhatsApp Client Intake & Consultation Scheduler deploy karta hai taaki aap sirf qualified matters par call lein. Preview: ${landingUrl}`,
    other: `Hi ${lead.name} team! ${city} mein aapka business dekha. ${brandName} 60-second AI WhatsApp lead reply, follow-up & calendar booking automate karta hai. Live preview: ${landingUrl}`,
  };

  return {
    whatsapp: openers[ind],
    email: `Subject: Automating follow-ups & bookings at ${lead.name} (${city})\n\nHi ${lead.name} Team,\n\nWe help ${industryLabel(ind)} teams in ${city} eliminate manual WhatsApp chasing and missed bookings in 72 hours.\n\nPreview how ${brandName} works: ${landingUrl}\n\nBest,\n${brandName}`,
  };
}

export function defaultProposalBlueprint(
  category: string,
  setupFeeInr: number,
  retainerInr: number
): {
  scopeSummary: string;
  problemStatement: string;
  expectedRoi: string;
  deliverables: string[];
  roadmap: Array<{ phase: string; title: string; detail: string }>;
  termsText: string;
  items: Array<{ title: string; description: string; qty: number; unit_price_inr: number }>;
} {
  const ind = normalizeIndustry(category);
  const scopes: Record<
    IndustrySlug,
    { scope: string; problem: string; roi: string; coreTitle: string; coreDesc: string; deliverables: string[] }
  > = {
    clinic: {
      scope: "End-to-end WhatsApp Appointment Confirmation, 24h/2h No-Show Prevention, 6-Month Patient Recall & Automated Google Review Booster.",
      problem: "Busy reception teams lose 15-22% of daily chair capacity to last-minute no-shows, unconfirmed bookings, and forgotten 6-month scaling/follow-up recalls.",
      roi: "50-65% reduction in appointment no-shows + 15-25 new 5-star Google Reviews within 45 days.",
      coreTitle: "Clinic AI WhatsApp & Review Workflow Setup",
      coreDesc: "Appointment reminders, smart rescheduling & 5-star review routing",
      deliverables: [
        "24/7 AI WhatsApp Enquiry & Appointment Booking Concierge (English + Hinglish)",
        "Automated 24-Hour & 2-Hour Patient Confirmation + 1-Tap Rescheduling",
        "6-Month Preventive Scaling / Ortho / Post-Treatment Follow-Up Drip",
        "Smart Google Review Filter (happy patients routed to Google Maps; feedback captured privately)",
        "Live Google Calendar + Google Sheets + PavitraAI CRM Sync",
      ],
    },
    gym: {
      scope: "Automated Membership Renewal Reminders (7d/2d/expiry), Walk-In Trial Drip Sequence & 14-Day Absentee Win-Back Automation.",
      problem: "Trainers focus on the floor while 12-18% of monthly renewals and walk-in trial prospects drop off due to delayed or forgotten WhatsApp follow-ups.",
      roi: "10-20 recovered renewals per month + 30+ staff hours saved from manual fee chasing.",
      coreTitle: "Gym Renewal & Trial Follow-Up AI Engine",
      coreDesc: "Automated member retention, trial follow-ups & reactivation bots",
      deliverables: [
        "Instant Walk-In & Meta Ad Lead Reply Bot (< 15 seconds WhatsApp response)",
        "Automated Day 1, Day 3 & Day 7 Trial-to-Paid Conversion Drip",
        "7-Day, 2-Day & Expiry Date Membership Renewal Reminder Flows",
        "14-Day Absentee Member Check-In & Win-Back Campaign Engine",
        "Google Sheets Member Tracker + Monthly Performance Scorecard",
      ],
    },
    restaurant: {
      scope: "24/7 WhatsApp Table Reservation Concierge, Menu/Catering Enquiry Bot, Post-Dining Feedback Filter & Repeat Offer Broadcasts.",
      problem: "Peak dinner & weekend rush causes missed reservation calls, slow catering replies, and zero systematic capture of happy diners onto Google Reviews.",
      roi: "Zero missed table/catering enquiries + 3x higher repeat weekend dining visits.",
      coreTitle: "Restaurant AI Table & Repeat Diner Bot",
      coreDesc: "Instant reservation replies, catering capture & Google review automation",
      deliverables: [
        "24/7 WhatsApp Table Reservation & Group/Catering Quote Assistant",
        "Automated Booking Confirmation + 2-Hour Dining Reminder",
        "Post-Visit Feedback Capture & 5-Star Google Maps Review Booster",
        "VIP Birthday/Anniversary & Weekday Offer Reactivation Flows",
        "Google Sheets Guest Database + Live CRM Dashboard Sync",
      ],
    },
    ca: {
      scope: "Automated Monthly GST/ITR Document Checklist Chaser on WhatsApp, Client Onboarding Portal & Deadline Alert Workflows.",
      problem: "CA staff spend 35-50 hours every month manually calling and WhatsApping clients for GSTR-1/3B bills, bank statements, and ITR proofs.",
      roi: "40+ partner/staff hours saved monthly + 100% on-time filing compliance tracking.",
      coreTitle: "CA Firm Document Chaser & Compliance Bot",
      coreDesc: "Automated WhatsApp document reminders & Google Drive/Sheet tracking",
      deliverables: [
        "Scheduled Monthly GST (GSTR-1 / 3B) & TDS WhatsApp Document Chaser",
        "Client-Wise Pending Checklist Tracker Synced to Google Sheets",
        "Automated Deadline Escalation Alerts for Non-Responsive Clients",
        "New Retainer Client Onboarding & KYC Collection Workflow",
        "Partner Daily Summary Digest + Audit-Ready Activity Logs",
      ],
    },
    lawyer: {
      scope: "24/7 AI Legal Intake Assistant on WhatsApp, Case Type Qualification, Google Calendar Consultation Booking & Automated Case Status Updates.",
      problem: "Advocates waste billable hours filtering unqualified calls while serious high-value legal consultations slip during court appearances.",
      roi: "100% pre-qualified consultation calls + zero double-booked court/client calendars.",
      coreTitle: "Law Firm AI Client Intake & Booking Agent",
      coreDesc: "Lead qualification, consultation scheduling & pre-call brief generation",
      deliverables: [
        "24/7 AI Legal Intake Bot (captures matter type, city, urgency & documents)",
        "Automated Lead Scoring & Instant Pre-Call Case Brief Summary",
        "Direct Google Calendar Consultation Booking + Reminder Sequence",
        "Automated Client Case Milestone & Hearing Date Notifications",
        "Private CRM Pipeline & Secure Google Sheets Matter Log",
      ],
    },
    other: {
      scope: "Custom AI WhatsApp Lead Qualifier, 60-Second Auto-Responder, Google Calendar Sync & Automated Day 1/3/7 Follow-Up Pipeline.",
      problem: "Slow response times and inconsistent manual follow-ups cause high-intent leads to go cold before your team even speaks to them.",
      roi: "Under 15-second lead response + 2x higher demo/consultation booking rate.",
      coreTitle: "Custom AI Automation Architecture Setup",
      coreDesc: "End-to-end WhatsApp AI agent, CRM sync & automated follow-up flows",
      deliverables: [
        "Custom AI WhatsApp & Web Enquiry Auto-Responder (< 15 sec reply)",
        "Automated Lead Scoring (1-10) & Pain-Point Tagging",
        "Day 1 / Day 3 / Day 7 Multi-Touch Follow-Up Drip Sequencer",
        "Google Calendar Meeting Sync & Automated Reminders",
        "Real-Time CRM Pipeline + Monthly ROI Scorecard",
      ],
    },
  };

  const cfg = scopes[ind];
  return {
    scopeSummary: cfg.scope,
    problemStatement: cfg.problem,
    expectedRoi: cfg.roi,
    deliverables: cfg.deliverables,
    roadmap: [
      { phase: "Day 1", title: "Discovery & Architecture", detail: "Finalize WhatsApp templates, brand tone (Hinglish/English), and connect Google Calendar/Sheets." },
      { phase: "Day 2", title: "AI & Workflow Build", detail: "Deploy custom n8n workflows, CRM lead scoring, reminder sequences, and failure alerts." },
      { phase: "Day 3", title: "QA Testing & Go-Live", detail: "Run live end-to-end simulation with your team, verify message delivery, and switch live." },
    ],
    termsText: "72-Hour Remote Go-Live SLA • 14 Days Post-Launch Prompt & Flow Tuning Included • 100% Client Ownership of Data & Templates • Cancel Retainer Anytime with 15 Days Notice.",
    items: [
      { title: cfg.coreTitle, description: cfg.coreDesc, qty: 1, unit_price_inr: setupFeeInr },
      { title: "CRM, Google Calendar & Sheets Integration", description: "Real-time lead tracking, call dispositions, meeting cards & CSV sync", qty: 1, unit_price_inr: 0 },
      { title: "Monthly Managed AI Hosting & Optimization", description: "24/7 uptime monitoring, error alerts, prompt tuning & ROI report", qty: 1, unit_price_inr: retainerInr },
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

export const SAMPLE_MULTI_LEADS = [
  { name: "SmileCraft Dental Studio", contact_person: "Dr. Ananya Rao", category: "Clinic", phone: "9845098765", email: "care@smilecraft.in", city: "Bengaluru", google_rating: 4.1, review_count: 142, website: "", source: "Google Maps" },
  { name: "IronCore Fitness Arena", contact_person: "Rohit Sharma", category: "Gym", phone: "9820112233", email: "owner@ironcore.in", city: "Mumbai", google_rating: 3.9, review_count: 196, website: "", source: "Google Maps" },
  { name: "SpiceRoute Bistro & Café", contact_person: "Kabir Mehta", category: "Restaurant", phone: "9811223344", email: "hello@spiceroute.in", city: "Pune", google_rating: 4.3, review_count: 320, website: "https://instagram.com/spiceroute", source: "Meta Ads" },
  { name: "Verma & Associates CA", contact_person: "CA Rajesh Verma", category: "CA", phone: "9876501234", email: "rajesh@vermaco.in", city: "Delhi", google_rating: 4.4, review_count: 58, website: "https://vermaco.in", source: "LinkedIn" },
  { name: "LexBridge Legal Partners", contact_person: "Adv. Meera Nair", category: "Lawyer", phone: "9900112244", email: "meera@lexbridge.in", city: "Hyderabad", google_rating: 4.2, review_count: 44, website: "", source: "Referral" },
];
