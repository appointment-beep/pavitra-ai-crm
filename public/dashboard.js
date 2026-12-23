let crmData = null;
let crmMode = "table";
let quickFilter = "all";
let activeCallLead = null;
let activeProposalLeadId = "";
let quoteItems = [];
let scrapedCandidates = [];
let lastTotalScraped = 0;
window._lead360Scripts = {};

const TITLES = {
  overview: "Sales Command Center",
  crm: "Leads & Calling Pipeline",
  scraper: "Lead Generator & Approval Queue",
  meetings: "Demo Meetings & Follow-Ups",
  proposals: "Proposals & Tier Pricing",
  outreach: "14-Day WhatsApp Follow-Up",
  clients: "Onboarding & Client Delivery",
  "playbook-clinic": "Clinic Playbook & Scripts",
  "playbook-gym": "Gym Playbook & Scripts",
  integrations: "Integrations, Google Sheets & Digest",
};

function stageLabel(st) {
  return (crmData?.stage_labels && crmData.stage_labels[st]) || st;
}

function formatPocGreetingLocal(contactPerson, category, fallbackName, bizName) {
  const raw = String(contactPerson || "").trim();
  if (!raw) {
    const drInBiz = String(bizName || "").match(/\bdr\.?\s+([a-z]{2,20})/i);
    if (drInBiz && drInBiz[1]) {
      const cap = drInBiz[1].charAt(0).toUpperCase() + drInBiz[1].slice(1);
      return `Dr. ${cap}`;
    }
    return fallbackName;
  }
  const cleaned = raw.replace(/^(dr\.?\s*)/i, "").split(/\s+/)[0].trim();
  if (!cleaned) return fallbackName;
  if (category === "clinic") return `Dr. ${cleaned}`;
  return `${cleaned} ji`;
}

function buildLeadScriptsLocal(l) {
  const cat = String(l?.category || "clinic").toLowerCase();
  const biz = l?.name || (cat === "gym" ? "[Gym Name]" : "[Clinic Name]");
  const area = String(l?.city || "").trim() || "[Area]";
  const poc = formatPocGreetingLocal(l?.contact_person, cat, `${biz} team`, biz);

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

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden", "border-[#a7f3d0]/40", "bg-[#a7f3d0]/10", "text-[#a7f3d0]", "border-rose-400/40", "bg-rose-500/15", "text-rose-200");
  el.classList.add(...(isError ? ["border-rose-400/40", "bg-rose-500/15", "text-rose-200"] : ["border-[#a7f3d0]/40", "bg-[#a7f3d0]/10", "text-[#a7f3d0]"]));
}

function esc(str) {
  return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inr(n) {
  return "₹" + Math.round(n || 0).toLocaleString("en-IN");
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("pavitra_theme", theme);
  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.textContent = theme === "light" ? "🌙 Dark" : "☀️ Light";
  });
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark");
}

function extractLeadPhones(raw) {
  const text = String(raw || "").trim();
  if (!text) return { primary: "", secondary: [], all: [] };
  const parts = text.split(/[;,|\n\r/]+|\s{2,}|(?=\+)/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const digits = part.replace(/\D/g, "");
    if (!digits) continue;
    if (digits.length <= 13) {
      let norm = `+${digits}`;
      if (digits.length === 10) norm = `+91${digits}`;
      else if (digits.length === 11 && digits.startsWith("0")) norm = `+91${digits.slice(1)}`;
      else if (digits.length === 12 && digits.startsWith("91")) norm = `+${digits}`;
      else if (digits.length === 13 && (digits.startsWith("910") || digits.startsWith("091"))) norm = `+91${digits.slice(3)}`;
      out.push(norm);
    } else {
      const matches = digits.match(/(?:0?910?\d{10}|91\d{10}|0\d{10}|\d{10})/g);
      if (matches && matches.length) {
        matches.forEach((m) => {
          const d = m.replace(/\D/g, "");
          if (d.length === 13 && (d.startsWith("910") || d.startsWith("091"))) out.push(`+91${d.slice(3)}`);
          else if (d.length === 12 && d.startsWith("91")) out.push(`+${d}`);
          else if (d.length === 11 && d.startsWith("0")) out.push(`+91${d.slice(1)}`);
          else if (d.length === 10) out.push(`+91${d}`);
          else out.push(`+${d}`);
        });
      } else {
        out.push(`+${digits}`);
      }
    }
  }
  const unique = Array.from(new Set(out));
  unique.sort((a, b) => (/^\+91[6-9]\d{9}$/.test(a) ? 0 : 1) - (/^\+91[6-9]\d{9}$/.test(b) ? 0 : 1));
  return { primary: unique[0] || text, secondary: unique.slice(1), all: unique };
}

function toggleSidebar(forceClose = false) {
  const aside = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  if (!aside) return;
  const closed = forceClose ? (aside.classList.add("-translate-x-full"), true) : aside.classList.toggle("-translate-x-full");
  if (backdrop) backdrop.classList.toggle("hidden", closed);
}

function toggleSidebarCollapse() {
  const aside = document.getElementById("sidebar");
  const collapsed = aside.classList.toggle("collapsed");
  localStorage.setItem("pavitra_sidebar_collapsed", collapsed ? "1" : "0");
  const btn = document.getElementById("sidebarCollapseBtn");
  if (btn) btn.textContent = collapsed ? "»" : "«";
}

function initSidebarControls() {
  const aside = document.getElementById("sidebar");
  const resizer = document.getElementById("sidebarResizer");
  const savedW = Number(localStorage.getItem("pavitra_sidebar_w") || 256);
  if (savedW >= 190 && savedW <= 400) {
    aside.style.setProperty("--sidebar-w", `${savedW}px`);
  }
  if (localStorage.getItem("pavitra_sidebar_collapsed") === "1") {
    aside.classList.add("collapsed");
    const btn = document.getElementById("sidebarCollapseBtn");
    if (btn) btn.textContent = "»";
  }
  if (!resizer) return;
  let dragging = false;
  resizer.addEventListener("mousedown", (e) => {
    e.preventDefault();
    dragging = true;
    aside.classList.remove("collapsed");
    aside.classList.add("is-resizing");
    localStorage.setItem("pavitra_sidebar_collapsed", "0");
    const btn = document.getElementById("sidebarCollapseBtn");
    if (btn) btn.textContent = "«";
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const width = Math.max(190, Math.min(400, e.clientX));
    aside.style.setProperty("--sidebar-w", `${width}px`);
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    aside.classList.remove("is-resizing");
    const curW = parseInt(aside.style.getPropertyValue("--sidebar-w") || "256", 10);
    if (!Number.isNaN(curW)) localStorage.setItem("pavitra_sidebar_w", String(curW));
  });
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  document.getElementById(id).classList.remove("flex");
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  document.getElementById(id).classList.add("flex");
}

function switchView(v) {
  Object.keys(TITLES).forEach((k) => {
    const viewEl = document.getElementById(`view-${k}`);
    if (viewEl) viewEl.classList.toggle("hidden", k !== v);
    const btn = document.getElementById(`nav-${k}`);
    if (btn) {
      btn.className = k === v
        ? "nav-btn is-active flex w-full items-center gap-3 rounded-xl bg-white/10 px-3.5 py-2.5 font-bold text-[#a7f3d0]"
        : "nav-btn flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-purple-100/80 hover:bg-white/5";
    }
  });
  document.getElementById("pageTitle").textContent = TITLES[v] || "PavitraAI CRM";
  if (window.innerWidth < 1024) toggleSidebar(true);
  if (v === "scraper") loadScraperCandidates();
  if (v === "integrations") loadSettings();
  if (v === "proposals") renderProposalLeadsBox();
  if (v === "playbook-clinic") renderPlaybookHub("clinic");
  if (v === "playbook-gym") renderPlaybookHub("gym");
}

// --- Auth ---
async function initAuth() {
  const res = await fetch("/api/auth/me");
  const data = await res.json();
  if (data.authenticated) {
    document.getElementById("authGate").classList.add("hidden");
    document.getElementById("crmShell").classList.remove("hidden");
    loadOverview();
  }
}

async function submitGateLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("gateErr");
  errEl.classList.add("hidden");
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: document.getElementById("gateEmail").value, password: document.getElementById("gatePass").value }),
  });
  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.detail || "Invalid login";
    errEl.classList.remove("hidden");
    return;
  }
  document.getElementById("authGate").classList.add("hidden");
  document.getElementById("crmShell").classList.remove("hidden");
  loadOverview();
}

async function logoutAdmin() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/";
}

