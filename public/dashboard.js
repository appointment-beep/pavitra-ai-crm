let crmData = null;
let crmMode = "table";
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

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("-translate-x-full");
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
      ? "nav-btn flex w-full items-center gap-3 rounded-xl bg-white/10 px-3.5 py-2.5 font-bold text-[#a7f3d0]"
      : "nav-btn flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-purple-100/80 hover:bg-white/5";
  });
  document.getElementById("pageTitle").textContent = TITLES[v];
  if (v === "integrations") loadSettings();
}

// --- Auth Gate ---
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
    body: JSON.stringify({
      email: document.getElementById("gateEmail").value,
      password: document.getElementById("gatePass").value,
    }),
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

// --- Overview & Data Load ---
async function loadOverview() {
  const res = await fetch("/api/crm/overview");
  if (res.status === 401) {
    document.getElementById("crmShell").classList.add("hidden");
    document.getElementById("authGate").classList.remove("hidden");
    return;
  }
  if (!res.ok) return showToast("Failed to load CRM data.", true);

  crmData = await res.json();
  document.getElementById("sideBrand").textContent = `${crmData.brand_name} CRM`;
  document.getElementById("kpiLeads").textContent = crmData.stats.total_leads;
  document.getElementById("kpiDue").textContent = crmData.stats.due_followups;
  document.getElementById("kpiMeetings").textContent = crmData.stats.scheduled_meetings;
  document.getElementById("kpiQuotes").textContent = inr(crmData.stats.open_proposals_inr);
  document.getElementById("kpiMrr").textContent = inr(crmData.stats.mrr_inr);
  document.getElementById("overviewDigest").textContent = crmData.digest?.summary_text || "";

  // Populate stage filter & modal dropdowns
  const stageSel = document.getElementById("crmStageFilter");
  const curVal = stageSel.value;
  stageSel.innerHTML = '<option value="all">All Stages</option>' + crmData.stages.map((s) => `<option value="${s}">${s}</option>`).join("");
  stageSel.value = curVal || "all";

  document.getElementById("cdStage").innerHTML = crmData.stages.map((s) => `<option value="${s}">${s}</option>`).join("");
  document.getElementById("cdDisposition").innerHTML = crmData.dispositions.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");

  // Pipeline stage breakdown cards
  const sc = crmData.stats.stage_counts || {};
  document.getElementById("stageGrid").innerHTML = crmData.stages
    .map(
      (st) => `
      <div class="rounded-2xl border border-purple-200/15 bg-black/30 p-2.5 text-center">
        <div class="text-lg font-black text-white">${sc[st] || 0}</div>
        <div class="text-[9px] font-bold tracking-wider text-purple-200/75">${st}</div>
      </div>`
    )
    .join("");

  renderCrmView();
  renderMeetingsAndFollowups();
  renderProposals();
  renderClients();
  renderWebhooks();
}

// --- Lead CRM (Table + Kanban) ---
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
  return (crmData?.leads || []).filter((l) => {
    if (ind !== "all" && l.category !== ind) return false;
    if (st !== "all" && l.status !== st) return false;
    if (!q) return true;
    return [l.name, l.contact_person, l.phone, l.city, l.last_disposition].some((v) => String(v || "").toLowerCase().includes(q));
  });
}

