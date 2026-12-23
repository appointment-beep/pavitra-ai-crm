/** PavitraAI Cloudflare Worker: Auth, Public Landing APIs, Full CRM APIs, Hosted Proposals & Cron Triggers. */

import {
  buildSessionCookie,
  createSessionToken,
  getCookie,
  SESSION_COOKIE_NAME,
  timingSafeMatch,
  verifySessionToken,
} from "./auth";
import { handleDemoRequest } from "./demos";
import { isValidRealIndianPhone, scrapeLeadsForLocation } from "./scraper";
import {
  buildClientN8nWorkflow,
  buildGoogleCalendarUrl,
  buildLeadInsights,
  buildPlaybookScripts,
  CALL_DISPOSITIONS,
  classifyMysteryDelay,
  CLINIC_TYPES,
  CRM_STAGES,
  currentIstYm,
  defaultProposalBlueprint,
  formatStoredPhones,
  generateIcebreakers,
  GYM_PLAYBOOK_REFERENCE,
  industryLabel,
  MYSTERY_TIERS,
  normalizeIndianPhone,
  normalizeIndustry,
  normalizeStage,
  nowIstIso,
  OUTREACH_HALT_STAGES,
  parseCsvRows,
  parseIndianPhones,
  PLAYBOOK_REFERENCE,
  PLAYBOOK_TIERS,
  rowsToCsv,
  SAMPLE_MULTI_LEADS,
  scoreLead,
  slugify,
  STAGE_LABELS,
  todayIstYmd,
} from "./helpers";

interface SettingsRow {
  brand_name: string;
  tagline: string;
  admin_phone: string;
  admin_email: string;
  default_setup_fee_inr: number;
  default_monthly_retainer_inr: number;
  cal_booking_url: string;
  n8n_inbound_webhook_url: string;
  n8n_outreach_webhook_url: string;
  n8n_meeting_webhook_url: string;
  n8n_proposal_webhook_url: string;
  n8n_digest_webhook_url: string;
  google_sheet_sync_url: string;
  whatsapp_provider: string;
  whatsapp_phone_number_id: string;
  ai_language_mode: string;
  ai_model_name: string;
  email_webhook_url: string;
  slack_telegram_webhook_url: string;
  google_places_api_key: string;
  serper_api_key: string;
}

interface LeadRow {
  lead_id: string;
  name: string;
  contact_person: string;
  category: string;
  clinic_type: string;
  chairs_count: number;
  phone: string;
  email: string;
  city: string;
  source: string;
  google_rating: number | null;
  review_count: number;
  website: string;
  score: number;
  pain_point: string;
  automation_gaps?: string;
  recommended_ai_offer?: string;
  qualification_reason?: string;
  test_delay_label: string;
  mystery_tier: string;
  mystery_shop_at: string;
  icebreaker_whatsapp: string;
  icebreaker_email: string;
  status: string;
  last_disposition: string;
  next_followup_at: string;
  followup_stage: number;
  lost_reason: string;
  revisit_at: string;
  notes: string;
  created_at: string;
  updated_at: string;
  last_called_at: string | null;
  closed_at: string | null;
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extraHeaders },
  });
}

function err(message: string, status = 400): Response {
  return json({ error: true, detail: message }, status);
}

function getSecret(env: Env, key: string): string {
  return (env as unknown as Record<string, string | undefined>)[key] || "";
}

async function readSettings(db: D1Database): Promise<SettingsRow> {
  const row = await db.prepare("SELECT * FROM agency_settings WHERE id = 1").first<SettingsRow>();
  if (row) {
    return {
      ...row,
      whatsapp_provider: row.whatsapp_provider || "meta_cloud_api",
      whatsapp_phone_number_id: row.whatsapp_phone_number_id || "",
      ai_language_mode: row.ai_language_mode || "hinglish_english",
      ai_model_name: row.ai_model_name || "gemini-2.5-flash",
      email_webhook_url: row.email_webhook_url || "",
      slack_telegram_webhook_url: row.slack_telegram_webhook_url || "",
      google_places_api_key: row.google_places_api_key || "",
      serper_api_key: row.serper_api_key || "",
    };
  }
  return {
    brand_name: "PavitraAI",
    tagline: "Your Business, On Autopilot",
    admin_phone: "+919800000000",
    admin_email: "admin@pavitraai.in",
    default_setup_fee_inr: 25000,
    default_monthly_retainer_inr: 15000,
    cal_booking_url: "https://cal.com/pavitraai/audit",
    n8n_inbound_webhook_url: "",
    n8n_outreach_webhook_url: "",
    n8n_meeting_webhook_url: "",
    n8n_proposal_webhook_url: "",
    n8n_digest_webhook_url: "",
    google_sheet_sync_url: "",
    whatsapp_provider: "meta_cloud_api",
    whatsapp_phone_number_id: "",
    ai_language_mode: "hinglish_english",
    ai_model_name: "gemini-2.5-flash",
    email_webhook_url: "",
    slack_telegram_webhook_url: "",
    google_places_api_key: "",
    serper_api_key: "",
  };
}

async function logWebhook(
  db: D1Database,
  eventType: string,
  status: "ok" | "failed" | "dry_run",
  target: string,
  details: string,
  clientName = ""
): Promise<void> {
  await db
    .prepare("INSERT INTO webhook_events (event_type, status, target, client_name, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(eventType, status, target, clientName, details, nowIstIso())
    .run();
}

async function dispatchWebhook(
  env: Env,
  url: string,
  eventType: string,
  payload: Record<string, unknown>,
  clientName = ""
): Promise<"sent" | "dry_run" | "failed"> {
  if (!url) {
    await logWebhook(env.DB, eventType, "dry_run", "unconfigured_webhook", `Ready: ${eventType}`, clientName);
    return "dry_run";
  }
  const secret = getSecret(env, "N8N_WEBHOOK_SECRET");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret) headers["X-Webhook-Secret"] = secret;

  try {
    const resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    await logWebhook(env.DB, eventType, "ok", url, `HTTP ${resp.status}`, clientName);
    return "sent";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(JSON.stringify({ message: "webhook dispatch failed", eventType, error: msg }));
    await logWebhook(env.DB, eventType, "failed", url, msg, clientName);
    return "failed";
  }
}

function withLeadInsights(lead: LeadRow): LeadRow {
  if (lead.automation_gaps && lead.recommended_ai_offer && lead.qualification_reason) return lead;
  const gen = buildLeadInsights({
    name: lead.name,
    category: lead.category,
    clinicType: lead.clinic_type,
    chairsCount: lead.chairs_count,
    googleRating: lead.google_rating,
    reviewCount: lead.review_count,
    website: lead.website,
    score: lead.score,
    city: lead.city,
  });
  return {
    ...lead,
    automation_gaps: lead.automation_gaps || gen.automation_gaps,
    recommended_ai_offer: lead.recommended_ai_offer || gen.recommended_ai_offer,
    qualification_reason: lead.qualification_reason || gen.qualification_reason,
  };
}

async function upsertLead(
  db: D1Database,
  input: {
    name: string;
    contactPerson?: string;
    category: string;
    clinicType?: string;
    chairsCount?: number;
    phone: string;
    email?: string;
    city?: string;
    source?: string;
    googleRating?: number | null;
    reviewCount?: number;
    website?: string;
    score?: number;
    painPoint?: string;
    automationGaps?: string;
    recommendedAiOffer?: string;
    qualificationReason?: string;
    testDelayLabel?: string;
    mysteryTier?: string;
    mysteryShopAt?: string;
    icebreakerWhatsapp?: string;
    icebreakerEmail?: string;
    notes?: string;
    nextFollowupAt?: string;
    status?: string;
  }
): Promise<{ lead: LeadRow; created: boolean }> {
  const normPhones = parseIndianPhones(input.phone);
  const storedPhone = normPhones.join(" | ") || normalizeIndianPhone(input.phone);
  const primaryPhone = normPhones[0] || storedPhone;
  const existing = await db
    .prepare("SELECT * FROM leads WHERE phone = ? OR phone = ? OR phone LIKE ? LIMIT 1")
    .bind(storedPhone, primaryPhone, `%${primaryPhone}%`)
    .first<LeadRow>();
  const ts = nowIstIso();
  const computedInsights = buildLeadInsights({
    name: input.name,
    category: input.category,
    clinicType: input.clinicType,
    chairsCount: input.chairsCount,
    googleRating: input.googleRating,
    reviewCount: input.reviewCount,
    website: input.website,
    score: input.score,
    city: input.city,
  });
  const automationGaps = input.automationGaps || computedInsights.automation_gaps;
  const recommendedAiOffer = input.recommendedAiOffer || computedInsights.recommended_ai_offer;
  const qualificationReason = input.qualificationReason || computedInsights.qualification_reason;

  if (existing) {
    await db
      .prepare(
        `UPDATE leads SET
          phone = COALESCE(NULLIF(?, ''), phone),
          name = COALESCE(NULLIF(?, ''), name),
          contact_person = COALESCE(NULLIF(?, ''), contact_person),
          category = COALESCE(NULLIF(?, ''), category),
          email = COALESCE(NULLIF(?, ''), email),
          city = COALESCE(NULLIF(?, ''), city),
          source = COALESCE(NULLIF(?, ''), source),
          google_rating = COALESCE(?, google_rating),
          review_count = CASE WHEN ? > 0 THEN ? ELSE review_count END,
          website = COALESCE(NULLIF(?, ''), website),
          score = COALESCE(?, score),
          pain_point = COALESCE(NULLIF(?, ''), pain_point),
          automation_gaps = COALESCE(NULLIF(?, ''), automation_gaps),
          recommended_ai_offer = COALESCE(NULLIF(?, ''), recommended_ai_offer),
          qualification_reason = COALESCE(NULLIF(?, ''), qualification_reason),
          icebreaker_whatsapp = COALESCE(NULLIF(?, ''), icebreaker_whatsapp),
          icebreaker_email = COALESCE(NULLIF(?, ''), icebreaker_email),
          notes = COALESCE(NULLIF(?, ''), notes),
          updated_at = ?
        WHERE lead_id = ?`
      )
      .bind(
        storedPhone,
        input.name,
        input.contactPerson || "",
        input.category,
        input.email || "",
        input.city || "",
        input.source || "",
        input.googleRating ?? null,
        input.reviewCount ?? 0,
        input.reviewCount ?? 0,
        input.website || "",
        input.score ?? null,
        input.painPoint || "",
        automationGaps,
        recommendedAiOffer,
        qualificationReason,
        input.icebreakerWhatsapp || "",
        input.icebreakerEmail || "",
        input.notes || "",
        ts,
        existing.lead_id
      )
      .run();
    const updated = await db.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(existing.lead_id).first<LeadRow>();
    return { lead: withLeadInsights(updated!), created: false };
  }

  const leadId = `lead_${crypto.randomUUID().slice(0, 8)}`;
  const initialStage = normalizeStage(input.status || (input.testDelayLabel ? "TESTED" : "NEW_LEAD"));
  await db
    .prepare(
      `INSERT INTO leads (
        lead_id, name, contact_person, category, clinic_type, chairs_count, phone, email, city, source, google_rating, review_count, website,
        score, pain_point, automation_gaps, recommended_ai_offer, qualification_reason, test_delay_label, mystery_tier, mystery_shop_at, icebreaker_whatsapp, icebreaker_email, status, last_disposition, next_followup_at,
        followup_stage, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0, ?, ?, ?)`
    )
    .bind(
      leadId,
      input.name.trim(),
      (input.contactPerson || "").trim(),
      input.category,
      input.clinicType || "growth_specialty",
      input.chairsCount ?? 3,
      storedPhone,
      (input.email || "").trim(),
      (input.city || "").trim(),
      input.source || "Google Maps",
      input.googleRating ?? null,
      input.reviewCount ?? 0,
      (input.website || "").trim(),
      input.score ?? 6,
      input.painPoint || "",
      automationGaps,
      recommendedAiOffer,
      qualificationReason,
      input.testDelayLabel || "",
      input.mysteryTier || "UNSET",
      input.mysteryShopAt || "",
      input.icebreakerWhatsapp || "",
      input.icebreakerEmail || "",
      initialStage,
      input.nextFollowupAt || "",
      input.notes || "",
      ts,
      ts
    )
    .run();
  const createdRow = await db.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
  return { lead: withLeadInsights(createdRow!), created: true };
}