// --- Overview & Dashboard Analytics ---
async function loadOverview() {
  const res = await fetch("/api/crm/overview");
  if (res.status === 401) {
    document.getElementById("crmShell").classList.add("hidden");
    document.getElementById("authGate").classList.remove("hidden");
    return;
  }
  if (!res.ok) return showToast("Failed to load CRM data.", true);

  crmData = await res.json();
  const leads = crmData.leads || [];
  const sc = crmData.stats.stage_counts || {};
  const won = sc.CLOSED_WON || 0;
  const winRate = leads.length ? Math.round((won / leads.length) * 100) : 0;

  document.getElementById("sideBrand").textContent = `${crmData.brand_name} CRM`;
  document.getElementById("kpiLeads").textContent = crmData.stats.total_leads;
  document.getElementById("kpiDue").textContent = crmData.stats.due_followups;
  document.getElementById("kpiMeetings").textContent = crmData.stats.scheduled_meetings;
  document.getElementById("kpiQuotes").textContent = inr(crmData.stats.open_proposals_inr);
  document.getElementById("kpiWinRate").textContent = `${winRate}%`;
  document.getElementById("kpiMrr").textContent = inr(crmData.stats.mrr_inr);
  document.getElementById("overviewDigest").textContent = crmData.digest?.summary_text || "";

  const stageSel = document.getElementById("crmStageFilter");
  const curVal = stageSel.value;
  stageSel.innerHTML = '<option value="all">All Stages</option>' + crmData.stages.map((s) => `<option value="${s}">${esc(stageLabel(s))}</option>`).join("");
  stageSel.value = curVal || "all";

  const srcSel = document.getElementById("crmSourceFilter");
  if (srcSel) {
    const curSrc = srcSel.value;
    const sources = Array.from(new Set(leads.map((l) => (l.source || "Google Maps").trim()).filter(Boolean))).sort();
    srcSel.innerHTML = '<option value="all">All Sources</option>' + sources.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    srcSel.value = sources.includes(curSrc) ? curSrc : "all";
  }

  document.getElementById("cdStage").innerHTML = crmData.stages.map((s) => `<option value="${s}">${esc(stageLabel(s))}</option>`).join("");
  document.getElementById("cdDisposition").innerHTML = crmData.dispositions.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");

  // Today's Side-Hustle Routine (IST Day of Week)
  const istDow = new Date(Date.now() + 330 * 60000).getUTCDay();
  const todayRoutine = (crmData.playbook?.weeklyRoutine || []).find((r) => r.dow === istDow);
  if (todayRoutine) {
    document.getElementById("todayRoutineDay").textContent = `${todayRoutine.day} (${todayRoutine.time})`;
    document.getElementById("todayRoutineTask").textContent = todayRoutine.task;
  }

  // Clickable 7-stage playbook pipeline cards
  document.getElementById("stageGrid").innerHTML = crmData.stages
    .map((st) => `
      <button onclick="jumpToStage('${st}')" class="rounded-2xl border border-purple-200/15 bg-black/30 p-3 text-center transition hover:border-[#a7f3d0]/60">
        <div class="text-lg font-black text-white">${sc[st] || 0}</div>
        <div class="text-[10px] font-bold tracking-wide text-purple-200/80">${esc(stageLabel(st))}</div>
      </button>`)
    .join("");

  // Business Vertical Mix (Clinics vs Gyms vs Others)
  const indCounts = { clinic: 0, gym: 0, restaurant: 0, other: 0 };
  leads.forEach((l) => {
    const c = (l.category || "clinic").toLowerCase();
    indCounts[indCounts[c] !== undefined ? c : "other"]++;
  });
  const maxInd = Math.max(1, ...Object.values(indCounts));
  const indMeta = {
    clinic: ["🦷 Clinics & Dental", "from-[#a7f3d0] to-emerald-400"],
    gym: ["🏋️ Gyms & Fitness", "from-[#bae6fd] to-[#c4b5fd]"],
    restaurant: ["🍽️ Restaurants & Cafés", "from-amber-300 to-rose-400"],
    other: ["🏢 Other Businesses", "from-slate-400 to-purple-300"],
  };
  document.getElementById("industryMix").innerHTML = Object.entries(indCounts)
    .map(([k, v]) => {
      const pct = Math.round((v / maxInd) * 100);
      const [lbl, grad] = indMeta[k] || [k, "from-[#c4b5fd] to-[#a7f3d0]"];
      return `
      <div onclick="jumpToIndustry('${k}')" class="cursor-pointer space-y-1">
        <div class="flex justify-between text-[11px]"><span class="font-semibold text-purple-100">${lbl}</span><span class="font-bold text-[#a7f3d0]">${v}</span></div>
        <div class="h-1.5 rounded-full bg-white/10"><div class="h-1.5 rounded-full bg-gradient-to-r ${grad}" style="width:${pct}%"></div></div>
      </div>`;
    })
    .join("");

  // Monthly Goals Snapshot
  const fa = crmData.funnel_actuals || {};
  const highScoreCount = leads.filter((l) => (l.score || 0) >= 8).length;
  const benchmarks = [
    ["Leads Added to CRM", fa.scraped_total || 0, "60/mo"],
    ["High Priority (Score 8+)", highScoreCount, "35+/mo"],
    ["Demos Booked", fa.demos_booked || 0, "8–10/mo"],
    ["Pilots Closed", fa.pilots_closed || 0, "2–3/mo"],
  ];
  const fBox = document.getElementById("funnel30DayBox");
  if (fBox) {
    fBox.innerHTML = `<div class="text-[10px] font-bold uppercase tracking-wider text-[#bae6fd]">Monthly Pipeline Goals</div>` +
      benchmarks.map(([lbl, cur, tgt]) => `<div class="flex justify-between"><span class="text-purple-200/75">${lbl}</span><span class="font-bold text-white">${cur} <span class="text-purple-200/50">/ ${tgt}</span></span></div>`).join("");
  }

  // Priority Call Queue
  const queue = leads
    .filter((l) => !["CLOSED_WON", "LOST"].includes(l.status) && l.clinic_type !== "corporate_chain")
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 4);
  document.getElementById("priorityQueue").innerHTML = queue.length
    ? queue
        .map((l) => {
          const pWa = extractLeadPhones(l.phone).primary.replace(/\D/g, "");
          const catTag = l.category === "gym" ? "🏋️" : "🦷";
          return `
        <div class="flex items-center justify-between gap-2 rounded-xl border border-purple-200/10 bg-black/35 px-3 py-2">
          <div class="min-w-0">
            <div class="truncate font-bold text-white">${catTag} ${esc(l.name)} <span class="text-[#a7f3d0]">(${l.score}/10)</span></div>
            <div class="truncate text-[10px] text-purple-200/70">${esc(l.contact_person || "Owner / Team")} • ${esc(stageLabel(l.status))}</div>
          </div>
          <div class="flex shrink-0 gap-1">
            <a href="https://wa.me/${esc(pWa)}?text=${encodeURIComponent(buildLeadScriptsLocal(l).scriptA)}" target="_blank" class="rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-2 py-1 text-[10px] font-bold text-emerald-200">💬</a>
            <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📞 Call</button>
          </div>
        </div>`;
        })
        .join("")
    : '<p class="text-xs text-purple-200/60">Clean slate! Use + Punch Lead or Lead Generator to add Clinics &amp; Gyms.</p>';

  renderCrmView();
  renderMeetingsAndFollowups();
  renderProposals();
  renderClients();
  renderWebhooks();
}

function jumpToStage(stage) {
  switchView("crm");
  document.getElementById("crmStageFilter").value = stage;
  renderCrmView();
}

function jumpToIndustry(ind) {
  switchView("crm");
  document.getElementById("crmIndustryFilter").value = ind;
  renderCrmView();
}

function jumpToPriority(tier) {
  switchView("crm");
  document.getElementById("crmScoreFilter").value = tier;
  renderCrmView();
}

function applyQuickFilter(mode) {
  quickFilter = mode;
  if (["PILOT_SENT", "CLOSED_WON", "DEMO_BOOKED"].includes(mode)) {
    document.getElementById("crmStageFilter").value = mode;
    quickFilter = "all";
  } else if (["clinic", "gym"].includes(mode)) {
    document.getElementById("crmIndustryFilter").value = mode;
    quickFilter = "all";
  } else if (mode === "high") {
    document.getElementById("crmScoreFilter").value = "high";
    quickFilter = "all";
  } else if (mode === "all") {
    document.getElementById("crmStageFilter").value = "all";
    document.getElementById("crmIndustryFilter").value = "all";
    document.getElementById("crmScoreFilter").value = "all";
  }
  renderCrmView();
}

// --- Lead CRM (Inline Stage Dropdown + Table + Kanban) ---
function setCrmMode(mode) {
  crmMode = mode;
  document.getElementById("btnTableMode").className = mode === "table" ? "rounded-lg bg-[#c4b5fd] px-3 py-1 font-bold text-[#160409]" : "rounded-lg px-3 py-1 font-semibold text-purple-100";
  document.getElementById("btnKanbanMode").className = mode === "kanban" ? "rounded-lg bg-[#c4b5fd] px-3 py-1 font-bold text-[#160409]" : "rounded-lg px-3 py-1 font-semibold text-purple-100";
  document.getElementById("crmTableWrap").classList.toggle("hidden", mode !== "table");
  document.getElementById("crmKanbanWrap").classList.toggle("hidden", mode !== "kanban");
  renderCrmView();
}

function getFilteredLeads() {
  const q = (document.getElementById("crmSearch")?.value || "").trim().toLowerCase();
  const ind = document.getElementById("crmIndustryFilter")?.value || "all";
  const st = document.getElementById("crmStageFilter")?.value || "all";
  const prio = document.getElementById("crmScoreFilter")?.value || "all";
  const srcF = document.getElementById("crmSourceFilter")?.value || "all";
  const sortMode = document.getElementById("crmSort")?.value || "updated_desc";

  const filtered = (crmData?.leads || []).filter((l) => {
    const cat = String(l.category || "clinic").toLowerCase();
    if (ind !== "all" && cat !== ind) return false;
    if (st !== "all" && l.status !== st) return false;
    if (srcF !== "all" && (l.source || "Google Maps") !== srcF) return false;
    const sc = Number(l.score || 0);
    if (prio === "high" && sc < 8) return false;
    if (prio === "medium" && (sc < 5 || sc >= 8)) return false;
    if (prio === "low" && sc >= 5) return false;
    if (quickFilter === "due" && !l.next_followup_at) return false;
    if (quickFilter === "multi" && extractLeadPhones(l.phone).all.length < 2) return false;
    if (quickFilter === "revisit60" && l.status !== "LOST") return false;
    if (!q) return true;
    return [l.name, l.contact_person, l.phone, l.email, l.city, l.source, l.last_disposition, l.category].some((v) => String(v || "").toLowerCase().includes(q));
  });

  filtered.sort((a, b) => {
    if (sortMode === "score_desc") return (b.score || 0) - (a.score || 0);
    if (sortMode === "score_asc") return (a.score || 0) - (b.score || 0);
    if (sortMode === "name_asc") return String(a.name || "").localeCompare(String(b.name || ""));
    if (sortMode === "reviews_desc") return (b.review_count || 0) - (a.review_count || 0);
    return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
  });
  return filtered;
}

function resetCrmFilters() {
  quickFilter = "all";
  document.getElementById("crmSearch").value = "";
  document.getElementById("crmIndustryFilter").value = "all";
  document.getElementById("crmStageFilter").value = "all";
  document.getElementById("crmScoreFilter").value = "all";
  document.getElementById("crmSourceFilter").value = "all";
  document.getElementById("crmSort").value = "updated_desc";
  renderCrmView();
}

async function clearAllLeadsWithConfirm() {
  if (!confirm("Remove ALL leads from CRM permanently?")) return;
  const res = await fetch("/api/crm/leads", { method: "DELETE" });
  if (!res.ok) return showToast("Failed to clear leads.", true);
  showToast("All leads removed from CRM.");
  loadOverview();
}

async function cleanupMultiPhones() {
  const res = await fetch("/api/crm/leads/cleanup-phones", { method: "POST" });
  const data = await res.json();
  if (!res.ok) return showToast("Phone cleanup failed.", true);
  showToast(`Cleaned & separated multi-number leads (${data.fixed || 0} updated).`);
  loadOverview();
}

