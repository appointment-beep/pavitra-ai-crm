let isAdminLoggedIn = false;
let activeSimKey = "clinic";
let activePlaybookKey = "clinic";
let compareMode = "after";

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

const PLAYBOOKS = {
  clinic: {
    icon: "🩺",
    title: "Clinics & Healthcare",
    badge: "Dental • Derma • Physio",
    color: "text-[#a7f3d0]",
    desc: "Cut empty chair slots with 24h/2h WhatsApp confirmations, 6-month patient recalls, and automatic Google Review collection.",
    workflows: [
      "Instant Appointment Booking & 24h/2h No-Show Prevention Bot",
      "6-Month Scaling / Follow-Up Recall Drip Campaign",
      "Smart 5-Star Google Maps Review Booster",
    ],
    metrics: ["60% fewer no-shows", "15–25 new Google Reviews/mo", "25+ reception hours saved"],
  },
  gym: {
    icon: "🏋️",
    title: "Gyms & Fitness Studios",
    badge: "Renewals • Trials",
    color: "text-[#bae6fd]",
    desc: "Automate 7-day & expiry membership reminders, walk-in trial drips, and 14-day absentee win-back pings.",
    workflows: [
      "7-Day, 2-Day & Expiry Membership Renewal WhatsApp Bot",
      "Walk-In Trial Day 1/3/7 Conversion Sequencer",
      "14-Day Absentee Member Reactivation Ping",
    ],
    metrics: ["10–20 extra renewals/mo", "<15s ad lead reply", "Zero manual fee chasing"],
  },
  restaurant: {
    icon: "🍽️",
    title: "Restaurants & Cafés",
    badge: "Tables • Catering",
    color: "text-[#c4b5fd]",
    desc: "Instant WhatsApp reservation concierge, bulk catering lead capture, and repeat-visit review boosters.",
    workflows: [
      "24/7 WhatsApp Table Reservation & Menu Assistant",
      "Party / Corporate Catering Enquiry Qualifier",
      "Post-Dining Google Review & VIP Offer Drip",
    ],
    metrics: ["Zero missed weekend tables", "3x repeat diner rate", "Automated catering pipeline"],
  },
  ca: {
    icon: "📊",
    title: "Chartered Accountants",
    badge: "GST • ITR • Audit",
    color: "text-[#a7f3d0]",
    desc: "Stop manually calling clients for GSTR-1/ITR docs. Auto-chase pending files and track filings cleanly.",
    workflows: [
      "Monthly GSTR-1 / 3B & ITR Document Checklist Chaser",
      "Google Sheets Client Compliance Tracker",
      "Escalation Alerts for Non-Responsive Clients",
    ],
    metrics: ["40+ staff hours saved/mo", "100% filing visibility", "Zero forgotten follow-ups"],
  },
  lawyer: {
    icon: "⚖️",
    title: "Lawyers & Law Firms",
    badge: "Intake • Consults",
    color: "text-[#bae6fd]",
    desc: "Qualify legal enquiries 24/7 on WhatsApp, collect case context upfront, and auto-book calendar consultations.",
    workflows: [
      "24/7 AI Case Intake & Matter Qualification Bot",
      "Direct Google Calendar Consultation Scheduler",
      "Automated Case Milestone & Hearing Date Alerts",
    ],
    metrics: ["Only qualified consults", "Zero double-bookings", "Pre-call case briefs ready"],
  },
  other: {
    icon: "🚀",
    title: "Any Service Business",
    badge: "Custom n8n + AI",
    color: "text-[#c4b5fd]",
    desc: "Real estate, coaching, salons, or agencies — custom AI workflows, CRM pipelines, and follow-up engines.",
    workflows: [
      "Multi-Channel Lead Capture (Web, Meta, Google) -> CRM",
      "AI Lead Scoring & Personalized WhatsApp/Email Drip",
      "Google Calendar Meeting Cards & 8 PM Owner Digest",
    ],
    metrics: ["72-hour custom launch", "Full data ownership", "2x lead-to-call conversion"],
  },
};

