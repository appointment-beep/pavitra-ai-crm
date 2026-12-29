/** Full-Fledged D1-Backed Lead Management + Operations Automation Demos for Clinic & Gym. */

import { buildClientN8nWorkflow, buildGoogleCalendarUrl, normalizeIndianPhone, nowIstIso } from "./helpers";

interface TraceStep {
  stage: number; // 1..6 for visual workflow map highlight
  node: string;
  detail: string;
  ms: number;
}

function j(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function dispatchDemoWebhooks(
  db: D1Database,
  params: { event: string; vertical: "clinic" | "gym"; targetTab: string; record: Record<string, unknown>; message?: string }
): Promise<{ n8n: string; sheets: string; whatsapp: string }> {
  const settings = await db
    .prepare("SELECT n8n_inbound_webhook_url, google_sheet_sync_url, whatsapp_phone_number_id FROM agency_settings WHERE id = 1")
    .first<{ n8n_inbound_webhook_url?: string; google_sheet_sync_url?: string; whatsapp_phone_number_id?: string }>();

  const ts = nowIstIso();
  const whatsappMode = settings?.whatsapp_phone_number_id ? "ready" : "standby";
  const payload = {
    event: params.event,
    vertical: params.vertical,
    target_tab: params.targetTab,
    whatsapp_mode: whatsappMode,
    message: params.message || "",
    data: params.record,
    timestamp_ist: ts,
  };

  const postTarget = async (url: string | undefined, label: string): Promise<string> => {
    const clean = String(url || "").trim();
    if (!clean) return "not_configured";
    try {
      const resp = await fetch(clean, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
      await db
        .prepare("INSERT INTO webhook_events (event_type, status, target, client_name, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(params.event, resp.ok ? "ok" : "failed", label, params.vertical, `HTTP ${resp.status} -> ${params.targetTab}`, ts)
        .run();
      return resp.ok ? "sent" : `http_${resp.status}`;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db
        .prepare("INSERT INTO webhook_events (event_type, status, target, client_name, details, created_at) VALUES (?, 'failed', ?, ?, ?, ?)")
        .bind(params.event, label, params.vertical, msg.slice(0, 140), ts)
        .run();
      return "failed";
    }
  };

  const [n8nStatus, sheetsStatus] = await Promise.all([
    postTarget(settings?.n8n_inbound_webhook_url, "n8n"),
    postTarget(settings?.google_sheet_sync_url, "google_sheets"),
  ]);
  return { n8n: n8nStatus, sheets: sheetsStatus, whatsapp: whatsappMode };
}

async function ensureClinicSeeds(db: D1Database): Promise<void> {
  const ts = nowIstIso();
  const leadCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_clinic_leads").first<{ cnt: number }>();
  if ((leadCount?.cnt || 0) === 0) {
    const clinicLeadSeeds = [
      ["Sneha Deshmukh", "+919820334455", "Meta Lead Ad", "Invisalign / Aligners", 94, "AI_QUALIFIED", 1, "Dr. Ananya Rao", "Tomorrow 11:00 AM", "Interested in clear aligners — asked about EMI & duration."],
      ["Rajeev Malhotra", "+919845667788", "Google Maps Call", "Dental Implant Consult", 91, "NEW_ENQUIRY", 0, "Dr. Siddharth", "Today 05:00 PM", "Missed clinic call — AI auto-replied in 9 sec on WhatsApp."],
      ["Kavita Joshi", "+919811556677", "Website Form", "Root Canal & Crown", 86, "FOLLOW_UP_DRIP", 3, "Dr. Ananya Rao", "Tomorrow 04:00 PM", "Sent Day-3 painless RCT reassurance + slot options."],
      ["Aarav Mehta", "+919820112233", "Walk-In", "Dental Scaling & Polish", 88, "APPOINTMENT_BOOKED", 1, "Dr. Ananya Rao", "Tomorrow 11:00 AM", "Converted from enquiry to chair booking."],
    ];
    for (const [name, phone, src, tx, score, st, drip, doc, fu, msg] of clinicLeadSeeds) {
      await db
        .prepare("INSERT INTO demo_clinic_leads (lead_name, phone, source, treatment_interest, ai_score, stage, drip_step, assigned_doctor, next_followup, last_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(name, phone, src, tx, score, st, drip, doc, fu, msg, ts)
        .run();
    }
  }

  const apptCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_clinic_appointments").first<{ cnt: number }>();
  if ((apptCount?.cnt || 0) === 0) {
    const apptSeeds = [
      ["Aarav Mehta", "+919820112233", "Dental Scaling & Polish", "Tomorrow 11:00 AM", "PENDING_CONFIRMATION", "24h Reminder Pending", "Dr. Ananya Rao", 1500],
      ["Priya Kulkarni", "+919845098765", "Aligner / Braces Consult", "Tomorrow 04:30 PM", "CONFIRMED", "Confirmed via WhatsApp", "Dr. Ananya Rao", 3500],
      ["Rohan Verma", "+919811223344", "Root Canal Follow-up", "Saturday 10:30 AM", "COMPLETED", "6-Month Recall Due", "Dr. Siddharth", 4500],
    ];
    for (const [name, phone, tx, slot, st, rem, doc, fee] of apptSeeds) {
      const gcal = buildGoogleCalendarUrl({
        title: `${tx} — ${name}`,
        scheduledAtIso: new Date(Date.now() + 86400000).toISOString(),
        details: `SmileCraft Dental Studio | Doctor: ${doc} | Phone: ${phone}`,
      });
      await db
        .prepare("INSERT INTO demo_clinic_appointments (patient_name, phone, treatment, slot_time, status, reminder_stage, doctor_name, fee_inr, gcal_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(name, phone, tx, slot, st, rem, doc, fee, gcal, ts)
        .run();
    }
  }
}

function istDateOffsetYmd(daysOffset: number, baseYmd?: string): string {
  const baseMs = baseYmd && /^\d{4}-\d{2}-\d{2}$/.test(baseYmd)
    ? Date.parse(`${baseYmd}T00:00:00Z`)
    : Date.now() + 330 * 60000;
  return new Date(baseMs + daysOffset * 86400000).toISOString().slice(0, 10);
}

function diffDaysFromTodayIst(targetYmd: string): number {
  const todayMs = Date.parse(`${istDateOffsetYmd(0)}T00:00:00Z`);
  const targetMs = Date.parse(`${targetYmd}T00:00:00Z`);
  if (Number.isNaN(targetMs)) return 3;
  return Math.round((targetMs - todayMs) / 86400000);
}

const GYM_PLANS: Record<string, { label: string; days: number; fee: number }> = {
  monthly: { label: "Monthly Plan (₹2,000)", days: 30, fee: 2000 },
  quarterly: { label: "Quarterly Plan (₹4,500)", days: 90, fee: 4500 },
  half_yearly: { label: "Half-Yearly Plan (₹8,000)", days: 180, fee: 8000 },
  annual: { label: "Annual Plan (₹12,000)", days: 365, fee: 12000 },
};

function resolveGymPlan(raw: string): { key: string; label: string; days: number; fee: number } {
  const low = String(raw || "").toLowerCase();
  if (low.includes("annual") || low.includes("year") && !low.includes("half")) return { key: "annual", ...GYM_PLANS.annual };
  if (low.includes("half")) return { key: "half_yearly", ...GYM_PLANS.half_yearly };
  if (low.includes("month") && !low.includes("3")) return { key: "monthly", ...GYM_PLANS.monthly };
  return { key: "quarterly", ...GYM_PLANS.quarterly };
}

async function ensureGymSeeds(db: D1Database): Promise<void> {
  const ts = nowIstIso();
  const leadCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_leads").first<{ cnt: number }>();
  if ((leadCount?.cnt || 0) === 0) {
    const gymLeadSeeds = [
      ["Arjun Kapoor", "+919820889900", "Instagram Ad", "Fat Loss (90-Day)", 93, "AI_QUALIFIED", 1, "Tomorrow 07:00 AM", "Coach Vikram", "AI qualified morning batch preference & sent Free Trial Pass."],
      ["Kabir Malhotra", "+919820445566", "Referral", "CrossFit & Conditioning", 95, "JOINED", 1, "Attended", "Coach Rhea", "Joined Quarterly Plan — automated drip halted."],
    ];
    for (const [name, phone, src, goal, score, st, drip, slot, trainer, msg] of gymLeadSeeds) {
      await db
        .prepare("INSERT INTO demo_gym_leads (lead_name, phone, source, fitness_goal, ai_score, stage, drip_step, trial_slot, assigned_trainer, last_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(name, phone, src, goal, score, st, drip, slot, trainer, msg, ts)
        .run();
    }
  }

  // Re-seed if empty OR legacy rows lack start_date/expiry_date
  const memCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_members").first<{ cnt: number }>();
  const legacyCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_members WHERE start_date = '' OR expiry_date = ''").first<{ cnt: number }>();
  if ((memCount?.cnt || 0) === 0 || (legacyCount?.cnt || 0) > 0) {
    if ((legacyCount?.cnt || 0) > 0) {
      await db.prepare("DELETE FROM demo_gym_members").run();
    }
    const memSeeds: Array<[string, string, string, number, number, string, string, number, string, string, number]> = [
      // [name, phone, planLabel, fee, daysUntilExpiry, status, feeStatus, optIn, payLink, botMsg, reminderSent]
      ["Rohan Verma", "+919820112233", "Monthly Plan (₹2,000)", 2000, 3, "EXPIRING_SOON", "PENDING", 1, "https://rzp.io/i/ironcore-rohan", "Ready for daily 3-day check (Opted In).", 0],
      ["Neha Kapoor", "+919845112233", "Quarterly Plan (₹4,500)", 4500, 3, "EXPIRING_SOON", "PENDING", 1, "https://rzp.io/i/ironcore-neha", "Ready for daily 3-day check (Opted In).", 0],
      ["Siddharth Nair", "+919900223344", "Quarterly Plan (₹4,500)", 4500, 3, "EXPIRING_SOON", "PENDING", 0, "https://rzp.io/i/ironcore-sid", "Opted out of WhatsApp — skipped to prevent spam.", 0],
      ["Kabir Malhotra", "+919820445566", "Quarterly Plan (₹4,500)", 4500, 74, "ACTIVE", "PAID", 1, "https://rzp.io/i/ironcore-kabir", "Membership active & fee paid.", 0],
      ["Aarav Joshi", "+919811776655", "Annual Plan (₹12,000)", 12000, 290, "ACTIVE", "PAID", 1, "https://rzp.io/i/ironcore-aarav", "Membership active & fee paid.", 0],
      ["Mehek Sharma", "+919845223311", "Monthly Plan (₹2,000)", 2000, 16, "ACTIVE", "PAID", 1, "https://rzp.io/i/ironcore-mehek", "Membership active & fee paid.", 0],
    ];
    for (const [name, phone, planLabel, fee, daysLeft, status, feeStatus, optIn, payLink, msg, remSent] of memSeeds) {
      const planInfo = resolveGymPlan(planLabel);
      const startYmd = istDateOffsetYmd(daysLeft - planInfo.days);
      const expiryYmd = istDateOffsetYmd(daysLeft);
      await db
        .prepare(
          `INSERT INTO demo_gym_members (
            member_name, phone, goal_or_plan, plan_fee_inr, start_date, expiry_date, whatsapp_opt_in,
            fee_status, payment_link, reminder_sent, lead_type, days_metric, status, drip_day, last_bot_message, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EXPIRING', ?, ?, ?, ?, ?)`
        )
        .bind(name, phone, planLabel, fee, startYmd, expiryYmd, optIn, feeStatus, payLink, remSent, daysLeft, status, remSent ? 1 : 0, msg, ts)
        .run();
    }
  }
}

export async function handleDemoRequest(request: Request, db: D1Database, pathname: string): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const origin = new URL(request.url).origin;

  // ==================== CLINIC FULL AUTOMATION + LMS ====================
  if (pathname === "/api/demo/clinic/state" && method === "GET") {
    await ensureClinicSeeds(db);
    const { results: leads } = await db.prepare("SELECT * FROM demo_clinic_leads ORDER BY id DESC").all<Record<string, unknown>>();
    const { results: appointments } = await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC").all<Record<string, unknown>>();
    const qualified = leads.filter((l) => l.stage !== "NEW_ENQUIRY" && l.stage !== "LOST").length;
    const confirmed = appointments.filter((a) => a.status === "CONFIRMED" || a.status === "COMPLETED").length;
    const reviews = appointments.filter((a) => a.rating !== null).length;
    const estRevenue = appointments
      .filter((a) => a.status === "CONFIRMED" || a.status === "COMPLETED")
      .reduce((sum, a) => sum + Number(a.fee_inr || 1500), 0);

    return j({
      clinic_name: "SmileCraft Dental & Ortho Studio",
      leads,
      appointments,
      stats: {
        total_leads: leads.length,
        qualified_leads: qualified,
        total_appointments: appointments.length,
        confirmed,
        reviews,
        est_revenue_inr: estRevenue,
      },
    });
  }

  if (pathname === "/api/demo/clinic/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_clinic_leads").run();
    await db.prepare("DELETE FROM demo_clinic_appointments").run();
    await ensureClinicSeeds(db);
    return j({ status: "reset" });
  }

  if (pathname === "/api/demo/clinic/lead" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.lead_name || "New Clinic Enquiry").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820123456"));
    const source = String(body.source || "Meta Lead Ad");
    const tx = String(body.treatment_interest || "Aligner / Braces Consult");
    const doctor = String(body.assigned_doctor || "Dr. Ananya Rao");
    const score = /implant|aligner|root canal/i.test(tx) ? 92 : 84;
    const botReply = `Namaste ${name} ji! SmileCraft Dental mein aapki **${tx}** enquiry (${source}) receive hui. ${doctor} ke saath kal 11:00 AM ya 04:30 PM ka slot reserve karein?`;
    const ts = nowIstIso();

    const res = await db
      .prepare("INSERT INTO demo_clinic_leads (lead_name, phone, source, treatment_interest, ai_score, stage, drip_step, assigned_doctor, next_followup, last_message, created_at) VALUES (?, ?, ?, ?, ?, 'NEW_ENQUIRY', 1, ?, 'Today 05:00 PM', ?, ?)")
      .bind(name, phone, source, tx, score, doctor, botReply, ts)
      .run();

    const created = await db.prepare("SELECT * FROM demo_clinic_leads WHERE id = ?").bind(res.meta.last_row_id).first<Record<string, unknown>>();
    const hooks = await dispatchDemoWebhooks(db, {
      event: "clinic_lead_captured",
      vertical: "clinic",
      targetTab: "Clinic_Leads",
      record: created || { id: res.meta.last_row_id, lead_name: name, phone, source, treatment_interest: tx, ai_score: score, stage: "NEW_ENQUIRY", assigned_doctor: doctor },
      message: botReply,
    });

    const trace: TraceStep[] = [
      { stage: 1, node: source, detail: `Captured enquiry from ${name} (${phone})`, ms: 14 },
      { stage: 2, node: "AI Intent & Score", detail: `Scored ${score}/100 · High intent for ${tx}`, ms: 78 },
      { stage: 3, node: "WhatsApp Bot", detail: `Drafted Hinglish+EN reply (API: ${hooks.whatsapp})`, ms: 46 },
      { stage: 4, node: "Clinic CRM + Sync", detail: `Lead #${res.meta.last_row_id} · n8n:${hooks.n8n} · sheet:${hooks.sheets}`, ms: 12 },
    ];
    return j({ status: "ok", lead_id: res.meta.last_row_id, bot_reply: botReply, hooks, trace });
  }

  if (pathname === "/api/demo/clinic/lead-action" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const leadId = Number(body.id || 0);
    const lead = leadId
      ? await db.prepare("SELECT * FROM demo_clinic_leads WHERE id = ?").bind(leadId).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_clinic_leads ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    if (!lead) return j({ error: true, detail: "Clinic lead not found" }, 404);

    let botReply = "";
    let trace: TraceStep[] = [];

    if (action === "update_stage") {
      const stage = String(body.stage || "AI_QUALIFIED");
      await db.prepare("UPDATE demo_clinic_leads SET stage = ? WHERE id = ?").bind(stage, lead.id).run();
      return j({
        status: "ok",
        trace: [{ stage: 4, node: "Lead Stage Updated", detail: `${lead.lead_name} -> ${stage}`, ms: 10 }],
      });
    }

    if (action === "qualify_ai") {
      botReply = `Namaste ${lead.lead_name} ji! Quick 2 questions taaki ${lead.assigned_doctor} aapke liye best slot reserve karein: 1) Pain/urgency hai? 2) Morning ya Evening prefer karenge?`;
      await db.prepare("UPDATE demo_clinic_leads SET stage = 'AI_QUALIFIED', ai_score = MIN(99, ai_score + 5), last_message = ? WHERE id = ?")
        .bind(botReply, lead.id)
        .run();
      trace = [
        { stage: 2, node: "AI Qualifier", detail: `Sent treatment & timing qualification to ${lead.lead_name}`, ms: 64 },
        { stage: 3, node: "WhatsApp API", detail: "Interactive quick-reply prompt delivered", ms: 41 },
        { stage: 4, node: "Lead CRM", detail: "Updated stage -> AI_QUALIFIED", ms: 11 },
      ];
    } else if (action === "drip_next") {
      if (["APPOINTMENT_BOOKED", "CONVERTED", "LOST"].includes(String(lead.stage))) {
        return j({
          status: "halted",
          bot_reply: `Auto-Halt Guard: ${lead.lead_name} is already ${lead.stage}. No follow-up spam sent!`,
          trace: [{ stage: 4, node: "Auto-Halt Guard", detail: `Skipped drip — lead already ${lead.stage}`, ms: 8 }],
        });
      }
      const nextStep = Number(lead.drip_step || 0) < 1 ? 1 : Number(lead.drip_step) < 3 ? 3 : 7;
      botReply = nextStep === 3
        ? `Namaste ${lead.lead_name} ji! SmileCraft mein **${lead.treatment_interest}** 100% painless protocol se hota hai. Is week ke morning slots open hain — book karein?`
        : `Hi ${lead.lead_name} ji, last reminder from SmileCraft Dental — jab bhi checkup plan ho bas YES reply kar dena!`;
      await db.prepare("UPDATE demo_clinic_leads SET stage = 'FOLLOW_UP_DRIP', drip_step = ?, last_message = ? WHERE id = ?")
        .bind(nextStep, botReply, lead.id)
        .run();
      trace = [
        { stage: 3, node: `Day-${nextStep} Drip`, detail: `Dispatched follow-up to ${lead.lead_name}`, ms: 52 },
        { stage: 4, node: "Lead CRM", detail: `stage -> FOLLOW_UP_DRIP (Step Day ${nextStep})`, ms: 10 },
      ];
    } else if (action === "convert_to_appointment") {
      const slot = String(body.slot_time || "Tomorrow 11:00 AM");
      const fee = /implant/i.test(String(lead.treatment_interest)) ? 8500 : /aligner|brace/i.test(String(lead.treatment_interest)) ? 4500 : 1800;
      const gcal = buildGoogleCalendarUrl({
        title: `${lead.treatment_interest} — ${lead.lead_name}`,
        scheduledAtIso: new Date(Date.now() + 86400000).toISOString(),
        details: `Converted from Lead (${lead.source}) | Doctor: ${lead.assigned_doctor}`,
      });
      await db.prepare("UPDATE demo_clinic_leads SET stage = 'APPOINTMENT_BOOKED', last_message = 'Converted to Chair Booking!' WHERE id = ?")
        .bind(lead.id)
        .run();
      const apptRes = await db
        .prepare("INSERT INTO demo_clinic_appointments (patient_name, phone, treatment, slot_time, status, reminder_stage, doctor_name, fee_inr, gcal_url, created_at) VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '24h Reminder Scheduled', ?, ?, ?, ?)")
        .bind(lead.lead_name, lead.phone, lead.treatment_interest, slot, lead.assigned_doctor, fee, gcal, nowIstIso())
        .run();
      await dispatchDemoWebhooks(db, {
        event: "clinic_lead_converted",
        vertical: "clinic",
        targetTab: "Clinic_Leads",
        record: { ...lead, stage: "APPOINTMENT_BOOKED", last_message: "Converted to Chair Booking!" },
      });
      await dispatchDemoWebhooks(db, {
        event: "clinic_appointment_created",
        vertical: "clinic",
        targetTab: "Clinic_Appointments",
        record: { id: apptRes.meta.last_row_id, patient_name: lead.lead_name, phone: lead.phone, treatment: lead.treatment_interest, slot_time: slot, status: "PENDING_CONFIRMATION", doctor_name: lead.assigned_doctor, fee_inr: fee },
      });
      botReply = `Confirmed ${lead.lead_name} ji! Aapka **${lead.treatment_interest}** slot **${slot}** (${lead.assigned_doctor}) book ho gaya hai aur lead follow-up drip automatically STOP ho gaya hai.`;
      trace = [
        { stage: 4, node: "Lead Converted", detail: `${lead.lead_name} moved to APPOINTMENT_BOOKED`, ms: 14 },
        { stage: 5, node: "Calendar + Sheet", detail: `Booked ${slot} with ${lead.assigned_doctor} (Rs. ${fee})`, ms: 26 },
        { stage: 6, node: "Reminder Engine", detail: "Queued 24h & 2h no-show reminders", ms: 12 },
      ];
    }

    if (action !== "convert_to_appointment") {
      const updatedLead = await db.prepare("SELECT * FROM demo_clinic_leads WHERE id = ?").bind(lead.id).first<Record<string, unknown>>();
      await dispatchDemoWebhooks(db, {
        event: `clinic_${action}`,
        vertical: "clinic",
        targetTab: "Clinic_Leads",
        record: updatedLead || lead,
        message: botReply,
      });
    }

    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/clinic/book" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.patient_name || "Guest Patient").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820112233"));
    const treatment = String(body.treatment || "Dental Checkup & Scaling");
    const slot = String(body.slot_time || "Tomorrow 11:00 AM");
    const doctor = String(body.doctor_name || "Dr. Ananya Rao");
    const ts = nowIstIso();
    const gcal = buildGoogleCalendarUrl({ title: `${treatment} — ${name}`, scheduledAtIso: new Date(Date.now() + 86400000).toISOString(), details: `Booked via PavitraAI Clinic Bot | ${phone}` });

    const res = await db
      .prepare("INSERT INTO demo_clinic_appointments (patient_name, phone, treatment, slot_time, status, reminder_stage, doctor_name, fee_inr, gcal_url, created_at) VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '24h Reminder Scheduled', ?, 1800, ?, ?)")
      .bind(name, phone, treatment, slot, doctor, gcal, ts)
      .run();

    const trace: TraceStep[] = [
      { stage: 1, node: "WhatsApp Webhook", detail: `Direct booking from ${name} (${phone})`, ms: 16 },
      { stage: 2, node: "AI Slot Parser", detail: `Extracted "${treatment}" @ "${slot}"`, ms: 72 },
      { stage: 5, node: "Google Calendar", detail: `Synced ${doctor} chair & invite link`, ms: 21 },
      { stage: 6, node: "Reminder Queue", detail: "Scheduled 24h & 2h patient confirmation", ms: 11 },
    ];
    const botReply = `Namaste ${name} ji! Aapki **${treatment}** appointment **${slot}** (${doctor}) reserve ho gayi hai. Visit se 24h aur 2h pehle reminder milega!`;
    return j({ status: "ok", appointment_id: res.meta.last_row_id, gcal_url: gcal, bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/clinic/action" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const id = Number(body.id || 0);
    const appt = id
      ? await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(id).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    if (!appt) return j({ error: true, detail: "No appointment selected" }, 404);

    let botReply = "";
    let trace: TraceStep[] = [];

    if (action === "remind_24h" || action === "remind_2h") {
      const label = action === "remind_24h" ? "24-Hour Reminder Sent" : "2-Hour Reminder Sent";
      await db.prepare("UPDATE demo_clinic_appointments SET reminder_stage = ? WHERE id = ?").bind(label, appt.id).run();
      botReply = `Namaste ${appt.patient_name} ji! Gentle reminder from SmileCraft Dental: aapka **${appt.treatment}** slot **${appt.slot_time}** (${appt.doctor_name}) par hai. Confirm karne ke liye **YES** reply karein!`;
      trace = [
        { stage: 5, node: "Reminder Cron", detail: `${label} fired for ${appt.patient_name}`, ms: 13 },
        { stage: 3, node: "WhatsApp API", detail: `Delivered to ${appt.phone}`, ms: 58 },
      ];
    } else if (action === "confirm_yes") {
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'CONFIRMED', reminder_stage = 'Confirmed via WhatsApp' WHERE id = ?").bind(appt.id).run();
      botReply = `Thank you ${appt.patient_name} ji! Aapka **${appt.slot_time}** slot **CONFIRMED** ho gaya hai. ${appt.doctor_name} aapka wait karenge!`;
      trace = [
        { stage: 3, node: "Inbound Reply", detail: `${appt.patient_name} replied "YES"`, ms: 14 },
        { stage: 5, node: "Clinic Calendar", detail: "Appointment status -> CONFIRMED", ms: 12 },
      ];
    } else if (action === "reschedule") {
      const newSlot = String(body.new_slot || "Sunday 11:30 AM");
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'RESCHEDULED', slot_time = ?, reminder_stage = 'Rescheduled Auto' WHERE id = ?").bind(newSlot, appt.id).run();
      botReply = `No problem ${appt.patient_name} ji! Slot **${newSlot}** par shift ho gaya hai aur purana slot waitlist patients ke liye open ho gaya!`;
      trace = [
        { stage: 2, node: "AI Rescheduler", detail: `Moved slot to ${newSlot}`, ms: 65 },
        { stage: 5, node: "Waitlist Notify", detail: "Freed old chair slot automatically", ms: 22 },
      ];
    } else if (action === "recall_6m") {
      botReply = `Namaste ${appt.patient_name} ji! Aapki last dental scaling ko 6 months ho gaye hain. Preventive checkup book karein?`;
      trace = [
        { stage: 6, node: "6-Month Recall", detail: `Sent preventive recall to ${appt.patient_name}`, ms: 34 },
      ];
    } else if (action === "review_submit") {
      const rating = Number(body.rating || 5);
      const feedback = String(body.feedback || "");
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'COMPLETED', rating = ?, feedback = ?, reminder_stage = ? WHERE id = ?")
        .bind(rating, feedback, `Rated ${rating}★`, appt.id)
        .run();
      if (rating >= 4) {
        botReply = `Thank you ${appt.patient_name} ji for **${rating}★**! 10 seconds mein Google Maps par review share karein: https://g.page/r/smilecraft-dental-review`;
        trace = [
          { stage: 6, node: "Review Router", detail: `5★ rating -> sent public Google Maps link`, ms: 21 },
        ];
      } else {
        botReply = `Thank you for honest feedback ${appt.patient_name} ji (${rating}/5). Humne concern **privately** Senior Doctor ko bhej diya hai — 15 mins mein call aayega.`;
        trace = [
          { stage: 6, node: "Private Escalation", detail: `Intercepted ${rating}★ -> alerted Senior Doctor privately`, ms: 28 },
        ];
      }
    }
    const updatedAppt = await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(appt.id).first<Record<string, unknown>>();
    await dispatchDemoWebhooks(db, {
      event: `clinic_appt_${action}`,
      vertical: "clinic",
      targetTab: "Clinic_Appointments",
      record: updatedAppt || appt,
      message: botReply,
    });
    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/clinic/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const low = msg.toLowerCase();
    let reply = "Namaste! Main SmileCraft Dental ki AI Receptionist hoon. Aap appointment book kar sakte hain, fees pooch sakte hain, ya slot confirm kar sakte hain.";
    if (/yes|confirm|ok|haa/.test(low)) reply = "Aapki appointment CONFIRMED mark ho gayi hai! Reminder 2 hours pehle aa jayega.";
    else if (/fee|price|cost|kitna/.test(low)) reply = "Initial consultation Rs. 400 hai (treatment mein adjust hota hai) aur Ultrasonic Scaling Rs. 1,200 se start hai. Slot book karein?";
    else if (/book|slot|tomorrow|kal|pain|implant|braces/.test(low)) reply = "Kal 11:00 AM, 04:30 PM & 06:15 PM slots open hain! Upar Lead/Booking form se turant lock karein.";
    return j({
      status: "ok",
      bot_reply: reply,
      trace: [
        { stage: 1, node: "WhatsApp Hook", detail: `Msg: "${msg.slice(0, 40)}"`, ms: 12 },
        { stage: 2, node: "PavitraAI LLM", detail: "Generated Hinglish+EN clinic reply", ms: 79 },
        { stage: 3, node: "WhatsApp Reply", detail: "Delivered <120ms", ms: 24 },
      ],
    });
  }

  if (pathname === "/api/demo/clinic/n8n-blueprint" && method === "GET") {
    const wf = buildClientN8nWorkflow({
      clientName: "SmileCraft Dental & Ortho Studio",
      clientSlug: "smilecraft-dental",
      category: "clinic",
      whatsappPhoneId: "YOUR_WHATSAPP_PHONE_ID",
      statusCallbackUrl: `${origin}/api/webhooks/n8n-status`,
    });
    return new Response(JSON.stringify(wf, null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="pavitra_ai_clinic_automation.json"' },
    });
  }

  // ==================== GYM 5-STEP AUTOMATION (QR FORM -> SHEETS -> DAILY N8N -> WHATSAPP CLOUD API -> OWNER DASHBOARD) ====================
  if (pathname === "/api/demo/gym/state" && method === "GET") {
    await ensureGymSeeds(db);
    const { results: rawMembers } = await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC").all<Record<string, unknown>>();
    const members: Array<Record<string, unknown>> = rawMembers.map((m) => {
      const daysLeft = m.expiry_date ? diffDaysFromTodayIst(String(m.expiry_date)) : Number(m.days_metric ?? 3);
      return { ...m, days_left: daysLeft };
    });

    const activeMembers = members.filter((m) => m.fee_status === "PAID" || Number(m.days_left) > 0).length;
    const expiringSoon = members.filter((m) => Number(m.days_left) <= 3 && m.fee_status !== "PAID").length;
    const pendingFeesInr = members
      .filter((m) => m.fee_status !== "PAID")
      .reduce((acc, m) => acc + Number(m.plan_fee_inr || 0), 0);
    const paymentsReceivedInr = members
      .filter((m) => m.fee_status === "PAID")
      .reduce((acc, m) => acc + Number(m.plan_fee_inr || 0), 0);
    const eligibleDailyCount = members.filter(
      (m) => Number(m.days_left) <= 3 && m.fee_status !== "PAID" && Number(m.whatsapp_opt_in) === 1
    ).length;
    const waitingApprovalCount = members.filter((m) => m.fee_status === "VERIFICATION_PENDING").length;

    return j({
      gym_name: "IronCore Fitness Club",
      today_ist: istDateOffsetYmd(0),
      members,
      stats: {
        total_members: members.length,
        active_members: activeMembers,
        expiring_soon: expiringSoon,
        pending_fees_inr: pendingFeesInr,
        payments_received_inr: paymentsReceivedInr,
        eligible_daily_count: eligibleDailyCount,
        waiting_approval_count: waitingApprovalCount,
      },
    });
  }

  if (pathname === "/api/demo/gym/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_gym_leads").run();
    await db.prepare("DELETE FROM demo_gym_members").run();
    await ensureGymSeeds(db);
    return j({ status: "reset" });
  }

  // Step 1 -> Step 2: Member scans Reception QR -> fills Google Form -> saves straight to Google Sheet DB
  if (pathname === "/api/demo/gym/form-submit" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.member_name || "New Gym Member").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820776655"));
    const planInfo = resolveGymPlan(String(body.plan || "quarterly"));
    const simulate3Days = Boolean(body.simulate_3_days);
    const optIn = body.whatsapp_opt_in !== false && Number(body.whatsapp_opt_in) !== 0 ? 1 : 0;

    let startYmd = String(body.start_date || "").trim();
    let expiryYmd = "";
    if (simulate3Days) {
      expiryYmd = istDateOffsetYmd(3);
      startYmd = istDateOffsetYmd(3 - planInfo.days);
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startYmd)) startYmd = istDateOffsetYmd(0);
      expiryYmd = istDateOffsetYmd(planInfo.days, startYmd);
    }
    const daysLeft = diffDaysFromTodayIst(expiryYmd);
    const feeStatus = simulate3Days ? "PENDING" : (body.fee_status === "PAID" ? "PAID" : "PENDING");
    const status = feeStatus === "PAID" ? "ACTIVE" : daysLeft <= 3 ? "EXPIRING_SOON" : "ACTIVE";
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 14) || "member";
    const payLink = `https://rzp.io/i/ironcore-${slug}`;
    const note = optIn
      ? (daysLeft <= 3 ? "Saved from QR Google Form — eligible for daily 3-day WhatsApp check." : "Saved from QR Google Form — reminder opt-in YES.")
      : "Saved from QR Google Form — member opted OUT of WhatsApp messages.";

    const ts = nowIstIso();
    const res = await db
      .prepare(
        `INSERT INTO demo_gym_members (
          member_name, phone, goal_or_plan, plan_fee_inr, start_date, expiry_date, whatsapp_opt_in,
          fee_status, payment_link, reminder_sent, lead_type, days_metric, status, drip_day, last_bot_message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'EXPIRING', ?, ?, 0, ?, ?)`
      )
      .bind(name, phone, planInfo.label, planInfo.fee, startYmd, expiryYmd, optIn, feeStatus, payLink, daysLeft, status, note, ts)
      .run();

    const row = await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(res.meta.last_row_id).first<Record<string, unknown>>();
    const upiId = "ironcorefitness@okicici";

    const welcomeMessage = optIn
      ? `Namaste ${name}! 👋 Welcome to *IronCore Fitness Club* 💪\n\nYour registration is confirmed:\n• Plan: *${planInfo.label}*\n• Start Date: ${startYmd}\n• Valid Till: *${expiryYmd}*\n• Fee Status: *${feeStatus}* (₹${planInfo.fee.toLocaleString("en-IN")})\n\nGym Hours: Mon–Sat 5:30 AM – 10:00 PM.\nPay via UPI QR / link below or ask me anything anytime!`
      : `Namaste ${name}! Your *${planInfo.label}* registration at IronCore Fitness is saved (Valid: ${startYmd} to ${expiryYmd}). Reminder opt-in is OFF, so you won't receive renewal pings on WhatsApp.`;

    const ownerNotification = `🆕 *New Registration (QR Form)*\nMember: *${name}* (${phone})\nPlan: ${planInfo.label}\nExpiry: ${expiryYmd} (${daysLeft}d left)\nFee: *${feeStatus}* • Reminders: ${optIn ? "Opted In ✓" : "Opted Out ✕"}`;

    const trace: TraceStep[] = [
      { stage: 1, node: "1. Google Form (QR)", detail: `${name} (${phone}) picked ${planInfo.label} • Opt-in: ${optIn ? "YES" : "NO"}`, ms: 14 },
      { stage: 2, node: "2. Google Sheets", detail: `Row saved • Expiry: ${expiryYmd} (${daysLeft}d left)`, ms: 18 },
      { stage: 5, node: "5. Owner Dashboard", detail: `Updated totals (${feeStatus}) from Sheet`, ms: 8 },
    ];
    return j({
      status: "ok",
      member: { ...row, days_left: daysLeft },
      welcome_message: welcomeMessage,
      owner_notification: ownerNotification,
      upi_id: upiId,
      show_qr_pay_card: feeStatus !== "PAID",
      trace,
    });
  }

  // Step 3 -> Step 4: Daily n8n check (expiry <= 3 days AND opted-in) -> WhatsApp Business Cloud API Approved Template
  if (pathname === "/api/demo/gym/run-daily-check" && method === "POST") {
    await ensureGymSeeds(db);
    const { results: rawMembers } = await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC").all<Record<string, unknown>>();

    const sentMessages: Array<{
      id: number;
      member_name: string;
      phone: string;
      plan: string;
      fee_inr: number;
      expiry_date: string;
      days_left: number;
      payment_link: string;
      upi_id: string;
      template_name: string;
      template_text: string;
    }> = [];
    const skippedOptOut: Array<{ id: number; member_name: string; days_left: number; reason: string }> = [];

    for (const m of rawMembers) {
      const daysLeft = m.expiry_date ? diffDaysFromTodayIst(String(m.expiry_date)) : Number(m.days_metric ?? 3);
      if (daysLeft <= 3 && String(m.fee_status || "PENDING") !== "PAID") {
        if (Number(m.whatsapp_opt_in) === 1) {
          const planName = String(m.goal_or_plan || "Gym Plan");
          const feeInr = Number(m.plan_fee_inr || 4500);
          const payLink = String(m.payment_link || `https://rzp.io/i/ironcore-${m.id}`);
          const templateText = `Hi ${m.member_name} 👋\n\nFriendly reminder from *IronCore Fitness Club*:\nYour *${planName}* expires in *${Math.max(0, daysLeft)} days* (${m.expiry_date}) and renewal fee of *₹${feeInr.toLocaleString("en-IN")}* is pending.\n\nScan the UPI QR below or tap the quick pay link to keep your streak active:`;
          await db
            .prepare("UPDATE demo_gym_members SET reminder_sent = 1, drip_day = 1, status = 'REMINDER_SENT', last_bot_message = ? WHERE id = ?")
            .bind(templateText, m.id)
            .run();

          sentMessages.push({
            id: Number(m.id),
            member_name: String(m.member_name),
            phone: String(m.phone),
            plan: planName,
            fee_inr: feeInr,
            expiry_date: String(m.expiry_date),
            days_left: daysLeft,
            payment_link: payLink,
            upi_id: "ironcorefitness@okicici",
            template_name: "gym_renewal_3day_reminder_v1",
            template_text: templateText,
          });
        } else {
          skippedOptOut.push({
            id: Number(m.id),
            member_name: String(m.member_name),
            days_left: daysLeft,
            reason: "Opted Out (Consent = NO) — skipped cleanly",
          });
        }
      }
    }

    const totalDueInr = sentMessages.reduce((s, x) => s + x.fee_inr, 0);
    const ownerNotification = `⚡ *Daily 9:00 AM Renewal Summary*\nScanned ${rawMembers.length} members in Sheet.\n• Sent reminders + UPI QR/Link: *${sentMessages.length}* (${sentMessages.map((x) => x.member_name).join(", ") || "None"})\n• Pending amount reminded: *₹${totalDueInr.toLocaleString("en-IN")}*\n• Skipped (Opted Out): ${skippedOptOut.length}`;

    const trace: TraceStep[] = [
      { stage: 3, node: "3. Daily Automation Check", detail: `Scanned ${rawMembers.length} Sheet rows -> matched ${sentMessages.length} expiring <=3d & opted in (${skippedOptOut.length} opted-out skipped)`, ms: 19 },
      { stage: 4, node: "4. WhatsApp Template Preview", detail: sentMessages.length ? `Prepared ${sentMessages.length} approved template reminder(s) + UPI QR/link` : "No pending opted-in members within 3 days", ms: 24 },
      { stage: 5, node: "5. Owner Dashboard", detail: "Updated Reminded / Pending summary from Sheet", ms: 9 },
    ];

    return j({
      status: "ok",
      scanned_count: rawMembers.length,
      sent_count: sentMessages.length,
      skipped_count: skippedOptOut.length,
      sent_messages: sentMessages,
      skipped_opt_out: skippedOptOut,
      owner_notification: ownerNotification,
      trace,
    });
  }

  // Simulate payment link click OR toggling WhatsApp consent in Sheet
  if (pathname === "/api/demo/gym/mark-paid" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id || 0);
    const m = await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!m) return j({ error: true, detail: "Member not found" }, 404);

    const planInfo = resolveGymPlan(String(m.goal_or_plan || "quarterly"));
    const newStart = istDateOffsetYmd(0);
    const newExpiry = istDateOffsetYmd(planInfo.days);
    const feeInr = Number(m.plan_fee_inr || planInfo.fee);
    const confirmMsg = `Payment received! ✅ Thank you *${m.member_name}*.\n\n• Plan: *${planInfo.label}*\n• Amount Paid: *₹${feeInr.toLocaleString("en-IN")}*\n• New Expiry Date: *${newExpiry}*\n\nSee you on the gym floor! 💪`;
    const ownerNotification = `💰 *Fee Payment Received*\nMember: *${m.member_name}* (${m.phone})\nAmount: *₹${feeInr.toLocaleString("en-IN")}* (${planInfo.label})\nSheet updated -> PAID • Next expiry: ${newExpiry}`;

    await db
      .prepare("UPDATE demo_gym_members SET fee_status = 'PAID', status = 'ACTIVE', start_date = ?, expiry_date = ?, days_metric = ?, reminder_sent = 0, last_bot_message = ? WHERE id = ?")
      .bind(newStart, newExpiry, planInfo.days, confirmMsg, id)
      .run();

    const trace: TraceStep[] = [
      { stage: 4, node: "4. Payment Completed", detail: `${m.member_name} paid ₹${feeInr} via UPI/link`, ms: 18 },
      { stage: 2, node: "2. Google Sheets", detail: `Updated fee_status = PAID • Next expiry: ${newExpiry}`, ms: 12 },
      { stage: 5, node: "5. Owner Dashboard", detail: `Moved ₹${feeInr} from Pending -> Payments Received`, ms: 8 },
    ];
    return j({ status: "ok", bot_reply: confirmMsg, owner_notification: ownerNotification, trace });
  }

  if (pathname === "/api/demo/gym/toggle-optin" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id || 0);
    const m = await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!m) return j({ error: true, detail: "Member not found" }, 404);
    const nextVal = Number(m.whatsapp_opt_in) === 1 ? 0 : 1;
    const note = nextVal ? "Member opted IN for WhatsApp renewal alerts." : "Member opted OUT — automation will skip messages.";
    await db.prepare("UPDATE demo_gym_members SET whatsapp_opt_in = ?, last_bot_message = ? WHERE id = ?").bind(nextVal, note, id).run();
    return j({
      status: "ok",
      whatsapp_opt_in: nextVal,
      owner_notification: `⚙️ *Consent Changed in Sheet*\n${m.member_name} -> ${nextVal ? "Opted In (YES)" : "Opted Out (NO)"}`,
      trace: [{ stage: 2, node: "2. Google Sheets", detail: `${m.member_name} consent -> ${nextVal ? "OPTED IN" : "OPTED OUT"}`, ms: 11 }],
    });
  }

  if (pathname === "/api/demo/gym/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const history = Array.isArray(body.history) ? (body.history as Array<{ sender?: string; text?: string }>) : [];
    const memberId = Number(body.member_id || 0);
    const m = memberId
      ? await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(memberId).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    const name = m ? String(m.member_name) : "Friend";
    const phone = m ? String(m.phone) : "";
    const plan = m ? String(m.goal_or_plan) : "Quarterly Plan (₹4,500)";
    const feeInr = m ? Number(m.plan_fee_inr || 4500) : 4500;
    const expiry = m ? String(m.expiry_date || "") : istDateOffsetYmd(3);
    const payLink = m ? String(m.payment_link || "https://rzp.io/i/ironcore") : "https://rzp.io/i/ironcore";
    const upiId = "ironcorefitness@okicici";
    const low = msg.toLowerCase();
    const lastBot = [...history].reverse().find((h) => h.sender === "bot")?.text?.toLowerCase() || "";

    let updatedSheet = false;
    let showQrPayCard = false;
    let showLocationCard = false;
    let ownerNotification = "";
    let ownerApprovalMember: Record<string, unknown> | null = null;
    const replyParts: string[] = [];

    // Priority 1: Customer Opt-Out
    if (m && /(stop|opt[\s-]?out|unsubscribe|nahi chahiye|band kar|don't message)/i.test(low)) {
      await db.prepare("UPDATE demo_gym_members SET whatsapp_opt_in = 0, last_bot_message = 'Member opted OUT via WhatsApp.' WHERE id = ?").bind(m.id).run();
      replyParts.push(`Understood ${name} 🙏 We've marked your reminder preference as *Opted Out* in our Sheet. You will not receive automated renewal pings.`);
      ownerNotification = `🛑 *Member Opted Out on WhatsApp*\n${name} (${phone}) replied "${msg}". Automated reminders stopped cleanly.`;
      updatedSheet = true;
    }
    // Priority 2: Customer claims they made payment -> DO NOT auto-confirm! Send to Owner for approval.
    else if (m && /(paid|screenshot|utr|done|bhej diya|payment complete|kar diya|transfer|sent money|gpay kiya|pay kar)/i.test(low)) {
      await db
        .prepare("UPDATE demo_gym_members SET fee_status = 'VERIFICATION_PENDING', status = 'PENDING_APPROVAL', last_bot_message = ? WHERE id = ?")
        .bind(`Customer submitted payment note: "${msg.slice(0, 60)}" — awaiting Owner verification.`, m.id)
        .run();
      replyParts.push(`Thank you *${name}*! 🙏 We've received your payment update (*${msg}*) and sent it to the Gym Owner for verification.\n\nAs soon as the Owner checks and approves it, your official *Payment Confirmation* & updated validity date will arrive right here on WhatsApp! ✅`);
      ownerNotification = `⚠️ *Payment Verification Needed*\nMember: *${name}* (${phone})\nPlan: ${plan} (*₹${feeInr.toLocaleString("en-IN")}*)\nCustomer message: "${msg}"\nPlease check UPI/bank statement & tap Approve below.`;
      ownerApprovalMember = { id: Number(m.id), member_name: name, fee_inr: feeInr, plan };
      updatedSheet = true;
    } else {
      // Multi-topic intelligent matching so compound questions are answered thoroughly
      const asksLocation = /(location|address|map|where|kahan|kidhar|direction|landmark|sector|branch|parking|metro)/i.test(low);
      const asksTimings = /(time|timing|open|close|hours|sunday|holiday|morning|evening|ladies|women|batch|crowd|rush)/i.test(low);
      const asksPlans = /(fee|fees|price|pricing|plan|plans|monthly|quarterly|annual|half|cost|charges|kitna|kitne|discount|couple|student|offer)/i.test(low);
      const asksTrial = /(trial|demo|visit|tour|join|admission|start|beginner|fat loss|weight|muscle|gain|diet|body)/i.test(low);
      const asksPt = /(pt|personal|coach|trainer|Vikram|Rhea)/i.test(low);
      const asksFacilities = /(ac|locker|shower|washroom|machine|equipment|cardio|crossfit|dumbell|steam|water|clean|hygiene)/i.test(low);
      const asksFreeze = /(freeze|hold|pause|travel|vacation|chutti|extend)/i.test(low);
      const asksExpiry = /(expiry|expire|kab|valid|validity|status|due|pending)/i.test(low);
      const asksQr = /(qr|upi|link|pay|scanner|gpay|phonepe|paytm|renew|bhejo)/i.test(low);

      if (asksLocation) {
        replyParts.push(`📍 *IronCore Fitness Club Location:*\n2nd Floor, Lotus Square Mall, Sector 50 Main Road, Noida (200m from Sector 50 Metro Gate 2).\n• Free covered basement car & bike parking!\nI've attached our Google Maps pin right below 👇`);
        showLocationCard = true;
      }

      if (asksTimings) {
        replyParts.push(`⏰ *Club Timings & Batches:*\n• *Mon–Sat:* 5:30 AM – 10:00 PM\n• *Sunday:* 7:00 AM – 1:00 PM\n• *Dedicated Ladies Batch:* 11:00 AM – 12:30 PM (Female Coach Rhea)\n• *Calmest hours:* 10:30 AM – 4:00 PM`);
      }

      if (asksPlans) {
        if (/quarterly|3 month|3m/i.test(low)) {
          replyParts.push(`Great pick *${name}*! The *Quarterly Plan (₹4,500)* gives you full 90-day access (saves ₹1,500 vs monthly), free InBody scan + general coach support, plus 14-day travel freeze.`);
          showQrPayCard = m ? String(m.fee_status) !== "PAID" : true;
        } else if (/annual|yearly|12 month/i.test(low)) {
          replyParts.push(`Our *Annual Plan (₹12,000)* is the best value — just ₹1,000/month effective! Includes 365 days access, priority coach check-ins & 30-day travel freeze.`);
          showQrPayCard = m ? String(m.fee_status) !== "PAID" : true;
        } else if (/monthly|1 month/i.test(low)) {
          replyParts.push(`Our *Monthly Plan is ₹2,000* for 30 days with full floor, cardio & locker access — zero admission/registration fee this week!`);
        } else {
          replyParts.push(`💪 *IronCore Membership Plans (No Registration Fee):*\n• *Monthly:* ₹2,000 (30 days)\n• *Quarterly:* ₹4,500 (90 days — *Best Seller, saves ₹1,500*)\n• *Half-Yearly:* ₹8,000 (180 days)\n• *Annual:* ₹12,000 (₹1,000/mo effective)\nStudents & couples get an extra 10% off Quarterly/Annual!`);
        }
      }

      if (asksTrial) {
        const pickedSlot = /(morning|6|7|8|9|10|am|subah)/i.test(low)
          ? "Morning 7:30 AM"
          : /(evening|5|6|7|8|9|pm|shaam)/i.test(low)
            ? "Evening 6:30 PM"
            : "";
        if (pickedSlot || /book|yes|haa|confirm/i.test(low) && /trial|coach/.test(lastBot)) {
          const slotLabel = pickedSlot || "Tomorrow 7:30 AM";
          replyParts.push(`Awesome *${name}*! Your *Free 1-Day Trial Pass & Fitness Assessment* is noted for *${slotLabel}* with Coach Vikram.\nJust bring clean gym shoes & a water bottle!`);
          ownerNotification = `🔥 *Trial Visit Scheduled (AI Chat)*\n${name} (${phone}) booked a Free Trial for *${slotLabel}*.`;
        } else {
          replyParts.push(`🏋️ *Free Trial & Onboarding:*\nYou're welcome to drop in for a *Free 1-Day Trial Pass* + 15-min body-composition & goal check with Coach Vikram!\nWhich slot suits you better — Morning (7–10 AM) or Evening (5–8:30 PM)?`);
          ownerNotification = `🔥 *New Gym Enquiry (AI Assisted)*\n${name} asked: "${msg.slice(0, 85)}"\nAI shared Trial Pass options.`;
        }
      }

      if (asksPt) {
        replyParts.push(`👨‍🏫 *Trainers & Personal Training:*\n• *General Coaching:* Included free on floor (Coach Vikram for Strength & Coach Rhea for Toning/PCOS)\n• *1-on-1 Personal Training:* ₹6,000/mo (dedicated 1-hr coach, form correction + Indian home-food diet plan).`);
        if (!ownerNotification) {
          ownerNotification = `🏋️ *PT Coaching Enquiry*\n${name} (${phone}) asked about Personal Training ("${msg.slice(0, 60)}").`;
        }
      }

      if (asksFacilities) {
        replyParts.push(`✨ *Facilities & Equipment:*\nImported LifeFitness cardio zone, 2 Olympic squat racks, heavy dumbbells up to 50 kg, chilled central AC, filtered RO water, clean showers, digital lockers & free InBody scan every month.`);
      }

      if (asksFreeze) {
        replyParts.push(`❄️ *Plan Freeze / Hold:*\nQuarterly plans & above include up to *14 days free freeze* if you're travelling. Just message your travel dates right here and our desk updates the Sheet.`);
      }

      if (asksExpiry && m) {
        const feeBadge = m.fee_status === "PAID"
          ? "PAID & Active ✅"
          : m.fee_status === "VERIFICATION_PENDING"
            ? "Verification Pending with Owner ⏳"
            : `Pending Renewal (₹${feeInr.toLocaleString("en-IN")})`;
        replyParts.push(`📋 *Your Membership Status (${name}):*\n• Plan: *${plan}*\n• Expiry Date: *${expiry}*\n• Fee Status: *${feeBadge}*`);
        if (String(m.fee_status) === "PENDING") showQrPayCard = true;
      }

      if (asksQr && !asksPlans) {
        if (m && String(m.fee_status) === "PAID") {
          replyParts.push(`Good news *${name}* — your *${plan}* is already marked *PAID* until *${expiry}*! No pending fee right now ✅`);
        } else if (m && String(m.fee_status) === "VERIFICATION_PENDING") {
          replyParts.push(`Your payment note is already with the Owner for verification ⏳ You'll get your confirmation message as soon as it's approved!`);
        } else {
          replyParts.push(`Here are your official payment details for *${plan}* (*₹${feeInr.toLocaleString("en-IN")}*, expires ${expiry}):\nPay via UPI QR or link below and reply *"I paid"* once done — our Owner will verify & confirm right away!`);
          showQrPayCard = true;
        }
      }

      // Context-aware fallback for greetings / short conversational replies / unique questions
      if (!replyParts.length) {
        if (/^(hi|hello|hey|namaste|hii|helo)\b/i.test(low)) {
          replyParts.push(`Namaste *${name}*! 👋 Welcome to *IronCore Fitness Club*.\nHow can I help today — looking for membership plans, a Free Trial Pass, gym location, or checking your plan (${plan})?`);
        } else if (/^(thanks|thank you|thx|ok|okay|thik|great|nice)\b/i.test(low)) {
          replyParts.push(`Most welcome *${name}*! 😊 Ping me anytime if you need our Google Maps location, timings, or payment QR.`);
        } else {
          replyParts.push(`Got it *${name}*! Thanks for reaching out about *"${msg.slice(0, 70)}"*.\n\nI can instantly share:\n• *Membership Fees & Discounts* (starting ₹2,000/mo)\n• *Free 1-Day Trial Pass* & PT coaching details\n• *Exact Location (Sector 50 Noida)* & timings\n• *Your Plan Status (${plan}, exp ${expiry})* or UPI QR\n\nI've also notified our club manager so they can step in personally if needed!`);
          ownerNotification = `💬 *Custom Member Question Needs Attention*\nMember: *${name}* (${phone})\nAsked: "${msg.slice(0, 120)}"`;
        }
      }
    }

    return j({
      status: "ok",
      bot_reply: replyParts.join("\n\n"),
      updated_sheet: updatedSheet,
      show_qr_pay_card: showQrPayCard,
      show_location_card: showLocationCard,
      member_fee_inr: feeInr,
      payment_link: payLink,
      upi_id: upiId,
      owner_notification: ownerNotification,
      owner_approval_member: ownerApprovalMember,
    });
  }

  if (pathname === "/api/demo/gym/n8n-blueprint" && method === "GET") {
    const wf = buildClientN8nWorkflow({
      clientName: "IronCore Fitness Club",
      clientSlug: "ironcore-fitness",
      category: "gym",
      whatsappPhoneId: "YOUR_WHATSAPP_PHONE_ID",
      statusCallbackUrl: `${origin}/api/webhooks/n8n-status`,
    });
    return new Response(JSON.stringify(wf, null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="pavitra_ai_gym_automation.json"' },
    });
  }

  return null;
}