async function updateLeadStage(leadId, newStage) {
  const res = await fetch(`/api/crm/leads/${leadId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: newStage }),
  });
  if (!res.ok) return showToast("Could not update stage.", true);
  showToast(`Stage updated to ${newStage}.`);
  loadOverview();
}

function renderStageOptions(selected) {
  return (crmData?.stages || []).map((s) => `<option value="${s}" ${s === selected ? "selected" : ""}>${esc(stageLabel(s))}</option>`).join("");
}

function renderCrmView() {
  const leads = getFilteredLeads();
  const totalLeads = (crmData?.leads || []).length;
  const countEl = document.getElementById("crmResultCount");
  if (countEl) countEl.textContent = `Showing ${leads.length} of ${totalLeads} leads`;

  if (crmMode === "table") {
    const tbody = document.getElementById("crmTableBody");
    if (!leads.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="px-4 py-8 text-center text-purple-200/60">No leads yet. Click "+ Punch Lead" or use "Lead Generator" to pull verified Clinics &amp; Gyms!</td></tr>';
      return;
    }
    tbody.innerHTML = leads
      .map((l) => {
        const phones = extractLeadPhones(l.phone);
        const primaryWa = phones.primary.replace(/\D/g, "");
        const secHtml = phones.secondary.length
          ? `<div class="mt-1 flex flex-wrap gap-1">${phones.secondary
              .map((n) => `<a href="tel:${esc(n)}" title="Call alternate number" class="rounded-md border border-purple-200/20 bg-white/5 px-1.5 py-0.5 text-[10px] text-purple-200/80 hover:border-[#bae6fd]">${esc(n)}</a>`)
              .join("")}</div>`
          : "";
        const cat = String(l.category || "clinic").toLowerCase();
        const catBadge = cat === "gym"
          ? `<span class="rounded bg-[#bae6fd]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#bae6fd]">🏋️ Gym</span>`
          : `<span class="rounded bg-[#a7f3d0]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#a7f3d0]">🦷 Clinic</span>`;

        return `
      <tr class="hover:bg-white/5">
        <td class="px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="rounded-md bg-[#a7f3d0]/15 px-2 py-0.5 text-[11px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            <button onclick="openLead360('${l.lead_id}')" class="font-bold text-white hover:text-[#bae6fd] text-left">${esc(l.name)}</button>
          </div>
          <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-purple-200/75">
            ${catBadge}
            ${l.contact_person ? `<span class="font-semibold text-white/90">${esc(l.contact_person)}</span>` : '<span class="text-purple-200/50">Add POC name</span>'}
          </div>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="flex items-center gap-1.5 font-medium text-white">
            <span>${esc(phones.primary)}</span>
            ${phones.secondary.length ? `<span class="rounded-full bg-[#c4b5fd]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#c4b5fd]">+${phones.secondary.length}</span>` : ""}
          </div>
          ${secHtml}
          <div class="mt-1 text-[11px] text-purple-200/70">${l.email ? `<span class="text-[#a7f3d0]">📧 ${esc(l.email)}</span> • ` : ""}${esc(l.city || "India")}${l.review_count ? ` • ⭐ ${l.google_rating || "4.5"} (${l.review_count})` : ""}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          <select onchange="updateLeadStage('${l.lead_id}', this.value)" class="rounded-xl border border-[#c4b5fd]/40 bg-[#120307] px-2.5 py-1 text-[11px] font-bold text-[#c4b5fd]">
            ${renderStageOptions(l.status)}
          </select>
          <div class="mt-1 text-[11px] text-purple-100/80">Next: ${l.next_followup_at ? esc(l.next_followup_at.replace("T", " ").slice(0, 16)) : (l.revisit_at ? `Revisit ${esc(l.revisit_at)}` : "—")}</div>
          ${l.last_disposition ? `<div class="text-[10px] text-[#bae6fd]">${esc(l.last_disposition)}</div>` : ""}
        </td>
        <td class="px-4 py-3">
          <div class="flex flex-wrap gap-1.5">
            <button onclick="startCallFlow('${l.lead_id}')" class="flex-1 sm:flex-initial rounded-lg bg-[#a7f3d0] px-2.5 py-2 sm:py-1 text-center text-[11px] font-extrabold text-[#160409] hover:opacity-90">📞 Call</button>
            <a href="https://wa.me/${esc(primaryWa)}?text=${encodeURIComponent(buildLeadScriptsLocal(l).scriptA)}" target="_blank" title="Open personalized WhatsApp message for ${esc(l.contact_person || l.name)}" class="flex-1 sm:flex-initial rounded-lg border border-emerald-400/35 bg-emerald-400/15 px-2.5 py-2 sm:py-1 text-center text-[11px] font-bold text-emerald-200 hover:bg-emerald-400/25">💬 WhatsApp</a>
            <button onclick="openProposalBuilder('${l.lead_id}')" class="flex-1 sm:flex-initial rounded-lg bg-[#c4b5fd] px-2.5 py-2 sm:py-1 text-center text-[11px] font-extrabold text-[#160409]">📄 Proposal</button>
            ${l.status === "CLOSED_WON" ? `<button onclick="onboardLead('${l.lead_id}')" class="flex-1 sm:flex-initial rounded-lg bg-[#bae6fd] px-2.5 py-2 sm:py-1 text-center text-[11px] font-extrabold text-[#160409]">Onboard</button>` : ""}
            <button onclick="deleteLeadWithConfirm('${l.lead_id}', '${esc(l.name).replace(/'/g, "\\'")}')" title="Delete Lead" class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-2 sm:px-2 sm:py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25">🗑️</button>
          </div>
        </td>
      </tr>`;
      })
      .join("");
  } else {
    document.getElementById("crmKanbanWrap").innerHTML = (crmData?.stages || [])
      .map((st) => {
        const items = leads.filter((l) => l.status === st);
        const cards = items
          .map((l) => {
            const phones = extractLeadPhones(l.phone);
            const primaryWa = phones.primary.replace(/\D/g, "");
            return `
          <div class="rounded-2xl border border-purple-200/15 bg-black/40 p-3 space-y-2">
            <div class="flex items-start justify-between gap-1">
              <button onclick="openLead360('${l.lead_id}')" class="text-left text-xs font-bold text-white hover:text-[#bae6fd]">${l.category === "gym" ? "🏋️" : "🦷"} ${esc(l.name)}</button>
              <span class="rounded bg-[#a7f3d0]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            </div>
            <div class="text-[11px] text-purple-200/70">${esc(l.contact_person || "Team")} • ${esc(phones.primary)}</div>
            <select onchange="updateLeadStage('${l.lead_id}', this.value)" class="w-full rounded-lg border border-purple-200/20 bg-[#120307] px-2 py-1 text-[10px] font-bold text-[#c4b5fd]">
              ${renderStageOptions(l.status)}
            </select>
            <div class="flex flex-wrap gap-1">
              <button onclick="startCallFlow('${l.lead_id}')" class="rounded bg-[#a7f3d0] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📞</button>
              <a href="https://wa.me/${esc(primaryWa)}?text=${encodeURIComponent(buildLeadScriptsLocal(l).scriptA)}" target="_blank" class="rounded bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">💬</a>
              <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded bg-[#c4b5fd] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📄</button>
              <button onclick="deleteLeadWithConfirm('${l.lead_id}', '${esc(l.name).replace(/'/g, "\\'")}')" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">🗑️</button>
            </div>
          </div>`;
          })
          .join("");
        return `
        <div class="min-w-[220px] glass rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between border-b border-purple-200/15 pb-2">
            <span class="text-[11px] font-extrabold text-white">${esc(stageLabel(st))}</span>
            <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold">${items.length}</span>
          </div>
          <div class="space-y-2">${cards || '<p class="py-3 text-center text-[11px] text-purple-200/40">Empty</p>'}</div>
        </div>`;
      })
      .join("");
  }
}

// --- Punch & Bulk ---
function openPunchLeadModal() { openModal("punchLeadModal"); }
function openBulkModal() { openModal("bulkModal"); }

async function submitPunchLead(e) {
  e.preventDefault();
  const res = await fetch("/api/crm/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: document.getElementById("pName").value,
      contact_person: document.getElementById("pContact").value,
      category: document.getElementById("pCat").value || "clinic",
      clinic_type: document.getElementById("pClinicType").value,
      chairs_count: Number(document.getElementById("pChairs").value || 3),
      phone: document.getElementById("pPhone").value,
      city: document.getElementById("pCity").value,
      email: document.getElementById("pEmail").value,
      source: document.getElementById("pSource").value || "Google Maps",
      review_count: Number(document.getElementById("pReviews").value || 0),
      google_rating: Number(document.getElementById("pRating").value || 4.5),
      notes: document.getElementById("pNotes").value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Could not add lead", true);
  closeModal("punchLeadModal");
  e.target.reset();
  showToast(`Lead saved: ${data.lead.name} (Score ${data.lead.score}/10).`);
  loadOverview();
}

async function submitBulkUpload() {
  const input = document.getElementById("bulkFileInput");
  if (!input.files?.[0]) return showToast("Select a CSV or JSON file first.", true);
  const file = input.files[0];
  const content = await file.text();
  const res = await fetch("/api/crm/leads/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: file.name, content }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Bulk upload failed", true);
  closeModal("bulkModal");
  showToast(`Bulk upload: ${data.created} added, ${data.updated} updated.`);
  loadOverview();
}

async function loadSampleLeads() {
  const res = await fetch("/api/crm/leads/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ use_sample: true }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Failed", true);
  showToast(`Loaded multi-industry samples: ${data.created} created, ${data.updated} updated.`);
  loadOverview();
}

// --- Post-Call Disposition & Meeting Card ---
function startCallFlow(leadId) {
  const lead = (crmData?.leads || []).find((l) => l.lead_id === leadId);
  if (!lead) return;
  activeCallLead = lead;
  const phones = extractLeadPhones(lead.phone);

  const dialBtn = document.getElementById("cdDialBtn");
  if (dialBtn) dialBtn.href = `tel:${phones.primary}`;

  document.getElementById("cdBizName").textContent = lead.name;
  document.getElementById("cdPhone").innerHTML = `${esc(phones.primary)} • ${esc(lead.contact_person || "Owner / Team")} • ${esc(lead.city || "India")}` +
    (phones.secondary.length
      ? ` <span class="ml-1 inline-flex flex-wrap gap-1">${phones.secondary.map((p) => `<a href="tel:${esc(p)}" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#a7f3d0] underline">${esc(p)}</a>`).join("")}</span>`
      : "");
  document.getElementById("cdStage").value = lead.status === "NEW_LEAD" || lead.status === "TESTED" ? "CONTACTED" : lead.status;
  document.getElementById("cdDisposition").value = crmData.dispositions[0];
  document.getElementById("cdNotes").value = "";
  document.getElementById("cdAddMeeting").checked = false;
  document.getElementById("cdMeetingBox").classList.add("hidden");
  document.getElementById("cdMtgTitle").value = `10-Min Live WhatsApp Demo — ${lead.name}`;
  document.getElementById("cdMtgAgenda").value = "Two screens: WhatsApp demo + instant automated follow-ups + 50/50 3-day pilot.";
  setFollowupOffset(2);
  showCallPlaybookTab("scriptB");
  openModal("callDispositionModal");
}

function showCallPlaybookTab(tab) {
  ["scriptB", "scriptC", "discovery", "objections", "demo"].forEach((k) => {
    const btn = document.getElementById(`cpTab-${k}`);
    if (btn) {
      btn.className = k === tab
        ? "rounded-lg bg-[#c4b5fd] px-2.5 py-1 text-[11px] font-bold text-[#160409]"
        : "rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-purple-100";
    }
  });
  const box = document.getElementById("cpBody");
  if (!box) return;
  const scripts = buildLeadScriptsLocal(activeCallLead || {});
  const isGym = String(activeCallLead?.category || "").toLowerCase() === "gym";
  const pb = (isGym ? crmData?.gym_playbook : crmData?.playbook) || crmData?.playbook || {};
  if (tab === "scriptB") {
    box.textContent = scripts.scriptB;
  } else if (tab === "scriptC") {
    box.textContent = scripts.scriptC;
  } else if (tab === "discovery") {
    box.innerHTML = (pb.discoveryQuestions || [])
      .map((d, i) => `<div class="mb-2 border-b border-purple-200/10 pb-1.5"><strong>Q${i + 1}:</strong> ${esc(d.q)} <span class="text-[#a7f3d0]">[${esc(d.pointsTo)}]</span></div>`)
      .join("");
  } else if (tab === "objections") {
    box.innerHTML = (pb.objections || [])
      .map((o) => `<div class="mb-2 border-b border-purple-200/10 pb-1.5"><div class="font-bold text-rose-200">${esc(o.obj)}</div><div class="text-[#a7f3d0]">${esc(o.reply)}</div></div>`)
      .join("");
  } else {
    box.innerHTML = (pb.demoFlow10Min || pb.demoFlow15Min || [])
      .map((s) => `<div class="mb-1.5"><strong class="text-[#bae6fd]">${esc(s.slot)}:</strong> ${esc(s.doWhat)}</div>`)
      .join("") + `<div class="mt-2 rounded-lg bg-[#a7f3d0]/10 p-2 text-[#a7f3d0]"><strong>Closing Line:</strong> ${esc(pb.closingLine || "")}</div>`;
  }
}

function setLostRevisit60() {
  document.getElementById("cdStage").value = "LOST";
  document.getElementById("cdDisposition").value = "Lost - Revisit in 60 Days";
  setFollowupOffset(60);
}

function setFollowupOffset(days) {
  const dt = new Date(Date.now() + days * 86400000 + 330 * 60000);
  const localStr = dt.toISOString().slice(0, 11) + "13:30";
  document.getElementById("cdFollowup").value = localStr;
  document.getElementById("cdMtgTime").value = localStr;
}

function toggleMeetingFields() {
  const checked = document.getElementById("cdAddMeeting").checked;
  document.getElementById("cdMeetingBox").classList.toggle("hidden", !checked);
  if (checked) document.getElementById("cdStage").value = "DEMO_BOOKED";
}

async function saveCallPayload() {
  if (!activeCallLead) return null;
  const addMtg = document.getElementById("cdAddMeeting").checked;
  const res = await fetch(`/api/crm/leads/${activeCallLead.lead_id}/call-log`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      disposition: document.getElementById("cdDisposition").value,
      stage: document.getElementById("cdStage").value,
      next_followup_at: document.getElementById("cdFollowup").value,
      notes: document.getElementById("cdNotes").value,
      meeting: addMtg
        ? {
            title: document.getElementById("cdMtgTitle").value,
            scheduled_at: document.getElementById("cdMtgTime").value,
            meeting_mode: document.getElementById("cdMtgMode").value,
            agenda: document.getElementById("cdMtgAgenda").value,
          }
        : undefined,
    }),
  });
  return res.json();
}

async function submitCallDisposition(e) {
  e.preventDefault();
  const res = await saveCallPayload();
  if (!res || res.error) return showToast(res?.detail || "Failed to log call.", true);
  closeModal("callDispositionModal");
  showToast(res.meeting ? "Call logged & Meeting Card scheduled!" : `Call disposition saved for ${activeCallLead.name}.`);
  loadOverview();
}

async function saveCallAndOpenProposal() {
  document.getElementById("cdStage").value = "PILOT_SENT";
  await saveCallPayload();
  const leadId = activeCallLead?.lead_id;
  closeModal("callDispositionModal");
  await loadOverview();
  openProposalBuilder(leadId);
}

// --- Meetings ---
function renderMeetingsAndFollowups() {
  const leads = crmData?.leads || [];
  const followups = leads.filter((l) => l.next_followup_at && !["CLOSED_WON", "LOST"].includes(l.status));
  document.getElementById("followupsList").innerHTML = followups.length
    ? followups.map((l) => `
      <div class="rounded-2xl border border-purple-200/15 bg-black/35 p-3.5 flex items-center justify-between gap-3">
        <div>
          <div class="text-xs font-bold text-white">${esc(l.name)} <span class="text-[#a7f3d0]">(${esc(l.category)})</span></div>
          <div class="text-[11px] text-purple-200/70">Due: ${esc(l.next_followup_at.replace("T", " "))} • ${esc(l.last_disposition || l.status)}</div>
        </div>
        <button onclick="startCallFlow('${l.lead_id}')" class="shrink-0 rounded-lg bg-[#a7f3d0] px-3 py-1.5 text-xs font-extrabold text-[#160409]">📞 Call</button>
      </div>`).join("")
    : '<p class="text-xs text-purple-200/60">No pending follow-ups scheduled.</p>';

  const meetings = crmData?.meetings || [];
  document.getElementById("meetingsList").innerHTML = meetings.length
    ? meetings.map((m) => `
      <div class="rounded-2xl border border-[#bae6fd]/20 bg-black/35 p-3.5 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-bold text-white">${esc(m.title)}</div>
            <div class="text-[11px] text-[#bae6fd]">${esc(m.scheduled_at.replace("T", " "))} • ${esc(m.meeting_mode)}</div>
            <div class="text-[11px] text-purple-200/70">${esc(m.agenda)}</div>
          </div>
          <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#a7f3d0]">${esc(m.status)}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <a href="${esc(m.gcal_url)}" target="_blank" class="rounded-lg bg-[#bae6fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📅 Add to Google Calendar</a>
          ${m.status === "SCHEDULED" ? `<button onclick="completeMeeting('${m.meeting_id}')" class="rounded-lg border border-purple-200/20 px-2.5 py-1 text-[11px] font-semibold text-white">Mark Done</button>` : ""}
        </div>
      </div>`).join("")
    : '<p class="text-xs text-purple-200/60">No Meeting Cards created yet.</p>';
}

async function completeMeeting(id) {
  await fetch(`/api/crm/meetings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) });
  showToast("Meeting marked completed.");
  loadOverview();
}