const COMPARE_CARDS = {
  before: [
    { label: "Lead Response Time", val: "4–12 Hours", note: "Enquiries cool down while staff are busy.", cls: "text-rose-300" },
    { label: "Follow-Up Consistency", val: "Stops after 1 try", note: "80% of prospects forgotten in notebooks.", cls: "text-rose-300" },
    { label: "Appointment No-Shows", val: "18–25% Empty", note: "Manual confirmation calls get skipped.", cls: "text-rose-300" },
    { label: "Owner Visibility", val: "Zero Real-Time", note: "No clean CRM pipeline or ROI tracking.", cls: "text-rose-300" },
  ],
  after: [
    { label: "Lead Response Time", val: "< 12 Seconds", note: "AI replies 24/7 in natural Hinglish & English.", cls: "text-[#a7f3d0]" },
    { label: "Follow-Up Consistency", val: "Day 1, 3 & 7 Auto", note: "Stops automatically the moment they book.", cls: "text-[#bae6fd]" },
    { label: "Appointment No-Shows", val: "Down by 60%", note: "24h & 2h WhatsApp reminders + Google Calendar.", cls: "text-[#c4b5fd]" },
    { label: "Owner Visibility", val: "8 PM Daily Digest", note: "Live CRM stages, quotes & monthly ROI PDFs.", cls: "text-[#a7f3d0]" },
  ],
};

const FAQS = [
  { q: "Do I need technical knowledge or extra staff to run PavitraAI?", a: "Zero technical skill needed. We build and deploy everything remotely in 72 hours, and you manage leads with simple buttons inside your PavitraAI CRM." },
  { q: "Will this work with my existing WhatsApp number and Google Calendar?", a: "Yes. We connect cleanly with Meta WhatsApp Cloud API (or BSPs like AiSensy/Interakt), Google Calendar, and Google Sheets without disrupting your workflow." },
  { q: "How fast do we go live after approving a proposal?", a: "Day 1 covers architecture & templates, Day 2 builds your AI & n8n flows, and Day 3 completes live testing and launch." },
  { q: "Can we customize workflows for our specific clinic, gym, CA, or law firm rules?", a: "100%. Every prompt, follow-up interval, calendar rule, and quotation template is customized to your exact business hours and services." },
];