function renderCrmView() {
  const leads = getFilteredLeads();
  if (crmMode === "table") {
    const tbody = document.getElementById("crmTableBody");
    if (!leads.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-purple-200/60">No leads yet. Click "+ Punch Lead" or "Bulk Upload".</td></tr>';
      return;
    }
    tbody.innerHTML = leads
      .map(
        (l) => `
      <tr class="hover:bg-white/5">
        <td class="px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="rounded-md bg-[#a7f3d0]/15 px-2 py-0.5 text-[11px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            <button onclick="openLead360('${l.lead_id}')" class="font-bold text-white hover:text-[#bae6fd] text-left">${esc(l.name)}</button>
          </div>
          <div class="mt-0.5 text-[11px] text-purple-200/70">${esc(l.category.toUpperCase())} • ${esc(l.city || "India")} ${l.contact_person ? "• " + esc(l.contact_person) : ""}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="text-white font-medium">${esc(l.phone)}</div>
          <div class="text-purple-200/60">${esc(l.email || l.source)}</div>
        </td>
        <td class="px-4 py-3 text-xs">
          <span class="rounded-full border border-[#c4b5fd]/30 bg-[#c4b5fd]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#c4b5fd]">${esc(l.status)}</span>
          ${l.last_disposition ? `<div class="mt-1 text-[11px] text-[#bae6fd]">${esc(l.last_disposition)}</div>` : ""}
        </td>
        <td class="px-4 py-3 text-xs text-purple-100/80">${l.next_followup_at ? esc(l.next_followup_at.replace("T", " ").slice(0, 16)) : "—"}</td>
        <td class="px-4 py-3">
          <div class="flex flex-wrap gap-1.5">
            <button onclick="startCallFlow('${l.lead_id}')" class="rounded-lg bg-[#a7f3d0] px-2.5 py-1 text-[11px] font-extrabold text-[#160409] hover:opacity-90">📞 Call</button>
            <a href="https://wa.me/${esc(l.phone.replace(/\D/g, ""))}?text=${encodeURIComponent(l.icebreaker_whatsapp || "")}" target="_blank" class="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">💬 WA</a>
            <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded-lg bg-[#c4b5fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">📄 Quote</button>
            ${l.status === "CLOSED_WON" ? `<button onclick="onboardLead('${l.lead_id}')" class="rounded-lg bg-[#bae6fd] px-2.5 py-1 text-[11px] font-extrabold text-[#160409]">Onboard</button>` : ""}
          </div>
        </td>
      </tr>`
      )
      .join("");
  } else {
    document.getElementById("crmKanbanWrap").innerHTML = (crmData?.stages || [])
      .map((st) => {
        const items = leads.filter((l) => l.status === st);
        const cards = items
          .map(
            (l) => `
          <div class="rounded-2xl border border-purple-200/15 bg-black/40 p-3 space-y-2">
            <div class="flex items-start justify-between gap-1">
              <button onclick="openLead360('${l.lead_id}')" class="text-left text-xs font-bold text-white hover:text-[#bae6fd]">${esc(l.name)}</button>
              <span class="rounded bg-[#a7f3d0]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#a7f3d0]">${l.score}/10</span>
            </div>
            <div class="text-[11px] text-purple-200/70">${esc(l.category)} • ${esc(l.phone)}</div>
            <div class="flex flex-wrap gap-1">
              <button onclick="startCallFlow('${l.lead_id}')" class="rounded bg-[#a7f3d0] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📞 Call</button>
              <button onclick="openProposalBuilder('${l.lead_id}')" class="rounded bg-[#c4b5fd] px-2 py-0.5 text-[10px] font-extrabold text-[#160409]">📄 Quote</button>
            </div>
          </div>`
          )
          .join("");
        return `
        <div class="min-w-[210px] glass rounded-2xl p-3 space-y-2">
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

// --- Step 1: Punch Lead & Bulk ---
function openPunchLeadModal() {
  openModal("punchLeadModal");
}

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
  showToast(`Lead punched: ${data.lead.name} (Score ${data.lead.score}/10). Ready to call!`);
  loadOverview();
}

function openBulkModal() {
  openModal("bulkModal");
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
  showToast(`Bulk upload complete: ${data.created} added, ${data.updated} updated.`);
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
  showToast(`Loaded multi-industry samples (Clinic, Gym, Restaurant, CA, Lawyer): ${data.created} created.`);
  loadOverview();
}

// --- Step 2: Call Directly -> Post-Call Disposition & Meeting Card ---
function startCallFlow(leadId) {
  const lead = (crmData?.leads || []).find((l) => l.lead_id === leadId);
  if (!lead) return;
  activeCallLead = lead;

  // Trigger tel: link to dial from device while opening Post-Call Disposition modal on CRM
  const telLink = document.createElement("a");
  telLink.href = `tel:${lead.phone}`;
  telLink.click();

  document.getElementById("cdBizName").textContent = lead.name;
  document.getElementById("cdPhone").textContent = `${lead.phone} • ${lead.category.toUpperCase()} • ${lead.city || "India"}`;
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
  const payload = {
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
  };
  const res = await fetch(`/api/crm/leads/${activeCallLead.lead_id}/call-log`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

async function submitCallDisposition(e) {
  e.preventDefault();
  const res = await saveCallPayload();
  if (!res || res.error) return showToast(res?.detail || "Failed to log call.", true);
  closeModal("callDispositionModal");
  showToast(res.meeting ? `Call logged & Meeting Card scheduled! Sync to Google Calendar inside Meetings tab.` : `Call disposition & stage saved for ${activeCallLead.name}.`);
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

// --- Meetings & Follow-ups ---
function renderMeetingsAndFollowups() {
  const leads = crmData?.leads || [];
  const followups = leads.filter((l) => l.next_followup_at && !["CLOSED_WON", "LOST"].includes(l.status));
  const fBox = document.getElementById("followupsList");
  fBox.innerHTML = followups.length
    ? followups
        .map(
          (l) => `
      <div class="rounded-2xl border border-purple-200/15 bg-black/35 p-3.5 flex items-center justify-between gap-3">
        <div>
          <div class="text-xs font-bold text-white">${esc(l.name)} <span class="text-[#a7f3d0]">(${esc(l.category)})</span></div>
          <div class="text-[11px] text-purple-200/70">Due: ${esc(l.next_followup_at.replace("T", " "))} • ${esc(l.last_disposition || l.status)}</div>
        </div>
        <button onclick="startCallFlow('${l.lead_id}')" class="shrink-0 rounded-lg bg-[#a7f3d0] px-3 py-1.5 text-xs font-extrabold text-[#160409]">📞 Call</button>
      </div>`
        )
        .join("")
    : '<p class="text-xs text-purple-200/60">No pending follow-ups scheduled.</p>';

  const meetings = crmData?.meetings || [];
  const mBox = document.getElementById("meetingsList");
  mBox.innerHTML = meetings.length
    ? meetings
        .map(
          (m) => `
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
      </div>`
        )
        .join("")
    : '<p class="text-xs text-purple-200/60">No Meeting Cards created yet. Log a call and check "Create Meeting Card".</p>';
}

async function completeMeeting(id) {
  await fetch(`/api/crm/meetings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "COMPLETED" }),
  });
  showToast("Meeting marked completed.");
  loadOverview();
}