// --- Executive Proposal & Quotation ---
async function openProposalBuilder(leadId = "") {
  activeProposalLeadId = leadId;
  const lead = (crmData?.leads || []).find((l) => l.lead_id === leadId);
  document.getElementById("qBiz").value = lead?.name || "";
  document.getElementById("qContact").value = lead?.contact_person || (lead?.category === "gym" ? "Owner / Manager" : "Dr. / Owner");
  document.getElementById("qCat").value = lead?.category || "clinic";
  document.getElementById("qTier").value = "tier_2";
  document.getElementById("qPhone").value = extractLeadPhones(lead?.phone || "").primary;
  document.getElementById("qEmail").value = lead?.email || "";
  document.getElementById("qDiscount").value = 0;
  document.getElementById("qGst").value = "0";
  await loadProposalBlueprint();
  openModal("proposalModal");
}

async function loadProposalBlueprint() {
  const cat = document.getElementById("qCat").value || "clinic";
  const tier = document.getElementById("qTier")?.value || "tier_2";
  const res = await fetch(`/api/crm/proposal-blueprint?category=${encodeURIComponent(cat)}&tier=${encodeURIComponent(tier)}`);
  const bp = await res.json();
  document.getElementById("qProblem").value = bp.problemStatement || "";
  document.getElementById("qRoi").value = bp.expectedRoi || "";
  document.getElementById("qScope").value = bp.scopeSummary || "";
  document.getElementById("qDeliverables").value = (bp.deliverables || []).join("\n");
  quoteItems = bp.items || [];
  renderQuoteItems();
}

function renderQuoteItems() {
  document.getElementById("qItemsWrap").innerHTML = quoteItems
    .map((it, idx) => `
    <div class="grid grid-cols-1 gap-2 rounded-xl border border-purple-200/10 bg-black/20 p-2 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0 items-center">
      <input value="${esc(it.title)}" onchange="quoteItems[${idx}].title=this.value" class="sm:col-span-5 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <div class="grid grid-cols-7 gap-2 sm:contents">
        <input type="number" value="${it.qty}" onchange="quoteItems[${idx}].qty=Number(this.value||1);recalcQuotePreview()" class="col-span-2 sm:col-span-2 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
        <input type="number" value="${it.unit_price_inr}" onchange="quoteItems[${idx}].unit_price_inr=Number(this.value||0);recalcQuotePreview()" class="col-span-4 sm:col-span-4 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
        <button type="button" onclick="quoteItems.splice(${idx},1);renderQuoteItems()" class="col-span-1 sm:col-span-1 text-rose-300 font-bold text-center">&times;</button>
      </div>
    </div>`)
    .join("");
  recalcQuotePreview();
}

function addQuoteLineItem() {
  quoteItems.push({ title: "Custom AI Workflow Add-On", description: "Tailored automation integration", qty: 1, unit_price_inr: 2500 });
  renderQuoteItems();
}

function recalcQuotePreview() {
  const sub = quoteItems.reduce((s, it) => s + Number(it.qty || 1) * Number(it.unit_price_inr || 0), 0);
  const disc = Math.max(0, Number(document.getElementById("qDiscount").value || 0));
  const gstPct = Number(document.getElementById("qGst").value || 0);
  const taxable = Math.max(0, sub - disc);
  document.getElementById("qTotalPreview").textContent = inr(taxable + Math.round((taxable * gstPct) / 100));
}