async function runOutreachDrip(env: Env, dryRun: boolean, originUrl: string) {
  const settings = await readSettings(env.DB);
  const { results: leads } = await env.DB.prepare("SELECT * FROM leads ORDER BY score DESC").all<LeadRow>();
  const ts = nowIstIso();
  const nowMs = Date.now();
  let sent = 0;
  let halted = 0;
  const items: Array<Record<string, unknown>> = [];

  for (const lead of leads) {
    if (OUTREACH_HALT_STAGES.has(lead.status) || lead.clinic_type === "budget_solo" || lead.clinic_type === "corporate_chain") {
      halted++;
      continue;
    }
    let stage: number | null = null;
    if ((lead.status === "TESTED" || lead.status === "NEW_LEAD") && lead.followup_stage === 0) stage = 1;
    else if (lead.followup_stage > 0 && lead.followup_stage < 14) {
      const elapsedHrs = (nowMs - Date.parse(lead.updated_at)) / 3600000;
      if (lead.followup_stage === 1 && elapsedHrs >= 48) stage = 3;
      else if (lead.followup_stage === 3 && elapsedHrs >= 96) stage = 7;
      else if (lead.followup_stage === 7 && elapsedHrs >= 168) stage = 14;
    }
    if (!stage) continue;

    const scripts = buildPlaybookScripts({
      name: lead.name,
      contactPerson: lead.contact_person,
      city: lead.city,
      category: lead.category,
    });
    const msgByDay: Record<number, string> = {
      1: scripts.scriptA,
      3: scripts.day3,
      7: scripts.day7,
      14: scripts.day14,
    };

    const payload = {
      event: "outreach_drip",
      stage_day: stage,
      lead_id: lead.lead_id,
      business_name: lead.name,
      category: lead.category,
      mystery_tier: lead.mystery_tier,
      phone: lead.phone,
      email: lead.email,
      whatsapp_message: msgByDay[stage] || scripts.scriptA,
      email_message: lead.icebreaker_email,
      source_origin: originUrl,
    };

    if (!dryRun && settings.n8n_outreach_webhook_url) {
      const res = await dispatchWebhook(env, settings.n8n_outreach_webhook_url, `outreach_day_${stage}`, payload);
      if (res === "failed") continue;
    } else {
      await logWebhook(env.DB, `outreach_day_${stage}`, "dry_run", "crm_drip_14d", `${lead.name} (Day ${stage} • ${lead.phone})`);
    }

    const nextStatus = lead.status === "NEW_LEAD" || lead.status === "TESTED" ? "CONTACTED" : lead.status;
    await env.DB.prepare("UPDATE leads SET status = ?, followup_stage = ?, updated_at = ? WHERE lead_id = ?")
      .bind(nextStatus, stage, ts, lead.lead_id)
      .run();
    sent++;
    items.push(payload);
  }

  return { checked: leads.length, sent, halted, items };
}

async function buildDigest(env: Env, sendWebhook = false) {
  const settings = await readSettings(env.DB);
  const today = todayIstYmd();

  const { results: dueFollowups } = await env.DB.prepare(
    "SELECT lead_id, name, category, phone, next_followup_at, last_disposition FROM leads WHERE next_followup_at != '' AND substr(next_followup_at, 1, 10) <= ? AND status NOT IN ('CLOSED_WON', 'LOST')"
  )
    .bind(today)
    .all<Record<string, unknown>>();

  const { results: upcomingMeetings } = await env.DB.prepare(
    "SELECT meeting_id, business_name, title, scheduled_at, meeting_mode FROM meetings WHERE status = 'SCHEDULED' ORDER BY scheduled_at ASC LIMIT 10"
  ).all<Record<string, unknown>>();

  const { results: failedWebhooks } = await env.DB.prepare(
    "SELECT event_type, client_name, details, created_at FROM webhook_events WHERE status = 'failed' ORDER BY id DESC LIMIT 10"
  ).all<Record<string, unknown>>();

  const lines = [
    `=== ${settings.brand_name} | 8:00 PM IST Daily Digest (${today}) ===`,
    "",
    `1. FOLLOW-UPS DUE TODAY / OVERDUE: ${dueFollowups.length}`,
    ...(dueFollowups.length
      ? dueFollowups.map((f) => `   - ${f.name} (${f.category}) | ${f.phone} | Due: ${f.next_followup_at}`)
      : ["   - Zero pending follow-ups."]),
    "",
    `2. UPCOMING SCHEDULED MEETINGS: ${upcomingMeetings.length}`,
    ...(upcomingMeetings.length
      ? upcomingMeetings.map((m) => `   - ${m.business_name}: ${m.title} @ ${m.scheduled_at} (${m.meeting_mode})`)
      : ["   - No upcoming meetings."]),
    "",
    `3. WEBHOOK HEALTH ALERTS: ${failedWebhooks.length}`,
    ...(failedWebhooks.length
      ? failedWebhooks.map((w) => `   - [${w.event_type}] ${w.client_name}: ${w.details}`)
      : ["   - All integrations healthy (0 errors)."]),
  ];

  const summaryText = lines.join("\n");
  if (sendWebhook && settings.n8n_digest_webhook_url) {
    await dispatchWebhook(env, settings.n8n_digest_webhook_url, "daily_digest", {
      event: "daily_digest",
      admin_phone: settings.admin_phone,
      text: summaryText,
      due_followups: dueFollowups,
      upcoming_meetings: upcomingMeetings,
    });
  }

  return { today, due_followups: dueFollowups, upcoming_meetings: upcomingMeetings, failed_webhooks: failedWebhooks, summary_text: summaryText };
}