// --- Step 3: Short, Attractive Proposal & Quotation (Zero Payment Links / Zero UPI) ---
async function openProposalBuilder(leadId = "") {
  activeProposalLeadId = leadId;
  const lead = (crmData?.leads || []).find((l) => l.lead_id === leadId);
  document.getElementById("qBiz").value = lead?.name || "";
  document.getElementById("qContact").value = lead?.contact_person || "Founder";
  document.getElementById("qCat").value = lead?.category || "clinic";
  document.getElementById("qPhone").value = lead?.phone || "";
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
  document.getElementById("qScope").value = bp.scopeSummary || "";
  quoteItems = bp.items || [];
  renderQuoteItems();
}

function renderQuoteItems() {
  document.getElementById("qItemsWrap").innerHTML = quoteItems
    .map(
      (it, idx) => `
    <div class="grid grid-cols-12 gap-2 items-center">
      <input value="${esc(it.title)}" onchange="quoteItems[${idx}].title=this.value" class="col-span-5 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" placeholder="Item" />
      <input type="number" value="${it.qty}" onchange="quoteItems[${idx}].qty=Number(this.value||1);recalcQuotePreview()" class="col-span-2 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <input type="number" value="${it.unit_price_inr}" onchange="quoteItems[${idx}].unit_price_inr=Number(this.value||0);recalcQuotePreview()" class="col-span-4 rounded-lg border border-purple-200/15 bg-[#120307] px-2 py-1.5 text-white" />
      <button type="button" onclick="quoteItems.splice(${idx},1);renderQuoteItems()" class="col-span-1 text-rose-300 font-bold">&times;</button>
    </div>`
    )
    .join("");
  recalcQuotePreview();
}

function addQuoteLineItem() {
  quoteItems.push({ title: "Custom AI Workflow Add-On", description: "Tailored integration", qty: 1, unit_price_inr: 2500 });
  renderQuoteItems();
}