async function submitProposal(e) {
  e.preventDefault();
  const deliverables = document.getElementById("qDeliverables").value.split("\n").map((s) => s.trim()).filter(Boolean);
  const res = await fetch("/api/crm/proposals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lead_id: activeProposalLeadId,
      business_name: document.getElementById("qBiz").value,
      contact_person: document.getElementById("qContact").value,
      category: document.getElementById("qCat").value || "clinic",
      tier: document.getElementById("qTier")?.value || "tier_2",
      phone: document.getElementById("qPhone").value,
      email: document.getElementById("qEmail").value,
      timeline: document.getElementById("qTimeline").value,
      problem_statement: document.getElementById("qProblem").value,
      expected_roi: document.getElementById("qRoi").value,
      scope_summary: document.getElementById("qScope").value,
      deliverables,
      line_items: quoteItems,
      discount_inr: Number(document.getElementById("qDiscount").value || 0),
      gst_percent: Number(document.getElementById("qGst").value || 0),
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Proposal failed.", true);
  closeModal("proposalModal");
  downloadProposalPdf(data.proposal);
  showToast(`Executive Proposal created! Shareable link: ${data.share_url}`);
  await loadOverview();
  switchView("proposals");
}

function renderProposals() {
  const list = crmData?.proposals || [];
  document.getElementById("proposalsGrid").innerHTML = list.length
    ? list.map((p) => {
        const shareUrl = `${window.location.origin}/proposal/${p.proposal_id}`;
        const primaryPhone = extractLeadPhones(p.phone || "").primary;
        const waMsg = `Hi ${p.contact_person || p.business_name}, sharing your custom PavitraAI Automation Proposal & Quotation (${inr(p.total_inr)}): ${shareUrl}`;
        const delivCount = (() => { try { return JSON.parse(p.deliverables_json || "[]").length; } catch { return 0; } })();
        return `
        <div class="glass rounded-3xl p-5 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-bold text-[#c4b5fd]">${esc(p.proposal_id)}</span>
              <h3 class="text-base font-bold text-white">${esc(p.business_name)}</h3>
              <p class="text-xs text-purple-200/70">${esc(p.category.toUpperCase())} • ${esc(p.timeline)} • ${delivCount} Deliverables</p>
            </div>
            <div class="text-right">
              <div class="text-lg font-black text-[#a7f3d0]">${inr(p.total_inr)}</div>
              <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">${esc(p.status)}</span>
            </div>
          </div>
          ${p.expected_roi ? `<div class="rounded-xl border border-[#a7f3d0]/20 bg-[#a7f3d0]/5 px-3 py-2 text-[11px] text-[#a7f3d0]">📈 ${esc(p.expected_roi)}</div>` : ""}
          <p class="text-xs text-slate-300">${esc(p.scope_summary)}</p>
          <div class="flex flex-wrap gap-2">
            <button onclick="downloadProposalById('${esc(p.proposal_id)}')" class="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-[#160409]">Download Full PDF</button>
            <a href="/proposal/${esc(p.proposal_id)}" target="_blank" class="rounded-lg bg-[#bae6fd] px-3 py-1.5 text-xs font-extrabold text-[#160409]">Open Client View</a>
            <a href="https://wa.me/${esc(primaryPhone.replace(/\D/g, ""))}?text=${encodeURIComponent(waMsg)}" target="_blank" class="rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-3 py-1.5 text-xs font-bold text-emerald-200">Send WhatsApp</a>
            <button onclick="deleteProposal('${esc(p.proposal_id)}', '${esc(p.business_name).replace(/'/g, "\\'")}')" class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25">🗑️ Delete Quote</button>
            ${p.lead_id ? `<button onclick="deleteLeadWithConfirm('${esc(p.lead_id)}', '${esc(p.business_name).replace(/'/g, "\\'")}')" class="rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30">🗑️ Delete Lead</button>` : ""}
          </div>
        </div>`;
      }).join("")
    : '<div class="col-span-2 glass rounded-3xl p-8 text-center text-sm text-purple-200/60">No proposals yet. Click "+ Create Proposal & Quote".</div>';
  renderProposalLeadsBox();
}

function renderProposalLeadsBox() {
  const box = document.getElementById("proposalLeadsBox");
  if (!box) return;
  const q = (document.getElementById("propLeadSearch")?.value || "").trim().toLowerCase();
  const leads = (crmData?.leads || []).filter((l) => {
    if (!q) return true;
    return [l.name, l.phone, l.category, l.status, l.city].some((v) => String(v || "").toLowerCase().includes(q));
  });
  box.innerHTML = leads.length
    ? leads.slice(0, 30).map((l) => {
        const phones = extractLeadPhones(l.phone);
        return `
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-200/15 bg-black/30 px-3.5 py-2.5 text-xs">
          <div>
            <span class="font-bold text-white">${esc(l.name)}</span>
            <span class="ml-2 rounded bg-[#c4b5fd]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#c4b5fd]">${esc(l.status)}</span>
            <span class="ml-2 text-purple-200/70">${esc(phones.primary)}${phones.secondary.length ? ` (+${phones.secondary.length})` : ""}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button onclick="openProposalBuilder('${esc(l.lead_id)}')" class="rounded-lg bg-[#c4b5fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📄 Quote</button>
            <button onclick="deleteLeadWithConfirm('${esc(l.lead_id)}', '${esc(l.name).replace(/'/g, "\\'")}')" class="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30">🗑️ Delete Lead</button>
          </div>
        </div>`;
      }).join("")
    : '<p class="text-xs text-purple-200/60">No matching leads.</p>';
}

async function deleteProposal(proposalId, bizName) {
  if (!confirm(`Delete quotation ${proposalId} (${bizName})?`)) return;
  const res = await fetch(`/api/crm/proposals/${proposalId}`, { method: "DELETE" });
  if (!res.ok) return showToast("Failed to delete proposal.", true);
  showToast(`Deleted proposal ${proposalId}.`);
  loadOverview();
}

async function deleteLeadWithConfirm(leadId, name) {
  if (!confirm(`Delete lead "${name}" from CRM permanently?`)) return;
  await fetch(`/api/crm/leads/${leadId}`, { method: "DELETE" });
  showToast(`Deleted lead: ${name}.`);
  loadOverview();
}

function downloadProposalById(proposalId) {
  const p = (crmData?.proposals || []).find((x) => x.proposal_id === proposalId);
  if (!p) return showToast("Proposal not found.", true);
  downloadProposalPdf(p);
}

async function downloadProposalPdf(p) {
  const { jsPDF } = window.jspdf;
  const items = typeof p.line_items_json === "string" ? JSON.parse(p.line_items_json) : (p.line_items_json || []);
  const delivs = typeof p.deliverables_json === "string" ? JSON.parse(p.deliverables_json || "[]") : (p.deliverables_json || []);
  const roadmap = typeof p.roadmap_json === "string" ? JSON.parse(p.roadmap_json || "[]") : (p.roadmap_json || [
    { phase: "Day 1–2", title: "Assets & Architecture", detail: "Gather FAQ sheet, WA Business API number, Calendar access & patient CSV." },
    { phase: "Day 3–7", title: "Build + 5-Test Handover", detail: "Verify clean booking, Hinglish triage, pain alert, waitlist & manual pause." },
    { phase: "Week 1+", title: "Recall Campaign & Digest", detail: "Launch 150–200 recall batch + Sunday 8 PM WhatsApp KPI summary." },
  ]);

  if (typeof window.html2canvas === "function") {
    showToast("Generating CRM-styled Executive PDF...");
    const host = document.createElement("div");
    host.style.cssText = [
      "position:fixed",
      "left:-9999px",
      "top:0",
      "width:820px",
      "padding:36px",
      "background-color:#18040a",
      "background-image:radial-gradient(circle at 12% 10%, rgba(196,181,253,0.20), transparent 42%), radial-gradient(circle at 88% 85%, rgba(186,230,253,0.16), transparent 44%), linear-gradient(155deg,#18040a 0%,#2b0814 55%,#130308 100%)",
      "color:#f8fafc",
      "font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif",
      "box-sizing:border-box",
    ].join(";");

    const rowsHtml = items.map((it) => `
      <tr style="border-bottom:1px solid rgba(196,181,253,0.14);">
        <td style="padding:11px 10px 11px 0;">
          <div style="font-weight:700;color:#ffffff;font-size:13px;">${esc(it.title)}</div>
          <div style="font-size:11px;color:rgba(233,213,255,0.72);margin-top:2px;">${esc(it.description || "")}</div>
        </td>
        <td style="padding:11px 8px;text-align:center;color:#bae6fd;font-weight:700;font-size:12px;">${esc(it.qty || 1)}</td>
        <td style="padding:11px 8px;text-align:right;color:#e9d5ff;font-size:12px;">${inr(it.unit_price_inr)}</td>
        <td style="padding:11px 0 11px 8px;text-align:right;color:#a7f3d0;font-weight:800;font-size:13px;">${inr((it.qty || 1) * (it.unit_price_inr || 0))}</td>
      </tr>`).join("");

    host.innerHTML = `
      <div style="border:1px solid rgba(196,181,253,0.25);background:linear-gradient(135deg,rgba(54,12,26,0.86),rgba(24,5,11,0.92));border-radius:24px;padding:30px;box-shadow:0 24px 60px rgba(0,0,0,0.5);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1px solid rgba(196,181,253,0.18);padding-bottom:20px;">
          <div>
            <div style="display:inline-block;border:1px solid rgba(167,243,208,0.38);background:rgba(167,243,208,0.12);color:#a7f3d0;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;">PavitraAI • Executive AI Proposal &amp; Quotation</div>
            <h1 style="margin:12px 0 4px 0;font-size:24px;font-weight:900;color:#ffffff;line-height:1.2;">${esc(p.title || "AI Automation Proposal — " + p.business_name)}</h1>
            <div style="font-size:13px;color:rgba(233,213,255,0.82);">Prepared for <strong style="color:#ffffff;">${esc(p.business_name)}</strong> (${esc(p.contact_person || "Owner")}) • ${esc(p.city || "India")}${p.phone ? " • " + esc(p.phone) : ""}</div>
          </div>
          <div style="text-align:right;font-size:11.5px;color:#bae6fd;line-height:1.65;flex-shrink:0;">
            <div>Ref: <strong style="color:#ffffff;font-family:monospace;">${esc(p.proposal_id)}</strong></div>
            <div>Timeline: <strong style="color:#a7f3d0;">${esc(p.timeline || "72 Hours Go-Live")}</strong></div>
            <div>Valid Until: <strong style="color:#ffffff;">${esc(p.valid_until || "")}</strong></div>
          </div>
        </div>

        ${(p.problem_statement || p.expected_roi) ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:20px;">
          <div style="border-radius:16px;border:1px solid rgba(253,164,175,0.28);background:rgba(0,0,0,0.28);padding:14px;">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;color:#fda4af;text-transform:uppercase;">Current Bottleneck</div>
            <div style="margin-top:6px;font-size:12px;line-height:1.5;color:#e2e8f0;">${esc(p.problem_statement || "")}</div>
          </div>
          <div style="border-radius:16px;border:1px solid rgba(167,243,208,0.28);background:rgba(6,78,59,0.25);padding:14px;">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;color:#a7f3d0;text-transform:uppercase;">Projected 30–90 Day ROI</div>
            <div style="margin-top:6px;font-size:12px;line-height:1.5;color:#ecfdf5;">${esc(p.expected_roi || "")}</div>
          </div>
        </div>` : ""}

        <div style="margin-top:18px;">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.08em;color:#c4b5fd;text-transform:uppercase;">Executive Solution Scope</div>
          <div style="margin-top:5px;font-size:12.5px;line-height:1.55;color:#f1f5f9;">${esc(p.scope_summary || "")}</div>
        </div>

        ${delivs.length ? `
        <div style="margin-top:18px;border-radius:16px;border:1px solid rgba(167,243,208,0.24);background:rgba(0,0,0,0.28);padding:16px;">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.08em;color:#a7f3d0;text-transform:uppercase;">Included Deliverables &amp; Technical Stack</div>
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;font-size:12px;color:#e2e8f0;">
            ${delivs.map((d) => `<div><span style="color:#a7f3d0;font-weight:800;margin-right:6px;">✓</span>${esc(d)}</div>`).join("")}
          </div>
        </div>` : ""}

        <div style="margin-top:18px;">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.08em;color:#bae6fd;text-transform:uppercase;">Implementation Roadmap</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:8px;">
            ${roadmap.slice(0, 3).map((r) => `
              <div style="border-radius:14px;border:1px solid rgba(196,181,253,0.2);background:rgba(0,0,0,0.32);padding:12px;">
                <div style="font-size:10px;font-weight:900;color:#c4b5fd;text-transform:uppercase;">${esc(r.phase)}</div>
                <div style="margin-top:4px;font-size:12px;font-weight:800;color:#ffffff;">${esc(r.title)}</div>
                <div style="margin-top:4px;font-size:11px;line-height:1.4;color:rgba(233,213,255,0.75);">${esc(r.detail)}</div>
              </div>`).join("")}
          </div>
        </div>

        <div style="margin-top:20px;border-radius:16px;border:1px solid rgba(196,181,253,0.22);background:rgba(0,0,0,0.34);padding:16px;">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.08em;color:#c4b5fd;text-transform:uppercase;margin-bottom:8px;">Commercial Quotation (INR)</div>
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr style="border-bottom:1px solid rgba(196,181,253,0.25);font-size:11px;color:#bae6fd;text-transform:uppercase;">
                <th style="text-align:left;padding:6px 0;">Deliverable</th>
                <th style="text-align:center;padding:6px 8px;">Qty</th>
                <th style="text-align:right;padding:6px 8px;">Rate</th>
                <th style="text-align:right;padding:6px 0;">Amount</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid rgba(196,181,253,0.2);padding-top:10px;">
            <div style="font-size:11px;color:rgba(233,213,255,0.7);max-width:60%;line-height:1.45;">
              ${esc(p.terms_text || "50/50 Low-Risk Pilot • 100% Data Ownership • NDC Oct 2026 & DPDP Safe.")}
            </div>
            <div style="text-align:right;">
              ${Number(p.discount_inr) > 0 ? `<div style="font-size:11.5px;color:#fda4af;">Discount: -${inr(p.discount_inr)}</div>` : ""}
              ${Number(p.gst_inr) > 0 ? `<div style="font-size:11.5px;color:#bae6fd;">GST (${p.gst_percent}%): ${inr(p.gst_inr)}</div>` : ""}
              <div style="font-size:11px;color:rgba(233,213,255,0.7);text-transform:uppercase;">Total Investment</div>
              <div style="font-size:22px;font-weight:900;color:#a7f3d0;">${inr(p.total_inr)}</div>
            </div>
          </div>
        </div>

        <div style="margin-top:14px;display:flex;justify-content:space-between;font-size:11px;color:rgba(233,213,255,0.65);">
          <span>Prepared by Dhanvant Kumar • PavitraAI</span>
          <span>Zero Payment Links in Quote • Approve Online or Reply on WhatsApp</span>
        </div>
      </div>`;

    document.body.appendChild(host);
    try {
      const canvas = await window.html2canvas(host, { scale: 2, backgroundColor: "#18040a", useCORS: true });
      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const imgH = (canvas.height * pageW) / canvas.width;

      let heightLeft = imgH;
      let yOffset = 0;
      doc.setFillColor(24, 4, 10);
      doc.rect(0, 0, pageW, pageH, "F");
      doc.addImage(imgData, "JPEG", 0, yOffset, pageW, imgH);
      heightLeft -= pageH;

      while (heightLeft > 4) {
        yOffset -= pageH;
        doc.addPage();
        doc.setFillColor(24, 4, 10);
        doc.rect(0, 0, pageW, pageH, "F");
        doc.addImage(imgData, "JPEG", 0, yOffset, pageW, imgH);
        heightLeft -= pageH;
      }
      doc.save(`${p.proposal_id}.pdf`);
      showToast(`Executive Proposal PDF (${p.proposal_id}.pdf) downloaded!`);
      return;
    } finally {
      host.remove();
    }
  }

  // Fallback styled dark jsPDF if html2canvas fails
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFillColor(24, 4, 10);
  doc.rect(0, 0, 210, 297, "F");
  doc.setTextColor(196, 181, 253);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PavitraAI Executive Proposal", 14, 20);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text(`${p.business_name} (${p.proposal_id}) — Total: Rs. ${p.total_inr}`, 14, 32);
  doc.save(`${p.proposal_id}.pdf`);
}

// --- Lead 360 ---
async function openLead360(leadId) {
  const res = await fetch(`/api/crm/leads/${leadId}`);
  if (!res.ok) return showToast("Could not load lead history.", true);
  const data = await res.json();
  const l = data.lead;
  window._lead360Scripts = data.scripts || buildLeadScriptsLocal(l);
  document.getElementById("l360Name").textContent = l.name;
  const ratingNote = l.google_rating ? ` • ⭐ ${l.google_rating} (${l.review_count || 0} reviews)` : "";
  document.getElementById("l360Meta").textContent = `${l.contact_person || "Owner / Team"} • ${l.phone} • ${l.city || "India"} • Stage: ${stageLabel(l.status)}${ratingNote}`;
  const gapsEl = document.getElementById("l360Gaps");
  const offerEl = document.getElementById("l360Offer");
  const qualEl = document.getElementById("l360Qual");
  if (gapsEl) gapsEl.textContent = l.automation_gaps || l.pain_point || "Slow evening WhatsApp replies and manual follow-ups.";
  if (offerEl) offerEl.textContent = l.recommended_ai_offer || "Tier 2: Follow-Up Pilot (₹25,000 setup [50/50 split] + ₹15,000/mo).";
  if (qualEl) qualEl.textContent = l.qualification_reason || `Score ${l.score || 6}/10 active local business in ${l.city || "your target zone"}.`;
  document.getElementById("l360Wa").value = window._lead360Scripts.scriptA || "";
  document.getElementById("l360CallHistory").innerHTML = (data.call_logs || []).length
    ? data.call_logs.map((c) => `<div class="rounded-xl bg-black/35 p-2.5"><strong class="text-[#a7f3d0]">${esc(c.disposition)}</strong> &rarr; ${esc(stageLabel(c.stage_after))} <span class="text-purple-200/50">(${esc(c.logged_at)})</span><div>${esc(c.notes)}</div></div>`).join("")
    : '<p class="text-purple-200/50">No calls logged yet.</p>';
  document.getElementById("l360DeleteBtn").onclick = () => deleteLead(leadId);
  openModal("lead360Modal");
}

function switch360Script(key) {
  const val = (window._lead360Scripts && window._lead360Scripts[key]) || "";
  document.getElementById("l360Wa").value = val;
}

async function deleteLead(leadId) {
  await fetch(`/api/crm/leads/${leadId}`, { method: "DELETE" });
  closeModal("lead360Modal");
  showToast("Lead deleted.");
  loadOverview();
}

function copyElText(id) {
  navigator.clipboard?.writeText(document.getElementById(id).value);
  showToast("Copied!");
}

// --- Outreach, Clients & Interactive Integrations ---
async function runOutreachSequence() {
  const dryRun = document.getElementById("dryRunCheck").checked;
  const res = await fetch("/api/crm/outreach/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dry_run: dryRun }),
  });
  const data = await res.json();
  const box = document.getElementById("outreachLog");
  box.classList.remove("hidden");
  box.innerHTML = `<p class="font-bold text-[#a7f3d0]">Sequencer (${dryRun ? "Test Mode" : "Live"}): ${data.sent} dispatched, ${data.halted} paused.</p>` +
    (data.items || []).map((i) => `<div>Day ${i.stage_day} &rarr; ${esc(i.business_name)} (${esc(i.phone)})</div>`).join("");
  loadOverview();
}

