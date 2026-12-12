/** Real D1-backed Interactive Automation Demos for Clinic & Gym Prospects (Zero Payment/UPI Links). */

import { buildGoogleCalendarUrl, normalizeIndianPhone, nowIstIso } from "./helpers";

interface TraceStep {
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

async function ensureClinicSeed(db: D1Database): Promise<void> {
  const count = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_clinic_appointments").first<{ cnt: number }>();
  if ((count?.cnt || 0) > 0) return;

  const ts = nowIstIso();
  const seeds = [
    ["Aarav Mehta", "+919820112233", "Dental Scaling & Polish", "Tomorrow 11:00 AM", "PENDING_CONFIRMATION", "24h Reminder Pending"],
    ["Priya Kulkarni", "+919845098765", "Aligner / Braces Consult", "Tomorrow 04:30 PM", "CONFIRMED", "Confirmed via WhatsApp"],
    ["Rohan Verma", "+919811223344", "Root Canal Follow-up", "Saturday 10:30 AM", "COMPLETED", "6-Month Recall Due"],
  ];
  for (const [name, phone, tx, slot, st, rem] of seeds) {
    const gcal = buildGoogleCalendarUrl({ title: `${tx} — ${name}`, scheduledAtIso: new Date(Date.now() + 86400000).toISOString(), details: `SmileCraft Dental Clinic | Phone: ${phone}` });
    await db
      .prepare("INSERT INTO demo_clinic_appointments (patient_name, phone, treatment, slot_time, status, reminder_stage, gcal_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(name, phone, tx, slot, st, rem, gcal, ts)
      .run();
  }
}

async function ensureGymSeed(db: D1Database): Promise<void> {
  const count = await db.prepare("SELECT COUNT(*) AS cnt FROM demo_gym_members").first<{ cnt: number }>();
  if ((count?.cnt || 0) > 0) return;

  const ts = nowIstIso();
  const seeds = [
    ["Kabir Malhotra", "+919820445566", "Fat Loss Trial Lead (Meta Ad)", "TRIAL", 1, "TRIAL_BOOKED", 1, "Hi Kabir! IronCore Fitness mein aapka Free Trial Pass ready hai. Kal subah 7 AM ya shaam 6 PM prefer karenge?"],
    ["Neha Kapoor", "+919845112233", "Quarterly Plan (Rs. 4,500)", "EXPIRING", 2, "ACTIVE_DRIP", 0, "Hi Neha! Aapki IronCore membership 2 din mein expire ho rahi hai. Early renewal slot lock karne ke liye YES reply karein."],
    ["Siddharth Nair", "+919900223344", "Annual Strength Plan", "ABSENTEE", 16, "ACTIVE_DRIP", 0, "Hey Siddharth! 16 din se gym mein dikhe nahi — sab theek hai? Monday ko light comeback session book karein?"],
    ["Vikram Singh", "+919876112233", "Monthly Transformation Plan", "EXPIRING", 7, "ACTIVE_DRIP", 0, "Hi Vikram! 7-day renewal heads-up: apna current rate lock rakhne ke liye reply karein."],
  ];
  for (const [name, phone, plan, ltype, days, st, drip, msg] of seeds) {
    await db
      .prepare("INSERT INTO demo_gym_members (member_name, phone, goal_or_plan, lead_type, days_metric, status, drip_day, last_bot_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(name, phone, plan, ltype, days, st, drip, msg, ts)
      .run();
  }
}

export async function handleDemoRequest(request: Request, db: D1Database, pathname: string): Promise<Response | null> {
  const method = request.method.toUpperCase();

  // ================= CLINIC DEMO APIs =================
  if (pathname === "/api/demo/clinic/state" && method === "GET") {
    await ensureClinicSeed(db);
    const { results } = await db.prepare("SELECT * FROM demo_clinic_appointments ORDER BY id DESC").all<Record<string, unknown>>();
    const confirmed = results.filter((r) => r.status === "CONFIRMED").length;
    const pending = results.filter((r) => r.status === "PENDING_CONFIRMATION").length;
    const reviews = results.filter((r) => r.rating !== null).length;
    return j({ clinic_name: "SmileCraft Dental & Ortho Studio", appointments: results, stats: { total: results.length, confirmed, pending, reviews } });
  }

  if (pathname === "/api/demo/clinic/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_clinic_appointments").run();
    await ensureClinicSeed(db);
    return j({ status: "reset" });
  }

  if (pathname === "/api/demo/clinic/book" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.patient_name || "Guest Patient").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820112233"));
    const treatment = String(body.treatment || "Dental Checkup & Scaling");
    const slot = String(body.slot_time || "Tomorrow 11:00 AM");
    const ts = nowIstIso();
    const gcal = buildGoogleCalendarUrl({ title: `${treatment} — ${name}`, scheduledAtIso: new Date(Date.now() + 86400000).toISOString(), details: `Booked via PavitraAI Clinic WhatsApp Bot | ${phone}` });

    const res = await db
      .prepare("INSERT INTO demo_clinic_appointments (patient_name, phone, treatment, slot_time, status, reminder_stage, gcal_url, created_at) VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '24h Reminder Scheduled', ?, ?)")
      .bind(name, phone, treatment, slot, gcal, ts)
      .run();

    const trace: TraceStep[] = [
      { node: "WhatsApp Webhook", detail: `Incoming booking from ${name} (${phone})`, ms: 18 },
      { node: "AI Intent Engine", detail: `Extracted treatment="${treatment}", slot="${slot}"`, ms: 94 },
      { node: "D1 Clinic Sheet", detail: `Inserted appointment #${res.meta.last_row_id}`, ms: 14 },
      { node: "Google Calendar", detail: "Generated instant patient calendar invite", ms: 22 },
      { node: "Reminder Scheduler", detail: "Queued 24h & 2h WhatsApp confirmation nudges", ms: 11 },
    ];

    const botReply = `Namaste ${name} ji! Aapki **${treatment}** appointment **${slot}** ke liye SmileCraft Dental mein reserve ho gayi hai. Hum aapko visit se 24h aur 2h pehle WhatsApp reminder bhejenge. Calendar add karein ya koi question ho toh poochiye!`;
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
      botReply = `Namaste ${appt.patient_name} ji! Gentle reminder from SmileCraft Dental: kal/aaj aapka **${appt.treatment}** slot **${appt.slot_time}** par hai. Confirm karne ke liye **YES** reply karein ya time change karne ke liye **RESCHEDULE** bolein.`;
      trace = [
        { node: "Cron Trigger", detail: `${label} batch matched ${appt.patient_name}`, ms: 12 },
        { node: "WhatsApp Cloud API", detail: `Template delivered to ${appt.phone}`, ms: 65 },
        { node: "CRM Update", detail: `reminder_stage -> "${label}"`, ms: 9 },
      ];
    } else if (action === "confirm_yes") {
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'CONFIRMED', reminder_stage = 'Confirmed via WhatsApp' WHERE id = ?").bind(appt.id).run();
      botReply = `Thank you ${appt.patient_name} ji! Aapka **${appt.slot_time}** slot **CONFIRMED** ho gaya hai. Doctor aapka wait karenge — clinic location pin map par ready hai!`;
      trace = [
        { node: "Inbound Reply", detail: `Patient ${appt.patient_name} replied "YES"`, ms: 15 },
        { node: "AI Sentiment", detail: "Positive confirmation detected (confidence 0.99)", ms: 48 },
        { node: "D1 Clinic Board", detail: `Status flipped to CONFIRMED`, ms: 11 },
      ];
    } else if (action === "reschedule") {
      const newSlot = String(body.new_slot || "Sunday 11:30 AM");
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'RESCHEDULED', slot_time = ?, reminder_stage = 'Rescheduled Auto' WHERE id = ?").bind(newSlot, appt.id).run();
      botReply = `No problem ${appt.patient_name} ji! Humne aapka slot **${newSlot}** par shift kar diya hai taaki chair waste na ho. Updated Google Calendar invite bhej diya hai!`;
      trace = [
        { node: "AI Rescheduler", detail: `Parsed new preferred slot: ${newSlot}`, ms: 72 },
        { node: "D1 Clinic Board", detail: `Updated slot_time -> ${newSlot}`, ms: 13 },
        { node: "Reception Alert", detail: "Old slot freed automatically for waitlist patients", ms: 19 },
      ];
    } else if (action === "recall_6m") {
      botReply = `Namaste ${appt.patient_name} ji! Aapki last dental scaling ko 6 months ho gaye hain. Healthy teeth ke liye 15-min preventive checkup book karein? Is week morning/evening slots open hain!`;
      trace = [
        { node: "6-Month Recall Cron", detail: `Identified ${appt.patient_name} (>180 days since visit)`, ms: 21 },
        { node: "WhatsApp Cloud API", detail: "Sent personalized 6-month recall check-in", ms: 61 },
      ];
    } else if (action === "review_submit") {
      const rating = Number(body.rating || 5);
      const feedback = String(body.feedback || "");
      await db.prepare("UPDATE demo_clinic_appointments SET status = 'COMPLETED', rating = ?, feedback = ?, reminder_stage = ? WHERE id = ?")
        .bind(rating, feedback, `Rated ${rating}★`, appt.id)
        .run();
      if (rating >= 4) {
        botReply = `Thank you so much ${appt.patient_name} ji for the **${rating}★ rating**! Agar aapko Dr. Ananya ka treatment accha laga, toh bas 10 seconds mein Google Maps par apna review share kar dein: https://g.page/r/smilecraft-dental-review`;
        trace = [
          { node: "Feedback Filter", detail: `High rating (${rating}/5) detected`, ms: 16 },
          { node: "Review Router", detail: "Routed patient directly to 5-Star Google Maps link", ms: 24 },
        ];
      } else {
        botReply = `Thank you for your honest feedback ${appt.patient_name} ji (${rating}/5). Humne aapka concern **privately** Senior Doctor ko escalate kar diya hai — clinic manager aapko 15 mins mein call karenge.`;
        trace = [
          { node: "Feedback Filter", detail: `Low rating (${rating}/5) intercepted privately`, ms: 18 },
          { node: "Owner Alert", detail: "Bypassed Google link & alerted Clinic Owner on WhatsApp", ms: 34 },
        ];
      }
    }

    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/clinic/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const low = msg.toLowerCase();
    let reply = "Namaste! Main SmileCraft Dental ki AI Assistant hoon. Aap appointment book kar sakte hain, clinic timings (10 AM–8 PM) pooch sakte hain, ya consultation charges jaan sakte hain.";
    let intent = "general_faq";

    if (/yes|confirm|ok|done|haa/.test(low)) {
      reply = "Bahut badhiya! Aapki appointment CONFIRMED mark kar di gayi hai. Visit se 2 hours pehle reminder aa jayega.";
      intent = "confirm_appointment";
    } else if (/book|slot|appointment|tomorrow|kal|checkup|scaling|pain|tooth/.test(low)) {
      reply = "Bilkul! Kal ke liye **11:00 AM**, **04:30 PM**, aur **06:15 PM** slots available hain. Aap upar Booking form se ya slot likh kar instant lock kar sakte hain!";
      intent = "booking_request";
    } else if (/fee|price|cost|charge|kitna/.test(low)) {
      reply = "SmileCraft Dental mein initial consultation Rs. 400 hai (treatment ke saath adjust ho jaata hai), aur Ultrasonic Scaling Rs. 1,200 se start hota hai. Kya main kal ka slot book kar doon?";
      intent = "pricing_faq";
    } else if (/reschedule|cancel|shift|change/.test(low)) {
      reply = "Koi dikkat nahi ji! Aap apna naya preferred day/time bataiye, main turant Google Calendar par shift kar deti hoon.";
      intent = "reschedule_request";
    }

    return j({
      status: "ok",
      bot_reply: reply,
      trace: [
        { node: "WhatsApp Webhook", detail: `Received: "${msg.slice(0, 45)}"`, ms: 14 },
        { node: "PavitraAI Intent", detail: `Classified intent="${intent}" (Hinglish+EN)`, ms: 88 },
        { node: "WhatsApp Reply", detail: "Dispatched automated response in <120ms", ms: 31 },
      ],
    });
  }