function recalcQuotePreview() {
  const sub = quoteItems.reduce((s, it) => s + Number(it.qty || 1) * Number(it.unit_price_inr || 0), 0);
  const disc = Math.max(0, Number(document.getElementById("qDiscount").value || 0));
  const gstPct = Number(document.getElementById("qGst").value || 0);
  const taxable = Math.max(0, sub - disc);
  const total = taxable + Math.round((taxable * gstPct) / 100);
  document.getElementById("qTotalPreview").textContent = inr(total);
}

async function submitProposal(e) {
  e.preventDefault();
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
      scope_summary: document.getElementById("qScope").value,
      line_items: quoteItems,
      discount_inr: Number(document.getElementById("qDiscount").value || 0),
      gst_percent: Number(document.getElementById("qGst").value || 0),
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Proposal failed.", true);
  closeModal("proposalModal");
  downloadProposalPdf(data.proposal);
  showToast(`Proposal created! Shareable link: ${data.share_url}`);
  await loadOverview();
  switchView("proposals");
}

function renderProposals() {
  const list = crmData?.proposals || [];
  const box = document.getElementById("proposalsGrid");
  box.innerHTML = list.length
    ? list
        .map((p) => {
          const shareUrl = `${window.location.origin}/proposal/${p.proposal_id}`;
          const waMsg = `Hi ${p.contact_person || p.business_name}, sharing your custom PavitraAI Automation Proposal & Quotation (${inr(p.total_inr)}): ${shareUrl}`;
          return `
        <div class="glass rounded-3xl p-5 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-bold text-[#c4b5fd]">${esc(p.proposal_id)}</span>
              <h3 class="text-base font-bold text-white">${esc(p.business_name)}</h3>
              <p class="text-xs text-purple-200/70">${esc(p.category.toUpperCase())} • ${esc(p.timeline)} • Valid ${esc(p.valid_until)}</p>
            </div>
            <div class="text-right">
              <div class="text-lg font-black text-[#a7f3d0]">${inr(p.total_inr)}</div>
              <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">${esc(p.status)}</span>
            </div>
          </div>
          <p class="text-xs text-slate-300">${esc(p.scope_summary)}</p>
          <div class="flex flex-wrap gap-2">
            <button onclick='downloadProposalPdf(${JSON.stringify(p)})' class="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-[#160409]">Download PDF</button>
            <a href="/proposal/${esc(p.proposal_id)}" target="_blank" class="rounded-lg bg-[#bae6fd] px-3 py-1.5 text-xs font-extrabold text-[#160409]">Open Client View</a>
            <a href="https://wa.me/${esc((p.phone || "").replace(/\D/g, ""))}?text=${encodeURIComponent(waMsg)}" target="_blank" class="rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-3 py-1.5 text-xs font-bold text-emerald-200">Send WhatsApp</a>
          </div>
        </div>`;
        })
        .join("")
    : '<div class="col-span-2 glass rounded-3xl p-8 text-center text-sm text-purple-200/60">No proposals yet. Click "+ Create Proposal & Quote" or click Quote on any lead.</div>';
}