async function onboardLead(leadId) {
  const res = await fetch("/api/crm/clients/onboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lead_id: leadId }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Onboarding failed.", true);
  showToast(`Onboarded ${data.client_name}!`);
  await loadOverview();
  switchView("clients");
}

async function toggleClientCheck(slug, group, key, checked) {
  const c = (crmData?.clients || []).find((x) => x.client_slug === slug);
  if (!c) return;
  const payload = {};
  if (group === "assets") {
    const cur = (() => { try { return JSON.parse(c.onboarding_assets_json || "{}"); } catch { return {}; } })();
    cur[key] = checked;
    payload.onboarding_assets = cur;
  } else if (group === "tests") {
    const cur = (() => { try { return JSON.parse(c.handover_tests_json || "{}"); } catch { return {}; } })();
    cur[key] = checked;
    payload.handover_tests = cur;
  } else if (group === "week1") {
    payload.week1_recall_done = checked;
  } else if (group === "sunday_kpi") {
    payload.sunday_kpi_enabled = checked;
  }
  const res = await fetch(`/api/crm/clients/${slug}/checklist`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    showToast("Week-1 checklist saved.");
    loadOverview();
  }
}

function renderClients() {
  const clients = crmData?.clients || [];
  const mets = crmData?.client_metrics || [];
  document.getElementById("clientsGrid").innerHTML = clients.length
    ? clients.map((c) => {
        const m = mets.find((x) => x.client_slug === c.client_slug) || {};
        const assets = (() => { try { return JSON.parse(c.onboarding_assets_json || "{}"); } catch { return {}; } })();
        const tests = (() => { try { return JSON.parse(c.handover_tests_json || "{}"); } catch { return {}; } })();
        const assetItems = [
          ["faq_sheet", "1. Basic Info Sheet (timings, location, fee range, team)"],
          ["dedicated_wa_number", "2. WhatsApp Business Number Connected"],
          ["calendar_access", "3. Booking Sheet / Calendar Synced"],
          ["past_patient_csv", "4. Past Client / Patient List Ready"],
        ];
        const testItems = [
          ["clean_booking", "Test 1: Smooth enquiry to slot booking"],
          ["messy_hinglish", "Test 2: Natural Hinglish query ('Kal shaam slot milega?')"],
          ["pain_escalation", "Test 3: Urgent enquiry escalates right to your team"],
          ["waitlist_trigger", "Test 4: Automatic slot/renewal reminder check"],
          ["manual_staff_pause", "Test 5: Bot steps aside when staff replies manually"],
        ];
        return `
        <div class="glass rounded-3xl p-5 space-y-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-base font-bold text-white">${esc(c.client_name)}</h3>
              <p class="text-xs text-purple-200/70">${esc(c.package_tier || "tier_2").toUpperCase()} • ${esc(c.city)} • ${inr(c.monthly_retainer_inr)}/mo</p>
            </div>
            <span class="rounded-full bg-[#a7f3d0]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#a7f3d0]">${esc(c.pilot_split_status || "50/50 PILOT")}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 rounded-2xl bg-black/35 p-3 text-center text-xs">
            <div><div class="font-bold text-white">${m.leads_automated || 0}</div><div class="text-[10px] text-purple-200/60">Recalled</div></div>
            <div><div class="font-bold text-[#bae6fd]">${m.bookings_recovered || 0}</div><div class="text-[10px] text-purple-200/60">Booked Chairs</div></div>
            <div><div class="font-bold text-[#a7f3d0]">${inr(m.revenue_impact_inr || 0)}</div><div class="text-[10px] text-purple-200/60">ROI</div></div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2 text-[11px]">
            <div class="rounded-2xl border border-purple-200/15 bg-black/25 p-3 space-y-1.5">
              <div class="font-bold text-[#bae6fd]">4 Onboarding Assets (Same Day)</div>
              ${assetItems.map(([k, lbl]) => `<label class="flex items-start gap-2 text-slate-200"><input type="checkbox" ${assets[k] ? "checked" : ""} onchange="toggleClientCheck('${c.client_slug}', 'assets', '${k}', this.checked)" class="mt-0.5 accent-[#bae6fd]" /><span>${lbl}</span></label>`).join("")}
            </div>
            <div class="rounded-2xl border border-purple-200/15 bg-black/25 p-3 space-y-1.5">
              <div class="font-bold text-[#a7f3d0]">5-Test Staff Handover (Days 5–11)</div>
              ${testItems.map(([k, lbl]) => `<label class="flex items-start gap-2 text-slate-200"><input type="checkbox" ${tests[k] ? "checked" : ""} onchange="toggleClientCheck('${c.client_slug}', 'tests', '${k}', this.checked)" class="mt-0.5 accent-[#a7f3d0]" /><span>${lbl}</span></label>`).join("")}
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-purple-200/15 pt-3 text-[11px]">
            <div class="flex flex-wrap gap-3">
              <label class="flex items-center gap-1.5 text-[#c4b5fd]"><input type="checkbox" ${c.week1_recall_done ? "checked" : ""} onchange="toggleClientCheck('${c.client_slug}', 'week1', '', this.checked)" class="accent-[#c4b5fd]" /><span>Week-1 Recall (150–200 pts)</span></label>
              <label class="flex items-center gap-1.5 text-[#a7f3d0]"><input type="checkbox" ${c.sunday_kpi_enabled !== 0 ? "checked" : ""} onchange="toggleClientCheck('${c.client_slug}', 'sunday_kpi', '', this.checked)" class="accent-[#a7f3d0]" /><span>Sunday 8 PM KPI Digest</span></label>
            </div>
            <a href="/api/crm/clients/${esc(c.client_slug)}/workflow" class="inline-block rounded-xl bg-[#bae6fd] px-3 py-1.5 text-xs font-extrabold text-[#160409]">Download n8n JSON</a>
          </div>
        </div>`;
      }).join("")
    : '<div class="col-span-2 glass rounded-3xl p-8 text-center text-sm text-purple-200/60">No active pilot clients yet. Move a clinic to <strong>7. Closed Won</strong> and click Onboard to unlock the 4 Assets &amp; 5-Test Handover checklist.</div>';
}

