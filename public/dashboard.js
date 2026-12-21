let crmData = null;
let crmMode = "table";
let quickFilter = "all";
let activeCallLead = null;
let activeMysteryLead = null;
let activeProposalLeadId = "";
let quoteItems = [];
let scrapedCandidates = [];
window._lead360Scripts = {};

const TITLES = {
  overview: "Dental Sales Command Center",
  crm: "Dental Clinic Pipeline & Calling CRM",
  scraper: "Lead Generator & Approval Queue",
  meetings: "15-Min Demo Meetings & Next Actions",
  proposals: "50/50 Pilot Proposals & Tier Pricing",
  outreach: "14-Day WhatsApp Follow-Up Cadence",
  clients: "Week-1 Onboarding & 5-Test Handover",
  playbook: "Dental Clinic AI Sales Playbook (India)",
  integrations: "Integrations, Google Sheets & 8 PM Digest",
};

function stageLabel(st) {
  return (crmData?.stage_labels && crmData.stage_labels[st]) || st;
}

function buildLeadScriptsLocal(l) {
  const clinic = l?.name || "[Clinic Name]";
  const docRaw = String(l?.contact_person || "").trim().replace(/^dr\.?\s*/i, "");
  const doc = docRaw ? `Dr. ${docRaw}` : "Dr. [Doctor Name]";
  const area = String(l?.city || "").trim() || "[Area]";
  const delay = String(l?.test_delay_label || "").trim() || "[X hours later / next morning]";
  return {
    mysteryTestMsg: "Hi, do you offer single-sitting RCT and dental implants? Looking for an evening appointment slot this week.",
    scriptA: l?.icebreaker_whatsapp || `Hi ${doc} / ${clinic} team — this is Dhanvant. Quick heads-up: I sent a test patient enquiry on your WhatsApp around [3:00 PM / 8:30 PM] asking about an evening RCT slot, and the reply came ${delay}. Totally normal when staff is busy chairside—but high-ticket implant/RCT leads usually move to the next clinic on Google Maps within 15 minutes.\n\nWith the new Oct 2026 NDC rules tightening discount ads and before/after reels, fast replies + past-patient recalls are now the safest way to fill chairs. I recorded a 60-second demo using ${clinic}'s name showing how enquiries get captured in English/Hinglish in seconds—without replacing Practo or your current system.\n\nOkay if I send the short video here?`,
    scriptB: `Hi [Name / ma'am], Dhanvant here—I work with dental clinics in ${area} on reducing repeated WhatsApp enquiries while you're assisting Doctor chairside. Quick question, not a long pitch: when patients message after 8 PM or while you're inside with a patient, how do you usually catch up on those messages—next morning? [Listen & write down her exact frustration]\n\nGot it—that's exactly what we automate so messages get logged cleanly and pause the second you step in. When is the best 2-minute window to speak with ${doc}, around lunch (1:30–2:30 PM) or right before evening OPD (4:15–4:45 PM)?`,
    scriptC: `Hi ${doc}, Dhanvant here—I have just 30 seconds. I'm helping specialty clinics keep implant and RCT chairs full by capturing after-hours WhatsApp leads in under a minute and automatically following up on pending quotes and 6-month recalls—without changing your current software. Yesterday your WhatsApp took ${delay} to reply to a test slot enquiry. Worth a quick 15-minute screen-share this week so I can show you how it works live?`,
    scriptD: `Hi, I'm Dhanvant—I live nearby in ${area}. I noticed ${doc}'s clinic (${clinic}) has strong reviews on Google. I build simple WhatsApp follow-up and patient-recall systems for dental clinics so reception doesn't lose evening enquiries. Is the doctor free for 2 minutes, or could I leave this 1-page summary and follow up on WhatsApp?`,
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

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("-translate-x-full");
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
    document.getElementById(`view-${k}`).classList.toggle("hidden", k !== v);
    const btn = document.getElementById(`nav-${k}`);
    btn.className = k === v
      ? "nav-btn is-active flex w-full items-center gap-3 rounded-xl bg-white/10 px-3.5 py-2.5 font-bold text-[#a7f3d0]"
      : "nav-btn flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-purple-100/80 hover:bg-white/5";
  });
  document.getElementById("pageTitle").textContent = TITLES[v];
  if (v === "scraper") loadScraperCandidates();
  if (v === "integrations") loadSettings();
  if (v === "proposals") renderProposalLeadsBox();
  if (v === "playbook") renderPlaybookHub();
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

  // Mystery Shop Priority Mix
  const tierCounts = { TIER_1_HOT: 0, TIER_2_WARM: 0, TIER_3_LOW: 0, UNSET: 0 };
  leads.forEach((l) => { tierCounts[l.mystery_tier || "UNSET"] = (tierCounts[l.mystery_tier || "UNSET"] || 0) + 1; });
  const maxTier = Math.max(1, ...Object.values(tierCounts));
  const tierMeta = {
    TIER_1_HOT: ["🔥 Tier 1 Hot (2h+/No Reply)", "from-rose-400 to-amber-300"],
    TIER_2_WARM: ["⚡ Tier 2 Warm (15m–2h)", "from-[#c4b5fd] to-[#bae6fd]"],
    TIER_3_LOW: ["🟢 Tier 3 Low (<15m Recalls)", "from-[#a7f3d0] to-emerald-400"],
    UNSET: ["🔬 Pending Mystery Shop", "from-slate-400 to-purple-300"],
  };
  document.getElementById("industryMix").innerHTML = Object.entries(tierCounts)
    .map(([k, v]) => {
      const pct = Math.round((v / maxTier) * 100);
      const [lbl, grad] = tierMeta[k] || [k, "from-[#c4b5fd] to-[#a7f3d0]"];
      return `
      <div onclick="jumpToMysteryTier('${k}')" class="cursor-pointer space-y-1">
        <div class="flex justify-between text-[11px]"><span class="font-semibold text-purple-100">${lbl}</span><span class="font-bold text-[#a7f3d0]">${v}</span></div>
        <div class="h-1.5 rounded-full bg-white/10"><div class="h-1.5 rounded-full bg-gradient-to-r ${grad}" style="width:${pct}%"></div></div>
      </div>`;
    })
    .join("");

  // 30-Day Funnel Benchmarks vs Actuals
  const fa = crmData.funnel_actuals || {};
  const benchmarks = [
    ["Clinics Scraped & Added", fa.scraped_total || 0, "60/mo"],
    ["Slow Responders (T1+T2)", fa.slow_responders || 0, "35–40/mo"],
    ["15-Min Demos Booked", fa.demos_booked || 0, "8–10/mo"],
    ["Paid 50/50 Pilots Closed", fa.pilots_closed || 0, "2–3/mo"],
  ];
  const fBox = document.getElementById("funnel30DayBox");
  if (fBox) {
    fBox.innerHTML = `<div class="text-[10px] font-bold uppercase tracking-wider text-[#bae6fd]">30-Day Playbook Funnel</div>` +
      benchmarks.map(([lbl, cur, tgt]) => `<div class="flex justify-between"><span class="text-purple-200/75">${lbl}</span><span class="font-bold text-white">${cur} <span class="text-purple-200/50">/ ${tgt}</span></span></div>`).join("");
  }

  // Priority Queue (Slow Responders & Un-tested ICP clinics)
  const tierWeight = { TIER_1_HOT: 30, TIER_2_WARM: 20, UNSET: 10, TIER_3_LOW: 5 };
  const queue = leads
    .filter((l) => !["CLOSED_WON", "LOST"].includes(l.status) && !["budget_solo", "corporate_chain"].includes(l.clinic_type))
    .sort((a, b) => ((tierWeight[b.mystery_tier] || 0) + (b.score || 0)) - ((tierWeight[a.mystery_tier] || 0) + (a.score || 0)))
    .slice(0, 4);
  document.getElementById("priorityQueue").innerHTML = queue.length
    ? queue
        .map((l) => `
        <div class="flex items-center justify-between gap-2 rounded-xl border border-purple-200/10 bg-black/35 px-3 py-2">
          <div class="min-w-0">
            <div class="truncate font-bold text-white">${esc(l.name)} <span class="text-[#a7f3d0]">(${l.score}/10)</span></div>
            <div class="truncate text-[10px] text-purple-200/70">${esc(stageLabel(l.status))} • ${esc(l.test_delay_label || "Needs 3 PM/8:30 PM test")}</div>
          </div>
          <div class="flex shrink-0 gap-1">
            ${l.mystery_tier === "UNSET" ? `<button onclick="openMysteryShopModal('${l.lead_id}')" class="rounded-lg bg-[#bae6fd] px-2 py-1 text-[10px] font-extrabold text-[#160409]">🔬 Test</button>` : ""}
            <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📞 Call</button>
          </div>
        </div>`)
        .join("")
    : '<p class="text-xs text-purple-200/60">Clean slate! Add specialty clinics (2–5 chairs, 4.3★+, 80+ reviews) via + Punch Lead or Bulk Upload.</p>';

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