function downloadProposalPdf(p) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const items = typeof p.line_items_json === "string" ? JSON.parse(p.line_items_json) : (p.line_items_json || []);

  // Cherry Cola Header
  doc.setFillColor(34, 8, 17);
  doc.rect(0, 0, 210, 38, "F");
  doc.setTextColor(196, 181, 253);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.text("PavitraAI", 14, 16);
  doc.setTextColor(167, 243, 208);
  doc.setFontSize(10);
  doc.text("AI Automation Proposal & Quotation", 14, 24);
  doc.setTextColor(186, 230, 253);
  doc.text(`Ref: ${p.proposal_id} | Timeline: ${p.timeline}`, 14, 31);

  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`Prepared For: ${p.business_name}`, 14, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Attention: ${p.contact_person || "Owner"} | Category: ${p.category} | City: ${p.city} | Valid Until: ${p.valid_until}`, 14, 58);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(88, 28, 135);
  doc.text("Automation Scope", 14, 70);
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");
  const scopeLines = doc.splitTextToSize(p.scope_summary || "", 182);
  doc.text(scopeLines, 14, 77);

  let y = 77 + scopeLines.length * 6 + 8;
  doc.setFont("helvetica", "bold");
  doc.setFillColor(243, 232, 255);
  doc.rect(14, y, 182, 8, "F");
  doc.text("Deliverable", 16, y + 5.5);
  doc.text("Qty", 136, y + 5.5);
  doc.text("Amount (INR)", 162, y + 5.5);
  y += 12;

  doc.setFont("helvetica", "normal");
  items.forEach((it) => {
    doc.text(String(it.title || "").slice(0, 62), 16, y);
    doc.text(String(it.qty || 1), 138, y);
    doc.text(`Rs. ${Math.round((it.qty || 1) * (it.unit_price_inr || 0))}`, 162, y);
    y += 8;
  });

  y += 4;
  doc.line(14, y, 196, y);
  y += 8;
  if (Number(p.discount_inr) > 0) {
    doc.text(`Discount: -Rs. ${p.discount_inr}`, 140, y);
    y += 7;
  }
  if (Number(p.gst_inr) > 0) {
    doc.text(`GST (${p.gst_percent}%): Rs. ${p.gst_inr}`, 140, y);
    y += 7;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`Total Quoted: Rs. ${p.total_inr}`, 136, y);

  doc.setFontSize(9);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(100, 116, 139);
  doc.text("Prepared by PavitraAI • Approve online or reply on WhatsApp to initiate 72-hour setup.", 14, 280);
  doc.save(`${p.proposal_id}.pdf`);
}

// --- Lead 360 Inspector ---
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
    : '<p class="text-purple-200/50">No calls logged yet. Click 📞 Call on the lead row.</p>';
  openModal("lead360Modal");
}

function copyElText(id) {
  navigator.clipboard?.writeText(document.getElementById(id).value);
  showToast("Copied to clipboard!");
}

// --- Outreach, Clients & Integrations ---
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
  showToast(`Onboarded ${data.client_name}! Custom n8n workflow ready in Clients tab.`);
  await loadOverview();
  switchView("clients");
}

function renderClients() {
  const clients = crmData?.clients || [];
  const mets = crmData?.client_metrics || [];
  const box = document.getElementById("clientsGrid");
  box.innerHTML = clients.length
    ? clients
        .map((c) => {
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
        })
        .join("")
    : '<div class="col-span-2 glass rounded-3xl p-8 text-center text-sm text-purple-200/60">No active clients yet. Move a deal to CLOSED_WON and click Onboard.</div>';
}

function renderWebhooks() {
  const list = crmData?.recent_webhooks || [];
  document.getElementById("webhookEventsList").innerHTML = list.length
    ? list.map((w) => `<div class="rounded-xl bg-black/35 px-3 py-2 flex justify-between"><span><strong>${esc(w.event_type)}</strong> — ${esc(w.details)}</span><span class="${w.status === "failed" ? "text-rose-300" : "text-[#a7f3d0]"} font-bold">${esc(w.status)}</span></div>`).join("")
    : "<p>No webhook events yet.</p>";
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
  document.getElementById("setN8nInbound").value = s.n8n_inbound_webhook_url || "";
  document.getElementById("setN8nOutreach").value = s.n8n_outreach_webhook_url || "";
  document.getElementById("setN8nMeeting").value = s.n8n_meeting_webhook_url || "";
  document.getElementById("setN8nProposal").value = s.n8n_proposal_webhook_url || "";
  document.getElementById("setN8nDigest").value = s.n8n_digest_webhook_url || "";
  document.getElementById("setSheetSync").value = s.google_sheet_sync_url || "";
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
      n8n_inbound_webhook_url: document.getElementById("setN8nInbound").value,
      n8n_outreach_webhook_url: document.getElementById("setN8nOutreach").value,
      n8n_meeting_webhook_url: document.getElementById("setN8nMeeting").value,
      n8n_proposal_webhook_url: document.getElementById("setN8nProposal").value,
      n8n_digest_webhook_url: document.getElementById("setN8nDigest").value,
      google_sheet_sync_url: document.getElementById("setSheetSync").value,
    }),
  });
  if (res.ok) showToast("Settings & webhook integrations saved to Cloudflare D1!");
  else showToast("Failed to save settings.", true);
}

initAuth();