function renderPlaybookHub(vertical = "clinic") {
  const isGym = vertical === "gym";
  const container = document.getElementById(isGym ? "playbookGymContent" : "playbookClinicContent");
  const pb = isGym ? (crmData?.gym_playbook || crmData?.playbook) : crmData?.playbook;
  const tiers = crmData?.tiers || {};
  if (!container || !pb) return;

  const sampleScripts = buildLeadScriptsLocal(
    isGym
      ? { name: "[Gym Name]", contact_person: "Rohit", city: "[Area]", category: "gym" }
      : { name: "[Clinic Name]", contact_person: "Dr. Mehta", city: "[Area]", category: "clinic" }
  );

  const badgeLabel = isGym ? "🏋️ GYM & FITNESS PLAYBOOK" : "🦷 CLINIC PLAYBOOK";
  const accentBtn = isGym ? "bg-[#bae6fd]" : "bg-[#a7f3d0]";
  const scriptList = [
    ["1. Short WhatsApp Opener (Personalized & Two-Way)", sampleScripts.scriptA],
    [isGym ? "2. Call — Front Desk / Manager" : "2. Call — Receptionist / Front Desk", sampleScripts.scriptB],
    [isGym ? "3. Call — Direct to Gym Owner" : "3. Call — Direct to Doctor", sampleScripts.scriptC],
    ["4. Local Walk-In Opener", sampleScripts.scriptD],
    ["5. Day 3 Friendly Follow-Up", sampleScripts.day3],
    ["6. Day 7 Value Check-In", sampleScripts.day7],
    ["7. Day 14 Polite Closing", sampleScripts.day14],
  ];

  container.innerHTML = `
    <div class="glass rounded-3xl p-5 border border-[#a7f3d0]/25 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="space-y-1">
        <span class="rounded-full bg-[#a7f3d0]/15 px-3 py-0.5 text-[10px] font-extrabold text-[#a7f3d0]">${badgeLabel} • PREPARED FOR ${esc(pb.ownerName.toUpperCase())}</span>
        <p class="text-sm font-bold text-white">${esc(pb.coreRule)}</p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2 text-xs">
        <button onclick="switchView('scraper')" class="rounded-xl ${accentBtn} px-3.5 py-2 font-extrabold text-[#160409]">🔍 Find ${isGym ? "Gyms" : "Clinics"}</button>
        <button onclick="jumpToIndustry('${vertical}')" class="rounded-xl border border-purple-200/20 bg-white/5 px-3.5 py-2 font-bold text-white">🎯 Open ${isGym ? "Gym" : "Clinic"} Leads</button>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#a7f3d0]">Who to Approach vs Skip</h3>
        <div class="space-y-2 text-xs">
          ${(pb.whoToTarget || []).map((t) => `
            <div class="rounded-2xl border ${t.skip ? "border-rose-400/25 bg-rose-500/5" : "border-[#a7f3d0]/25 bg-[#a7f3d0]/5"} p-3 flex items-start justify-between gap-3">
              <div>
                <div class="font-bold text-white">${esc(t.label)}</div>
                <div class="text-[11px] text-purple-200/75">${esc(t.note)}</div>
              </div>
              <span class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${t.skip ? "bg-rose-500/20 text-rose-200" : "bg-[#a7f3d0]/20 text-[#a7f3d0]"}">${esc(t.badge)}</span>
            </div>`).join("")}
        </div>

        <div class="border-t border-purple-200/15 pt-3 space-y-2">
          <h4 class="text-xs font-extrabold text-[#bae6fd]">Best Times &amp; Where to Find Leads</h4>
          ${(pb.timingWindows || []).map((w) => `<div class="rounded-xl bg-black/30 px-3 py-2 text-xs"><strong class="text-[#bae6fd]">${esc(w.channel)} (${esc(w.ist)}):</strong> <span class="text-slate-200">${esc(w.goal)}</span></div>`).join("")}
          ${(pb.leadSources || []).map((s) => `<div class="rounded-xl bg-black/25 px-3 py-2 text-xs"><strong class="text-white">${esc(s.name)}:</strong> <span class="text-purple-100/80">${esc(s.tip)}</span></div>`).join("")}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#c4b5fd]">Short, Practical Two-Way Scripts (Copy &amp; Send)</h3>
        <div class="space-y-2.5 text-xs">
          ${scriptList.map(([title, body], idx) => `
            <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-3 space-y-1">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#a7f3d0]">${esc(title)}</span>
                <button type="button" onclick="navigator.clipboard?.writeText(document.getElementById('pbScript-${vertical}-${idx}').textContent); showToast('Copied!')" class="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">Copy</button>
              </div>
              <p id="pbScript-${vertical}-${idx}" class="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-200">${esc(body)}</p>
            </div>`).join("")}
        </div>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#bae6fd]">3 Simple Call Questions &amp; Calm Replies</h3>
        <div class="space-y-2 text-xs">
          ${(pb.discoveryQuestions || []).map((q, i) => `
            <div class="rounded-xl bg-black/30 p-2.5">
              <div class="font-bold text-white">Q${i + 1}: ${esc(q.q)}</div>
              <div class="text-[10px] text-[#a7f3d0] mt-0.5">Suggests: ${esc(q.pointsTo)}</div>
            </div>`).join("")}
        </div>
        <div class="border-t border-purple-200/15 pt-3 space-y-2 text-xs">
          ${(pb.objections || []).map((o) => `
            <div class="rounded-xl border border-purple-200/10 bg-black/25 p-2.5">
              <div class="font-bold text-rose-200">${esc(o.obj)}</div>
              <div class="text-[#a7f3d0] mt-0.5">${esc(o.reply)}</div>
            </div>`).join("")}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#a7f3d0]">10-Min Live Demo &amp; Simple Pricing</h3>
        <div class="space-y-1.5 text-xs">
          ${(pb.demoFlow10Min || []).map((d) => `<div class="rounded-xl bg-black/30 px-3 py-2"><strong class="text-[#bae6fd]">${esc(d.slot)}:</strong> <span class="text-slate-200">${esc(d.doWhat)}</span></div>`).join("")}
        </div>
        <div class="rounded-xl border border-[#a7f3d0]/25 bg-[#a7f3d0]/10 p-3 text-xs text-[#a7f3d0]">
          <strong>Easy Close:</strong> ${esc(pb.closingLine)}
        </div>
        <div class="space-y-2 pt-1 text-xs">
          ${Object.values(tiers).map((t) => `
            <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-3">
              <div class="flex justify-between font-bold text-white"><span>${esc(t.name)}</span><span class="text-[#a7f3d0]">${esc(t.setupRange)} + ${esc(t.retainerRange)}</span></div>
              <div class="text-[11px] text-purple-200/75 mt-0.5">${esc(t.bestFor)}</div>
            </div>`).join("")}
        </div>
      </div>
    </div>
  `;
}

function renderIntegrationCards(s) {
  const cards = [
    { name: "n8n Automation Engine", connected: Boolean(s.n8n_outreach_webhook_url || s.n8n_inbound_webhook_url), desc: "Inbound capture, Day 1/3/7 drip & client bots", color: "text-[#bae6fd]" },
    { name: `WhatsApp (${s.whatsapp_provider || "meta_cloud_api"})`, connected: Boolean(s.whatsapp_phone_number_id), desc: "24/7 AI replies & automated appointment reminders", color: "text-[#a7f3d0]" },
    { name: "Google Calendar Sync", connected: Boolean(s.cal_booking_url), desc: "Meeting cards & 1-click Google Calendar invites", color: "text-[#c4b5fd]" },
    { name: "Google Sheets Sync", connected: Boolean(s.google_sheet_sync_url), desc: "Bulk push leads & CSV exports", color: "text-[#a7f3d0]" },
    { name: `AI Agent (${s.ai_model_name || "gemini-2.5-flash"})`, connected: true, desc: `Language: ${s.ai_language_mode || "hinglish_english"}`, color: "text-[#c4b5fd]" },
    { name: "Email & Owner Alerts", connected: Boolean(s.email_webhook_url || s.slack_telegram_webhook_url), desc: "8 PM digest & proposal notifications", color: "text-[#bae6fd]" },
  ];
  document.getElementById("integrationStatusCards").innerHTML = cards
    .map(
      (c) => `
    <div class="glass rounded-2xl p-4 flex items-start justify-between gap-2">
      <div>
        <div class="text-xs font-bold text-white">${esc(c.name)}</div>
        <div class="mt-0.5 text-[11px] text-purple-200/70">${esc(c.desc)}</div>
      </div>
      <span class="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${c.connected ? "bg-[#a7f3d0]/15 text-[#a7f3d0]" : "bg-amber-400/15 text-amber-200"}">
        ${c.connected ? "READY" : "STANDBY"}
      </span>
    </div>`
    )
    .join("");
}

function renderWebhooks() {
  const filter = document.getElementById("logFilter")?.value || "all";
  const list = (crmData?.recent_webhooks || []).filter((w) => filter === "all" || w.status === filter);
  document.getElementById("webhookEventsList").innerHTML = list.length
    ? list.map((w) => `<div class="rounded-xl bg-black/35 px-3 py-2 flex justify-between gap-2"><span><strong>${esc(w.event_type)}</strong> — ${esc(w.details)}</span><span class="${w.status === "failed" ? "text-rose-300" : "text-[#a7f3d0]"} font-bold shrink-0">${esc(w.status)}</span></div>`).join("")
    : "<p>No matching webhook events.</p>";
}

async function loadSettings() {
  const res = await fetch("/api/crm/settings");
  if (!res.ok) return;
  const s = await res.json();
  document.getElementById("setBrand").value = s.brand_name || "";
  document.getElementById("setPhone").value = s.admin_phone || "";
  document.getElementById("setSetupFee").value = s.default_setup_fee_inr ?? 9500;
  document.getElementById("setRetainer").value = s.default_monthly_retainer_inr ?? 4999;
  document.getElementById("setCalUrl").value = s.cal_booking_url || "";
  document.getElementById("setWaProvider").value = s.whatsapp_provider || "meta_cloud_api";
  document.getElementById("setWaPhoneId").value = s.whatsapp_phone_number_id || "";
  document.getElementById("setAiLang").value = s.ai_language_mode || "hinglish_english";
  document.getElementById("setAiModel").value = s.ai_model_name || "gemini-2.5-flash";
  if (document.getElementById("setSerperKey")) document.getElementById("setSerperKey").value = s.serper_api_key || "";
  if (document.getElementById("setGooglePlacesKey")) document.getElementById("setGooglePlacesKey").value = s.google_places_api_key || "";
  document.getElementById("setN8nInbound").value = s.n8n_inbound_webhook_url || "";
  document.getElementById("setN8nOutreach").value = s.n8n_outreach_webhook_url || "";
  document.getElementById("setN8nMeeting").value = s.n8n_meeting_webhook_url || "";
  document.getElementById("setN8nProposal").value = s.n8n_proposal_webhook_url || "";
  document.getElementById("setN8nDigest").value = s.n8n_digest_webhook_url || "";
  document.getElementById("setSheetSync").value = s.google_sheet_sync_url || "";
  document.getElementById("setEmailHook").value = s.email_webhook_url || "";
  document.getElementById("setSlackHook").value = s.slack_telegram_webhook_url || "";
  renderIntegrationCards(s);
}

async function saveIntegrations(e) {
  e.preventDefault();
  const res = await fetch("/api/crm/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brand_name: document.getElementById("setBrand").value,
      admin_phone: document.getElementById("setPhone").value,
      default_setup_fee_inr: Number(document.getElementById("setSetupFee").value || 9500),
      default_monthly_retainer_inr: Number(document.getElementById("setRetainer").value || 4999),
      cal_booking_url: document.getElementById("setCalUrl").value,
      whatsapp_provider: document.getElementById("setWaProvider").value,
      whatsapp_phone_number_id: document.getElementById("setWaPhoneId").value,
      ai_language_mode: document.getElementById("setAiLang").value,
      ai_model_name: document.getElementById("setAiModel").value,
      n8n_inbound_webhook_url: document.getElementById("setN8nInbound").value,
      n8n_outreach_webhook_url: document.getElementById("setN8nOutreach").value,
      n8n_meeting_webhook_url: document.getElementById("setN8nMeeting").value,
      n8n_proposal_webhook_url: document.getElementById("setN8nProposal").value,
      n8n_digest_webhook_url: document.getElementById("setN8nDigest").value,
      google_sheet_sync_url: document.getElementById("setSheetSync").value,
      email_webhook_url: document.getElementById("setEmailHook").value,
      slack_telegram_webhook_url: document.getElementById("setSlackHook").value,
      google_places_api_key: document.getElementById("setGooglePlacesKey")?.value || "",
      serper_api_key: document.getElementById("setSerperKey")?.value || "",
    }),
  });
  if (res.ok) {
    showToast("All settings & integrations saved to Cloudflare D1!");
    loadSettings();
  } else {
    showToast("Failed to save settings.", true);
  }
}

// --- Lead Generator & Approval Queue ---
function setScraperKeyword(kw) {
  const kwEl = document.getElementById("scKeyword");
  if (kwEl) kwEl.value = kw;
  const loc = document.getElementById("scLocation")?.value || "Noida";
  const link = document.getElementById("scOpenMapsLink");
  if (link) link.href = `https://www.google.com/maps/search/${encodeURIComponent(`${kw} ${loc}`)}`;
}

function setScraperZone(zone) {
  document.getElementById("scLocation").value = zone;
  const kw = document.getElementById("scKeyword")?.value || "dental clinic";
  const link = document.getElementById("scOpenMapsLink");
  if (link) link.href = `https://www.google.com/maps/search/${encodeURIComponent(`${kw} ${zone}`)}`;
}

async function loadScraperCandidates() {
  const res = await fetch("/api/crm/scraper/candidates");
  if (!res.ok) return;
  const data = await res.json();
  scrapedCandidates = data.candidates || [];
  if (!lastTotalScraped && scrapedCandidates.length) lastTotalScraped = scrapedCandidates.length;
  renderScraperCandidates();
}