  // ================= GYM DEMO APIs =================
  if (pathname === "/api/demo/gym/state" && method === "GET") {
    await ensureGymSeed(db);
    const { results } = await db.prepare("SELECT * FROM demo_gym_members ORDER BY id DESC").all<Record<string, unknown>>();
    const renewed = results.filter((r) => r.status === "RENEWED" || r.status === "JOINED").length;
    const trials = results.filter((r) => r.lead_type === "TRIAL").length;
    const returning = results.filter((r) => r.status === "RETURNING").length;
    return j({ gym_name: "IronCore Fitness Club", members: results, stats: { total: results.length, renewed, trials, returning } });
  }

  if (pathname === "/api/demo/gym/reset" && method === "POST") {
    await db.prepare("DELETE FROM demo_gym_members").run();
    await ensureGymSeed(db);
    return j({ status: "reset" });
  }

  if (pathname === "/api/demo/gym/trial" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.member_name || "New Walk-In").trim();
    const phone = normalizeIndianPhone(String(body.phone || "9820998877"));
    const goal = String(body.goal || "Fat Loss & Strength");
    const ts = nowIstIso();
    const botReply = `Hey ${name}! IronCore Fitness Club mein aapka swagat hai! Aapka **1-Day Free Trial Pass (${goal})** activate ho gaya hai. Trainer kal subah 7 AM ya shaam 6 PM wait karenge — kaunsa slot lock karein?`;

