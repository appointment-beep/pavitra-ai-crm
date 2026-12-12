let crmData = null;
let crmMode = "table";
let quickFilter = "all";
let activeCallLead = null;
let activeProposalLeadId = "";
let quoteItems = [];

const TITLES = {
  overview: "Overview & Sales Pipeline",
  crm: "Leads, Calling & Pipeline CRM",
  meetings: "Meetings & Due Follow-Ups",
  proposals: "Proposals & Quotations",
  outreach: "Automated Outreach Sequencer",
  clients: "Active Clients & Delivery",
  integrations: "Integrations, Exports & 8 PM Digest",
};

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
  if (v === "integrations") loadSettings();
  if (v === "proposals") renderProposalLeadsBox();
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
  stageSel.innerHTML = '<option value="all">All Stages</option>' + crmData.stages.map((s) => `<option value="${s}">${s}</option>`).join("");
  stageSel.value = curVal || "all";

  const srcSel = document.getElementById("crmSourceFilter");
  if (srcSel) {
    const curSrc = srcSel.value;
    const sources = Array.from(new Set(leads.map((l) => (l.source || "Manual").trim()).filter(Boolean))).sort();
    srcSel.innerHTML = '<option value="all">All Sources</option>' + sources.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    srcSel.value = sources.includes(curSrc) ? curSrc : "all";
  }

  document.getElementById("cdStage").innerHTML = crmData.stages.map((s) => `<option value="${s}">${s}</option>`).join("");
  document.getElementById("cdDisposition").innerHTML = crmData.dispositions.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");

  // Clickable 8-stage pipeline cards
  document.getElementById("stageGrid").innerHTML = crmData.stages
    .map((st) => `
      <button onclick="jumpToStage('${st}')" class="rounded-2xl border border-purple-200/15 bg-black/30 p-3 text-center transition hover:border-[#a7f3d0]/60">
        <div class="text-lg font-black text-white">${sc[st] || 0}</div>
        <div class="text-[9px] font-bold tracking-wider text-purple-200/75">${st}</div>
      </button>`)
    .join("");

  // Industry distribution bars
  const indCounts = { clinic: 0, gym: 0, restaurant: 0, ca: 0, lawyer: 0, other: 0 };
  leads.forEach((l) => { indCounts[l.category] = (indCounts[l.category] || 0) + 1; });
  const maxInd = Math.max(1, ...Object.values(indCounts));
  document.getElementById("industryMix").innerHTML = Object.entries(indCounts)
    .map(([k, v]) => {
      const pct = Math.round((v / maxInd) * 100);
      return `
      <div onclick="jumpToIndustry('${k}')" class="cursor-pointer space-y-1">
        <div class="flex justify-between text-[11px]"><span class="uppercase font-semibold text-purple-100">${k}</span><span class="font-bold text-[#a7f3d0]">${v}</span></div>
        <div class="h-1.5 rounded-full bg-white/10"><div class="h-1.5 rounded-full bg-gradient-to-r from-[#c4b5fd] to-[#a7f3d0]" style="width:${pct}%"></div></div>
      </div>`;
    })
    .join("");

  // Priority Call Queue (top 4 active leads)
  const queue = leads.filter((l) => !["CLOSED_WON", "LOST"].includes(l.status)).sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 4);
  document.getElementById("priorityQueue").innerHTML = queue.length
    ? queue
        .map((l) => `
        <div class="flex items-center justify-between rounded-xl border border-purple-200/10 bg-black/35 px-3 py-2">
          <div>
            <div class="font-bold text-white">${esc(l.name)} <span class="text-[#a7f3d0]">(${l.score}/10)</span></div>
            <div class="text-[10px] text-purple-200/65">${esc(l.category)} • ${esc(l.status)}</div>
          </div>
          <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📞 Call</button>
        </div>`)
        .join("")
    : '<p class="text-xs text-purple-200/60">No active leads yet. Click + Punch Lead.</p>';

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