async function runLeadScraper(e) {
  e.preventDefault();
  const btn = document.getElementById("scRunBtn");
  const loc = document.getElementById("scLocation").value.trim();
  const kw = document.getElementById("scKeyword").value.trim() || "dental";
  const radius = Number(document.getElementById("scRadius").value || 8);
  const verifiedOnly = document.getElementById("scVerifiedOnly")?.checked !== false;

  const link = document.getElementById("scOpenMapsLink");
  if (link) link.href = `https://www.google.com/maps/search/${encodeURIComponent(`${kw} ${loc}`)}`;

  btn.disabled = true;
  btn.textContent = "Verifying...";
  try {
    const res = await fetch("/api/crm/scraper/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location: loc, keyword: kw, radius_km: radius, verified_only: verifiedOnly, clear_previous: true }),
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.detail || "Scrape failed.", true);
    scrapedCandidates = data.candidates || [];
    lastTotalScraped = Number(data.total_scraped ?? data.found ?? scrapedCandidates.length);
    const banner = document.getElementById("scStatusBanner");
    if (banner) {
      banner.classList.remove("hidden");
      const filteredNote = data.unverified_mapped
        ? ` • Filtered out <strong>${data.unverified_mapped}</strong> entries without phone numbers.`
        : "";
      const tipNote = data.found === 0 && verifiedOnly
        ? ` <strong>0 entries in OpenStreetMap had verified phone numbers here.</strong> Add a free <strong>Serper.dev</strong> or <strong>Google Places Key</strong> in Integrations for full Google Maps phone coverage.`
        : "";
      banner.innerHTML = `<strong>Engine:</strong> ${esc(data.engine_used)} &bull; <strong>Resolved:</strong> ${esc(data.resolved_location)}${data.resolved_pincode ? ` (${esc(data.resolved_pincode)})` : ""} &bull; <strong>Total Scraped:</strong> ${lastTotalScraped}.${filteredNote}${tipNote}`;
    }
    renderScraperCandidates();
    showToast(data.found ? `Scraped ${lastTotalScraped} verified leads in ${data.resolved_location}!` : `0 verified phone leads found here — see banner tip!`);
  } finally {
    btn.disabled = false;
    btn.textContent = "🔍 Scrape Leads";
  }
}

function renderScraperCandidates() {
  const body = document.getElementById("scCandidatesBody");
  const totalCount = lastTotalScraped || scrapedCandidates.length;
  const verifiedPhones = scrapedCandidates.filter((c) => Boolean((c.phone || "").trim())).length;
  const extraContacts = scrapedCandidates.filter((c) => Boolean((c.email || "").trim() || (c.website || "").trim())).length;

  const elTotal = document.getElementById("scTotalScraped");
  const elVerified = document.getElementById("scVerifiedPhoneCount");
  const elExtra = document.getElementById("scContactExtraCount");
  const cnt = document.getElementById("scPendingCount");
  if (elTotal) elTotal.textContent = String(totalCount);
  if (elVerified) elVerified.textContent = String(verifiedPhones);
  if (elExtra) elExtra.textContent = String(extraContacts);
  if (cnt) cnt.textContent = String(scrapedCandidates.length);
  if (!body) return;
  if (!scrapedCandidates.length) {
    body.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-purple-200/60">No pending verified leads. Pick Clinics or Gyms, enter a city/pincode above, and click <strong>🔍 Scrape Leads</strong>.</td></tr>';
    return;
  }

  body.innerHTML = scrapedCandidates
    .map((c) => {
      const cid = esc(c.candidate_id);
      const isSkip = Boolean(c.icp_skip);
      const mapsFindUrl = `https://www.google.com/maps/search/${encodeURIComponent(`${c.name} ${c.city || ""}`)}`;
      return `
      <tr id="candRow-${cid}" class="hover:bg-white/5 ${isSkip ? "opacity-75" : ""}">
        <td class="px-3 py-3 align-top">
          <input type="checkbox" class="sc-cand-check h-4 w-4 accent-[#a7f3d0]" data-cid="${cid}" ${isSkip ? "" : "checked"} />
        </td>
        <td class="px-3 py-3 space-y-1.5 align-top">
          <input id="candName-${cid}" value="${esc(c.name)}" class="w-full rounded-lg border border-purple-200/20 bg-[#120307]/80 px-2.5 py-1 font-bold text-white" />
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${isSkip ? "bg-rose-500/20 text-rose-200" : "bg-[#a7f3d0]/15 text-[#a7f3d0]"}">${esc(c.icp_reason || (isSkip ? "SKIP ICP" : "Target ICP"))}</span>
            ${c.phone ? `<span class="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">✓ Verified Phone</span>` : ""}
            <select id="candType-${cid}" class="rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-0.5 text-[10px] text-purple-100">
              <option value="growth_specialty" ${c.clinic_type === "growth_specialty" ? "selected" : ""}>Growth / Specialty</option>
              <option value="multi_branch" ${c.clinic_type === "multi_branch" ? "selected" : ""}>Multi-Branch</option>
              <option value="dental_tourism" ${c.clinic_type === "dental_tourism" ? "selected" : ""}>Dental Tourism</option>
              <option value="budget_solo" ${c.clinic_type === "budget_solo" ? "selected" : ""}>Budget Solo (Skip)</option>
              <option value="corporate_chain" ${c.clinic_type === "corporate_chain" ? "selected" : ""}>Corporate Chain (Skip)</option>
            </select>
          </div>
          ${c.address ? `<div class="text-[10px] text-purple-200/60 line-clamp-2">${esc(c.address)}</div>` : ""}
          ${c.website ? `<a href="${esc(c.website)}" target="_blank" class="inline-block text-[10px] text-[#bae6fd] underline">${esc(c.website)}</a>` : ""}
        </td>
        <td class="px-3 py-3 space-y-1.5 align-top">
          <div class="flex items-center gap-1.5">
            <input id="candPhone-${cid}" value="${esc(c.phone || "")}" placeholder="Phone / WhatsApp *" class="w-full rounded-lg border ${c.phone ? "border-[#a7f3d0]/40" : "border-amber-300/45"} bg-[#120307]/80 px-2.5 py-1 text-white" />
            <a href="${mapsFindUrl}" target="_blank" title="Verify on Google Maps" class="shrink-0 rounded-lg border border-[#bae6fd]/35 bg-[#bae6fd]/10 px-2 py-1 text-[10px] font-bold text-[#bae6fd]">Maps ↗</a>
          </div>
          <input id="candEmail-${cid}" value="${esc(c.email || "")}" placeholder="Email ID (e.g. info@clinic.in)" class="w-full rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2.5 py-1 text-[11px] text-[#a7f3d0]" />
          <input id="candDoc-${cid}" value="${esc(c.contact_person || "")}" placeholder="Doctor Name (e.g. Dr. Mehta)" class="w-full rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2.5 py-1 text-[11px] text-purple-100" />
        </td>
        <td class="px-3 py-3 space-y-1.5 align-top">
          <input id="candCity-${cid}" value="${esc(c.city || "")}${c.pincode ? " " + esc(c.pincode) : ""}" class="w-full rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2.5 py-1 text-[11px] text-white" />
          <div class="grid grid-cols-2 gap-1.5">
            <input id="candRating-${cid}" type="number" step="0.1" min="1" max="5" value="${c.google_rating ?? ""}" placeholder="Rating ★" class="rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2 py-1 text-[11px] text-white" />
            <input id="candReviews-${cid}" type="number" min="0" value="${c.review_count || 0}" placeholder="Reviews" class="rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2 py-1 text-[11px] text-white" />
          </div>
        </td>
        <td class="px-3 py-3 align-top">
          <div class="flex flex-col gap-1.5">
            <button type="button" onclick="approveSingleCandidate('${cid}')" class="rounded-lg bg-[#a7f3d0] px-3 py-1.5 text-[11px] font-extrabold text-[#160409] hover:opacity-90">✅ Approve</button>
            <button type="button" onclick="dismissCandidates(['${cid}'])" class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25">✕ Reject</button>
          </div>
        </td>
      </tr>`;
    })
    .join("");
}

function collectCandidatePayload(cid) {
  const row = scrapedCandidates.find((x) => x.candidate_id === cid) || {};
  return {
    candidate_id: cid,
    name: document.getElementById(`candName-${cid}`)?.value || row.name,
    contact_person: document.getElementById(`candDoc-${cid}`)?.value || "",
    phone: document.getElementById(`candPhone-${cid}`)?.value || "",
    email: document.getElementById(`candEmail-${cid}`)?.value || "",
    city: document.getElementById(`candCity-${cid}`)?.value || row.city || "",
    clinic_type: document.getElementById(`candType-${cid}`)?.value || row.clinic_type || "growth_specialty",
    google_rating: document.getElementById(`candRating-${cid}`)?.value || null,
    review_count: Number(document.getElementById(`candReviews-${cid}`)?.value || 0),
    category: row.category || "clinic",
    source: row.source || "Lead Scraper",
    website: row.website || "",
  };
}

async function approveSingleCandidate(cid) {
  const item = collectCandidatePayload(cid);
  const res = await fetch("/api/crm/scraper/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [item] }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Enter a valid phone number before approving.", true);
  showToast(`Approved "${item.name}" into Leads & Pipeline!`);
  await Promise.all([loadScraperCandidates(), loadOverview()]);
}

async function approveSelectedCandidates() {
  const checked = Array.from(document.querySelectorAll(".sc-cand-check:checked")).map((el) => el.getAttribute("data-cid"));
  if (!checked.length) return showToast("Select at least one clinic first.", true);
  const items = checked.map(collectCandidatePayload);
  const res = await fetch("/api/crm/scraper/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Please ensure selected leads have valid phone numbers.", true);
  const missNote = data.missing_phone?.length ? ` (${data.missing_phone.length} skipped — missing phone)` : "";
  showToast(`Approved ${data.approved} clinics into Leads & Pipeline${missNote}!`);
  await Promise.all([loadScraperCandidates(), loadOverview()]);
}

function selectValidCandidates() {
  document.querySelectorAll(".sc-cand-check").forEach((el) => {
    const cid = el.getAttribute("data-cid");
    const typeVal = document.getElementById(`candType-${cid}`)?.value || "growth_specialty";
    el.checked = !["budget_solo", "corporate_chain"].includes(typeVal);
  });
}

function toggleAllCandidates(checked) {
  document.querySelectorAll(".sc-cand-check").forEach((el) => { el.checked = checked; });
}

async function dismissCandidates(ids) {
  await fetch("/api/crm/scraper/dismiss", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ candidate_ids: ids }),
  });
  scrapedCandidates = scrapedCandidates.filter((c) => !ids.includes(c.candidate_id));
  renderScraperCandidates();
}

async function clearScraperStaging() {
  await fetch("/api/crm/scraper/dismiss", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ all: true }),
  });
  scrapedCandidates = [];
  lastTotalScraped = 0;
  renderScraperCandidates();
  showToast("Staging queue cleared.");
}

async function testIntegration(integration) {
  const res = await fetch("/api/crm/integrations/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ integration }),
  });
  const data = await res.json();
  showToast(data.message || "Tested integration.", data.status === "failed");
  loadOverview();
}

async function syncSheetsNow() {
  const res = await fetch("/api/crm/integrations/sync-sheets", { method: "POST" });
  const data = await res.json();
  showToast(data.message || "Sheet sync completed.");
  loadOverview();
}

async function sendDigestNow() {
  const res = await fetch("/api/crm/digest/send", { method: "POST" });
  const data = await res.json();
  if (res.ok) showToast("8:00 PM Daily Digest generated & dispatched!");
  else showToast(data.detail || "Failed", true);
  loadOverview();
}

applyTheme(localStorage.getItem("pavitra_theme") || "dark");
initSidebarControls();
initAuth();