    const res = await db
      .prepare("INSERT INTO demo_gym_members (member_name, phone, goal_or_plan, lead_type, days_metric, status, drip_day, last_bot_message, created_at) VALUES (?, ?, ?, 'TRIAL', 1, 'TRIAL_BOOKED', 1, ?, ?)")
      .bind(name, phone, `${goal} (Trial Lead)`, botReply, ts)
      .run();

    return j({
      status: "ok",
      member_id: res.meta.last_row_id,
      bot_reply: botReply,
      trace: [
        { node: "Meta Ad / Walk-in Hook", detail: `Captured ${name} (${goal})`, ms: 16 },
        { node: "Instant WhatsApp Reply", detail: "Replied in <12 sec with Free Trial Pass", ms: 58 },
        { node: "Drip Sequencer", detail: "Scheduled Day 1 / Day 3 / Day 7 trial follow-ups", ms: 14 },
      ],
    });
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

    if (action === "drip_next") {
      if (member.status === "JOINED" || member.status === "RENEWED") {
        return j({
          status: "halted",
          bot_reply: `Automation already auto-paused for ${member.member_name} because status is ${member.status}! Zero spam sent.`,
          trace: [{ node: "Auto-Halt Guard", detail: `Skipped drip — ${member.member_name} already ${member.status}`, ms: 8 }],
        });
      }
      const curDay = Number(member.drip_day || 0);
      const nextDay = curDay < 1 ? 1 : curDay < 3 ? 3 : 7;
      botReply = nextDay === 3
        ? `Hi ${member.member_name}! Day 3 check-in from IronCore: is week 12 members ne transformation batch join kiya. Aaj trial session ke liye aana chahoge?`
        : `Hey ${member.member_name}! Last quick ping from IronCore Fitness — is month sirf 5 personal assessment slots bache hain. Reply JOINED jab ready ho!`;
      await db.prepare("UPDATE demo_gym_members SET drip_day = ?, last_bot_message = ? WHERE id = ?").bind(nextDay, botReply, member.id).run();
      trace = [
        { node: "Drip Sequencer", detail: `Advanced ${member.member_name} to Day ${nextDay} follow-up`, ms: 15 },
        { node: "WhatsApp Cloud API", detail: `Sent Hinglish conversion nudge to ${member.phone}`, ms: 59 },
      ];
    } else if (action === "mark_joined") {
      await db.prepare("UPDATE demo_gym_members SET status = 'JOINED', lead_type = 'RENEWED', last_bot_message = 'Welcome to IronCore Family!' WHERE id = ?").bind(member.id).run();
      botReply = `Boom! Welcome to IronCore Fitness, ${member.member_name}! Aapki membership active ho gayi hai aur saare follow-up drips automatically STOP ho gaye hain.`;
      trace = [
        { node: "CRM Conversion", detail: `${member.member_name} marked JOINED`, ms: 12 },
        { node: "Auto-Halt Guard", detail: "Stopped Day 3/7 trial drip immediately", ms: 9 },
      ];
    } else if (action === "send_renewal") {
      botReply = `Hi ${member.member_name}! IronCore Fitness reminder: aapka **${member.goal_or_plan}** ${member.days_metric} din mein expire ho raha hai. Reception par renewal slot lock karne ke liye **RENEW 3M** ya **RENEW ANNUAL** reply karein!`;
      await db.prepare("UPDATE demo_gym_members SET last_bot_message = ? WHERE id = ?").bind(botReply, member.id).run();
      trace = [
        { node: "Expiry Monitor", detail: `Detected ${member.days_metric}d remaining for ${member.member_name}`, ms: 14 },
        { node: "WhatsApp Renewal Bot", detail: "Sent Hinglish renewal options (Quarterly / Annual)", ms: 54 },
      ];
    } else if (action === "confirm_renewal") {
      const plan = String(body.plan || "Quarterly Renewal (3 Months)");
      await db.prepare("UPDATE demo_gym_members SET status = 'RENEWED', lead_type = 'RENEWED', goal_or_plan = ?, last_bot_message = 'Renewal Confirmed!' WHERE id = ?")
        .bind(plan, member.id)
        .run();
      botReply = `Awesome ${member.member_name}! Aapka **${plan}** desk par confirm ho gaya hai. No break in your streak — see you on the floor!`;
      trace = [
        { node: "Inbound Reply", detail: `Member replied "${plan}"`, ms: 13 },
        { node: "D1 Retention Sheet", detail: "Status updated to RENEWED & MRR credited", ms: 15 },
      ];
    } else if (action === "send_absentee_checkin") {
      botReply = `Hey ${member.member_name}! ${member.days_metric} din se IronCore par dikhe nahi — sab theek hai? Chota sa 30-min comeback workout plan ready rakha hai, Monday ko start karein?`;
      await db.prepare("UPDATE demo_gym_members SET last_bot_message = ? WHERE id = ?").bind(botReply, member.id).run();
      trace = [
        { node: "Absentee Detector", detail: `Flagged ${member.days_metric} days inactivity`, ms: 17 },
        { node: "WhatsApp Win-Back", detail: "Sent empathetic Hinglish check-in", ms: 52 },
      ];
    } else if (action === "reply_returning") {
      await db.prepare("UPDATE demo_gym_members SET status = 'RETURNING', last_bot_message = 'Returning Monday!' WHERE id = ?").bind(member.id).run();
      botReply = `Great to hear ${member.member_name}! Trainer ko Monday morning session ke liye alert kar diya hai. Welcome back!`;
      trace = [
        { node: "Win-Back Success", detail: `${member.member_name} confirmed comeback`, ms: 14 },
        { node: "Trainer Alert", detail: "Notified floor coach for Monday check-in", ms: 29 },
      ];
    }