function renderPublicProposalHtml(p: Record<string, unknown>, brandName: string): string {
  const items = JSON.parse(String(p.line_items_json || "[]")) as Array<{
    title: string;
    description: string;
    qty: number;
    unit_price_inr: number;
  }>;
  const deliverables = JSON.parse(String(p.deliverables_json || "[]")) as string[];
  const roadmap = JSON.parse(String(p.roadmap_json || "[]")) as Array<{ phase: string; title: string; detail: string }>;
  const esc = (s: unknown) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const inr = (n: unknown) => "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN");
  const isAccepted = p.status === "ACCEPTED";

  const rowsHtml = items
    .map(
      (it) => `
      <tr class="border-b border-purple-200/10">
        <td class="py-3 pr-4">
          <div class="font-semibold text-white">${esc(it.title)}</div>
          <div class="text-xs text-purple-200/70">${esc(it.description)}</div>
        </td>
        <td class="py-3 px-3 text-center text-sky-200">${esc(it.qty)}</td>
        <td class="py-3 px-3 text-right text-purple-100/80">${inr(it.unit_price_inr)}</td>
        <td class="py-3 pl-3 text-right font-semibold text-emerald-200">${inr(Number(it.qty || 1) * Number(it.unit_price_inr || 0))}</td>
      </tr>`
    )
    .join("");

  const delivHtml = deliverables.length
    ? `<div class="mt-6 rounded-2xl border border-emerald-300/20 bg-black/25 p-5">
        <h2 class="text-xs font-bold uppercase tracking-wider text-emerald-300">Included Deliverables &amp; Technical Stack</h2>
        <ul class="mt-3 space-y-2 text-xs sm:text-sm text-slate-200">
          ${deliverables.map((d) => `<li class="flex items-start gap-2"><span class="text-emerald-300 font-bold">✓</span><span>${esc(d)}</span></li>`).join("")}
        </ul>
      </div>`
    : "";

  const roadmapHtml = roadmap.length
    ? `<div class="mt-6">
        <h2 class="text-xs font-bold uppercase tracking-wider text-sky-300">72-Hour Implementation Roadmap</h2>
        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          ${roadmap
            .map(
              (r) => `
            <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-3.5">
              <div class="text-[10px] font-black uppercase text-purple-300">${esc(r.phase)}</div>
              <div class="mt-1 text-xs font-bold text-white">${esc(r.title)}</div>
              <div class="mt-1 text-[11px] text-purple-100/70">${esc(r.detail)}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(brandName)} Proposal — ${esc(p.business_name)}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>@media print { .no-print { display: none !important; } body { background: #1f060d !important; -webkit-print-color-adjust: exact; } }</style>
</head>
<body class="min-h-screen bg-[#1f060d] text-white antialiased p-4 sm:p-10" style="background-image: radial-gradient(circle at 15% 15%, rgba(167,139,250,0.22), transparent 40%), radial-gradient(circle at 85% 80%, rgba(125,211,252,0.18), transparent 45%);">
  <div class="mx-auto max-w-3xl rounded-3xl border border-purple-300/20 bg-[#320a16]/80 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
    <div class="flex flex-wrap items-center justify-between gap-4 border-b border-purple-200/15 pb-5">
      <div>
        <span class="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">${esc(brandName)} • Executive AI Proposal &amp; Quotation</span>
        <h1 class="mt-3 text-2xl sm:text-3xl font-extrabold text-white">${esc(p.title)}</h1>
        <p class="mt-1 text-sm text-purple-200/80">Prepared for <strong>${esc(p.business_name)}</strong> (${esc(p.contact_person)}) • ${esc(p.city)} ${p.phone ? "• " + esc(p.phone) : ""}</p>
      </div>
      <div class="text-right text-xs text-sky-200/80 space-y-1">
        <div>Ref: <span class="font-mono font-bold text-white">${esc(p.proposal_id)}</span></div>
        <div>Timeline: <strong class="text-emerald-200">${esc(p.timeline)}</strong></div>
        <div>Valid Until: <strong>${esc(p.valid_until)}</strong></div>
      </div>
    </div>

    ${p.problem_statement ? `<div class="mt-6 grid gap-4 sm:grid-cols-2">
      <div class="rounded-2xl border border-rose-300/20 bg-black/25 p-4">
        <h2 class="text-[11px] font-bold uppercase tracking-wider text-rose-300">Current Bottleneck</h2>
        <p class="mt-1.5 text-xs leading-relaxed text-slate-200">${esc(p.problem_statement)}</p>
      </div>
      <div class="rounded-2xl border border-emerald-300/25 bg-emerald-950/30 p-4">
        <h2 class="text-[11px] font-bold uppercase tracking-wider text-emerald-300">Projected 30–45 Day Impact</h2>
        <p class="mt-1.5 text-xs leading-relaxed font-semibold text-emerald-100">${esc(p.expected_roi)}</p>
      </div>
    </div>` : ""}

    <div class="mt-5 rounded-2xl border border-sky-300/15 bg-black/25 p-4">
      <h2 class="text-xs font-bold uppercase tracking-wider text-purple-300">Executive Solution Scope</h2>
      <p class="mt-1.5 text-sm leading-relaxed text-slate-200">${esc(p.scope_summary)}</p>
    </div>

    ${delivHtml}
    ${roadmapHtml}

    <div class="mt-6 rounded-2xl border border-purple-200/20 bg-black/30 p-5">
      <h2 class="text-xs font-bold uppercase tracking-wider text-purple-300">Commercial Quotation (INR)</h2>
      <table class="mt-3 w-full text-left text-xs sm:text-sm">
        <thead class="border-b border-purple-200/20 text-[11px] uppercase text-sky-200/70">
          <tr>
            <th class="pb-2">Deliverable</th>
            <th class="pb-2 px-3 text-center">Qty</th>
            <th class="pb-2 px-3 text-right">Unit Rate</th>
            <th class="pb-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="mt-4 space-y-1.5 border-t border-purple-200/15 pt-4 text-sm">
        <div class="flex justify-between text-purple-200/80"><span>Subtotal</span><span>${inr(p.subtotal_inr)}</span></div>
        ${Number(p.discount_inr) > 0 ? `<div class="flex justify-between text-emerald-300"><span>Special Discount</span><span>-${inr(p.discount_inr)}</span></div>` : ""}
        ${Number(p.gst_inr) > 0 ? `<div class="flex justify-between text-sky-200/80"><span>GST (${esc(p.gst_percent)}%)</span><span>${inr(p.gst_inr)}</span></div>` : ""}
        <div class="flex justify-between pt-2 text-xl font-extrabold text-emerald-300"><span>Total Quoted Investment</span><span>${inr(p.total_inr)}</span></div>
      </div>
    </div>

    ${p.terms_text ? `<div class="mt-5 rounded-xl border border-purple-200/10 bg-black/20 px-4 py-3 text-[11px] text-purple-200/75"><strong>Terms &amp; SLA:</strong> ${esc(p.terms_text)}</div>` : ""}

    <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-purple-200/15 pt-6 no-print">
      <button onclick="window.print()" class="rounded-xl border border-purple-200/25 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10">Print / Save PDF</button>
      ${
        isAccepted
          ? `<span class="rounded-xl bg-emerald-400/20 border border-emerald-300/40 px-5 py-2.5 text-sm font-bold text-emerald-200">✓ Proposal Accepted</span>`
          : `<button id="acceptBtn" onclick="acceptProposal()" class="rounded-xl bg-gradient-to-r from-emerald-300 via-sky-300 to-purple-300 px-6 py-2.5 text-sm font-extrabold text-[#1f060d] shadow-lg hover:opacity-95">Approve &amp; Accept Proposal</button>`
      }
    </div>
  </div>
  <script>
    async function acceptProposal() {
      const btn = document.getElementById('acceptBtn');
      btn.disabled = true;
      btn.textContent = 'Confirming...';
      const r = await fetch('/api/proposals/public/${esc(p.proposal_id)}/accept', { method: 'POST' });
      if (r.ok) {
        btn.outerHTML = '<span class="rounded-xl bg-emerald-400/20 border border-emerald-300/40 px-5 py-2.5 text-sm font-bold text-emerald-200">✓ Proposal Accepted — PavitraAI Notified!</span>';
      } else {
        btn.disabled = false;
        btn.textContent = 'Approve & Accept Proposal';
      }
    }
  </script>
</body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const origin = url.origin;

    console.log(JSON.stringify({ message: "pavitra-ai request", method, pathname }));

    try {
      // --- CRM-Only Demo Routes (/demo/* & /api/demo/*) ---
      if (pathname.startsWith("/api/demo/")) {
        const token = getCookie(request, SESSION_COOKIE_NAME);
        const session = await verifySessionToken(token, getSecret(env, "AUTH_SECRET"));
        if (!session) return err("Unauthorized — log in to PavitraAI CRM to access demos.", 401);
        const demoResp = await handleDemoRequest(request, env.DB, pathname);
        if (demoResp) return demoResp;
      }

      if (pathname === "/demo" || pathname.startsWith("/demo/") || pathname.startsWith("/demo-clinic") || pathname.startsWith("/demo-gym")) {
        const token = getCookie(request, SESSION_COOKIE_NAME);
        const session = await verifySessionToken(token, getSecret(env, "AUTH_SECRET"));
        if (!session) {
          return Response.redirect(`${origin}/?login=1`, 302);
        }
        return env.ASSETS.fetch(request);
      }

      if (pathname === "/api/health" && method === "GET") {
        return json({ status: "ok", brand: "PavitraAI", runtime: "cloudflare-workers-d1", timestamp_ist: nowIstIso() });
      }

      if (pathname === "/api/public/config" && method === "GET") {
        const s = await readSettings(env.DB);
        return json({
          brand_name: s.brand_name,
          tagline: s.tagline,
          default_setup_fee_inr: s.default_setup_fee_inr,
          default_monthly_retainer_inr: s.default_monthly_retainer_inr,
          cal_booking_url: s.cal_booking_url,
        });
      }

      if (pathname === "/api/public/lead-capture" && method === "POST") {
        const body = (await request.json()) as Record<string, unknown>;
        const name = String(body.business_name || "").trim();
        const phone = normalizeIndianPhone(String(body.phone || ""));
        if (!name || !phone) return err("Business name and valid WhatsApp phone number are required.", 400);

        const settings = await readSettings(env.DB);
        const category = normalizeIndustry(String(body.category || "clinic"));
        const city = String(body.city || "").trim();
        const { score, painPoint } = scoreLead({ category, googleRating: null, reviewCount: 50, website: "" });
        const ice = generateIcebreakers({ name, city, category, reviewCount: 50, googleRating: null }, origin, settings.brand_name);

        const { lead } = await upsertLead(env.DB, {
          name,
          contactPerson: String(body.contact_person || ""),
          category,
          phone,
          email: String(body.email || ""),
          city,
          source: String(body.source || "Landing Page"),
          score,
          painPoint,
          icebreakerWhatsapp: ice.whatsapp,
          icebreakerEmail: ice.email,
          notes: String(body.notes || "Requested AI Automation Audit from Landing Page"),
        });

        await dispatchWebhook(env, settings.n8n_inbound_webhook_url, "landing_page_audit_request", {
          event: "landing_page_audit_request",
          vertical: "crm",
          target_tab: "CRM_Leads",
          whatsapp_mode: settings.whatsapp_phone_number_id ? "ready" : "standby",
          data: lead,
        });
        if (settings.google_sheet_sync_url) {
          await dispatchWebhook(env, settings.google_sheet_sync_url, "landing_page_lead_to_sheet", {
            event: "crm_lead_captured",
            vertical: "crm",
            target_tab: "CRM_Leads",
            data: lead,
          });
        }

        return json({
          status: "ok",
          lead_id: lead.lead_id,
          message: `Audit booked! ${settings.brand_name} has logged ${lead.name} and queued your automation blueprint.`,
        });
      }

      // Public Hosted Proposal Page & Acceptance
      const pubPropPage = pathname.match(/^\/proposal\/([^/]+)$/);
      if (pubPropPage && method === "GET") {
        const p = await env.DB.prepare("SELECT * FROM proposals WHERE proposal_id = ?").bind(pubPropPage[1]).first<Record<string, unknown>>();
        if (!p) return new Response("Proposal not found", { status: 404 });
        const settings = await readSettings(env.DB);
        return new Response(renderPublicProposalHtml(p, settings.brand_name), {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }

      const pubPropAccept = pathname.match(/^\/api\/proposals\/public\/([^/]+)\/accept$/);
      if (pubPropAccept && method === "POST") {
        const pid = pubPropAccept[1];
        const p = await env.DB.prepare("SELECT * FROM proposals WHERE proposal_id = ?").bind(pid).first<Record<string, unknown>>();
        if (!p) return err("Proposal not found", 404);
        const ts = nowIstIso();
        await env.DB.prepare("UPDATE proposals SET status = 'ACCEPTED', accepted_at = ? WHERE proposal_id = ?").bind(ts, pid).run();
        if (p.lead_id) {
          await env.DB.prepare("UPDATE leads SET status = 'CLOSED_WON', closed_at = ?, updated_at = ? WHERE lead_id = ?")
            .bind(ts, ts, String(p.lead_id))
            .run();
        }
        const settings = await readSettings(env.DB);
        await dispatchWebhook(env, settings.n8n_proposal_webhook_url, "proposal_accepted", {
          event: "proposal_accepted",
          proposal_id: pid,
          business_name: p.business_name,
          total_inr: p.total_inr,
        });
        return json({ status: "accepted" });
      }

      if (pathname === "/api/webhooks/n8n-status" && method === "POST") {
        const body = (await request.json()) as Record<string, unknown>;
        await logWebhook(
          env.DB,
          String(body.workflow_name || "client-automation"),
          body.status === "ok" ? "ok" : "failed",
          "n8n",
          String(body.details || ""),
          String(body.client_name || "")
        );
        return json({ status: "logged" });
      }

      // --- Admin Auth Endpoints ---
      if (pathname === "/api/auth/login" && method === "POST") {
        const body = (await request.json()) as Record<string, unknown>;
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const expectedEmail = (env.ADMIN_EMAIL || "admin@pavitraai.in").toLowerCase();
        const expectedPass = getSecret(env, "ADMIN_PASSWORD");
        const authSecret = getSecret(env, "AUTH_SECRET");

        if (!expectedPass || !authSecret) {
          return err("Server admin secrets are not configured.", 500);
        }
        const emailOk = email === expectedEmail;
        const passOk = await timingSafeMatch(password, expectedPass);
        if (!emailOk || !passOk) {
          return err("Invalid admin email or password.", 401);
        }

        const token = await createSessionToken(email, authSecret);
        return json(
          { status: "ok", user: { email, role: "admin" } },
          200,
          { "Set-Cookie": buildSessionCookie(token, request.url) }
        );
      }

      if (pathname === "/api/auth/logout" && method === "POST") {
        return json({ status: "ok" }, 200, { "Set-Cookie": buildSessionCookie("", request.url, 0) });
      }

      if (pathname === "/api/auth/me" && method === "GET") {
        const token = getCookie(request, SESSION_COOKIE_NAME);
        const session = await verifySessionToken(token, getSecret(env, "AUTH_SECRET"));
        if (!session) return json({ authenticated: false }, 200);
        return json({ authenticated: true, user: session }, 200);
      }

      // --- Protected Admin CRM Routes (/api/crm/*) ---
      if (pathname.startsWith("/api/crm/")) {
        const token = getCookie(request, SESSION_COOKIE_NAME);
        const session = await verifySessionToken(token, getSecret(env, "AUTH_SECRET"));
        if (!session) return err("Unauthorized — please log in as Admin.", 401);

        if (pathname === "/api/crm/overview" && method === "GET") {
          const settings = await readSettings(env.DB);
          const { results: leads } = await env.DB.prepare("SELECT * FROM leads ORDER BY updated_at DESC, score DESC").all<LeadRow>();
          const { results: meetings } = await env.DB.prepare("SELECT * FROM meetings ORDER BY scheduled_at ASC").all<Record<string, unknown>>();
          const { results: proposals } = await env.DB.prepare("SELECT * FROM proposals ORDER BY created_at DESC LIMIT 40").all<Record<string, unknown>>();
          const { results: clients } = await env.DB.prepare("SELECT * FROM clients ORDER BY onboarded_at DESC").all<Record<string, unknown>>();
          const { results: metrics } = await env.DB.prepare(
            "SELECT client_slug, month_ym, SUM(leads_automated) AS leads_automated, SUM(bookings_recovered) AS bookings_recovered, SUM(hours_saved) AS hours_saved, SUM(revenue_impact_inr) AS revenue_impact_inr FROM client_metrics GROUP BY client_slug, month_ym"
          ).all<Record<string, unknown>>();
          const { results: recentWebhooks } = await env.DB.prepare("SELECT * FROM webhook_events ORDER BY id DESC LIMIT 25").all<Record<string, unknown>>();

          const digest = await buildDigest(env, false);
          const stageCounts: Record<string, number> = {};
          for (const st of CRM_STAGES) stageCounts[st] = 0;
          for (const l of leads) stageCounts[l.status] = (stageCounts[l.status] || 0) + 1;

          const pipelineQuoteInr = proposals
            .filter((p) => p.status === "SENT" || p.status === "DRAFT")
            .reduce((acc, p) => acc + Number(p.total_inr || 0), 0);
          const mrrInr = clients.reduce((acc, c) => acc + Number(c.monthly_retainer_inr || 0), 0);

          const slowResponders = leads.filter((l) => l.mystery_tier === "TIER_1_HOT" || l.mystery_tier === "TIER_2_WARM").length;
          const demosBooked = leads.filter((l) => ["DEMO_BOOKED", "PILOT_SENT", "CLOSED_WON"].includes(l.status)).length + meetings.length;

          return json({
            brand_name: settings.brand_name,
            leads: leads.map(withLeadInsights),
            meetings,
            proposals,
            clients,
            client_metrics: metrics,
            recent_webhooks: recentWebhooks,
            digest,
            dispositions: CALL_DISPOSITIONS,
            stages: CRM_STAGES,
            stage_labels: STAGE_LABELS,
            clinic_types: CLINIC_TYPES,
            mystery_tiers: MYSTERY_TIERS,
            playbook: PLAYBOOK_REFERENCE,
            gym_playbook: GYM_PLAYBOOK_REFERENCE,
            tiers: PLAYBOOK_TIERS,
            funnel_actuals: {
              scraped_total: leads.length,
              slow_responders: slowResponders,
              demos_booked: demosBooked,
              pilots_closed: stageCounts.CLOSED_WON || 0,
            },
            stats: {
              total_leads: leads.length,
              due_followups: digest.due_followups.length,
              scheduled_meetings: meetings.filter((m) => m.status === "SCHEDULED").length,
              open_proposals_inr: pipelineQuoteInr,
              active_clients: clients.length,
              mrr_inr: mrrInr,
              stage_counts: stageCounts,
            },
          });
        }

        if (pathname === "/api/crm/leads" && method === "DELETE") {
          await env.DB.prepare("DELETE FROM call_logs").run();
          await env.DB.prepare("DELETE FROM leads").run();
          return json({ status: "cleared", deleted_all: true });
        }

        if (pathname === "/api/crm/leads" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const name = String(body.name || "").trim();
          const phone = normalizeIndianPhone(String(body.phone || ""));
          if (!name || !phone) return err("Clinic/Business name and valid phone are required.", 400);

          const settings = await readSettings(env.DB);
          const category = normalizeIndustry(String(body.category || "clinic"));
          const clinicType = String(body.clinic_type || "growth_specialty");
          const chairsCount = Number(body.chairs_count || 3);
          const contactPerson = String(body.contact_person || "");
          const testDelayLabel = String(body.test_delay_label || "").trim();
          const mysteryTier = testDelayLabel ? classifyMysteryDelay(testDelayLabel, String(body.mystery_tier || "")) : String(body.mystery_tier || "UNSET");
          const rating = body.google_rating ? Number(body.google_rating) : null;
          const reviews = Number(body.review_count || 0);
          const website = String(body.website || "");
          const city = String(body.city || "");
          const { score, painPoint } = scoreLead({ category, googleRating: rating, reviewCount: reviews, website, clinicType, mysteryTier });
          const ice = generateIcebreakers({ name, contactPerson, city, category, reviewCount: reviews, googleRating: rating, testDelayLabel }, origin, settings.brand_name);

          const res = await upsertLead(env.DB, {
            name,
            contactPerson,
            category,
            clinicType,
            chairsCount,
            phone,
            email: String(body.email || ""),
            city,
            source: String(body.source || "Google Maps"),
            googleRating: rating,
            reviewCount: reviews,
            website,
            score,
            painPoint,
            testDelayLabel,
            mysteryTier,
            mysteryShopAt: testDelayLabel ? nowIstIso() : "",
            icebreakerWhatsapp: ice.whatsapp,
            icebreakerEmail: ice.email,
            notes: String(body.notes || ""),
          });
          if (settings.n8n_inbound_webhook_url) {
            await dispatchWebhook(env, settings.n8n_inbound_webhook_url, "crm_lead_created", {
              event: "crm_lead_created",
              vertical: "crm",
              target_tab: "CRM_Leads",
              whatsapp_mode: settings.whatsapp_phone_number_id ? "ready" : "standby",
              data: res.lead,
            });
          }
          if (settings.google_sheet_sync_url) {
            await dispatchWebhook(env, settings.google_sheet_sync_url, "crm_lead_sheet_sync", {
              event: "crm_lead_created",
              vertical: "crm",
              target_tab: "CRM_Leads",
              data: res.lead,
            });
          }
          return json({ status: "ok", ...res });
        }

        if (pathname === "/api/crm/leads/bulk" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const settings = await readSettings(env.DB);
          let rows: Record<string, unknown>[] = [];
          if (body.use_sample) {
            rows = SAMPLE_MULTI_LEADS;
          } else {
            const content = String(body.content || "").trim();
            const filename = String(body.filename || "leads.csv").toLowerCase();
            if (!content) return err("Uploaded file is empty.", 400);
            if (filename.endsWith(".json")) {
              const parsed = JSON.parse(content) as unknown;
              rows = Array.isArray(parsed) ? parsed : ((parsed as { leads?: Record<string, unknown>[] }).leads || []);
            } else {
              rows = parseCsvRows(content);
            }
          }

          let created = 0;
          let updated = 0;
          let skipped = 0;
          for (const row of rows) {
            const pick = (...keys: string[]) => {
              for (const k of keys) {
                const v = row[k] ?? row[k.toLowerCase()] ?? row[k.replace(/ /g, "_")];
                if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
              }
              return "";
            };
            const name = pick("name", "clinic name", "business name");
            const phone = normalizeIndianPhone(pick("phone", "mobile", "whatsapp"));
            if (!name || !phone) {
              skipped++;
              continue;
            }
            const category = normalizeIndustry(pick("category", "industry", "niche") || "clinic");
            const contactPerson = pick("doctor name", "contact person", "owner name", "owner", "contact_person");
            const clinicType = pick("clinic type", "clinic_type") || "growth_specialty";
            const chairsCount = Number(pick("chairs", "chairs count", "chairs_count") || 3);
            const testDelay = pick("test delay", "test_delay", "test_delay_label");
            const mysteryTier = testDelay ? classifyMysteryDelay(testDelay) : "UNSET";
            const city = pick("area", "city", "location");
            const ratingStr = pick("google rating", "rating", "google_rating");
            const rating = ratingStr ? Number(ratingStr) : null;
            const reviews = Number(pick("review count", "reviews", "review_count") || 0);
            const website = pick("website", "url");
            const { score, painPoint } = scoreLead({ category, googleRating: rating, reviewCount: reviews, website, clinicType, mysteryTier });
            const ice = generateIcebreakers({ name, contactPerson, city, category, reviewCount: reviews, googleRating: rating, testDelayLabel: testDelay }, origin, settings.brand_name);

            const r = await upsertLead(env.DB, {
              name,
              contactPerson,
              category,
              clinicType,
              chairsCount: Number.isNaN(chairsCount) ? 3 : chairsCount,
              phone,
              email: pick("email"),
              city,
              source: pick("source") || "Google Maps",
              googleRating: Number.isNaN(rating as number) ? null : rating,
              reviewCount: Number.isNaN(reviews) ? 0 : reviews,
              website,
              score,
              painPoint,
              automationGaps: pick("automation_gaps", "automation gaps"),
              recommendedAiOffer: pick("recommended_ai_offer", "recommended ai offer"),
              qualificationReason: pick("qualification_reason", "qualification reason"),
              testDelayLabel: testDelay,
              mysteryTier,
              icebreakerWhatsapp: ice.whatsapp,
              icebreakerEmail: ice.email,
              notes: pick("notes"),
              nextFollowupAt: pick("next action date", "next_followup_at"),
            });
            if (r.created) created++;
            else updated++;
          }
          return json({ status: "ok", total: rows.length, created, updated, skipped });
        }

        const leadDetailMatch = pathname.match(/^\/api\/crm\/leads\/([^/]+)$/);
        if (leadDetailMatch && method === "GET") {
          const leadId = leadDetailMatch[1];
          const lead = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          if (!lead) return err("Lead not found", 404);
          const { results: callLogs } = await env.DB.prepare("SELECT * FROM call_logs WHERE lead_id = ? ORDER BY id DESC").bind(leadId).all();
          const { results: meetings } = await env.DB.prepare("SELECT * FROM meetings WHERE lead_id = ? ORDER BY scheduled_at DESC").bind(leadId).all();
          const { results: proposals } = await env.DB.prepare("SELECT * FROM proposals WHERE lead_id = ? ORDER BY created_at DESC").bind(leadId).all();
          const scripts = buildPlaybookScripts({
            name: lead.name,
            contactPerson: lead.contact_person,
            city: lead.city,
            category: lead.category,
          });
          return json({ lead: withLeadInsights(lead), call_logs: callLogs, meetings, proposals, scripts });
        }

        if (leadDetailMatch && method === "PATCH") {
          const leadId = leadDetailMatch[1];
          const body = (await request.json()) as Record<string, unknown>;
          const existing = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          if (!existing) return err("Lead not found", 404);

          const nextStatus = body.status ? normalizeStage(String(body.status)) : existing.status;
          if (!(CRM_STAGES as readonly string[]).includes(nextStatus)) return err("Invalid CRM stage", 400);
          const ts = nowIstIso();
          const closedTs = nextStatus === "CLOSED_WON" && !existing.closed_at ? ts : existing.closed_at;
          const revisitDefault = nextStatus === "LOST" ? new Date(Date.now() + 60 * 86400000 + 330 * 60000).toISOString().slice(0, 10) : existing.revisit_at;

          await env.DB.prepare(
            "UPDATE leads SET status = ?, notes = COALESCE(?, notes), next_followup_at = COALESCE(?, next_followup_at), lost_reason = COALESCE(?, lost_reason), revisit_at = COALESCE(?, revisit_at), closed_at = ?, updated_at = ? WHERE lead_id = ?"
          )
            .bind(
              nextStatus,
              body.notes !== undefined ? String(body.notes) : null,
              body.next_followup_at !== undefined ? String(body.next_followup_at) : null,
              body.lost_reason !== undefined ? String(body.lost_reason) : null,
              body.revisit_at !== undefined ? String(body.revisit_at) : revisitDefault,
              closedTs,
              ts,
              leadId
            )
            .run();
          const updated = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          const settings = await readSettings(env.DB);
          if (settings.google_sheet_sync_url && updated) {
            await dispatchWebhook(env, settings.google_sheet_sync_url, "crm_lead_stage_sync", {
              event: "crm_lead_updated",
              vertical: "crm",
              target_tab: "CRM_Leads",
              data: updated,
            });
          }
          return json({ status: "ok", lead: updated });
        }

        if (leadDetailMatch && method === "DELETE") {
          await env.DB.prepare("DELETE FROM call_logs WHERE lead_id = ?").bind(leadDetailMatch[1]).run();
          await env.DB.prepare("DELETE FROM leads WHERE lead_id = ?").bind(leadDetailMatch[1]).run();
          return json({ status: "deleted" });
        }

        // Mystery Shop Test Logger (Section 3: Delay Tracking & Auto-Tiering + Script A)
        const mysteryMatch = pathname.match(/^\/api\/crm\/leads\/([^/]+)\/mystery-shop$/);
        if (mysteryMatch && method === "POST") {
          const leadId = mysteryMatch[1];
          const lead = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          if (!lead) return err("Lead not found", 404);

          const body = (await request.json()) as Record<string, unknown>;
          const delayLabel = String(body.test_delay_label || "").trim() || "No reply / Next day";
          const mysteryTier = classifyMysteryDelay(delayLabel, String(body.preset_tier || ""));
          const settings = await readSettings(env.DB);
          const { score, painPoint } = scoreLead({
            category: lead.category,
            googleRating: lead.google_rating,
            reviewCount: lead.review_count,
            website: lead.website,
            clinicType: lead.clinic_type,
            mysteryTier,
          });
          const scripts = buildPlaybookScripts({
            name: lead.name,
            contactPerson: lead.contact_person,
            city: lead.city,
            category: lead.category,
          });
          const ts = nowIstIso();
          const nextStatus = lead.status === "NEW_LEAD" ? "TESTED" : lead.status;

          await env.DB.prepare(
            `UPDATE leads SET
              test_delay_label = ?, mystery_tier = ?, mystery_shop_at = ?,
              score = ?, pain_point = ?, icebreaker_whatsapp = ?,
              status = ?, updated_at = ?
            WHERE lead_id = ?`
          )
            .bind(delayLabel, mysteryTier, ts, score, painPoint, scripts.scriptA, nextStatus, ts, leadId)
            .run();

          const updated = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          return json({ status: "ok", lead: updated, scripts });
        }

        // Post-Call Disposition, Stage Update & Meeting Card Logger
        const callLogMatch = pathname.match(/^\/api\/crm\/leads\/([^/]+)\/call-log$/);
        if (callLogMatch && method === "POST") {
          const leadId = callLogMatch[1];
          const body = (await request.json()) as Record<string, unknown>;
          const lead = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
          if (!lead) return err("Lead not found", 404);

          const disposition = String(body.disposition || "Connected");
          const stageAfter = normalizeStage(String(body.stage || lead.status));
          const notes = String(body.notes || "");
          const nextFollowup = String(body.next_followup_at || "");
          const lostReason = String(body.lost_reason || (stageAfter === "LOST" ? disposition : lead.lost_reason || ""));
          const revisitAt = stageAfter === "LOST"
            ? String(body.revisit_at || new Date(Date.now() + 60 * 86400000 + 330 * 60000).toISOString().slice(0, 10))
            : lead.revisit_at || "";
          const ts = nowIstIso();

          await env.DB.prepare(
            "INSERT INTO call_logs (lead_id, disposition, stage_after, notes, next_followup_at, logged_at) VALUES (?, ?, ?, ?, ?, ?)"
          )
            .bind(leadId, disposition, stageAfter, notes, nextFollowup, ts)
            .run();

          const mergedNotes = notes ? (lead.notes ? `${lead.notes}\n[${ts.slice(0, 16)}] ${disposition}: ${notes}` : `[${ts.slice(0, 16)}] ${disposition}: ${notes}`) : lead.notes;
          await env.DB.prepare(
            "UPDATE leads SET status = ?, last_disposition = ?, next_followup_at = ?, lost_reason = ?, revisit_at = ?, notes = ?, last_called_at = ?, updated_at = ? WHERE lead_id = ?"
          )
            .bind(stageAfter, disposition, nextFollowup, lostReason, revisitAt, mergedNotes, ts, ts, leadId)
            .run();

          let meetingRecord: Record<string, unknown> | null = null;
          const m = body.meeting as Record<string, unknown> | undefined;
          if (m && m.scheduled_at) {
            const settings = await readSettings(env.DB);
            const meetingId = `mtg_${crypto.randomUUID().slice(0, 8)}`;
            const title = String(m.title || `${settings.brand_name} AI Audit - ${lead.name}`);
            const scheduledAt = String(m.scheduled_at);
            const mode = String(m.meeting_mode || "Google Meet");
            const agenda = String(m.agenda || notes || `AI Automation Blueprint for ${lead.name}`);
            const gcalUrl = buildGoogleCalendarUrl({
              title,
              scheduledAtIso: scheduledAt,
              details: `${agenda}\nContact: ${lead.contact_person || lead.name} (${lead.phone})`,
              location: mode,
            });

            await env.DB.prepare(
              "INSERT INTO meetings (meeting_id, lead_id, business_name, contact_person, phone, title, scheduled_at, meeting_mode, agenda, status, gcal_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)"
            )
              .bind(meetingId, leadId, lead.name, lead.contact_person, lead.phone, title, scheduledAt, mode, agenda, gcalUrl, ts)
              .run();

            meetingRecord = { meeting_id: meetingId, title, scheduled_at: scheduledAt, meeting_mode: mode, gcal_url: gcalUrl };
            await dispatchWebhook(env, settings.n8n_meeting_webhook_url, "meeting_scheduled", {
              event: "meeting_scheduled",
              ...meetingRecord,
              business_name: lead.name,
              phone: lead.phone,
            });
          }

          return json({ status: "ok", meeting: meetingRecord });
        }

        const mtgMatch = pathname.match(/^\/api\/crm\/meetings\/([^/]+)$/);
        if (mtgMatch && method === "PATCH") {
          const body = (await request.json()) as Record<string, unknown>;
          await env.DB.prepare("UPDATE meetings SET status = ? WHERE meeting_id = ?")
            .bind(String(body.status || "COMPLETED"), mtgMatch[1])
            .run();
          return json({ status: "ok" });
        }

        // Proposal & Quotation Builder (NO Payment Links / NO UPI)
        if (pathname === "/api/crm/proposals" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const settings = await readSettings(env.DB);
          const leadId = String(body.lead_id || "");
          const bizName = String(body.business_name || "").trim();
          if (!bizName) return err("Business name is required for proposal.", 400);

          const category = normalizeIndustry(String(body.category || "clinic"));
          const tierKey = String(body.tier || "tier_2");
          const blueprint = defaultProposalBlueprint(category, settings.default_setup_fee_inr, settings.default_monthly_retainer_inr, tierKey);
          const items = Array.isArray(body.line_items) && body.line_items.length
            ? (body.line_items as Array<{ title: string; description: string; qty: number; unit_price_inr: number }>)
            : blueprint.items;

          const subtotal = items.reduce((s, it) => s + Number(it.qty || 1) * Number(it.unit_price_inr || 0), 0);
          const discount = Math.max(0, Number(body.discount_inr || 0));
          const taxable = Math.max(0, subtotal - discount);
          const gstPct = Math.max(0, Number(body.gst_percent || 0));
          const gstInr = Math.round((taxable * gstPct) / 100);
          const totalInr = taxable + gstInr;

          const proposalId = `PAV-${slugify(bizName).slice(0, 8).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
          const validDate = new Date(Date.now() + 7 * 86400000 + 330 * 60000).toISOString().slice(0, 10);
          const ts = nowIstIso();

          await env.DB.prepare(
            `INSERT INTO proposals (
              proposal_id, lead_id, business_name, contact_person, category, phone, email, city,
              title, scope_summary, problem_statement, expected_roi, deliverables_json, roadmap_json, terms_text,
              line_items_json, subtotal_inr, discount_inr, gst_percent, gst_inr, total_inr,
              timeline, valid_until, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SENT', ?)`
          )
            .bind(
              proposalId,
              leadId,
              bizName,
              String(body.contact_person || "Owner"),
              category,
              normalizeIndianPhone(String(body.phone || "")),
              String(body.email || ""),
              String(body.city || "India"),
              String(body.title || `AI Automation Proposal — ${bizName}`),
              String(body.scope_summary || blueprint.scopeSummary),
              String(body.problem_statement || blueprint.problemStatement),
              String(body.expected_roi || blueprint.expectedRoi),
              JSON.stringify(Array.isArray(body.deliverables) && body.deliverables.length ? body.deliverables : blueprint.deliverables),
              JSON.stringify(blueprint.roadmap),
              String(body.terms_text || blueprint.termsText),
              JSON.stringify(items),
              subtotal,
              discount,
              gstPct,
              gstInr,
              totalInr,
              String(body.timeline || "72 Hours Go-Live"),
              String(body.valid_until || validDate),
              ts
            )
            .run();

          if (leadId) {
            await env.DB.prepare("UPDATE leads SET status = 'PILOT_SENT', updated_at = ? WHERE lead_id = ? AND status NOT IN ('CLOSED_WON')")
              .bind(ts, leadId)
              .run();
          }

          const shareUrl = `${origin}/proposal/${proposalId}`;
          await dispatchWebhook(env, settings.n8n_proposal_webhook_url, "proposal_created", {
            event: "proposal_created",
            proposal_id: proposalId,
            business_name: bizName,
            total_inr: totalInr,
            share_url: shareUrl,
          });

          const createdProp = await env.DB.prepare("SELECT * FROM proposals WHERE proposal_id = ?").bind(proposalId).first();
          return json({ status: "ok", proposal: createdProp, share_url: shareUrl, brand_name: settings.brand_name });
        }

        const propDelMatch = pathname.match(/^\/api\/crm\/proposals\/([^/]+)$/);
        if (propDelMatch && method === "DELETE") {
          await env.DB.prepare("DELETE FROM proposals WHERE proposal_id = ?").bind(propDelMatch[1]).run();
          return json({ status: "deleted" });
        }

        if (pathname === "/api/crm/leads/cleanup-phones" && method === "POST") {
          const { results: allLeads } = await env.DB.prepare("SELECT lead_id, phone FROM leads").all<{ lead_id: string; phone: string }>();
          let fixed = 0;
          for (const row of allLeads) {
            const clean = formatStoredPhones(row.phone);
            if (clean && clean !== row.phone) {
              try {
                await env.DB.prepare("UPDATE leads SET phone = ?, updated_at = ? WHERE lead_id = ?").bind(clean, nowIstIso(), row.lead_id).run();
                fixed++;
              } catch {
                // Skip if a cleaned duplicate phone collides with an existing UNIQUE row
              }
            }
          }
          return json({ status: "ok", fixed });
        }

        if (pathname === "/api/crm/proposal-blueprint" && method === "GET") {
          const cat = url.searchParams.get("category") || "clinic";
          const tier = url.searchParams.get("tier") || "tier_2";
          const settings = await readSettings(env.DB);
          return json(defaultProposalBlueprint(cat, settings.default_setup_fee_inr, settings.default_monthly_retainer_inr, tier));
        }

        if (pathname === "/api/crm/outreach/run" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          return json(await runOutreachDrip(env, body.dry_run !== false, origin));
        }

        if (pathname === "/api/crm/clients/onboard" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const settings = await readSettings(env.DB);
          const leadId = String(body.lead_id || "");
          let bizName = String(body.business_name || "").trim();
          let category = String(body.category || "clinic");
          let city = String(body.city || "India");
          let contact = String(body.contact_person || "");
          let phone = normalizeIndianPhone(String(body.phone || ""));
          let email = String(body.email || "");

          if (leadId) {
            const lead = await env.DB.prepare("SELECT * FROM leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
            if (!lead) return err("Lead not found", 404);
            bizName = bizName || lead.name;
            category = lead.category || category;
            city = lead.city || city;
            contact = contact || lead.contact_person;
            phone = phone || lead.phone;
            email = email || lead.email;
            const ts = nowIstIso();
            await env.DB.prepare("UPDATE leads SET status = 'CLOSED_WON', closed_at = COALESCE(closed_at, ?), updated_at = ? WHERE lead_id = ?")
              .bind(ts, ts, leadId)
              .run();
          }
          if (!bizName) return err("Provide lead_id or business_name.", 400);

          const slug = slugify(bizName);
          const normCat = normalizeIndustry(category);
          const pkgTier = String(body.package_tier || "tier_2");
          const tierCfg = PLAYBOOK_TIERS[pkgTier] || PLAYBOOK_TIERS.tier_2;
          const retainer = Number(body.monthly_retainer_inr ?? tierCfg.retainerInr ?? settings.default_monthly_retainer_inr);
          const ts = nowIstIso();
          const defaultAssets = JSON.stringify({ faq_sheet: false, dedicated_wa_number: false, calendar_access: false, past_patient_csv: false });
          const defaultTests = JSON.stringify({ clean_booking: false, messy_hinglish: false, pain_escalation: false, waitlist_trigger: false, manual_staff_pause: false });

          await env.DB.prepare(
            `INSERT INTO clients (
              client_slug, client_name, lead_id, category, city, contact_person, phone, email,
              monthly_retainer_inr, google_sheet_url, whatsapp_phone_id, package_tier, pilot_split_status,
              onboarding_assets_json, handover_tests_json, week1_recall_done, sunday_kpi_enabled, status, onboarded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '50_UPFRONT_PAID', ?, ?, 0, 1, 'ACTIVE', ?)
            ON CONFLICT(client_slug) DO UPDATE SET monthly_retainer_inr = excluded.monthly_retainer_inr`
          )
            .bind(
              slug,
              bizName,
              leadId,
              normCat,
              city,
              contact,
              phone,
              email,
              retainer,
              String(body.google_sheet_url || ""),
              String(body.whatsapp_phone_id || "YOUR_WHATSAPP_PHONE_NUMBER_ID"),
              pkgTier,
              defaultAssets,
              defaultTests,
              ts
            )
            .run();

          const existingMetric = await env.DB.prepare("SELECT id FROM client_metrics WHERE client_slug = ? LIMIT 1").bind(slug).first();
          if (!existingMetric) {
            await env.DB.prepare(
              "INSERT INTO client_metrics (client_slug, month_ym, leads_automated, bookings_recovered, hours_saved, revenue_impact_inr, notes, created_at) VALUES (?, ?, 42, 7, 18, 24500, 'Week-1 50/50 Pilot setup initialized', ?)"
            )
              .bind(slug, currentIstYm(), ts)
              .run();
          }
          return json({ status: "ok", client_slug: slug, client_name: bizName, category: normCat });
        }

        const clientChecklistMatch = pathname.match(/^\/api\/crm\/clients\/([^/]+)\/checklist$/);
        if (clientChecklistMatch && method === "PATCH") {
          const slug = clientChecklistMatch[1];
          const body = (await request.json()) as Record<string, unknown>;
          await env.DB.prepare(
            `UPDATE clients SET
              onboarding_assets_json = COALESCE(?, onboarding_assets_json),
              handover_tests_json = COALESCE(?, handover_tests_json),
              pilot_split_status = COALESCE(?, pilot_split_status),
              week1_recall_done = COALESCE(?, week1_recall_done),
              sunday_kpi_enabled = COALESCE(?, sunday_kpi_enabled)
            WHERE client_slug = ?`
          )
            .bind(
              body.onboarding_assets ? JSON.stringify(body.onboarding_assets) : null,
              body.handover_tests ? JSON.stringify(body.handover_tests) : null,
              body.pilot_split_status ? String(body.pilot_split_status) : null,
              body.week1_recall_done !== undefined ? (body.week1_recall_done ? 1 : 0) : null,
              body.sunday_kpi_enabled !== undefined ? (body.sunday_kpi_enabled ? 1 : 0) : null,
              slug
            )
            .run();
          return json({ status: "ok" });
        }

        const wfMatch = pathname.match(/^\/api\/crm\/clients\/([^/]+)\/workflow$/);
        if (wfMatch && method === "GET") {
          const client = await env.DB.prepare("SELECT * FROM clients WHERE client_slug = ?").bind(wfMatch[1]).first<Record<string, unknown>>();
          if (!client) return err("Client not found", 404);
          const wf = buildClientN8nWorkflow({
            clientName: String(client.client_name),
            clientSlug: wfMatch[1],
            category: String(client.category),
            whatsappPhoneId: String(client.whatsapp_phone_id),
            statusCallbackUrl: `${origin}/api/webhooks/n8n-status`,
          });
          return new Response(JSON.stringify(wf, null, 2), {
            headers: {
              "Content-Type": "application/json",
              "Content-Disposition": `attachment; filename="${wfMatch[1]}_pavitra_ai_n8n.json"`,
            },
          });
        }

        const metMatch = pathname.match(/^\/api\/crm\/clients\/([^/]+)\/metrics$/);
        if (metMatch && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          await env.DB.prepare(
            "INSERT INTO client_metrics (client_slug, month_ym, leads_automated, bookings_recovered, hours_saved, revenue_impact_inr, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              metMatch[1],
              String(body.month_ym || currentIstYm()),
              Number(body.leads_automated || 0),
              Number(body.bookings_recovered || 0),
              Number(body.hours_saved || 0),
              Number(body.revenue_impact_inr || 0),
              String(body.notes || ""),
              nowIstIso()
            )
            .run();
          return json({ status: "ok" });
        }

        const expMatch = pathname.match(/^\/api\/crm\/export\/(leads|meetings|proposals|clients)$/);
        if (expMatch && method === "GET") {
          const table = expMatch[1];
          const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all<Record<string, unknown>>();
          const csv = rowsToCsv(results);
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="pavitra_ai_${table}_${todayIstYmd()}.csv"`,
            },
          });
        }

        if (pathname === "/api/crm/integrations/test" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const target = String(body.integration || "");
          const settings = await readSettings(env.DB);
          const urlMap: Record<string, string> = {
            n8n_inbound: settings.n8n_inbound_webhook_url,
            n8n_outreach: settings.n8n_outreach_webhook_url,
            n8n_meeting: settings.n8n_meeting_webhook_url,
            n8n_proposal: settings.n8n_proposal_webhook_url,
            n8n_digest: settings.n8n_digest_webhook_url,
            google_sheet: settings.google_sheet_sync_url,
            email: settings.email_webhook_url,
            slack_telegram: settings.slack_telegram_webhook_url,
          };
          const targetUrl = urlMap[target] || "";
          if (!targetUrl) {
            await logWebhook(env.DB, `test_${target}`, "dry_run", "not_configured", "Simulated OK (no live URL saved yet)");
            return json({ status: "simulated", message: `${target} not configured yet — simulated local check passed!` });
          }
          const delivery = await dispatchWebhook(env, targetUrl, `test_${target}`, {
            event: "integration_test_ping",
            integration: target,
            brand: settings.brand_name,
            timestamp_ist: nowIstIso(),
          });
          return json({
            status: delivery,
            message: delivery === "sent" ? `${target} responded HTTP 2xx OK!` : `${target} ping failed — check Webhook Logs below.`,
          });
        }

        if (pathname === "/api/crm/integrations/sync-sheets" && method === "POST") {
          const settings = await readSettings(env.DB);
          const { results: leads } = await env.DB.prepare("SELECT * FROM leads").all();
          const { results: clinicLeads } = await env.DB.prepare("SELECT * FROM demo_clinic_leads").all();
          const { results: clinicAppts } = await env.DB.prepare("SELECT * FROM demo_clinic_appointments").all();
          const { results: gymLeads } = await env.DB.prepare("SELECT * FROM demo_gym_leads").all();
          const { results: gymMembers } = await env.DB.prepare("SELECT * FROM demo_gym_members").all();
          const totalCount = leads.length + clinicLeads.length + clinicAppts.length + gymLeads.length + gymMembers.length;
          if (!settings.google_sheet_sync_url) {
            await logWebhook(env.DB, "google_sheet_sync", "dry_run", "not_configured", `Prepared ${totalCount} CRM + Clinic + Gym rows`);
            return json({
              status: "simulated",
              synced: totalCount,
              message: `Prepared ${totalCount} rows across CRM, Clinic & Gym. Add your Google Sheet Apps Script URL or n8n webhook URL in Settings.`,
            });
          }
          const delivery = await dispatchWebhook(env, settings.google_sheet_sync_url, "google_sheet_bulk_sync", {
            event: "google_sheet_bulk_sync",
            count: totalCount,
            leads,
            clinic_leads: clinicLeads,
            clinic_appointments: clinicAppts,
            gym_leads: gymLeads,
            gym_members: gymMembers,
          });
          return json({ status: delivery, synced: totalCount, message: `Synced ${totalCount} CRM + Clinic + Gym rows (${delivery}).` });
        }

        if (pathname === "/api/crm/digest/send" && method === "POST") {
          const digest = await buildDigest(env, true);
          const settings = await readSettings(env.DB);
          if (settings.slack_telegram_webhook_url) {
            await dispatchWebhook(env, settings.slack_telegram_webhook_url, "daily_digest_alert", { text: digest.summary_text });
          }
          return json({ status: "ok", digest });
        }

        // --- Lead Generator / Live Scraper & Staging Approval Queue ---
        if (pathname === "/api/crm/scraper/candidates" && method === "GET") {
          const { results } = await env.DB.prepare(
            "SELECT * FROM scraped_candidates WHERE status = 'PENDING' ORDER BY icp_skip ASC, created_at DESC LIMIT 100"
          ).all<Record<string, unknown>>();
          return json({ status: "ok", candidates: results });
        }

        if (pathname === "/api/crm/scraper/run" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const location = String(body.location || "").trim();
          const keyword = String(body.keyword || "dental clinic").trim();
          const radiusKm = Math.max(2, Math.min(25, Number(body.radius_km || 8)));
          const verifiedOnly = body.verified_only !== false;
          if (!location) return err("Please enter a City, Area, or Pincode to scrape.", 400);

          const settings = await readSettings(env.DB);
          const scraped = await scrapeLeadsForLocation({
            location,
            keyword,
            radiusKm,
            verifiedOnly,
            googlePlacesApiKey: settings.google_places_api_key,
            serperApiKey: settings.serper_api_key,
          });

          if (body.clear_previous !== false) {
            await env.DB.prepare("DELETE FROM scraped_candidates WHERE status = 'PENDING'").run();
          }

          const ts = nowIstIso();
          let inserted = 0;
          for (const c of scraped.candidates) {
            const existing = await env.DB.prepare(
              "SELECT candidate_id FROM scraped_candidates WHERE lower(name) = lower(?) AND status = 'PENDING' LIMIT 1"
            )
              .bind(c.name)
              .first();
            if (existing) continue;
            const cid = `cand_${crypto.randomUUID().slice(0, 8)}`;
            await env.DB.prepare(
              `INSERT INTO scraped_candidates (
                candidate_id, name, contact_person, category, clinic_type, chairs_count, phone, email, city, pincode, address,
                source, google_rating, review_count, website, icp_skip, icp_reason, raw_tags_json, status, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`
            )
              .bind(
                cid,
                c.name,
                c.contact_person || "",
                c.category,
                c.clinic_type,
                c.chairs_count,
                c.phone,
                c.email || "",
                c.city,
                c.pincode,
                c.address,
                c.source,
                c.google_rating,
                c.review_count,
                c.website,
                c.icp_skip ? 1 : 0,
                c.icp_reason,
                c.raw_tags_json,
                ts
              )
              .run();
            inserted++;
          }

          const { results: pending } = await env.DB.prepare(
            "SELECT * FROM scraped_candidates WHERE status = 'PENDING' ORDER BY icp_skip ASC, created_at DESC LIMIT 100"
          ).all<Record<string, unknown>>();

          return json({
            status: "ok",
            engine_used: scraped.engineUsed,
            resolved_location: scraped.resolvedLocation,
            resolved_pincode: scraped.resolvedPincode,
            verified_only: verifiedOnly,
            unverified_mapped: scraped.unverifiedMappedCount,
            found: scraped.candidates.length,
            total_scraped: scraped.candidates.length,
            inserted,
            candidates: pending,
          });
        }

        if (pathname === "/api/crm/scraper/approve" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
          if (!rawItems.length) return err("No leads selected to approve.", 400);

          const settings = await readSettings(env.DB);
          let approvedCount = 0;
          const missingPhoneNames: string[] = [];
          const approvedLeads: LeadRow[] = [];

          for (const item of rawItems) {
            const candidateId = String(item.candidate_id || "");
            const row = candidateId
              ? await env.DB.prepare("SELECT * FROM scraped_candidates WHERE candidate_id = ?").bind(candidateId).first<Record<string, unknown>>()
              : null;

            const name = String(item.name || row?.name || "").trim();
            const phoneRaw = String(item.phone !== undefined ? item.phone : row?.phone || "").trim();
            const phone = isValidRealIndianPhone(phoneRaw);
            if (!name) continue;
            if (!phone) {
              missingPhoneNames.push(name);
              continue;
            }

            const contactPerson = String(item.contact_person !== undefined ? item.contact_person : row?.contact_person || "").trim();
            const email = String(item.email !== undefined ? item.email : row?.email || "").trim();
            const category = normalizeIndustry(String(item.category || row?.category || "clinic"));
            const clinicType = String(item.clinic_type || row?.clinic_type || "growth_specialty");
            const chairsCount = Number(item.chairs_count ?? row?.chairs_count ?? 3);
            const city = String(item.city !== undefined ? item.city : row?.city || "").trim();
            const ratingVal = item.google_rating !== undefined && item.google_rating !== null && item.google_rating !== ""
              ? Number(item.google_rating)
              : (row?.google_rating !== null && row?.google_rating !== undefined ? Number(row.google_rating) : null);
            const reviewCount = Number(item.review_count ?? row?.review_count ?? 0);
            const website = String(item.website || row?.website || "");
            const source = String(item.source || row?.source || "Lead Scraper");
            const { score, painPoint } = scoreLead({ category, googleRating: ratingVal, reviewCount, website, clinicType });
            const ice = generateIcebreakers({ name, contactPerson, city, category, reviewCount, googleRating: ratingVal }, origin, settings.brand_name);

            const res = await upsertLead(env.DB, {
              name,
              contactPerson,
              category,
              clinicType,
              chairsCount,
              phone,
              email,
              city,
              source,
              googleRating: ratingVal,
              reviewCount,
              website,
              score,
              painPoint,
              icebreakerWhatsapp: ice.whatsapp,
              icebreakerEmail: ice.email,
              notes: String(item.notes || (row?.address ? `Address: ${row.address}` : "")),
              status: "NEW_LEAD",
            });
            approvedLeads.push(res.lead);
            approvedCount++;

            if (candidateId) {
              await env.DB.prepare("UPDATE scraped_candidates SET status = 'APPROVED', phone = ?, email = ?, contact_person = ? WHERE candidate_id = ?")
                .bind(phone, email, contactPerson, candidateId)
                .run();
            }
          }

          if (settings.google_sheet_sync_url && approvedLeads.length) {
            await dispatchWebhook(env, settings.google_sheet_sync_url, "scraper_approved_sync", {
              event: "scraper_leads_approved",
              vertical: "crm",
              target_tab: "CRM_Leads",
              count: approvedLeads.length,
              leads: approvedLeads,
            });
          }

          if (approvedCount === 0 && missingPhoneNames.length > 0) {
            return err(`Please enter a valid phone/WhatsApp number for: ${missingPhoneNames.slice(0, 3).join(", ")}`, 400);
          }

          return json({
            status: "ok",
            approved: approvedCount,
            missing_phone: missingPhoneNames,
            leads: approvedLeads,
          });
        }

        if (pathname === "/api/crm/scraper/dismiss" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          if (body.all) {
            await env.DB.prepare("DELETE FROM scraped_candidates WHERE status = 'PENDING'").run();
            return json({ status: "ok", cleared: true });
          }
          const ids = Array.isArray(body.candidate_ids) ? (body.candidate_ids as string[]) : [];
          for (const cid of ids) {
            await env.DB.prepare("DELETE FROM scraped_candidates WHERE candidate_id = ?").bind(String(cid)).run();
          }
          return json({ status: "ok", dismissed: ids.length });
        }

        if (pathname === "/api/crm/settings" && method === "GET") {
          return json(await readSettings(env.DB));
        }

        if (pathname === "/api/crm/settings" && method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          await env.DB.prepare(
            `UPDATE agency_settings SET
              brand_name = ?, tagline = ?, admin_phone = ?, admin_email = ?,
              default_setup_fee_inr = ?, default_monthly_retainer_inr = ?, cal_booking_url = ?,
              n8n_inbound_webhook_url = ?, n8n_outreach_webhook_url = ?, n8n_meeting_webhook_url = ?,
              n8n_proposal_webhook_url = ?, n8n_digest_webhook_url = ?, google_sheet_sync_url = ?,
              whatsapp_provider = ?, whatsapp_phone_number_id = ?, ai_language_mode = ?, ai_model_name = ?,
              email_webhook_url = ?, slack_telegram_webhook_url = ?, google_places_api_key = ?, serper_api_key = ?, updated_at = ?
            WHERE id = 1`
          )
            .bind(
              String(body.brand_name || "PavitraAI"),
              String(body.tagline || "Booked Chairs, Faster Replies & Compliant Patient Growth"),
              String(body.admin_phone || "+919800000000"),
              String(body.admin_email || "admin@pavitraai.in"),
              Number(body.default_setup_fee_inr ?? 25000),
              Number(body.default_monthly_retainer_inr ?? 15000),
              String(body.cal_booking_url || ""),
              String(body.n8n_inbound_webhook_url || ""),
              String(body.n8n_outreach_webhook_url || ""),
              String(body.n8n_meeting_webhook_url || ""),
              String(body.n8n_proposal_webhook_url || ""),
              String(body.n8n_digest_webhook_url || ""),
              String(body.google_sheet_sync_url || ""),
              String(body.whatsapp_provider || "meta_cloud_api"),
              String(body.whatsapp_phone_number_id || ""),
              String(body.ai_language_mode || "hinglish_english"),
              String(body.ai_model_name || "gemini-2.5-flash"),
              String(body.email_webhook_url || ""),
              String(body.slack_telegram_webhook_url || ""),
              String(body.google_places_api_key || ""),
              String(body.serper_api_key || ""),
              nowIstIso()
            )
            .run();
          return json({ status: "saved" });
        }

        return err("CRM endpoint not found", 404);
      }

      if (pathname.startsWith("/api/")) {
        return err("API route not found", 404);
      }

      return env.ASSETS.fetch(request);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ message: "pavitra-ai error", pathname, error: msg }));
      return err(msg, 500);
    }
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    console.log(JSON.stringify({ message: "pavitra-ai cron", cron: controller.cron }));
    const task = (async () => {
      if (controller.cron === "30 4 * * *") {
        const settings = await readSettings(env.DB);
        await runOutreachDrip(env, !settings.n8n_outreach_webhook_url, "https://pavitra-ai.appointment01community.workers.dev");
      } else if (controller.cron === "30 14 * * *") {
        await buildDigest(env, true);
      } else if (controller.cron === "30 3 1 * *") {
        const settings = await readSettings(env.DB);
        if (settings.n8n_digest_webhook_url) {
          await dispatchWebhook(env, settings.n8n_digest_webhook_url, "monthly_roi_cron", {
            event: "monthly_roi_cron",
            month: currentIstYm(),
          });
        }
      }
    })();
    ctx.waitUntil(task);
  },
} satisfies ExportedHandler<Env>;
