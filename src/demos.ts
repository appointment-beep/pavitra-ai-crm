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

async function ensureGymSeeds(db: D1Database): Promise<void> {
  const ts = nowIstIso();
  const leadCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_leads").first<{ cnt: number }>();
  if ((leadCount?.cnt || 0) === 0) {
    const gymLeadSeeds = [
      ["Arjun Kapoor", "+919820889900", "Instagram Ad", "Fat Loss (90-Day)", 93, "AI_QUALIFIED", 1, "Tomorrow 07:00 AM", "Coach Vikram", "AI qualified morning batch preference & sent Free Trial Pass."],
      ["Mehek Sharma", "+919845223311", "Google Maps Call", "PCOS & Strength", 90, "NEW_LEAD", 0, "Pending Slot", "Coach Rhea", "Missed enquiry call auto-answered in 8 sec on WhatsApp."],
      ["Devansh Patel", "+919811998877", "Walk-In", "Muscle Gain + PT", 87, "TRIAL_BOOKED", 3, "Today 06:30 PM", "Coach Vikram", "Day-3 trial reminder & coach intro sent automatically."],
      ["Kabir Malhotra", "+919820445566", "Referral", "CrossFit & Conditioning", 95, "JOINED", 1, "Attended", "Coach Rhea", "Joined Quarterly Plan — automated drip halted."],
    ];
    for (const [name, phone, src, goal, score, st, drip, slot, trainer, msg] of gymLeadSeeds) {
      await db
        .prepare("INSERT INTO demo_gym_leads (lead_name, phone, source, fitness_goal, ai_score, stage, drip_step, trial_slot, assigned_trainer, last_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(name, phone, src, goal, score, st, drip, slot, trainer, msg, ts)
        .run();
    }
  }

  const memCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_members").first<{ cnt: number }>();
  if ((memCount?.cnt || 0) === 0) {
    const memSeeds = [
      ["Neha Kapoor", "+919845112233", "Quarterly Plan (Rs. 4,500)", "EXPIRING", 2, "ACTIVE_DRIP", 0, "Hi Neha! Aapki IronCore membership 2 din mein expire ho rahi hai. Early renewal slot lock karne ke liye RENEW 3M reply karein."],
      ["Siddharth Nair", "+919900223344", "Annual Strength Plan (Rs. 12,000)", "ABSENTEE", 16, "ACTIVE_DRIP", 0, "Hey Siddharth! 16 din se gym mein dikhe nahi — sab theek hai? Monday ko light comeback session book karein?"],
      ["Vikram Singh", "+919876112233", "Monthly Transformation (Rs. 2,000)", "EXPIRING", 7, "ACTIVE_DRIP", 0, "Hi Vikram! 7-day renewal heads-up: apna current rate lock rakhne ke liye reply karein."],
      ["Kabir Malhotra", "+919820445566", "Quarterly Plan (Rs. 4,500)", "RENEWED", 90, "RENEWED", 1, "Welcome to IronCore Family! Membership active."],
    ];
    for (const [name, phone, plan, ltype, days, st, drip, msg] of memSeeds) {
      await db
        .prepare("INSERT INTO demo_gym_members (member_name, phone, goal_or_plan, lead_type, days_metric, status, drip_day, last_bot_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(name, phone, plan, ltype, days, st, drip, msg, ts)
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

  // ==================== GYM FULL AUTOMATION + LMS ====================
  if (pathname === "/api/demo/gym/state" && method === "GET") {
    await ensureGymSeeds(db);
    const { results: leads } = await db.prepare("SELECT * FROM demo_gym_leads ORDER BY id DESC").all<Record<string, unknown>>();
    const { results: members } = await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC").all<Record<string, unknown>>();
    const trials = leads.filter((l) => l.stage === "TRIAL_BOOKED" || l.stage === "TRIAL_ATTENDED").length;
    const joined = leads.filter((l) => l.stage === "JOINED").length;
    const renewed = members.filter((m) => m.status === "RENEWED").length;
    const winbacks = members.filter((m) => m.status === "RETURNING").length;
    const estMrr = (joined + renewed) * 4500;

    return j({
      gym_name: "IronCore Fitness Club",
      leads,
      members,
      stats: {
        total_leads: leads.length,
        trials_booked: trials,
        total_members: members.length,
        renewed_joined: joined + renewed,
        winbacks,
        est_mrr_inr: estMrr,
      },
    });
  }

  if (pathname === "/api/demo/gym/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_gym_leads").run();
    await db.prepare("DELETE FROM demo_gym_members").run();
    await ensureGymSeeds(db);
    return j({ status: "reset" });
  }

  if (pathname === "/api/demo/gym/lead" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.lead_name || "New Gym Lead").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820776655"));
    const source = String(body.source || "Instagram Ad");
    const goal = String(body.fitness_goal || "Fat Loss Transformation");
    const trainer = /crossfit|strength/i.test(goal) ? "Coach Vikram" : "Coach Rhea";
    const score = /pt|fat loss|transformation/i.test(goal) ? 91 : 84;
    const botReply = `Hey ${name}! IronCore Fitness Club mein aapka swagat hai (${source})! **${goal}** ke liye ${trainer} ke saath aapka **1-Day Free Trial Pass** ready hai. Morning 7 AM ya Evening 6 PM prefer karenge?`;
    const ts = nowIstIso();

    const res = await db
      .prepare("INSERT INTO demo_gym_leads (lead_name, phone, source, fitness_goal, ai_score, stage, drip_step, trial_slot, assigned_trainer, last_message, created_at) VALUES (?, ?, ?, ?, ?, 'NEW_LEAD', 1, 'Pending Slot', ?, ?, ?)")
      .bind(name, phone, source, goal, score, trainer, botReply, ts)
      .run();

    const createdGymLead = await db.prepare("SELECT * FROM demo_gym_leads WHERE id = ?").bind(res.meta.last_row_id).first<Record<string, unknown>>();
    const hooks = await dispatchDemoWebhooks(db, {
      event: "gym_lead_captured",
      vertical: "gym",
      targetTab: "Gym_Leads",
      record: createdGymLead || { id: res.meta.last_row_id, lead_name: name, phone, source, fitness_goal: goal, ai_score: score, stage: "NEW_LEAD", assigned_trainer: trainer },
      message: botReply,
    });

    const trace: TraceStep[] = [
      { stage: 1, node: source, detail: `Captured lead ${name} (${phone})`, ms: 15 },
      { stage: 2, node: "AI Lead Scorer", detail: `Score ${score}/100 · Assigned ${trainer}`, ms: 71 },
      { stage: 3, node: "WhatsApp Trial Bot", detail: `Trial pass queued (API: ${hooks.whatsapp})`, ms: 49 },
      { stage: 4, node: "Gym CRM + Sync", detail: `Lead #${res.meta.last_row_id} · n8n:${hooks.n8n} · sheet:${hooks.sheets}`, ms: 12 },
    ];
    return j({ status: "ok", lead_id: res.meta.last_row_id, bot_reply: botReply, hooks, trace });
  }

  if (pathname === "/api/demo/gym/lead-action" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const leadId = Number(body.id || 0);
    const lead = leadId
      ? await db.prepare("SELECT * FROM demo_gym_leads WHERE id = ?").bind(leadId).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_gym_leads ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    if (!lead) return j({ error: true, detail: "Gym lead not found" }, 404);

    let botReply = "";
    let trace: TraceStep[] = [];

    if (action === "update_stage") {
      const stage = String(body.stage || "AI_QUALIFIED");
      await db.prepare("UPDATE demo_gym_leads SET stage = ? WHERE id = ?").bind(stage, lead.id).run();
      return j({
        status: "ok",
        trace: [{ stage: 4, node: "Lead Stage Updated", detail: `${lead.lead_name} -> ${stage}`, ms: 10 }],
      });
    }

    if (action === "book_trial") {
      const slot = String(body.trial_slot || "Tomorrow 07:00 AM");
      botReply = `Done ${lead.lead_name}! Aapka **Free Trial Session (${lead.fitness_goal})** **${slot}** ko ${lead.assigned_trainer} ke saath lock ho gaya hai. Reminder 2 hrs pehle aa jayega!`;
      await db.prepare("UPDATE demo_gym_leads SET stage = 'TRIAL_BOOKED', trial_slot = ?, last_message = ? WHERE id = ?")
        .bind(slot, botReply, lead.id)
        .run();
      trace = [
        { stage: 3, node: "WhatsApp Bot", detail: `Confirmed trial slot ${slot}`, ms: 42 },
        { stage: 4, node: "Gym Lead CRM", detail: `Stage -> TRIAL_BOOKED (${lead.assigned_trainer})`, ms: 12 },
        { stage: 5, node: "Coach Alert", detail: `Pinged ${lead.assigned_trainer} with trial brief`, ms: 21 },
      ];
    } else if (action === "drip_next") {
      if (["JOINED", "LOST"].includes(String(lead.stage))) {
        return j({
          status: "halted",
          bot_reply: `Auto-Halt Guard: ${lead.lead_name} is already ${lead.stage}. Trial drip paused automatically — zero spam!`,
          trace: [{ stage: 4, node: "Auto-Halt Guard", detail: `Stopped drip — ${lead.lead_name} already ${lead.stage}`, ms: 8 }],
        });
      }
      const nextStep = Number(lead.drip_step || 0) < 1 ? 1 : Number(lead.drip_step) < 3 ? 3 : 7;
      botReply = nextStep === 3
        ? `Hey ${lead.lead_name}! Day-3 check-in: is week 14 members ne **${lead.fitness_goal}** batch join kiya. Aaj free trial try karna chahoge?`
        : `Hi ${lead.lead_name}! Last quick ping from IronCore — sirf 4 free assessment slots bache hain. Reply JOINED jab ready ho!`;
      await db.prepare("UPDATE demo_gym_leads SET drip_step = ?, last_message = ? WHERE id = ?").bind(nextStep, botReply, lead.id).run();
      trace = [
        { stage: 3, node: `Day-${nextStep} Trial Drip`, detail: `Sent conversion nudge to ${lead.lead_name}`, ms: 48 },
        { stage: 4, node: "Gym Lead CRM", detail: `Updated drip_step -> Day ${nextStep}`, ms: 10 },
      ];
    } else if (action === "convert_to_member") {
      const plan = String(body.plan || "Quarterly Plan (Rs. 4,500)");
      await db.prepare("UPDATE demo_gym_leads SET stage = 'JOINED', last_message = 'Converted to Active Member!' WHERE id = ?")
        .bind(lead.id)
        .run();
      const memRes = await db
        .prepare("INSERT INTO demo_gym_members (member_name, phone, goal_or_plan, lead_type, days_metric, status, drip_day, last_bot_message, created_at) VALUES (?, ?, ?, 'RENEWED', 90, 'RENEWED', 1, 'Welcome to IronCore Family!', ?)")
        .bind(lead.lead_name, lead.phone, plan, nowIstIso())
        .run();
      await dispatchDemoWebhooks(db, {
        event: "gym_lead_converted",
        vertical: "gym",
        targetTab: "Gym_Leads",
        record: { ...lead, stage: "JOINED", last_message: "Converted to Active Member!" },
      });
      await dispatchDemoWebhooks(db, {
        event: "gym_member_joined",
        vertical: "gym",
        targetTab: "Gym_Members",
        record: { id: memRes.meta.last_row_id, member_name: lead.lead_name, phone: lead.phone, goal_or_plan: plan, lead_type: "RENEWED", days_metric: 90, status: "RENEWED" },
      });
      botReply = `Boom! ${lead.lead_name} converted to **${plan}**! Trial drip automatically HALT ho gaya aur member 90-day retention & renewal tracker mein add ho gaya.`;
      trace = [
        { stage: 4, node: "Lead Converted", detail: `${lead.lead_name} marked JOINED (Auto-Halt Drip)`, ms: 14 },
        { stage: 5, node: "Member Retention DB", detail: `Added active ${plan} (90d expiry monitor active)`, ms: 18 },
        { stage: 6, node: "Owner Digest", detail: "Credited new membership in 8 PM summary", ms: 12 },
      ];
    }

    if (action !== "convert_to_member") {
      const updatedLead = await db.prepare("SELECT * FROM demo_gym_leads WHERE id = ?").bind(lead.id).first<Record<string, unknown>>();
      await dispatchDemoWebhooks(db, {
        event: `gym_${action}`,
        vertical: "gym",
        targetTab: "Gym_Leads",
        record: updatedLead || lead,
        message: botReply,
      });
    }

    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/gym/action" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const id = Number(body.id || 0);
    const member = id
      ? await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(id).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    if (!member) return j({ error: true, detail: "No member selected" }, 404);

    let botReply = "";
    let trace: TraceStep[] = [];

    if (action === "send_renewal") {
      botReply = `Hi ${member.member_name}! IronCore reminder: aapka **${member.goal_or_plan}** ${member.days_metric} din mein expire ho raha hai. Desk par rate lock karne ke liye **RENEW 3M** reply karein!`;
      await db.prepare("UPDATE demo_gym_members SET last_bot_message = ? WHERE id = ?").bind(botReply, member.id).run();
      trace = [
        { stage: 5, node: "Expiry Monitor", detail: `${member.days_metric}d left for ${member.member_name}`, ms: 14 },
        { stage: 3, node: "WhatsApp Renewal", detail: "Sent Hinglish renewal options", ms: 49 },
      ];
    } else if (action === "confirm_renewal") {
      const plan = String(body.plan || "Quarterly Renewal (Rs. 4,500)");
      await db.prepare("UPDATE demo_gym_members SET status = 'RENEWED', lead_type = 'RENEWED', days_metric = 90, goal_or_plan = ?, last_bot_message = 'Renewal Confirmed!' WHERE id = ?")
        .bind(plan, member.id)
        .run();
      botReply = `Awesome ${member.member_name}! Aapka **${plan}** desk par confirm ho gaya — 90 days added!`;
      trace = [
        { stage: 3, node: "Inbound Reply", detail: `Member replied "${plan}"`, ms: 13 },
        { stage: 6, node: "Retention Updated", detail: "Status -> RENEWED & MRR updated", ms: 16 },
      ];
    } else if (action === "send_absentee_checkin") {
      botReply = `Hey ${member.member_name}! ${member.days_metric} din se gym miss ho raha hai — sab theek hai? Monday ke liye 30-min comeback session book karein?`;
      await db.prepare("UPDATE demo_gym_members SET last_bot_message = ? WHERE id = ?").bind(botReply, member.id).run();
      trace = [
        { stage: 5, node: "Absentee Detector", detail: `Detected ${member.days_metric}d absence`, ms: 15 },
        { stage: 3, node: "WhatsApp Win-Back", detail: "Sent caring Hinglish check-in", ms: 46 },
      ];
    } else if (action === "reply_returning") {
      await db.prepare("UPDATE demo_gym_members SET status = 'RETURNING', last_bot_message = 'Returning Monday 7 AM!' WHERE id = ?").bind(member.id).run();
      botReply = `Great to hear ${member.member_name}! Trainer ko Monday session ke liye alert kar diya hai!`;
      trace = [
        { stage: 6, node: "Win-Back Success", detail: `${member.member_name} -> RETURNING (Trainer alerted)`, ms: 19 },
      ];
    }

    const updatedMember = await db.prepare("SELECT * FROM demo_gym_members WHERE id = ?").bind(member.id).first<Record<string, unknown>>();
    await dispatchDemoWebhooks(db, {
      event: `gym_member_${action}`,
      vertical: "gym",
      targetTab: "Gym_Members",
      record: updatedMember || member,
      message: botReply,
    });

    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/gym/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const low = msg.toLowerCase();
    let reply = "Hey! Main IronCore Fitness ki AI Concierge hoon. Aap timings (5:30 AM – 10 PM), membership plans, ya 1-Day Free Trial Pass ke baare mein pooch sakte hain!";
    if (/renew|3m|quarter|annual/.test(low)) reply = "Quarterly Plan Rs. 4,500 aur Annual Rs. 12,000 hai. Reception par aapka renewal slot reserve kar diya hai!";
    else if (/trial|free|visit|join/.test(low)) reply = "Aapka 1-Day Free Trial Pass ready hai! Upar Lead Form se Morning 7 AM ya Evening 6 PM lock kar dein.";
    else if (/fee|price|plan|kitna/.test(low)) reply = "Monthly Rs. 2,000, Quarterly Rs. 4,500, aur Annual Rs. 12,000 plans hain (trainer support included).";
    return j({
      status: "ok",
      bot_reply: reply,
      trace: [
        { stage: 1, node: "WhatsApp Hook", detail: `Msg: "${msg.slice(0, 40)}"`, ms: 12 },
        { stage: 2, node: "PavitraAI LLM", detail: "Generated Hinglish+EN gym reply", ms: 74 },
        { stage: 3, node: "WhatsApp Reply", detail: "Delivered <120ms", ms: 26 },
      ],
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