    return j({ status: "ok", bot_reply: botReply, trace });
  }

  if (pathname === "/api/demo/gym/chat" && method === "POST") {
    const body = (await request.json()) as Record<string, unknown>;
    const msg = String(body.message || "").trim();
    const low = msg.toLowerCase();
    let reply = "Hey! Main IronCore Fitness ki AI Concierge hoon. Aap gym timings (5:30 AM – 10 PM), membership plans, ya 1-Day Free Trial Pass ke baare mein pooch sakte hain!";
    let intent = "general_gym_faq";

    if (/renew|3m|quarter|annual|extend/.test(low)) {
      reply = "Awesome! Quarterly Plan (3 Months) Rs. 4,500 aur Annual Plan Rs. 12,000 hai. Maine reception desk par aapka renewal slot reserve kar diya hai!";
      intent = "membership_renewal";
    } else if (/trial|free|visit|join|demo/.test(low)) {
      reply = "Bilkul! Aapka 1-Day Free Trial Pass ready hai. Morning (7 AM) ya Evening (6 PM) mein se time choose karein aur upar Trial Form submit kar dein!";
      intent = "trial_booking";
    } else if (/fee|price|plan|kitna|cost/.test(low)) {
      reply = "IronCore mein Monthly Rs. 2,000, Quarterly Rs. 4,500, aur Annual Rs. 12,000 plans available hain (certified trainer guidance included). Free Trial book karein?";
      intent = "pricing_inquiry";
    } else if (/monday|coming|busy|back/.test(low)) {
      reply = "Full support bhai! Monday ka comeback slot mark kar diya hai — bas gym pahunch kar reception par hi bol dena!";
      intent = "absentee_comeback";
    }

    return j({
      status: "ok",
      bot_reply: reply,
      trace: [
        { node: "WhatsApp Webhook", detail: `Received: "${msg.slice(0, 45)}"`, ms: 13 },
        { node: "PavitraAI Intent", detail: `Classified intent="${intent}" (Hinglish+EN)`, ms: 84 },
        { node: "WhatsApp Reply", detail: "Sent automated gym concierge response", ms: 28 },
      ],
    });
  }

  return null;
}
