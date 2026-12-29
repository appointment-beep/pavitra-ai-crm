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

const CLINIC_SERVICES: Record<string, { label: string; fee: number; recallDays: number; doctor: string }> = {
  consult: { label: "Dental Consultation (₹500)", fee: 500, recallDays: 180, doctor: "Dr. Ananya Rao" },
  scaling: { label: "Ultrasonic Scaling & Checkup (₹1,500)", fee: 1500, recallDays: 180, doctor: "Dr. Ananya Rao" },
  aligner: { label: "Clear Aligners / Braces Scan (₹3,500)", fee: 3500, recallDays: 30, doctor: "Dr. Ananya Rao" },
  rct: { label: "Painless Root Canal & Crown (₹4,500)", fee: 4500, recallDays: 180, doctor: "Dr. Siddharth" },
  implant: { label: "Dental Implant Assessment (₹8,500)", fee: 8500, recallDays: 90, doctor: "Dr. Siddharth" },
};

function resolveClinicService(raw: string): { key: string; label: string; fee: number; recallDays: number; doctor: string } {
  const low = String(raw || "").toLowerCase();
  if (low.includes("implant")) return { key: "implant", ...CLINIC_SERVICES.implant };
  if (low.includes("rct") || low.includes("root")) return { key: "rct", ...CLINIC_SERVICES.rct };
  if (low.includes("aligner") || low.includes("brace") || low.includes("ortho")) return { key: "aligner", ...CLINIC_SERVICES.aligner };
  if (low.includes("scaling") || low.includes("clean")) return { key: "scaling", ...CLINIC_SERVICES.scaling };
  return { key: "consult", ...CLINIC_SERVICES.consult };
}

