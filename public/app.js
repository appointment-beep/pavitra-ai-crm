let isAdminLoggedIn = false;
let activeSimKey = "clinic";

const SIM_DATA = {
  clinic: {
    label: "Clinic",
    outcome: "No-Shows Cut by 62%",
    steps: [
      { tag: "WEBHOOK", color: "text-[#bae6fd]", text: "New dental enquiry captured from Google Maps / WhatsApp" },
      { tag: "AI SCORE", color: "text-[#c4b5fd]", text: "Score 92 · Hot — Scaling + Implant consultation intent" },
      { tag: "CALENDAR", color: "text-[#a7f3d0]", text: "Slot booked + 24h & 2h WhatsApp reminders scheduled" },
      { tag: "REVIEW BOT", color: "text-[#a7f3d0]", text: "Post-visit 5-star Google review nudge queued automatically" },
    ],
  },
  gym: {
    label: "Gym",
    outcome: "14+ Extra Renewals / Mo",
    steps: [
      { tag: "TRIGGER", color: "text-[#bae6fd]", text: "Member plan expiring in 48 hours detected in CRM" },
      { tag: "WHATSAPP AI", color: "text-[#c4b5fd]", text: "Personalized Hinglish renewal check-in dispatched" },
      { tag: "TRIAL DRIP", color: "text-[#a7f3d0]", text: "Unconverted walk-ins nurtured on Day 1, Day 3 & Day 7" },
      { tag: "CRM SYNC", color: "text-[#a7f3d0]", text: "Status updated & Owner 8 PM Digest notified" },
    ],
  },
  restaurant: {
    label: "Restaurant",
    outcome: "3x Repeat Weekend Diners",
    steps: [
      { tag: "CONCIERGE", color: "text-[#bae6fd]", text: "Weekend table request for 6 guests answered in 8 sec" },
      { tag: "AI QUALIFY", color: "text-[#c4b5fd]", text: "Corporate catering enquiry tagged · Score 89 · Hot" },
      { tag: "FOLLOW-UP", color: "text-[#a7f3d0]", text: "Post-dining feedback filter + Google review booster sent" },
      { tag: "SHEET SYNC", color: "text-[#a7f3d0]", text: "Guest logged to Google Sheets VIP birthday list" },
    ],
  },
  ca: {
    label: "CA Firm",
    outcome: "40+ Staff Hours Saved / Mo",
    steps: [
      { tag: "COMPLIANCE", color: "text-[#bae6fd]", text: "Monthly GST/ITR document checklist triggered on 5th" },
      { tag: "AI CHASER", color: "text-[#c4b5fd]", text: "Polite WhatsApp reminders sent to pending clients" },
      { tag: "VAULT SYNC", color: "text-[#a7f3d0]", text: "Uploaded PDFs auto-tagged & routed to partner review" },
      { tag: "ALERT", color: "text-[#a7f3d0]", text: "Only non-responsive clients escalated to 8 PM Digest" },
    ],
  },
  lawyer: {
    label: "Law Firm",
    outcome: "Only Qualified Calls Booked",
    steps: [
      { tag: "INTAKE AI", color: "text-[#bae6fd]", text: "24/7 WhatsApp bot gathers case category & jurisdiction" },
      { tag: "SCORE 94", color: "text-[#c4b5fd]", text: "Commercial contract dispute matched to Senior Partner" },
      { tag: "MEETING CARD", color: "text-[#a7f3d0]", text: "Google Meet consultation card synced to Google Calendar" },
      { tag: "PROPOSAL", color: "text-[#a7f3d0]", text: "Retainer scope & quotation generated in 1 click" },
    ],
  },
};

const INDUSTRY_CARDS = [
  { key: "clinic", icon: "🩺", title: "Clinics & Healthcare", badge: "Dental • Derma • Physio", desc: "Cut empty chair slots with 24h/2h WhatsApp confirmations, 6-month patient recalls, and automatic Google Review collection.", color: "text-[#a7f3d0]" },
  { key: "gym", icon: "🏋️", title: "Gyms & Fitness Studios", badge: "Renewals • Trials", desc: "Automate 7-day & expiry membership reminders, walk-in trial drips, and 14-day absentee win-back pings.", color: "text-[#bae6fd]" },
  { key: "restaurant", icon: "🍽️", title: "Restaurants & Cafés", badge: "Tables • Catering", desc: "Instant WhatsApp reservation concierge, bulk catering lead capture, and repeat-visit review boosters.", color: "text-[#c4b5fd]" },
  { key: "ca", icon: "📊", title: "Chartered Accountants", badge: "GST • ITR • Audit", desc: "Stop manually calling clients for GSTR-1/ITR docs. Auto-chase pending files and track filings cleanly.", color: "text-[#a7f3d0]" },
  { key: "lawyer", icon: "⚖️", title: "Lawyers & Law Firms", badge: "Intake • Consults", desc: "Qualify legal enquiries 24/7 on WhatsApp, collect case context upfront, and auto-book calendar consultations.", color: "text-[#bae6fd]" },
  { key: "other", icon: "🚀", title: "Any Service Business", badge: "Custom n8n + AI", desc: "Real estate, coaching, salons, or agencies — custom AI workflows, CRM pipelines, and follow-up engines.", color: "text-[#c4b5fd]" },
];

// Spotlight mouse glow
document.addEventListener("mousemove", (e) => {
  const sp = document.getElementById("spotlight");
  if (sp) {
    sp.style.setProperty("--mx", e.clientX + "px");
    sp.style.setProperty("--my", e.clientY + "px");
  }
});