(function initCursorEffects() {
  const sp = document.getElementById("spotlight");
  const ring = document.getElementById("cursorRing");
  const dot = document.getElementById("cursorDot");
  const robot = document.getElementById("cursorRobot");
  let targetX = window.innerWidth * 0.5;
  let targetY = window.innerHeight * 0.25;
  let ringX = targetX;
  let ringY = targetY;
  let botX = targetX + 18;
  let botY = targetY + 20;
  let visible = false;
  let botHover = false;
  let botScale = 1;

  document.addEventListener("mousemove", (e) => {
    targetX = e.clientX;
    targetY = e.clientY;
    if (!visible) {
      visible = true;
      if (ring) ring.style.opacity = "1";
      if (dot) dot.style.opacity = "1";
      if (robot) robot.style.opacity = "1";
    }
    if (sp) {
      sp.style.setProperty("--mx", `${targetX}px`);
      sp.style.setProperty("--my", `${targetY}px`);
    }
    if (dot) {
      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
    }
    const interactive = e.target && e.target.closest("a, button, input, select, textarea, [onclick], .glass-hover");
    botHover = Boolean(interactive);
    if (ring) ring.classList.toggle("is-hover", botHover);
    if (robot) robot.classList.toggle("is-hover", botHover);
  });

  document.addEventListener("mouseleave", () => {
    visible = false;
    if (ring) ring.style.opacity = "0";
    if (dot) dot.style.opacity = "0";
    if (robot) robot.style.opacity = "0";
  });

  document.addEventListener("mousedown", () => {
    if (ring) ring.classList.add("is-down");
    botScale = 0.88;
  });
  document.addEventListener("mouseup", () => {
    if (ring) ring.classList.remove("is-down");
    botScale = 1;
  });

  function tick() {
    ringX += (targetX - ringX) * 0.22;
    ringY += (targetY - ringY) * 0.22;
    const goalBotX = targetX + 18;
    const goalBotY = targetY + 20;
    const vx = goalBotX - botX;
    botX += vx * 0.14;
    botY += (goalBotY - botY) * 0.14;
    const tilt = Math.max(-16, Math.min(16, vx * 0.45));
    const hoverScale = botHover ? 1.12 : 1;

    if (ring) {
      ring.style.setProperty("--rx", `${ringX}px`);
      ring.style.setProperty("--ry", `${ringY}px`);
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
    }
    if (robot) {
      robot.style.transform = `translate3d(${botX}px, ${botY}px, 0) rotate(${tilt.toFixed(1)}deg) scale(${(hoverScale * botScale).toFixed(2)})`;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();

function renderSimulator(key, animate = false) {
  activeSimKey = key;
  document.getElementById("simTabs").innerHTML = Object.entries(SIM_DATA)
    .map(([k, v]) => `<button onclick="renderSimulator('${k}', true)" class="sim-tab ${k === key ? "active" : ""}">${v.label}</button>`)
    .join("");

  const data = SIM_DATA[key];
  const feed = document.getElementById("simFeed");
  feed.innerHTML = data.steps
    .map((s, idx) => `<div id="simStep-${idx}" class="sim-step ${animate ? "opacity-35" : ""}"><span class="sim-tag">${s.tag}</span><span class="sim-text">${s.text}</span></div>`)
    .join("");
  document.getElementById("simOutcome").textContent = data.outcome;

  if (animate) {
    data.steps.forEach((_, idx) => {
      setTimeout(() => {
        const el = document.getElementById(`simStep-${idx}`);
        if (el) {
          el.classList.remove("opacity-35");
          el.classList.add("is-lit");
        }
      }, idx * 240);
    });
  }
}

function replaySimulator() {
  renderSimulator(activeSimKey, true);
}

function renderIndustries() {
  document.getElementById("industryGrid").innerHTML = Object.entries(PLAYBOOKS)
    .map(([k, c]) => {
      const selected = k === activePlaybookKey;
      return `
      <div onclick="selectIndustry('${k}')" class="glass glass-hover cursor-pointer rounded-3xl p-5 space-y-2.5 ${selected ? "border-[#a7f3d0] ring-1 ring-[#a7f3d0]/40" : ""}">
        <div class="flex items-center justify-between">
          <span class="text-2xl">${c.icon}</span>
          <span class="rounded-full border border-purple-200/20 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold ${c.color}">${c.badge}</span>
        </div>
        <h3 class="text-base font-bold text-white">${c.title}</h3>
        <p class="text-xs leading-relaxed text-purple-100/75">${c.desc}</p>
      </div>`;
    })
    .join("");

  const pb = PLAYBOOKS[activePlaybookKey];
  document.getElementById("playbookDetail").innerHTML = `
    <div class="grid gap-6 md:grid-cols-12 items-center">
      <div class="md:col-span-7 space-y-3">
        <span class="rounded-full bg-[#a7f3d0]/15 px-3 py-1 text-[10px] font-bold text-[#a7f3d0]">SELECTED PLAYBOOK • ${pb.title.toUpperCase()}</span>
        <h3 class="text-xl font-extrabold text-white">${pb.icon} ${pb.title} Automation Blueprint</h3>
        <ul class="space-y-2 text-xs sm:text-sm text-slate-200">
          ${pb.workflows.map((w) => `<li class="flex items-center gap-2"><span class="text-[#a7f3d0] font-bold">✓</span><span>${w}</span></li>`).join("")}
        </ul>
      </div>
      <div class="md:col-span-5 rounded-2xl border border-purple-200/15 bg-black/35 p-5 space-y-3">
        <p class="text-[11px] font-bold uppercase tracking-wider text-[#bae6fd]">Expected 30-Day Impact</p>
        <div class="space-y-1.5 text-xs font-semibold text-white">
          ${pb.metrics.map((m) => `<div class="rounded-lg bg-white/5 px-3 py-2 text-[#a7f3d0]">• ${m}</div>`).join("")}
        </div>
        <button onclick="openAuditFor('${activePlaybookKey}')" class="w-full rounded-xl bg-gradient-to-r from-[#a7f3d0] to-[#bae6fd] py-2.5 text-xs font-extrabold text-[#18040a]">Request ${pb.title} Blueprint &rarr;</button>
        ${activePlaybookKey === "clinic" ? `<a href="/demo/clinic" class="block w-full rounded-xl border border-[#a7f3d0]/40 py-2 text-center text-xs font-bold text-[#a7f3d0] hover:bg-[#a7f3d0]/10">▶ Launch Interactive Clinic Demo</a>` : ""}
        ${activePlaybookKey === "gym" ? `<a href="/demo/gym" class="block w-full rounded-xl border border-[#bae6fd]/40 py-2 text-center text-xs font-bold text-[#bae6fd] hover:bg-[#bae6fd]/10">▶ Launch Interactive Gym Demo</a>` : ""}
      </div>
    </div>`;
}

function selectIndustry(key) {
  activePlaybookKey = key;
  renderIndustries();
  if (SIM_DATA[key]) renderSimulator(key, true);
  document.getElementById("calcIndustry").value = key;
  updateCalcDefaults();
}

function openAuditFor(key) {
  document.getElementById("audIndustry").value = key;
  openAuditModal();
}

function setCompareMode(mode) {
  compareMode = mode;
  document.getElementById("cmpBeforeBtn").className = mode === "before" ? "rounded-lg bg-rose-400/25 px-4 py-1.5 font-extrabold text-rose-200" : "rounded-lg px-4 py-1.5 font-bold text-rose-200/70";
  document.getElementById("cmpAfterBtn").className = mode === "after" ? "rounded-lg bg-gradient-to-r from-[#a7f3d0] to-[#bae6fd] px-4 py-1.5 font-extrabold text-[#18040a]" : "rounded-lg px-4 py-1.5 font-bold text-purple-100/70";
  document.getElementById("compareGrid").innerHTML = COMPARE_CARDS[mode]
    .map((c) => `<div class="glass rounded-3xl p-5 space-y-2"><p class="text-xs text-purple-200/70">${c.label}</p><p class="text-2xl font-black ${c.cls}">${c.val}</p><p class="text-xs text-slate-300">${c.note}</p></div>`)
    .join("");
}

function renderFaqs() {
  document.getElementById("faqList").innerHTML = FAQS.map(
    (f, idx) => `
    <div class="glass rounded-2xl overflow-hidden">
      <button onclick="toggleFaq(${idx})" class="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-white">
        <span>${f.q}</span>
        <span id="faqIcon-${idx}" class="text-[#a7f3d0]">+</span>
      </button>
      <div id="faqAns-${idx}" class="hidden border-t border-purple-200/10 px-5 py-3.5 text-xs leading-relaxed text-purple-100/80">${f.a}</div>
    </div>`
  ).join("");
}

function toggleFaq(idx) {
  const el = document.getElementById(`faqAns-${idx}`);
  const ic = document.getElementById(`faqIcon-${idx}`);
  const hidden = el.classList.toggle("hidden");
  ic.textContent = hidden ? "+" : "−";
}

function updateCalcDefaults() {
  const ind = document.getElementById("calcIndustry").value;
  const presets = { clinic: [180, 3000, 15], gym: [220, 2500, 16], restaurant: [300, 1800, 12], ca: [120, 4500, 15], lawyer: [60, 8500, 18], other: [150, 3500, 15] };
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
  document.getElementById("outLeak").textContent = "₹" + leak.toLocaleString("en-IN");
  document.getElementById("outHours").textContent = `${Math.max(12, Math.round(vol * 0.25))} hrs`;
  document.getElementById("outRecover").textContent = "₹" + Math.round(leak * 0.6).toLocaleString("en-IN") + " / mo";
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
  if (isAdminLoggedIn) window.location.href = "/dashboard";
  else {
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
  } catch {}
}
async function submitLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("loginError");
  errEl.classList.add("hidden");
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: document.getElementById("loginEmail").value, password: document.getElementById("loginPass").value }),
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

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("pavitra_theme", theme);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) btn.textContent = theme === "light" ? "🌙 Dark" : "☀️ Light";
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark");
}

applyTheme(localStorage.getItem("pavitra_theme") || "dark");
renderSimulator("clinic", false);
renderIndustries();
setCompareMode("after");
renderFaqs();
runCalc();
checkAuthSession();