function applyQuickFilter(mode) {
  quickFilter = mode;
  if (["PROPOSAL_SENT", "CLOSED_WON"].includes(mode)) {
    document.getElementById("crmStageFilter").value = mode;
    quickFilter = "all";
  } else if (mode === "all") {
    document.getElementById("crmStageFilter").value = "all";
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
  const scoreF = document.getElementById("crmScoreFilter")?.value || "all";
  const srcF = document.getElementById("crmSourceFilter")?.value || "all";
  const sortMode = document.getElementById("crmSort")?.value || "updated_desc";

  const filtered = (crmData?.leads || []).filter((l) => {
    if (ind !== "all" && l.category !== ind) return false;
    if (st !== "all" && l.status !== st) return false;
    if (srcF !== "all" && (l.source || "Manual") !== srcF) return false;
    const sc = Number(l.score || 0);
    if (scoreF === "hot" && sc < 8) return false;
    if (scoreF === "warm" && (sc < 5 || sc >= 8)) return false;
    if (scoreF === "cold" && sc >= 5) return false;
    if (quickFilter === "hot" && sc < 8) return false;
    if (quickFilter === "due" && !l.next_followup_at) return false;
    if (quickFilter === "multi" && extractLeadPhones(l.phone).all.length < 2) return false;
    if (!q) return true;
    return [l.name, l.contact_person, l.phone, l.city, l.source, l.last_disposition].some((v) => String(v || "").toLowerCase().includes(q));
  });

  filtered.sort((a, b) => {
    if (sortMode === "score_desc") return (b.score || 0) - (a.score || 0);
    if (sortMode === "score_asc") return (a.score || 0) - (b.score || 0);
    if (sortMode === "name_asc") return String(a.name || "").localeCompare(String(b.name || ""));
    if (sortMode === "name_desc") return String(b.name || "").localeCompare(String(a.name || ""));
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
  return (crmData?.stages || []).map((s) => `<option value="${s}" ${s === selected ? "selected" : ""}>${s}</option>`).join("");
}

function renderCrmView() {
  const leads = getFilteredLeads();
  const totalLeads = (crmData?.leads || []).length;
  const countEl = document.getElementById("crmResultCount");
  if (countEl) countEl.textContent = `Showing ${leads.length} of ${totalLeads} leads`;

  if (crmMode === "table") {
    const tbody = document.getElementById("crmTableBody");
    if (!leads.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-purple-200/60">No leads match this filter.</td></tr>';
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
        return `
      <tr class="hover:bg-white/5">
        <td class="px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="rounded-md bg-[#a7f3d0]/15 px-2 py-0.5 text-[11px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            <button onclick="openLead360('${l.lead_id}')" class="font-bold text-white hover:text-[#bae6fd] text-left">${esc(l.name)}</button>
          </div>
          <div class="mt-0.5 text-[11px] text-purple-200/70">${esc(l.category.toUpperCase())} • ${esc(l.city || "India")} ${l.contact_person ? "• " + esc(l.contact_person) : ""}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="flex items-center gap-1.5 font-medium text-white">
            <span>${esc(phones.primary)}</span>
            ${phones.secondary.length ? `<span class="rounded-full bg-[#c4b5fd]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#c4b5fd]">+${phones.secondary.length}</span>` : ""}
          </div>
          ${secHtml}
          <div class="mt-0.5 text-purple-200/60">${esc(l.email || l.source)}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          <select onchange="updateLeadStage('${l.lead_id}', this.value)" class="rounded-xl border border-[#c4b5fd]/40 bg-[#120307] px-2.5 py-1 text-[11px] font-bold text-[#c4b5fd]">
            ${renderStageOptions(l.status)}
          </select>
          ${l.last_disposition ? `<div class="mt-1 text-[11px] text-[#bae6fd]">${esc(l.last_disposition)}</div>` : ""}
        </td>
        <td class="px-4 py-3 text-xs text-purple-100/80">${l.next_followup_at ? esc(l.next_followup_at.replace("T", " ").slice(0, 16)) : "—"}</td>
        <td class="px-4 py-3">
          <div class="flex flex-wrap gap-1.5">
            <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409] hover:opacity-90">📞 Call</button>
            <a href="https://wa.me/${esc(primaryWa)}?text=${encodeURIComponent(l.icebreaker_whatsapp || "")}" target="_blank" class="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">💬 WA</a>
            <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded-lg bg-[#c4b5fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📄 Quote</button>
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
            <div class="text-[11px] text-purple-200/70">${esc(l.category)} • ${esc(phones.primary)}${phones.secondary.length ? ` (+${phones.secondary.length})` : ""}</div>
            <select onchange="updateLeadStage('${l.lead_id}', this.value)" class="w-full rounded-lg border border-purple-200/20 bg-[#120307] px-2 py-1 text-[10px] font-bold text-[#c4b5fd]">
              ${renderStageOptions(l.status)}
            </select>
            <div class="flex flex-wrap gap-1">
              <button onclick="startCallFlow('${l.lead_id}')" class="rounded bg-[#a7f3d0] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📞 Call</button>
              <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded bg-[#c4b5fd] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📄 Quote</button>
              <button onclick="deleteLeadWithConfirm('${l.lead_id}', '${esc(l.name).replace(/'/g, "\\'")}')" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">🗑️</button>
            </div>
          </div>`;
          })
          .join("");
        return `
        <div class="min-w-[215px] glass rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between border-b border-purple-200/15 pb-2">
            <span class="text-[11px] font-extrabold text-white">${st}</span>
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
      category: document.getElementById("pCat").value,
      phone: document.getElementById("pPhone").value,
      city: document.getElementById("pCity").value,
      email: document.getElementById("pEmail").value,
      source: document.getElementById("pSource").value || "Manual",
      notes: document.getElementById("pNotes").value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Could not add lead", true);
  closeModal("punchLeadModal");
  e.target.reset();
  showToast(`Lead punched: ${data.lead.name} (Score ${data.lead.score}/10).`);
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
  document.getElementById("cdStage").value = lead.status === "NEW" ? "CONNECTED" : lead.status;
  document.getElementById("cdDisposition").value = crmData.dispositions[0];
  document.getElementById("cdNotes").value = "";
  document.getElementById("cdAddMeeting").checked = false;
  document.getElementById("cdMeetingBox").classList.add("hidden");
  document.getElementById("cdMtgTitle").value = `PavitraAI AI Automation Demo — ${lead.name}`;
  setFollowupOffset(1);
  openModal("callDispositionModal");
}

function setFollowupOffset(days) {
  const dt = new Date(Date.now() + days * 86400000 + 330 * 60000);
  const localStr = dt.toISOString().slice(0, 11) + "11:00";
  document.getElementById("cdFollowup").value = localStr;
  document.getElementById("cdMtgTime").value = localStr;
}

function toggleMeetingFields() {
  const checked = document.getElementById("cdAddMeeting").checked;
  document.getElementById("cdMeetingBox").classList.toggle("hidden", !checked);
  if (checked) document.getElementById("cdStage").value = "DEMO_SCHEDULED";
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
  document.getElementById("cdStage").value = "PROPOSAL_SENT";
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
  document.getElementById("qContact").value = lead?.contact_person || "Founder";
  document.getElementById("qCat").value = lead?.category || "clinic";
  document.getElementById("qPhone").value = extractLeadPhones(lead?.phone || "").primary;
  document.getElementById("qEmail").value = lead?.email || "";
  document.getElementById("qDiscount").value = 0;
  document.getElementById("qGst").value = "0";
  await loadProposalBlueprint();
  openModal("proposalModal");
}

async function loadProposalBlueprint() {
  const cat = document.getElementById("qCat").value;
  const res = await fetch(`/api/crm/proposal-blueprint?category=${encodeURIComponent(cat)}`);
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
      category: document.getElementById("qCat").value,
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
  document.getElementById("l360Name").textContent = l.name;
  document.getElementById("l360Meta").textContent = `${l.category.toUpperCase()} • ${l.phone} • ${l.city} • Stage: ${l.status}`;
  document.getElementById("l360Wa").value = l.icebreaker_whatsapp || "";
  document.getElementById("l360CallHistory").innerHTML = (data.call_logs || []).length
    ? data.call_logs.map((c) => `<div class="rounded-xl bg-black/35 p-2.5"><strong class="text-[#a7f3d0]">${esc(c.disposition)}</strong> &rarr; ${esc(c.stage_after)} <span class="text-purple-200/50">(${esc(c.logged_at)})</span><div>${esc(c.notes)}</div></div>`).join("")
    : '<p class="text-purple-200/50">No calls logged yet.</p>';
  document.getElementById("l360DeleteBtn").onclick = () => deleteLead(leadId);
  openModal("lead360Modal");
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

function renderClients() {
  const clients = crmData?.clients || [];
  const mets = crmData?.client_metrics || [];
  document.getElementById("clientsGrid").innerHTML = clients.length
    ? clients.map((c) => {
        const m = mets.find((x) => x.client_slug === c.client_slug) || {};
        return `
        <div class="glass rounded-3xl p-5 space-y-3">
          <div class="flex items-start justify-between">
            <div>
              <h3 class="text-base font-bold text-white">${esc(c.client_name)}</h3>
              <p class="text-xs text-purple-200/70">${esc(c.category.toUpperCase())} • ${esc(c.city)} • ${inr(c.monthly_retainer_inr)}/mo</p>
            </div>
            <span class="rounded-full bg-[#a7f3d0]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#a7f3d0]">ACTIVE</span>
          </div>
          <div class="grid grid-cols-3 gap-2 rounded-2xl bg-black/35 p-3 text-center text-xs">
            <div><div class="font-bold text-white">${m.leads_automated || 0}</div><div class="text-[10px] text-purple-200/60">Automated</div></div>
            <div><div class="font-bold text-[#bae6fd]">${m.hours_saved || 0}h</div><div class="text-[10px] text-purple-200/60">Hours Saved</div></div>
            <div><div class="font-bold text-[#a7f3d0]">${inr(m.revenue_impact_inr || 0)}</div><div class="text-[10px] text-purple-200/60">Impact</div></div>
          </div>
          <a href="/api/crm/clients/${esc(c.client_slug)}/workflow" class="inline-block rounded-xl bg-[#bae6fd] px-3.5 py-1.5 text-xs font-extrabold text-[#160409]">Download n8n Workflow JSON</a>
        </div>`;
      }).join("")
    : '<div class="col-span-2 glass rounded-3xl p-8 text-center text-sm text-purple-200/60">No active clients yet. Move a deal to CLOSED_WON and click Onboard.</div>';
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
    }),
  });
  if (res.ok) {
    showToast("All settings & integrations saved to Cloudflare D1!");
    loadSettings();
  } else {
    showToast("Failed to save settings.", true);
  }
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