function jumpToMysteryTier(tier) {
  switchView("crm");
  document.getElementById("crmScoreFilter").value = tier;
  renderCrmView();
}

function applyQuickFilter(mode) {
  quickFilter = mode;
  if (["PILOT_SENT", "CLOSED_WON", "DEMO_BOOKED"].includes(mode)) {
    document.getElementById("crmStageFilter").value = mode;
    quickFilter = "all";
  } else if (mode === "all") {
    document.getElementById("crmStageFilter").value = "all";
  }
  renderCrmView();
}

// --- Lead CRM (Playbook Inline Stage Dropdown + Table + Kanban) ---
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
  const icp = document.getElementById("crmIndustryFilter")?.value || "all";
  const st = document.getElementById("crmStageFilter")?.value || "all";
  const tierF = document.getElementById("crmScoreFilter")?.value || "all";
  const srcF = document.getElementById("crmSourceFilter")?.value || "all";
  const sortMode = document.getElementById("crmSort")?.value || "updated_desc";

  const filtered = (crmData?.leads || []).filter((l) => {
    if (icp !== "all" && (l.clinic_type || "growth_specialty") !== icp) return false;
    if (st !== "all" && l.status !== st) return false;
    if (srcF !== "all" && (l.source || "Google Maps") !== srcF) return false;
    const mTier = l.mystery_tier || "UNSET";
    if (tierF !== "all" && mTier !== tierF) return false;
    if (quickFilter === "tier1" && mTier !== "TIER_1_HOT") return false;
    if (quickFilter === "untested" && mTier !== "UNSET") return false;
    if (quickFilter === "due" && !l.next_followup_at) return false;
    if (quickFilter === "multi" && extractLeadPhones(l.phone).all.length < 2) return false;
    if (quickFilter === "revisit60" && l.status !== "LOST") return false;
    if (!q) return true;
    return [l.name, l.contact_person, l.phone, l.city, l.source, l.last_disposition, l.test_delay_label].some((v) => String(v || "").toLowerCase().includes(q));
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

function mysteryBadgeHtml(tier, delayLabel) {
  if (tier === "TIER_1_HOT") return `<span class="inline-flex rounded-full bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">🔥 Tier 1 Hot</span><div class="mt-1 text-[11px] text-rose-200/85">${esc(delayLabel || "2+ hrs / No reply")}</div>`;
  if (tier === "TIER_2_WARM") return `<span class="inline-flex rounded-full bg-amber-400/15 border border-amber-300/35 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">⚡ Tier 2 Warm</span><div class="mt-1 text-[11px] text-amber-100/80">${esc(delayLabel || "15m–2h")}</div>`;
  if (tier === "TIER_3_LOW") return `<span class="inline-flex rounded-full bg-[#a7f3d0]/15 border border-[#a7f3d0]/35 px-2 py-0.5 text-[10px] font-extrabold text-[#a7f3d0]">🟢 Tier 3 Low</span><div class="mt-1 text-[11px] text-[#a7f3d0]/80">${esc(delayLabel || "<15m (Pitch Recalls)")}</div>`;
  return `<span class="inline-flex rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-purple-200/80">🔬 Pending Test</span><div class="mt-1 text-[10px] text-purple-200/55">Run 3 PM / 8:30 PM WA</div>`;
}

function renderCrmView() {
  const leads = getFilteredLeads();
  const totalLeads = (crmData?.leads || []).length;
  const countEl = document.getElementById("crmResultCount");
  if (countEl) countEl.textContent = `Showing ${leads.length} of ${totalLeads} clinics`;

  if (crmMode === "table") {
    const tbody = document.getElementById("crmTableBody");
    if (!leads.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-purple-200/60">No clinic leads yet. Click "+ Punch Lead" or "Bulk Upload" to start your 50–60 clinic batch!</td></tr>';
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
        const icpInfo = crmData?.clinic_types?.[l.clinic_type || "growth_specialty"];
        const icpBadge = icpInfo?.skip
          ? `<span class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">SKIP: ${esc(icpInfo.label)}</span>`
          : `<span class="rounded bg-[#bae6fd]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#bae6fd]">${l.chairs_count || 3} chairs • ${esc(icpInfo?.action || "Target")}</span>`;

        return `
      <tr class="hover:bg-white/5">
        <td class="px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="rounded-md bg-[#a7f3d0]/15 px-2 py-0.5 text-[11px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            <button onclick="openLead360('${l.lead_id}')" class="font-bold text-white hover:text-[#bae6fd] text-left">${esc(l.name)}</button>
          </div>
          <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-purple-200/75">
            ${l.contact_person ? `<span>${esc(l.contact_person)}</span><span>•</span>` : ""}
            ${icpBadge}
          </div>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="flex items-center gap-1.5 font-medium text-white">
            <span>${esc(phones.primary)}</span>
            ${phones.secondary.length ? `<span class="rounded-full bg-[#c4b5fd]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#c4b5fd]">+${phones.secondary.length}</span>` : ""}
          </div>
          ${secHtml}
          <div class="mt-1 text-[11px] text-purple-200/70">${esc(l.city || "India")} • ${esc(l.source || "Google Maps")}${l.review_count ? ` • ⭐ ${l.google_rating || "4.5"} (${l.review_count})` : ""}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          ${mysteryBadgeHtml(l.mystery_tier || "UNSET", l.test_delay_label)}
          <button onclick="openMysteryShopModal('${l.lead_id}')" class="mt-1.5 block text-[10px] font-bold text-[#bae6fd] hover:underline">🔬 Log / Edit Delay</button>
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
            <button onclick="openMysteryShopModal('${l.lead_id}')" class="rounded-lg border border-[#bae6fd]/40 bg-[#bae6fd]/10 px-2 py-1 text-[11px] font-bold text-[#bae6fd]">🔬 Test</button>
            <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409] hover:opacity-90">📞 Call</button>
            <a href="https://wa.me/${esc(primaryWa)}?text=${encodeURIComponent(buildLeadScriptsLocal(l).scriptA)}" target="_blank" class="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">💬 Script A</a>
            <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded-lg bg-[#c4b5fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📄 Pilot</button>
            ${l.status === "CLOSED_WON" ? `<button onclick="onboardLead('${l.lead_id}')" class="rounded-lg bg-[#bae6fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">Onboard</button>` : ""}
            <button onclick="deleteLeadWithConfirm('${l.lead_id}', '${esc(l.name).replace(/'/g, "\\'")}')" title="Delete Lead" class="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25">🗑️</button>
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
            return `
          <div class="rounded-2xl border border-purple-200/15 bg-black/40 p-3 space-y-2">
            <div class="flex items-start justify-between gap-1">
              <button onclick="openLead360('${l.lead_id}')" class="text-left text-xs font-bold text-white hover:text-[#bae6fd]">${esc(l.name)}</button>
              <span class="rounded bg-[#a7f3d0]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            </div>
            <div class="text-[11px] text-purple-200/70">${esc(l.city || "Area")} • ${esc(phones.primary)}</div>
            ${l.test_delay_label ? `<div class="text-[10px] text-rose-200">Delay: ${esc(l.test_delay_label)}</div>` : ""}
            <select onchange="updateLeadStage('${l.lead_id}', this.value)" class="w-full rounded-lg border border-purple-200/20 bg-[#120307] px-2 py-1 text-[10px] font-bold text-[#c4b5fd]">
              ${renderStageOptions(l.status)}
            </select>
            <div class="flex flex-wrap gap-1">
              <button onclick="openMysteryShopModal('${l.lead_id}')" class="rounded bg-[#bae6fd]/20 px-2 py-0.5 text-[10px] font-bold text-[#bae6fd]">🔬</button>
              <button onclick="startCallFlow('${l.lead_id}')" class="rounded bg-[#a7f3d0] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📞</button>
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
      test_delay_label: document.getElementById("pDelay").value,
      notes: document.getElementById("pNotes").value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Could not add lead", true);
  closeModal("punchLeadModal");
  e.target.reset();
  showToast(`Clinic punched: ${data.lead.name} (ICP Score ${data.lead.score}/10).`);
  loadOverview();
}

// --- Mystery Shop Modal (Section 3) ---
function openMysteryShopModal(leadId) {
  const lead = (crmData?.leads || []).find((l) => l.lead_id === leadId);
  if (!lead) return;
  activeMysteryLead = lead;
  const phones = extractLeadPhones(lead.phone);
  const waNum = phones.primary.replace(/\D/g, "");
  document.getElementById("msClinicName").textContent = lead.name;
  document.getElementById("msMeta").textContent = `${lead.contact_person || "Clinic Team"} • ${phones.primary} • ${lead.city || "India"}`;
  const testText = document.getElementById("msTestPrompt").value;
  document.getElementById("msLaunchWa").href = `https://wa.me/${waNum}?text=${encodeURIComponent(testText)}`;
  document.getElementById("msDelayInput").value = lead.test_delay_label || "";
  document.getElementById("msTierSelect").value = lead.mystery_tier && lead.mystery_tier !== "UNSET" ? lead.mystery_tier : "TIER_1_HOT";
  openModal("mysteryShopModal");
}

function setMysteryPreset(tier, label) {
  document.getElementById("msTierSelect").value = tier;
  document.getElementById("msDelayInput").value = label;
}

async function submitMysteryShop(e) {
  e.preventDefault();
  if (!activeMysteryLead) return;
  const res = await fetch(`/api/crm/leads/${activeMysteryLead.lead_id}/mystery-shop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      test_delay_label: document.getElementById("msDelayInput").value,
      preset_tier: document.getElementById("msTierSelect").value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Could not save delay.", true);
  closeModal("mysteryShopModal");
  showToast(`Mystery Shop logged (${data.lead.mystery_tier}) & Script A generated for ${data.lead.name}!`);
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

  const telLink = document.createElement("a");
  telLink.href = `tel:${phones.primary}`;
  telLink.click();

  document.getElementById("cdBizName").textContent = lead.name;
  document.getElementById("cdPhone").innerHTML = `${esc(phones.primary)} • ${esc(lead.category.toUpperCase())} • ${esc(lead.city || "India")}` +
    (phones.secondary.length
      ? ` <span class="ml-1 inline-flex flex-wrap gap-1">${phones.secondary.map((p) => `<a href="tel:${esc(p)}" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#a7f3d0] underline">${esc(p)}</a>`).join("")}</span>`
      : "");
  document.getElementById("cdStage").value = lead.status === "NEW_LEAD" || lead.status === "TESTED" ? "CONTACTED" : lead.status;
  document.getElementById("cdDisposition").value = crmData.dispositions[0];
  document.getElementById("cdNotes").value = "";
  document.getElementById("cdAddMeeting").checked = false;
  document.getElementById("cdMeetingBox").classList.add("hidden");
  document.getElementById("cdMtgTitle").value = `15-Min Live Dental WhatsApp Demo — ${lead.name}`;
  document.getElementById("cdMtgAgenda").value = "Two live screens: Patient WhatsApp (left) + Google Sheet/Calendar (right) + 1-Line Recall ROI + Tier 2 50/50 Pilot.";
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
  const pb = crmData?.playbook || {};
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
    box.innerHTML = (pb.demoFlow15Min || [])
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
  document.getElementById("qContact").value = lead?.contact_person || "Dr. Owner";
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
    <div class="grid grid-cols-12 gap-2 items-center">
      <input value="${esc(it.title)}" onchange="quoteItems[${idx}].title=this.value" class="col-span-5 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <input type="number" value="${it.qty}" onchange="quoteItems[${idx}].qty=Number(this.value||1);recalcQuotePreview()" class="col-span-2 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <input type="number" value="${it.unit_price_inr}" onchange="quoteItems[${idx}].unit_price_inr=Number(this.value||0);recalcQuotePreview()" class="col-span-4 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <button type="button" onclick="quoteItems.splice(${idx},1);renderQuoteItems()" class="col-span-1 text-rose-300 font-bold">&times;</button>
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
            <button onclick='downloadProposalPdf(${JSON.stringify(p)})' class="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-[#160409]">Download Full PDF</button>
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

function downloadProposalPdf(p) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const items = typeof p.line_items_json === "string" ? JSON.parse(p.line_items_json) : (p.line_items_json || []);
  const delivs = typeof p.deliverables_json === "string" ? JSON.parse(p.deliverables_json || "[]") : (p.deliverables_json || []);

  // Header Banner
  doc.setFillColor(34, 8, 17);
  doc.rect(0, 0, 210, 36, "F");
  doc.setTextColor(196, 181, 253);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PavitraAI", 14, 15);
  doc.setTextColor(167, 243, 208);
  doc.setFontSize(10);
  doc.text("Executive AI Automation Proposal & Commercial Quotation", 14, 23);
  doc.setTextColor(186, 230, 253);
  doc.text(`Ref: ${p.proposal_id} | Go-Live: ${p.timeline} | Valid Until: ${p.valid_until}`, 14, 30);

  // Client Block
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`Prepared For: ${p.business_name}`, 14, 46);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Attention: ${p.contact_person || "Owner"} | Category: ${String(p.category).toUpperCase()} | City: ${p.city} | Phone: ${p.phone || "-"}`, 14, 53);

  let y = 61;
  if (p.problem_statement || p.expected_roi) {
    doc.setFillColor(250, 245, 255);
    doc.rect(14, y, 182, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(127, 29, 29);
    doc.text("Problem & Impact:", 17, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    const pLines = doc.splitTextToSize(`${p.problem_statement || ""} | Target ROI: ${p.expected_roi || ""}`, 176);
    doc.text(pLines.slice(0, 3), 17, y + 11.5);
    y += 27;
  }

  // Scope
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(88, 28, 135);
  doc.text("Solution Scope & Architecture", 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const scopeLines = doc.splitTextToSize(p.scope_summary || "", 182);
  doc.text(scopeLines, 14, y);
  y += scopeLines.length * 4.8 + 5;

  // Deliverables
  if (delivs.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(6, 95, 70);
    doc.text("Included Deliverables", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    delivs.slice(0, 5).forEach((d) => {
      const dLines = doc.splitTextToSize(`- ${d}`, 180);
      doc.text(dLines, 16, y);
      y += dLines.length * 4.5 + 1;
    });
    y += 4;
  }

  // Quotation Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(34, 8, 17);
  doc.text("Commercial Quotation (INR)", 14, y);
  y += 3;
  doc.setFillColor(243, 232, 255);
  doc.rect(14, y, 182, 7.5, "F");
  doc.setFontSize(9);
  doc.text("Deliverable", 16, y + 5);
  doc.text("Qty", 132, y + 5);
  doc.text("Unit Rate", 148, y + 5);
  doc.text("Total", 174, y + 5);
  y += 11;

  doc.setFont("helvetica", "normal");
  items.forEach((it) => {
    doc.text(String(it.title || "").slice(0, 54), 16, y);
    doc.text(String(it.qty || 1), 134, y);
    doc.text(`Rs. ${Math.round(it.unit_price_inr || 0)}`, 148, y);
    doc.text(`Rs. ${Math.round((it.qty || 1) * (it.unit_price_inr || 0))}`, 174, y);
    y += 6.5;
  });

  doc.line(14, y, 196, y);
  y += 6;
  if (Number(p.discount_inr) > 0) {
    doc.text(`Discount: -Rs. ${p.discount_inr}`, 148, y);
    y += 5.5;
  }
  if (Number(p.gst_inr) > 0) {
    doc.text(`GST (${p.gst_percent}%): Rs. ${p.gst_inr}`, 148, y);
    y += 5.5;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(6, 95, 70);
  doc.text(`Total Quoted: Rs. ${p.total_inr}`, 142, y);

  // Terms Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const termsLines = doc.splitTextToSize(`Terms & SLA: ${p.terms_text || "72-Hour Remote Go-Live SLA • 14 Days Post-Launch Support Included."}`, 182);
  doc.text(termsLines, 14, 266);
  doc.setFont("helvetica", "italic");
  doc.text("Prepared by PavitraAI • Approve online or reply on WhatsApp to initiate 72-hour setup.", 14, 282);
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
  document.getElementById("l360Meta").textContent = `${l.contact_person || "Clinic Team"} • ${l.phone} • ${l.city || "India"} • Delay: ${l.test_delay_label || "Pending"} • Stage: ${stageLabel(l.status)}`;
  document.getElementById("l360Wa").value = window._lead360Scripts.scriptA || l.icebreaker_whatsapp || "";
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
          ["faq_sheet", "1. Approved FAQ Sheet (hours, pin, fees, doctors)"],
          ["dedicated_wa_number", "2. Dedicated Phone Number for Official WA API"],
          ["calendar_access", "3. Calendar / Synced Chair Access"],
          ["past_patient_csv", "4. Past Patient CSV (last 6–24 months)"],
        ];
        const testItems = [
          ["clean_booking", "Test 1: Clean appointment booking"],
          ["messy_hinglish", "Test 2: Messy Hinglish ('Kal shaam RCT slot?')"],
          ["pain_escalation", "Test 3: Severe pain escalation (bot_paused=TRUE)"],
          ["waitlist_trigger", "Test 4: Cancellation waitlist trigger"],
          ["manual_staff_pause", "Test 5: Manual staff reply pauses bot"],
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

function renderPlaybookHub() {
  const container = document.getElementById("playbookHubContent");
  const pb = crmData?.playbook;
  const tiers = crmData?.tiers || {};
  const clinicTypes = crmData?.clinic_types || {};
  if (!container || !pb) return;
  const sampleScripts = buildLeadScriptsLocal({ name: "[Clinic Name]", contact_person: "[Doctor Name]", city: "[Area]", test_delay_label: "[X hours later / next morning]" });

  container.innerHTML = `
    <div class="glass rounded-3xl p-5 border border-[#a7f3d0]/30 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="rounded-full bg-[#a7f3d0]/15 px-3 py-1 text-[10px] font-extrabold text-[#a7f3d0]">KEY 2026 OPENING HOOK • PREPARED FOR ${esc(pb.ownerName.toUpperCase())}</span>
        <span class="text-xs font-bold text-[#bae6fd]">~4–5 Hours/Week Operating Model</span>
      </div>
      <p class="text-sm font-bold text-white">${esc(pb.coreRule)}</p>
      <p class="text-xs text-purple-100/80">${esc(pb.ndcHook)}</p>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#a7f3d0]">1. Who to Target vs. Skip (ICP Rules)</h3>
        <div class="space-y-2 text-xs">
          ${Object.values(clinicTypes).map((ct) => `
            <div class="rounded-2xl border ${ct.skip ? "border-rose-400/25 bg-rose-500/5" : "border-[#a7f3d0]/25 bg-[#a7f3d0]/5"} p-3 flex items-start justify-between gap-3">
              <div>
                <div class="font-bold text-white">${esc(ct.label)}</div>
                <div class="text-[11px] text-purple-200/75">${esc(ct.note)}</div>
              </div>
              <span class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${ct.skip ? "bg-rose-500/20 text-rose-200" : "bg-[#a7f3d0]/20 text-[#a7f3d0]"}">${esc(ct.action)}</span>
            </div>`).join("")}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#bae6fd]">2. Where to Pull 50–60 Clinic Batch &amp; Target Zones</h3>
        <div class="flex flex-wrap gap-1.5 text-[10px]">
          ${(pb.targetZones || []).map((z) => `<span class="rounded-full bg-[#bae6fd]/10 border border-[#bae6fd]/25 px-2.5 py-0.5 font-semibold text-[#bae6fd]">${esc(z)}</span>`).join("")}
        </div>
        <div class="space-y-2 text-xs">
          ${(pb.leadSources || []).map((s) => `
            <div class="rounded-2xl border border-purple-200/15 bg-black/25 p-2.5">
              <div class="font-bold text-white">${esc(s.name)}</div>
              <div class="text-[11px] text-purple-100/80">${esc(s.filter)}</div>
              <div class="text-[10px] text-[#a7f3d0]">Signal: ${esc(s.signal)}</div>
            </div>`).join("")}
        </div>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#c4b5fd]">3. Exact Copy-Paste Scripts (Mystery Shop + Openers)</h3>
        <div class="space-y-3 text-xs">
          ${[
            ["Mystery Shop (~3:00 PM & ~8:30 PM)", sampleScripts.mysteryTestMsg],
            ["Script A: WhatsApp Opener (After Delay + NDC Hook)", sampleScripts.scriptA],
            ["Script B: Cold Call — Receptionist Gatekeeper", sampleScripts.scriptB],
            ["Script C: Cold Call — Direct to Doctor", sampleScripts.scriptC],
            ["Script D: Local Walk-In (1:30–2:30 PM)", sampleScripts.scriptD],
          ].map(([title, body], idx) => `
            <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-3 space-y-1">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#a7f3d0]">${esc(title)}</span>
                <button type="button" onclick="navigator.clipboard?.writeText(document.getElementById('pbScript-${idx}').textContent); showToast('Copied script!')" class="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">Copy</button>
              </div>
              <p id="pbScript-${idx}" class="whitespace-pre-wrap text-[11px] text-slate-200">${esc(body)}</p>
            </div>`).join("")}
        </div>
      </div>

      <div class="space-y-5">
        <div class="glass rounded-3xl p-5 space-y-3">
          <h3 class="text-sm font-extrabold text-[#a7f3d0]">4. Best IST Windows &amp; 14-Day Cadence</h3>
          <div class="space-y-1.5 text-xs">
            ${(pb.timingWindows || []).map((w) => `<div class="rounded-xl bg-black/30 px-3 py-2"><strong class="text-[#bae6fd]">${esc(w.channel)} (${esc(w.ist)}):</strong> <span class="text-slate-200">${esc(w.goal)}</span></div>`).join("")}
          </div>
          <div class="border-t border-purple-200/15 pt-2 space-y-1 text-[11px]">
            ${(pb.cadence14Day || []).map((c) => `<div><strong class="text-[#c4b5fd]">Day ${c.day} (${esc(c.channel)}):</strong> ${esc(c.purpose)}</div>`).join("")}
          </div>
        </div>

        <div class="glass rounded-3xl p-5 space-y-3">
          <h3 class="text-sm font-extrabold text-[#bae6fd]">5. Packages &amp; 1-Line ROI Math</h3>
          <div class="space-y-2 text-xs">
            ${Object.values(tiers).map((t) => `
              <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-3">
                <div class="flex justify-between font-bold text-white"><span>${esc(t.name)}</span><span class="text-[#a7f3d0]">${esc(t.setupRange)} + ${esc(t.retainerRange)}</span></div>
                <div class="text-[11px] text-purple-200/75">${esc(t.bestFor)}</div>
              </div>`).join("")}
          </div>
          <div class="rounded-xl border border-[#a7f3d0]/25 bg-[#a7f3d0]/10 p-3 text-[11px] text-[#a7f3d0]">
            <strong>1-Line ROI Math:</strong> ~1,500 past patients &times; 3% recall (90 days) = ~45 returning visits &rarr; 3–4 RCT/crown/implant cases (₹20k–₹40k each) = <strong>₹60,000–₹1,60,000 recovered</strong> vs ₹20k–₹30k setup!
          </div>
        </div>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#a7f3d0]">6. Non-Negotiable Safety &amp; NDC Compliance Guardrails</h3>
        <div class="space-y-2 text-xs">
          ${(pb.guardrails || []).map((g) => `<div class="rounded-xl border border-purple-200/15 bg-black/30 p-2.5"><strong class="text-white">${esc(g.title)}:</strong> <span class="text-purple-100/80">${esc(g.rule)}</span></div>`).join("")}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-[#c4b5fd]">7. Weekly Routine (~4–5 Hours/Week)</h3>
        <div class="space-y-1.5 text-xs">
          ${(pb.weeklyRoutine || []).map((r) => `<div class="flex items-start gap-3 rounded-xl bg-black/30 px-3 py-2"><span class="w-16 shrink-0 font-bold text-[#bae6fd]">${esc(r.day)} (${esc(r.time)})</span><span class="text-slate-200">${esc(r.task)}</span></div>`).join("")}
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
function setScraperZone(zone) {
  document.getElementById("scLocation").value = zone;
  const kw = document.getElementById("scKeyword")?.value || "dental implant clinic";
  const link = document.getElementById("scOpenMapsLink");
  if (link) link.href = `https://www.google.com/maps/search/${encodeURIComponent(`${kw} ${zone}`)}`;
}

async function loadScraperCandidates() {
  const res = await fetch("/api/crm/scraper/candidates");
  if (!res.ok) return;
  const data = await res.json();
  scrapedCandidates = data.candidates || [];
  renderScraperCandidates();
}

async function runLeadScraper(e) {
  e.preventDefault();
  const btn = document.getElementById("scRunBtn");
  const loc = document.getElementById("scLocation").value.trim();
  const kw = document.getElementById("scKeyword").value.trim() || "dental";
  const radius = Number(document.getElementById("scRadius").value || 8);

  const link = document.getElementById("scOpenMapsLink");
  if (link) link.href = `https://www.google.com/maps/search/${encodeURIComponent(`${kw} ${loc}`)}`;

  btn.disabled = true;
  btn.textContent = "Scraping...";
  try {
    const res = await fetch("/api/crm/scraper/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location: loc, keyword: kw, radius_km: radius, clear_previous: true }),
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.detail || "Scrape failed.", true);
    scrapedCandidates = data.candidates || [];
    const banner = document.getElementById("scStatusBanner");
    if (banner) {
      banner.classList.remove("hidden");
      banner.innerHTML = `<strong>Engine:</strong> ${esc(data.engine_used)} &bull; <strong>Resolved:</strong> ${esc(data.resolved_location)}${data.resolved_pincode ? ` (${esc(data.resolved_pincode)})` : ""} &bull; <strong>Found:</strong> ${data.found} prospects ready for review below. (Tip: Add a free Serper.dev or Google Places API key in Integrations to auto-fill ratings &amp; phones.)`;
    }
    renderScraperCandidates();
    showToast(`Scraped ${data.found} leads in ${data.resolved_location}. Review & click Approve to add to CRM!`);
  } finally {
    btn.disabled = false;
    btn.textContent = "🔍 Scrape Leads";
  }
}

function renderScraperCandidates() {
  const body = document.getElementById("scCandidatesBody");
  const cnt = document.getElementById("scPendingCount");
  if (cnt) cnt.textContent = String(scrapedCandidates.length);
  if (!body) return;
  if (!scrapedCandidates.length) {
    body.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-purple-200/60">No pending scraped leads. Enter a city or pincode above and click <strong>🔍 Scrape Leads</strong>.</td></tr>';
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
            <select id="candType-${cid}" class="rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-0.5 text-[10px] text-purple-100">
              <option value="growth_specialty" ${c.clinic_type === "growth_specialty" ? "selected" : ""}>Growth / Specialty</option>
              <option value="multi_branch" ${c.clinic_type === "multi_branch" ? "selected" : ""}>Multi-Branch</option>
              <option value="dental_tourism" ${c.clinic_type === "dental_tourism" ? "selected" : ""}>Dental Tourism</option>
              <option value="budget_solo" ${c.clinic_type === "budget_solo" ? "selected" : ""}>Budget Solo (Skip)</option>
              <option value="corporate_chain" ${c.clinic_type === "corporate_chain" ? "selected" : ""}>Corporate Chain (Skip)</option>
            </select>
          </div>
          ${c.address ? `<div class="text-[10px] text-purple-200/60 line-clamp-2">${esc(c.address)}</div>` : ""}
        </td>
        <td class="px-3 py-3 space-y-1.5 align-top">
          <div class="flex items-center gap-1.5">
            <input id="candPhone-${cid}" value="${esc(c.phone || "")}" placeholder="Enter WhatsApp / Phone *" class="w-full rounded-lg border ${c.phone ? "border-[#a7f3d0]/40" : "border-amber-300/45"} bg-[#120307]/80 px-2.5 py-1 text-white" />
            <a href="${mapsFindUrl}" target="_blank" title="Find phone & reviews on Google Maps" class="shrink-0 rounded-lg border border-[#bae6fd]/35 bg-[#bae6fd]/10 px-2 py-1 text-[10px] font-bold text-[#bae6fd]">Maps ↗</a>
          </div>
          <input id="candDoc-${cid}" value="${esc(c.contact_person || "")}" placeholder="Doctor Name (optional, e.g. Dr. Mehta)" class="w-full rounded-lg border border-purple-200/15 bg-[#120307]/80 px-2.5 py-1 text-[11px] text-purple-100" />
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