async function ensureClinicSeeds(db: D1Database): Promise<void> {
  const ts = nowIstIso();
  const apptCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_clinic_appointments").first<{ cnt: number }>();
  const legacyCount = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_clinic_appointments WHERE next_visit_date = '' OR visit_date = ''").first<{ cnt: number }>();
  if ((apptCount?.cnt || 0) === 0 || (legacyCount?.cnt || 0) > 0) {
    if ((legacyCount?.cnt || 0) > 0) {
      await db.prepare("DELETE FROM demo_clinic_appointments").run();
    }
    const apptSeeds: Array<[string, string, string, number, number, string, string, string, number, string, number]> = [
      // [name, phone, serviceLabel, fee, daysUntilAppt, status, feeStatus, doctor, optIn, payLink, reminderSent]
      ["Aarav Mehta", "+919820112233", "Ultrasonic Scaling & Checkup (₹1,500)", 1500, 1, "REMINDER_DUE", "PENDING", "Dr. Ananya Rao", 1, "https://rzp.io/i/smilecraft-aarav", 0],
      ["Sneha Deshmukh", "+919845667788", "Painless Root Canal & Crown (₹4,500)", 4500, 2, "REMINDER_DUE", "PENDING", "Dr. Siddharth", 1, "https://rzp.io/i/smilecraft-sneha", 0],
      ["Kavita Joshi", "+919811556677", "Dental Consultation (₹500)", 500, 1, "REMINDER_DUE", "PENDING", "Dr. Ananya Rao", 0, "https://rzp.io/i/smilecraft-kavita", 0],
      ["Priya Kulkarni", "+919845098765", "Clear Aligners / Braces Scan (₹3,500)", 3500, 18, "CONFIRMED", "PAID", "Dr. Ananya Rao", 1, "https://rzp.io/i/smilecraft-priya", 0],
      ["Rohan Verma", "+919811223344", "Dental Implant Assessment (₹8,500)", 8500, 42, "CONFIRMED", "PAID", "Dr. Siddharth", 1, "https://rzp.io/i/smilecraft-rohan", 0],
      ["Meera Nair", "+919820998877", "Ultrasonic Scaling & Checkup (₹1,500)", 1500, 115, "CONFIRMED", "PAID", "Dr. Ananya Rao", 1, "https://rzp.io/i/smilecraft-meera", 0],
    ];
    for (const [name, phone, tx, fee, daysLeft, st, feeStatus, doc, optIn, payLink, remSent] of apptSeeds) {
      const visitYmd = istDateOffsetYmd(0);
      const nextYmd = istDateOffsetYmd(daysLeft);
      const slot = daysLeft === 1 ? "Tomorrow 11:00 AM" : daysLeft === 2 ? "Day After 04:30 PM" : `${nextYmd} 11:30 AM`;
      await db
        .prepare(
          `INSERT INTO demo_clinic_appointments (
            patient_name, phone, treatment, slot_time, status, reminder_stage, doctor_name, fee_inr,
            visit_date, next_visit_date, whatsapp_opt_in, fee_status, payment_link, reminder_sent, gcal_url, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`
        )
        .bind(name, phone, tx, slot, st, remSent ? "Reminder Sent" : "Scheduled in Sheet", doc, fee, visitYmd, nextYmd, optIn, feeStatus, payLink, remSent, ts)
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

  // ==================== CLINIC 5-STEP AUTOMATION (QR FORM -> SHEETS -> DAILY CHECK -> WHATSAPP QR/LINK -> DOCTOR APPROVAL & DASHBOARD) ====================
  if (pathname === "/api/demo/clinic/state" && method === "GET") {
    await ensureClinicSeeds(db);
    const { results: rawAppts } = await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC").all<Record<string, unknown>>();
    const patients: Array<Record<string, unknown>> = rawAppts.map((a) => {
      const daysLeft = a.next_visit_date ? diffDaysFromTodayIst(String(a.next_visit_date)) : 1;
      return { ...a, days_left: daysLeft };
    });

    const activePatients = patients.length;
    const dueReminders = patients.filter((p) => Number(p.days_left) <= 3 && p.fee_status !== "PAID").length;
    const pendingFeesInr = patients
      .filter((p) => p.fee_status !== "PAID")
      .reduce((sum, p) => sum + Number(p.fee_inr || 0), 0);
    const paymentsReceivedInr = patients
      .filter((p) => p.fee_status === "PAID")
      .reduce((sum, p) => sum + Number(p.fee_inr || 0), 0);
    const eligibleDailyCount = patients.filter(
      (p) => Number(p.days_left) <= 3 && p.fee_status !== "PAID" && Number(p.whatsapp_opt_in) === 1
    ).length;

    return j({
      clinic_name: "SmileCraft Dental & Ortho Studio",
      today_ist: istDateOffsetYmd(0),
      patients,
      stats: {
        total_patients: activePatients,
        due_reminders: dueReminders,
        pending_fees_inr: pendingFeesInr,
        payments_received_inr: paymentsReceivedInr,
        eligible_daily_count: eligibleDailyCount,
      },
    });
  }

  if (pathname === "/api/demo/clinic/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_clinic_leads").run();
    await db.prepare("DELETE FROM demo_clinic_appointments").run();
    await ensureClinicSeeds(db);
    return j({ status: "reset" });
  }

  // Step 1 -> Step 2: Patient scans Reception QR -> submits Google Form -> saves straight to Sheet DB
  if (pathname === "/api/demo/clinic/form-submit" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.patient_name || "New Patient").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820667788"));
    const svc = resolveClinicService(String(body.treatment || "consult"));
    const simulateSoon = Boolean(body.simulate_soon);
    const optIn = body.whatsapp_opt_in !== false && Number(body.whatsapp_opt_in) !== 0 ? 1 : 0;

    let apptYmd = String(body.appointment_date || "").trim();
    if (simulateSoon) {
      apptYmd = istDateOffsetYmd(1);
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(apptYmd)) {
      apptYmd = istDateOffsetYmd(1);
    }
    const visitYmd = istDateOffsetYmd(0);
    const daysLeft = diffDaysFromTodayIst(apptYmd);
    const slotTime = daysLeft === 1 ? "Tomorrow 11:00 AM" : `${apptYmd} 11:00 AM`;
    const feeStatus = body.fee_status === "PAID" ? "PAID" : "PENDING";
    const status = feeStatus === "PAID" ? "CONFIRMED" : daysLeft <= 3 ? "REMINDER_DUE" : "CONFIRMED";
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 14) || "patient";
    const payLink = `https://rzp.io/i/smilecraft-${slug}`;
    const upiId = "smilecraftdental@okaxis";
    const ts = nowIstIso();

    const res = await db
      .prepare(
        `INSERT INTO demo_clinic_appointments (
          patient_name, phone, treatment, slot_time, status, reminder_stage, doctor_name, fee_inr,
          visit_date, next_visit_date, whatsapp_opt_in, fee_status, payment_link, reminder_sent, gcal_url, created_at
        ) VALUES (?, ?, ?, ?, ?, 'Saved from QR Form', ?, ?, ?, ?, ?, ?, ?, 0, '', ?)`
      )
      .bind(name, phone, svc.label, slotTime, status, svc.doctor, svc.fee, visitYmd, apptYmd, optIn, feeStatus, payLink, ts)
      .run();

    const row = await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(res.meta.last_row_id).first<Record<string, unknown>>();
    const welcomeMessage = optIn
      ? `Namaste ${name} ji! 👋 Welcome to *SmileCraft Dental & Ortho Studio* 🦷\n\nYour appointment registration is confirmed:\n• Treatment: *${svc.label}*\n• Doctor: *${svc.doctor}*\n• Visit Date: *${apptYmd}* (${slotTime})\n• Fee Status: *${feeStatus}* (₹${svc.fee.toLocaleString("en-IN")})\n\nClinic Hours: Mon–Sat 10 AM – 8 PM | Sun 10 AM – 2 PM.\nYou can pay consultation fee via UPI QR / link below or ask our AI desk anytime!`
      : `Namaste ${name} ji! Your *${svc.label}* visit on ${apptYmd} with ${svc.doctor} is logged. Reminder opt-in is OFF, so you won't receive WhatsApp reminder pings.`;

    const ownerNotification = `🆕 *New Patient Registered (QR Form)*\nPatient: *${name}* (${phone})\nTreatment: ${svc.label}\nDoctor: ${svc.doctor} • Date: *${apptYmd}*\nFee: *${feeStatus}* • Opt-In: ${optIn ? "YES ✓" : "NO ✕"}`;

    return j({
      status: "ok",
      patient: { ...row, days_left: daysLeft },
      welcome_message: welcomeMessage,
      owner_notification: ownerNotification,
      upi_id: upiId,
      show_qr_pay_card: feeStatus !== "PAID",
    });
  }

  // Step 3 -> Step 4: Daily Clinic Check (Appointments/Follow-ups <= 3 days & Opted In = YES)
  if (pathname === "/api/demo/clinic/run-daily-check" && method === "POST") {
    await ensureClinicSeeds(db);
    const { results: rawAppts } = await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC").all<Record<string, unknown>>();

    const sentMessages: Array<{
      id: number;
      patient_name: string;
      phone: string;
      treatment: string;
      doctor_name: string;
      fee_inr: number;
      next_visit_date: string;
      days_left: number;
      payment_link: string;
      upi_id: string;
      template_name: string;
      template_text: string;
    }> = [];
    const skippedOptOut: Array<{ id: number; patient_name: string; days_left: number; reason: string }> = [];

    for (const p of rawAppts) {
      const daysLeft = p.next_visit_date ? diffDaysFromTodayIst(String(p.next_visit_date)) : 1;
      if (daysLeft <= 3 && String(p.fee_status || "PENDING") !== "PAID") {
        if (Number(p.whatsapp_opt_in) === 1) {
          const txName = String(p.treatment || "Dental Consultation");
          const feeInr = Number(p.fee_inr || 1500);
          const doc = String(p.doctor_name || "Dr. Ananya Rao");
          const payLink = String(p.payment_link || `https://rzp.io/i/smilecraft-${p.id}`);
          const whenLabel = daysLeft <= 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days (${p.next_visit_date})`;
          const templateText = `Namaste ${p.patient_name} ji 👋\n\nGentle reminder from *SmileCraft Dental & Ortho Studio*:\nYour *${txName}* with *${doc}* is scheduled *${whenLabel}* (${p.slot_time}).\n\nPending slot/treatment fee: *₹${feeInr.toLocaleString("en-IN")}*. You can pay securely via the UPI QR or link below, or reply with any question!`;

          await db
            .prepare("UPDATE demo_clinic_appointments SET reminder_sent = 1, reminder_stage = 'Template Reminder Sent', status = 'REMINDER_SENT' WHERE id = ?")
            .bind(p.id)
            .run();

          sentMessages.push({
            id: Number(p.id),
            patient_name: String(p.patient_name),
            phone: String(p.phone),
            treatment: txName,
            doctor_name: doc,
            fee_inr: feeInr,
            next_visit_date: String(p.next_visit_date),
            days_left: daysLeft,
            payment_link: payLink,
            upi_id: "smilecraftdental@okaxis",
            template_name: "clinic_visit_fee_reminder_v1",
            template_text: templateText,
          });
        } else {
          skippedOptOut.push({
            id: Number(p.id),
            patient_name: String(p.patient_name),
            days_left: daysLeft,
            reason: "Opted Out (Consent = NO) — skipped cleanly",
          });
        }
      }
    }

    const totalDueInr = sentMessages.reduce((s, x) => s + x.fee_inr, 0);
    const ownerNotification = `⚡ *Daily Clinic Reminder Batch*\nScanned ${rawAppts.length} patient rows.\n• Sent approved reminders + UPI QR/Link: *${sentMessages.length}* (${sentMessages.map((x) => x.patient_name).join(", ") || "None"})\n• Pending fees reminded: *₹${totalDueInr.toLocaleString("en-IN")}*\n• Skipped (Opted Out): ${skippedOptOut.length}`;

    return j({
      status: "ok",
      scanned_count: rawAppts.length,
      sent_count: sentMessages.length,
      skipped_count: skippedOptOut.length,
      sent_messages: sentMessages,
      skipped_opt_out: skippedOptOut,
      owner_notification: ownerNotification,
    });
  }

  // Doctor / Desk verifies & approves payment -> Updates Sheet & sends Patient Confirmation
  if (pathname === "/api/demo/clinic/mark-paid" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id || 0);
    const p = await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!p) return j({ error: true, detail: "Patient row not found" }, 404);

    const feeInr = Number(p.fee_inr || 1500);
    const doc = String(p.doctor_name || "Dr. Ananya Rao");
    const tx = String(p.treatment || "Dental Consultation");
    const nextDate = String(p.next_visit_date || istDateOffsetYmd(1));

    await db
      .prepare("UPDATE demo_clinic_appointments SET fee_status = 'PAID', status = 'CONFIRMED', reminder_stage = 'Confirmed & Fee Paid', reminder_sent = 0 WHERE id = ?")
      .bind(id)
      .run();

    const confirmMsg = `Payment approved & slot confirmed! ✅ Thank you *${p.patient_name}* ji.\n\n• Treatment: *${tx}*\n• Amount Confirmed: *₹${feeInr.toLocaleString("en-IN")}*\n• Doctor & Slot: *${doc}* • ${p.slot_time} (${nextDate})\n\nWe look forward to seeing you at SmileCraft Dental! 🦷`;
    const ownerNotification = `💰 *Clinic Payment Approved*\nPatient: *${p.patient_name}* (${p.phone})\nAmount: *₹${feeInr.toLocaleString("en-IN")}* (${tx})\nSheet updated -> PAID & Confirmed.`;

    return j({ status: "ok", bot_reply: confirmMsg, owner_notification: ownerNotification });
  }

  if (pathname === "/api/demo/clinic/toggle-optin" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id || 0);
    const p = await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!p) return j({ error: true, detail: "Patient not found" }, 404);
    const nextVal = Number(p.whatsapp_opt_in) === 1 ? 0 : 1;
    await db.prepare("UPDATE demo_clinic_appointments SET whatsapp_opt_in = ? WHERE id = ?").bind(nextVal, id).run();
    return j({
      status: "ok",
      whatsapp_opt_in: nextVal,
      owner_notification: `⚙️ *Patient Consent Updated in Sheet*\n${p.patient_name} -> ${nextVal ? "Opted In (YES)" : "Opted Out (NO)"}`,
    });
  }

  if (pathname === "/api/demo/clinic/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const history = Array.isArray(body.history) ? (body.history as Array<{ sender?: string; text?: string }>) : [];
    const patientId = Number(body.patient_id || 0);
    const p = patientId
      ? await db.prepare("SELECT * FROM demo_clinic_appointments WHERE id = ?").bind(patientId).first<Record<string, unknown>>()
      : await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC LIMIT 1").first<Record<string, unknown>>();
    const name = p ? String(p.patient_name) : "Friend";
    const phone = p ? String(p.phone) : "";
    const tx = p ? String(p.treatment) : "Dental Consultation (₹500)";
    const doc = p ? String(p.doctor_name || "Dr. Ananya Rao") : "Dr. Ananya Rao";
    const feeInr = p ? Number(p.fee_inr || 1500) : 1500;
    const visitDate = p ? String(p.next_visit_date || istDateOffsetYmd(1)) : istDateOffsetYmd(1);
    const slotTime = p ? String(p.slot_time || "Tomorrow 11:00 AM") : "Tomorrow 11:00 AM";
    const payLink = p ? String(p.payment_link || "https://rzp.io/i/smilecraft") : "https://rzp.io/i/smilecraft";
    const upiId = "smilecraftdental@okaxis";
    const low = msg.toLowerCase();
    const lastBot = [...history].reverse().find((h) => h.sender === "bot")?.text?.toLowerCase() || "";

    let updatedSheet = false;
    let showQrPayCard = false;
    let showLocationCard = false;
    let ownerNotification = "";
    let ownerApprovalPatient: Record<string, unknown> | null = null;
    const replyParts: string[] = [];

    if (p && /(stop|opt[\s-]?out|unsubscribe|nahi chahiye|band kar|don't message)/i.test(low)) {
      await db.prepare("UPDATE demo_clinic_appointments SET whatsapp_opt_in = 0, reminder_stage = 'Opted Out via WA' WHERE id = ?").bind(p.id).run();
      replyParts.push(`Understood ${name} ji 🙏 We've marked your WhatsApp reminder preference as *Opted Out*. You won't receive automated reminder pings.`);
      ownerNotification = `🛑 *Patient Opted Out on WhatsApp*\n${name} (${phone}) replied "${msg}". Automated pings stopped.`;
      updatedSheet = true;
    } else if (p && /(paid|screenshot|utr|done|bhej diya|payment complete|kar diya|transfer|gpay|pay kar)/i.test(low)) {
      await db
        .prepare("UPDATE demo_clinic_appointments SET fee_status = 'VERIFICATION_PENDING', status = 'PENDING_APPROVAL', reminder_stage = 'Awaiting Desk Verification' WHERE id = ?")
        .bind(p.id)
        .run();
      replyParts.push(`Thank you *${name}* ji! 🙏 We've received your payment update (*${msg}*) and forwarded it to our Clinic Desk / Doctor for quick verification.\n\nAs soon as the desk checks & approves it, your official *Payment & Slot Confirmation* will arrive right here on WhatsApp! ✅`);
      ownerNotification = `⚠️ *Clinic Payment Verification Needed*\nPatient: *${name}* (${phone})\nTreatment: ${tx} (*₹${feeInr.toLocaleString("en-IN")}*)\nMessage: "${msg}"\nPlease check UPI/bank & tap Approve below.`;
      ownerApprovalPatient = { id: Number(p.id), patient_name: name, fee_inr: feeInr, treatment: tx };
      updatedSheet = true;
    } else {
      const asksLocation = /(location|address|map|where|kahan|kidhar|direction|landmark|sector|metro|parking)/i.test(low);
      const asksTimings = /(time|timing|open|close|hours|sunday|holiday|morning|evening|slot|kab khulta)/i.test(low);
      const asksFees = /(fee|fees|price|pricing|cost|charges|kitna|emi|discount|rct|root canal|implant|aligner|brace|scaling|clean|whitening|crown)/i.test(low);
      const asksConsult = /(pain|toothache|swelling|bleeding|cavity|dard|book|appointment|checkup|visit|doctor|dentist|painless|emergency)/i.test(low);
      const asksStatus = /(status|confirm|pending|due|when|kab hai|mera slot|appointment date)/i.test(low);
      const asksQr = /(qr|upi|link|pay|scanner|gpay|phonepe|paytm|bhejo)/i.test(low);

      if (asksLocation) {
        replyParts.push(`📍 *SmileCraft Dental & Ortho Studio Address:*\n1st Floor, Windsor Arcade, Sector 18 Market, Noida (100m from Sector 18 Metro Gate 1, lift & parking available).\nI've attached our Google Maps pin right below 👇`);
        showLocationCard = true;
      }

      if (asksTimings) {
        replyParts.push(`⏰ *Clinic Timings:*\n• *Mon–Sat:* 10:00 AM – 8:00 PM (OPD break: 1:30–3:30 PM)\n• *Sunday:* 10:00 AM – 2:00 PM\n• *Emergency toothache priority slots* reserved daily!`);
      }

      if (asksFees) {
        replyParts.push(`🦷 *Transparent Dental Treatment Guide:*\n• *Consultation & Digital Checkup:* ₹500 (adjusted if treatment starts same day)\n• *Ultrasonic Scaling & Polishing:* ₹1,500\n• *Painless Root Canal (Single-Sitting):* ₹4,500 (Crowns from ₹4,000)\n• *Clear Aligners:* Custom scans ₹3,500 (0% EMI plans from ₹4,999/mo)\n• *Implants:* Assessment ₹8,500 / Complete Swiss/Korean implant packages.`);
      }

      if (asksConsult) {
        const pickedSlot = /(morning|10|11|12|am|subah)/i.test(low)
          ? "Tomorrow 11:00 AM"
          : /(evening|4|5|6|7|pm|shaam)/i.test(low)
            ? "Tomorrow 05:30 PM"
            : "";
        if (pickedSlot || (/yes|haa|confirm|book/i.test(low) && /slot|appointment|doctor/.test(lastBot))) {
          const finalSlot = pickedSlot || "Tomorrow 11:00 AM";
          replyParts.push(`Done *${name}* ji! We've requested *${finalSlot}* with *${doc}* (gentle & painless protocol). Our front desk has received your slot request!`);
          ownerNotification = `🦷 *Priority Consultation / Pain Slot Request*\nPatient: *${name}* (${phone})\nRequested: *${finalSlot}* ("${msg.slice(0, 75)}")`;
        } else {
          replyParts.push(`Don't worry *${name}* ji — *${doc}* uses painless digital anesthesia so procedures stay completely comfortable.\nWe have openings *Tomorrow 11:00 AM* and *05:30 PM*. Should I pencil one in for you?`);
          if (!ownerNotification) {
            ownerNotification = `🦷 *New Dental Enquiry (AI Assisted)*\n${name} (${phone}) asked: "${msg.slice(0, 85)}"\nAI suggested open slots with ${doc}.`;
          }
        }
      }

      if (asksStatus && p) {
        const fBadge = p.fee_status === "PAID"
          ? "PAID & Confirmed ✅"
          : p.fee_status === "VERIFICATION_PENDING"
            ? "Verification Pending with Desk ⏳"
            : `Pending (₹${feeInr.toLocaleString("en-IN")})`;
        replyParts.push(`📋 *Your Appointment Details (${name}):*\n• Treatment: *${tx}*\n• Doctor: *${doc}*\n• Slot: *${visitDate}* (${slotTime})\n• Fee Status: *${fBadge}*`);
        if (String(p.fee_status) === "PENDING") showQrPayCard = true;
      }

      if (asksQr) {
        if (p && String(p.fee_status) === "PAID") {
          replyParts.push(`Good news *${name}* ji — your fee of *₹${feeInr.toLocaleString("en-IN")}* is already marked *PAID* ✅ See you on ${visitDate}!`);
        } else if (p && String(p.fee_status) === "VERIFICATION_PENDING") {
          replyParts.push(`Your payment update is already with our Desk / Doctor for verification ⏳ Confirmation will arrive here shortly!`);
        } else {
          replyParts.push(`Here are your official clinic payment details (*₹${feeInr.toLocaleString("en-IN")}* for ${tx}):\nScan the UPI QR or tap the link below, then reply *"I paid"* once done — our desk will verify & confirm!`);
          showQrPayCard = true;
        }
      }

      if (!replyParts.length) {
        if (/^(hi|hello|hey|namaste|hii|helo)\b/i.test(low)) {
          replyParts.push(`Namaste *${name}* ji! 👋 Welcome to *SmileCraft Dental & Ortho Studio*.\nHow can I assist today — treatment charges, booking a painless dental slot, clinic directions, or checking your appointment (${slotTime})?`);
        } else if (/^(thanks|thank you|thx|ok|okay|thik|great)\b/i.test(low)) {
          replyParts.push(`You're most welcome *${name}* ji! 😊 Ping me anytime if you need clinic directions, timings, or assistance with your visit.`);
        } else {
          replyParts.push(`Thank you *${name}* ji! Noted your message: *"${msg.slice(0, 70)}"*.\n\nI can help with:\n• *Treatment Costs* (Consultation ₹500, Scaling ₹1,500, RCT ₹4,500, Aligners)\n• *Booking Priority Painless Slots* with Dr. Ananya & Dr. Siddharth\n• *Google Maps Directions (Sector 18 Noida)* & UPI QR details\n\nI've also alerted our front desk so someone can reply personally if needed!`);
          ownerNotification = `💬 *Patient Enquiry Flagged for Desk*\n${name} (${phone}) asked: "${msg.slice(0, 120)}"`;
        }
      }
    }

    return j({
      status: "ok",
      bot_reply: replyParts.join("\n\n"),
      updated_sheet: updatedSheet,
      show_qr_pay_card: showQrPayCard,
      show_location_card: showLocationCard,
      fee_inr: feeInr,
      payment_link: payLink,
      upi_id: upiId,
      owner_notification: ownerNotification,
      owner_approval_patient: ownerApprovalPatient,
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