function renderSimulator(key) {
  activeSimKey = key;
  const tabs = document.getElementById("simTabs");
  tabs.innerHTML = Object.entries(SIM_DATA)
    .map(([k, v]) => {
      const active = k === key;
      return `<button onclick="renderSimulator('${k}')" class="rounded-xl px-3 py-1.5 text-xs font-bold transition ${active ? "bg-gradient-to-r from-[#c4b5fd] to-[#a7f3d0] text-[#18040a]" : "border border-purple-200/15 bg-black/25 text-purple-100/80 hover:text-white"}">${v.label}</button>`;
    })
    .join("");

  const data = SIM_DATA[key];
  document.getElementById("simFeed").innerHTML = data.steps
    .map(
      (s) => `
      <div class="rounded-2xl border border-purple-200/15 bg-[#120307]/55 p-3 flex items-start gap-3">
        <span class="shrink-0 rounded-lg bg-white/5 px-2 py-0.5 font-mono text-[10px] font-bold ${s.color}">${s.tag}</span>
        <span class="text-xs text-slate-200">${s.text}</span>
      </div>`
    )
    .join("");
  document.getElementById("simOutcome").textContent = data.outcome;
}

function renderIndustryCards() {
  document.getElementById("industryGrid").innerHTML = INDUSTRY_CARDS.map(
    (c) => `
    <div onclick="selectIndustry('${c.key}')" class="glass glass-hover cursor-pointer rounded-3xl p-6 space-y-3">
      <div class="flex items-center justify-between">
        <span class="text-2xl">${c.icon}</span>
        <span class="rounded-full border border-purple-200/20 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold ${c.color}">${c.badge}</span>
      </div>
      <h3 class="text-lg font-bold text-white">${c.title}</h3>
      <p class="text-xs leading-relaxed text-purple-100/75">${c.desc}</p>
      <div class="pt-1 text-xs font-bold ${c.color}">Preview Workflow &rarr;</div>
    </div>`
  ).join("");
}

function selectIndustry(key) {
  if (SIM_DATA[key]) renderSimulator(key);
  document.getElementById("calcIndustry").value = key;
  document.getElementById("audIndustry").value = key;
  updateCalcDefaults();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateCalcDefaults() {
  const ind = document.getElementById("calcIndustry").value;
  const presets = {
    clinic: [180, 3000, 15],
    gym: [220, 2500, 16],
    restaurant: [300, 1800, 12],
    ca: [120, 4500, 15],
    lawyer: [60, 8500, 18],
    other: [150, 3500, 15],
  };
  const [v, t, d] = presets[ind] || [150, 3000, 15];
  document.getElementById("calcVol").value = v;
  document.getElementById("calcTicket").value = t;
  document.getElementById("calcDrop").value = d;
  runCalc();
}

function runCalc() {
  const vol = Number(document.getElementById("calcVol").value || 0);
  const ticket = Number(document.getElementById("calcTicket").value || 0);
  const drop = Number(document.getElementById("calcDrop").value || 0);
  document.getElementById("lblVolVal").textContent = vol;
  document.getElementById("lblValVal").textContent = "₹" + ticket.toLocaleString("en-IN");
  document.getElementById("lblDropVal").textContent = drop + "%";

  const leak = Math.round(vol * ticket * (drop / 100));
  const recover = Math.round(leak * 0.6);
  const hours = Math.max(12, Math.round(vol * 0.25));
  document.getElementById("outLeak").textContent = "₹" + leak.toLocaleString("en-IN");
  document.getElementById("outHours").textContent = `${hours} hrs`;
  document.getElementById("outRecover").textContent = "₹" + recover.toLocaleString("en-IN") + " / mo";
}

function openAuditModal() {
  document.getElementById("auditModal").classList.remove("hidden");
  document.getElementById("auditModal").classList.add("flex");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  document.getElementById(id).classList.remove("flex");
}

function handleAdminNavClick() {
  if (isAdminLoggedIn) {
    window.location.href = "/dashboard";
  } else {
    document.getElementById("loginModal").classList.remove("hidden");
    document.getElementById("loginModal").classList.add("flex");
  }
}

async function checkAuthSession() {
  try {
    const res = await fetch("/api/auth/me");
    const data = await res.json();
    if (data.authenticated) {
      isAdminLoggedIn = true;
      document.getElementById("adminLoginNavBtn").textContent = "Open CRM Dashboard →";
    }
  } catch {
    // ignore
  }
}

async function submitLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("loginError");
  errEl.classList.add("hidden");
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: document.getElementById("loginEmail").value,
      password: document.getElementById("loginPass").value,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.detail || "Invalid credentials";
    errEl.classList.remove("hidden");
    return;
  }
  window.location.href = "/dashboard";
}

async function submitAudit(e) {
  e.preventDefault();
  const out = document.getElementById("auditResult");
  out.classList.remove("hidden");
  out.textContent = "Saving your automation audit request...";
  const res = await fetch("/api/public/lead-capture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      business_name: document.getElementById("audBiz").value,
      contact_person: document.getElementById("audContact").value,
      category: document.getElementById("audIndustry").value,
      phone: document.getElementById("audPhone").value,
      email: document.getElementById("audEmail").value,
      city: document.getElementById("audCity").value,
    }),
  });
  const data = await res.json();
  out.textContent = res.ok ? data.message : (data.detail || "Could not submit.");
}

renderSimulator("clinic");
renderIndustryCards();
runCalc();
checkAuthSession();
