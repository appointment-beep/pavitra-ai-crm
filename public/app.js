let isAdminLoggedIn = false;
let activeSimKey = "clinic";
let activePlaybookKey = "clinic";
let activeWorkflowIdx = 0;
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
    photo: "/assets/clinic-hero.jpg",
    photoAlt: "Indian clinic doctor reviewing patient appointments on smartphone",
    floatingTag: "60% fewer no-shows",
    desc: "Dentists and doctors earn on the chair, not replying to Instagram DMs at 9 PM. PavitraAI handles new patient enquiries, 24h & 2h reminders, 6-month recalls, and Google reviews automatically.",
    workflows: [
      "Instant WhatsApp Booking + 24h & 2h No-Show Confirmation",
      "6-Month Scaling & Follow-Up Recall Reminders",
      "Smart 5★ Google Maps Review Shield (privately alerts doctor on 1★–3★)",
    ],
    sampleMessages: [
      "Namaste Ananya ji! 😊 Dr. Mehta ke clinic par kal 5:30 PM ka Dental Consultation slot confirmed hai. Confirm karne ke liye YES reply karein!",
      "Hi Rohan ji, SmileCraft Dental se reminder — aapki 6-month ultrasonic scaling due hai. Kya Saturday 11 AM ya 4 PM slot book karein?",
      "Thank you for visiting today! Aapka experience kaisa raha? 1–5 rate karein (4–5 par direct Google Review link khulega, 1–3 doctor ko private jayega).",
    ],
    metrics: ["60% fewer empty chairs", "15–25 new 5★ reviews/mo", "25+ reception hrs saved"],
  },
  gym: {
    icon: "🏋️",
    title: "Gyms & Fitness Studios",
    badge: "Renewals • Free Trials",
    color: "text-[#bae6fd]",
    photo: "/assets/gym-studio.jpg",
    photoAlt: "Indian fitness studio coach welcoming member at reception",
    floatingTag: "14+ extra renewals/mo",
    desc: "Trainers focus on coaching, while PavitraAI replies to Instagram fee enquiries in seconds, nurtures free-trial prospects (auto-halting once joined), and pings expiring or 14-day absent members.",
    workflows: [
      "Instant Free Trial Pass + Trainer Slot Assignment",
      "Day 1/3/7 Trial Follow-Ups (Auto-Halts When Joined)",
      "7-Day Expiry Renewal Pings & 14-Day Absentee Win-Backs",
    ],
    sampleMessages: [
      "Hey Kabir! 💪 IronPulse Fitness Bandra mein aapka Free 1-Day Trial Pass ready hai! Morning 7 AM ya Evening 6 PM trainer slot prefer karenge?",
      "Hi Kabir, kal ka trial session kaisa laga? Aaj join karne par ₹1,000 admission waiver valid hai — bataiye kaunsa plan lock karein!",
      "Namaste Priya ji, aapka 3-Month Transformation plan 5 days mein expire ho raha hai. Early renewal par 2 free PT sessions add kar dein?",
    ],
    metrics: ["10–20 extra renewals/mo", "<12s ad lead reply", "Zero manual fee chasing"],
  },
  restaurant: {
    icon: "🍽️",
    title: "Restaurants & Cafés",
    badge: "Tables • Catering",
    color: "text-[#c4b5fd]",
    photo: "/assets/restaurant-real.jpg",
    photoAlt: "Indian cafe and restaurant owner smiling at hospitality counter with tablet",
    floatingTag: "3x repeat weekend diners",
    desc: "Capture weekend table bookings, qualify corporate catering enquiries on WhatsApp in seconds, and nudge happy diners onto Google Maps automatically.",
    workflows: [
      "24/7 WhatsApp Table Reservation & Menu Concierge",
      "Party & Corporate Catering Enquiry Qualifier",
      "Post-Dining Feedback Filter & VIP Birthday List",
    ],
    sampleMessages: [
      "Welcome to SpiceGarden Bistro! 🍽️ Saturday 8:30 PM par 6 guests ke liye Courtyard Table confirm kar dein? Chef's Special menu PDF attach hai.",
      "Hi Vikram ji, 40-person Corporate Lunch enquiry mil gayi hai! Veg/Non-Veg preference aur date confirm karte hi instant quotation bhej rahe hain.",
      "Thank you for dining tonight! ❤️ Agar food pasand aaya toh hamara Google review link open kar dein — next visit par complimentary dessert milega!",
    ],
    metrics: ["Zero missed weekend tables", "3x repeat diner rate", "Automated catering pipeline"],
  },
  ca: {
    icon: "📊",
    title: "Chartered Accountants",
    badge: "GST • ITR • Audit",
    color: "text-[#a7f3d0]",
    photo: "/assets/ca-office.jpg",
    photoAlt: "Indian chartered accountant at walnut desk managing client filings",
    floatingTag: "40+ staff hrs saved/mo",
    desc: "Stop wasting senior staff hours calling clients for monthly GSTR-1/3B and ITR files. Polite Hinglish WhatsApp reminders follow up automatically and flag only late filers.",
    workflows: [
      "Monthly GSTR-1 / 3B & ITR Document Checklist Chaser",
      "Live Google Sheets Client Compliance Tracker",
      "Escalation Alerts Only for Non-Responsive Clients",
    ],
    sampleMessages: [
      "Namaste Rajesh ji 🙏 Deshmukh & Associates se gentle reminder: 11th se pehle is mahine ke GSTR-1 sales invoices yahin WhatsApp par share kar dein.",
      "Update: Apex Traders ke May sales bills receive ho gaye hain ✅ — Google Compliance Sheet automatically 'Docs Received' mark ho chuki hai.",
      "Escalation Digest (8 PM): Sirf 3 out of 68 GST clients ne documents abhi tak nahi bheje — click karke one-tap call list dekhein.",
    ],
    metrics: ["40+ staff hours saved/mo", "100% filing visibility", "Zero forgotten follow-ups"],
  },
  lawyer: {
    icon: "⚖️",
    title: "Lawyers & Law Firms",
    badge: "Intake • Consults",
    color: "text-[#bae6fd]",
    photo: "/assets/law-office.jpg",
    photoAlt: "Indian advocate reviewing legal brief in wood-paneled chambers",
    floatingTag: "Only qualified calls booked",
    desc: "Qualify client enquiries 24/7 on WhatsApp, collect case context before getting on a call, and schedule paid or initial consultations straight onto Google Calendar.",
    workflows: [
      "24/7 AI Case Intake & Matter Qualification Bot",
      "Direct Google Calendar Consultation Scheduler",
      "Automated Case Milestone & Hearing Date Pings",
    ],
    sampleMessages: [
      "Good evening from Verma Legal Chambers ⚖️ Aapka matter Civil/Property, Commercial Contract ya Family category ka hai? Brief summary share karein.",
      "Pre-screen complete ✅ Commercial Lease dispute ke liye Adv. Verma ke saath Thursday 4:00 PM Google Meet call Calendar par block ho chuki hai.",
      "Case Update: WP/2041 ki next hearing date 28th ko list hui hai — Court Hall No. 4 aur required annexures summary attach ki gayi hai.",
    ],
    metrics: ["Only qualified consults", "Zero double-bookings", "Pre-call briefs ready"],
  },
  other: {
    icon: "🚀",
    title: "Any Service Business",
    badge: "Custom n8n + AI",
    color: "text-[#c4b5fd]",
    photo: "/assets/service-brand-real.jpg",
    photoAlt: "Indian service business founder holding phone in modern studio office",
    floatingTag: "72-hour custom launch",
    desc: "Real estate, coaching, salons, clinics, or B2B services — custom WhatsApp concierges, Google Sheets syncing, CRM scoring, and automated daily owner digests.",
    workflows: [
      "Multi-Channel Lead Capture (Web, Meta, Maps) -> CRM",
      "AI Lead Scoring & Auto-Halting Follow-Up Drips",
      "Google Calendar Meetings & 8 PM Owner Digest",
    ],
    sampleMessages: [
      "Hi Siddharth ji! 👋 Meta Ad se aapki site-visit enquiry aayi — kya Saturday morning 11 AM 3BHK walkthrough schedule kar dein?",
      "Smart Rule Active: Lead ne demo slot book kar liya hai ✅ Day-3 & Day-7 follow-up messages automatically stop ho chuke hain.",
      "8 PM PavitraAI Owner Digest: Aaj 9 naye enquiries aaye, 4 hot leads scored >85, aur 3 weekend calls Calendar par booked hain.",
    ],
    metrics: ["72-hour custom launch", "Full data ownership", "2x lead-to-call rate"],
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
    const interactive = e.target && e.target.closest("a, button, input, select, textarea, [onclick], .orbital-chip, .sim-tab");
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

  // Interactive 3D perspective tilt for hero cutout & 3D core showcase
  document.querySelectorAll("[data-tilt-3d]").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      const rx = (-py * 12).toFixed(2);
      const ry = (px * 14).toFixed(2);
      card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  });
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
      <button onclick="selectIndustry('${k}')" class="sim-tab flex items-center gap-1.5 ${selected ? "active" : ""}">
        <span>${c.icon}</span>
        <span>${c.title}</span>
      </button>`;
    })
    .join("");

  const pb = PLAYBOOKS[activePlaybookKey];
  const safeWfIdx = Math.min(activeWorkflowIdx, pb.workflows.length - 1);
  const sampleMsg = (pb.sampleMessages && pb.sampleMessages[safeWfIdx]) || "";

  document.getElementById("playbookDetail").innerHTML = `
    <div class="playbook-animate grid gap-10 lg:grid-cols-12 items-center">
      <div class="lg:col-span-5 tilt-scene">
        <div class="tilt-card relative" data-tilt-3d>
          <div class="cutout-pill aspect-[4/3] w-full bg-[#240914]">
            <img src="${pb.photo}" alt="${pb.photoAlt}" class="h-full w-full object-cover" />
          </div>
          <div class="glass float-layer-2 absolute -bottom-4 right-4 rounded-2xl px-4 py-2.5">
            <span class="text-[10px] font-bold uppercase tracking-wider text-[#bae6fd]">${pb.badge}</span>
            <p class="text-sm font-extrabold text-[#a7f3d0]">${pb.floatingTag}</p>
          </div>
        </div>
      </div>

      <div class="lg:col-span-7 space-y-4">
        <div class="space-y-1.5">
          <span class="text-xs font-bold uppercase tracking-widest ${pb.color}">${pb.icon} ${pb.title}</span>
          <h3 class="text-2xl font-extrabold text-white sm:text-3xl">${pb.title} Automation Playbook</h3>
          <p class="text-sm leading-relaxed text-purple-100/80">${pb.desc}</p>
        </div>

        <div class="space-y-2">
          <p class="text-[11px] font-bold uppercase tracking-wider text-[#bae6fd]">Click any workflow to preview live WhatsApp message:</p>
          ${pb.workflows
            .map(
              (w, idx) => `
            <button type="button" onclick="selectWorkflowPreview(${idx})" class="wf-item ${idx === safeWfIdx ? "active" : ""} flex items-center justify-between gap-2 text-xs sm:text-sm text-slate-200">
              <span class="flex items-start gap-2"><span class="text-[#a7f3d0] font-bold">✓</span><span>${w}</span></span>
              <span class="shrink-0 text-[10px] font-bold uppercase tracking-wider ${idx === safeWfIdx ? "text-[#a7f3d0]" : "text-purple-200/50"}">${idx === safeWfIdx ? "Previewing" : "Preview"}</span>
            </button>`
            )
            .join("")}
        </div>

        <div class="wa-bubble space-y-1">
          <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#a7f3d0]">
            <span>💬 Live Automated WhatsApp Output</span>
            <span class="text-purple-200/65">Sent in &lt; 12s</span>
          </div>
          <p class="text-xs leading-relaxed text-white">${sampleMsg}</p>
        </div>

        <div class="flex flex-wrap items-center gap-4 border-t border-purple-200/15 pt-3 text-xs font-semibold text-[#a7f3d0]">
          ${pb.metrics.map((m) => `<span>• ${m}</span>`).join("")}
        </div>

        <div class="flex flex-wrap gap-3 pt-1">
          <button onclick="openAuditFor('${activePlaybookKey}')" class="rounded-2xl bg-gradient-to-r from-[#a7f3d0] to-[#bae6fd] px-5 py-2.5 text-xs font-extrabold text-[#18040a] shadow-lg">Get ${pb.title} Blueprint &rarr;</button>
        </div>
      </div>
    </div>`;

  // Re-attach 3D tilt listener for dynamically rendered playbook image
  document.querySelectorAll("#playbookDetail [data-tilt-3d]").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateX(${(-py * 10).toFixed(2)}deg) rotateY(${(px * 12).toFixed(2)}deg)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  });
}

function selectWorkflowPreview(idx) {
  activeWorkflowIdx = idx;
  renderIndustries();
}

function selectIndustry(key) {
  activePlaybookKey = key;
  activeWorkflowIdx = 0;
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
    .map((c) => `<div class="space-y-1.5 pr-4"><p class="text-xs text-purple-200/70">${c.label}</p><p class="font-display text-2xl font-black ${c.cls}">${c.val}</p><p class="text-xs leading-relaxed text-slate-300">${c.note}</p></div>`)
    .join("");
}

function renderFaqs() {
  document.getElementById("faqList").innerHTML = FAQS.map(
    (f, idx) => `
    <div>
      <button onclick="toggleFaq(${idx})" class="flex w-full items-center justify-between py-4 text-left text-sm font-bold text-white hover:text-[#a7f3d0] transition">
        <span>${f.q}</span>
        <span id="faqIcon-${idx}" class="text-base text-[#a7f3d0]">+</span>
      </button>
      <div id="faqAns-${idx}" class="hidden pb-4 text-xs leading-relaxed text-purple-100/80 sm:text-sm">${f.a}</div>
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
      return;
    }
  } catch {}
  if (new URLSearchParams(window.location.search).get("login") === "1") {
    document.getElementById("loginModal").classList.remove("hidden");
    document.getElementById("loginModal").classList.add("flex");
  }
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

let popupAutoTimer = null;
let popupEngaged = false;

function pauseVisitPopupTimer(reason) {
  if (popupEngaged) return;
  popupEngaged = true;
  if (popupAutoTimer) {
    clearTimeout(popupAutoTimer);
    popupAutoTimer = null;
  }
  const bar = document.getElementById("visitPopupTimerBar");
  const lbl = document.getElementById("visitPopupTimerLabel");
  if (bar) {
    bar.style.transition = "none";
    bar.style.transform = "scaleX(1)";
  }
  if (lbl) lbl.textContent = reason || "Quick Audit • Open";
}

function minimizeVisitPopup() {
  if (popupAutoTimer) {
    clearTimeout(popupAutoTimer);
    popupAutoTimer = null;
  }
  const card = document.getElementById("visitPopup");
  const pill = document.getElementById("visitPopupPill");
  if (card) card.classList.remove("is-open");
  if (pill) pill.classList.add("is-visible");
}

function expandVisitPopup() {
  const card = document.getElementById("visitPopup");
  const pill = document.getElementById("visitPopupPill");
  if (pill) pill.classList.remove("is-visible");
  if (card) card.classList.add("is-open");
  pauseVisitPopupTimer("Quick Audit • 60-Sec Setup");
}

function initVisitPopup() {
  const card = document.getElementById("visitPopup");
  const bar = document.getElementById("visitPopupTimerBar");
  const lbl = document.getElementById("visitPopupTimerLabel");
  if (!card) return;

  // Pause auto-minimize if user interacts with popup
  ["mouseenter", "focusin", "input"].forEach((evt) => {
    card.addEventListener(evt, () => pauseVisitPopupTimer("Quick Audit • Filling Form"), { once: true });
  });

  // Smooth open right after landing page paints, then auto-minimize cleanly after 4.0s
  setTimeout(() => {
    card.classList.add("is-open");
    if (lbl) lbl.textContent = "Quick Audit • Minimizes in 4s";
    if (bar) {
      bar.style.transform = "scaleX(1)";
      requestAnimationFrame(() => {
        bar.style.transition = "transform 4s linear";
        bar.style.transform = "scaleX(0)";
      });
    }
    popupAutoTimer = setTimeout(() => {
      if (!popupEngaged) minimizeVisitPopup();
    }, 4000);
  }, 550);
}

async function submitVisitPopup(e) {
  e.preventDefault();
  pauseVisitPopupTimer("Quick Audit • Sending");
  const btn = document.getElementById("popSubmitBtn");
  const out = document.getElementById("popResult");
  const goal = document.getElementById("popGoal").value;
  btn.disabled = true;
  btn.textContent = "Sending...";
  out.classList.remove("hidden");
  out.textContent = "Saving your custom AI plan request...";

  try {
    const res = await fetch("/api/public/lead-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        business_name: document.getElementById("popBiz").value,
        category: document.getElementById("popIndustry").value,
        city: document.getElementById("popCity").value,
        phone: document.getElementById("popPhone").value,
        source: "Landing Popup",
        notes: `Primary Bottleneck: ${goal}`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      out.textContent = data.message || "Saved! We will send your custom 72-hr plan shortly.";
      btn.textContent = "✓ Plan Requested";
      setTimeout(() => minimizeVisitPopup(), 2400);
    } else {
      out.textContent = data.detail || "Please check your business name & WhatsApp number.";
      btn.disabled = false;
      btn.textContent = "Send Free Custom Plan →";
    }
  } catch {
    out.textContent = "Network issue. Please try again.";
    btn.disabled = false;
    btn.textContent = "Send Free Custom Plan →";
  }
}

const NAV_SECTION_IDS = ["engine", "services", "industries", "calculator"];
let activeNavId = "";
let navLockUntil = 0;
let scrollAnimRaf = null;

function setActiveNavTab(id) {
  activeNavId = id || "";
  const nav = document.getElementById("topNav");
  const slider = document.getElementById("navSlider");
  const links = document.querySelectorAll("#topNav .nav-tab-link");
  let activeEl = null;

  links.forEach((el) => {
    const match = el.getAttribute("data-nav-target") === activeNavId;
    el.classList.toggle("is-active", match);
    if (match) activeEl = el;
  });

  if (!slider || !nav) return;
  if (!activeEl || activeEl.offsetWidth === 0) {
    slider.style.opacity = "0";
    return;
  }
  slider.style.width = `${activeEl.offsetWidth}px`;
  slider.style.transform = `translate3d(${activeEl.offsetLeft}px, 0, 0)`;
  slider.style.opacity = "1";
}

function getLayoutTop(el) {
  let y = 0;
  let cur = el;
  while (cur) {
    y += cur.offsetTop || 0;
    cur = cur.offsetParent;
  }
  return y;
}

function scrollToSection(id, e) {
  if (e) e.preventDefault();
  const target = document.getElementById(id);
  if (!target) return;

  // Reveal target (and earlier sections) immediately
  document.querySelectorAll("[data-magic-section]").forEach((sec) => {
    if (id !== "hero") sec.classList.add("is-revealed");
  });

  const header = document.getElementById("siteHeader");
  const headerH = header ? header.offsetHeight : 64;
  // Measure pure layout offset so 3D reveal transforms never skew landing Y
  const destY = id === "hero" ? 0 : Math.max(0, Math.round(getLayoutTop(target) - headerH - 22));

  navLockUntil = performance.now() + 720;
  setActiveNavTab(id === "hero" ? "" : id);
  if (window.history && window.history.replaceState) {
    window.history.replaceState(null, "", id === "hero" ? "/" : `#${id}`);
  }

  if (scrollAnimRaf) cancelAnimationFrame(scrollAnimRaf);
  const startY = window.scrollY;
  const delta = destY - startY;
  if (Math.abs(delta) < 4) {
    window.scrollTo(0, destY);
    navLockUntil = 0;
    return;
  }

  const duration = Math.min(720, Math.max(360, Math.abs(delta) * 0.38));
  const startTime = performance.now();

  function stepScroll(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    window.scrollTo(0, Math.round(startY + delta * eased));
    if (t < 1) {
      scrollAnimRaf = requestAnimationFrame(stepScroll);
    } else {
      window.scrollTo(0, destY);
      scrollAnimRaf = null;
      navLockUntil = 0;
    }
  }
  scrollAnimRaf = requestAnimationFrame(stepScroll);
}

function updateActiveSectionFromScroll() {
  if (performance.now() < navLockUntil) return;
  const header = document.getElementById("siteHeader");
  const headerH = header ? header.offsetHeight : 64;
  const triggerLine = headerH + 145;
  const firstSec = document.getElementById(NAV_SECTION_IDS[0]);
  if (firstSec && firstSec.getBoundingClientRect().top > triggerLine + 90) {
    if (activeNavId !== "") setActiveNavTab("");
    return;
  }

  let matched = "";
  NAV_SECTION_IDS.forEach((secId) => {
    const sec = document.getElementById(secId);
    if (!sec) return;
    if (sec.getBoundingClientRect().top <= triggerLine) matched = secId;
  });

  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48) {
    matched = NAV_SECTION_IDS[NAV_SECTION_IDS.length - 1];
  }
  if (matched !== activeNavId) setActiveNavTab(matched);
}

function initMagicScroll() {
  document.documentElement.classList.add("magic-ready");
  const sections = Array.from(document.querySelectorAll("[data-magic-section]"));
  const progressBar = document.getElementById("scrollProgressBar");
  const aura = document.getElementById("scrollAura");
  const heroParallax = document.getElementById("heroParallax");
  const coreOrbSpin = document.getElementById("coreOrbSpin");
  const coreParallax = document.getElementById("coreParallax");
  const editorialRows = Array.from(document.querySelectorAll("#services .editorial-row"));

  function checkReveals() {
    const cutoff = window.innerHeight * 0.9;
    sections.forEach((sec) => {
      if (sec.classList.contains("is-revealed")) return;
      const r = sec.getBoundingClientRect();
      if (r.top <= cutoff) sec.classList.add("is-revealed");
    });
  }

  let lerpedY = window.scrollY;

  function renderFrame() {
    const targetY = window.scrollY;
    lerpedY += (targetY - lerpedY) * 0.18;
    if (Math.abs(targetY - lerpedY) < 0.25) lerpedY = targetY;

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.max(0, Math.min(1, lerpedY / maxScroll));

    if (progressBar) {
      progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
    }

    if (aura) {
      const yShift = (14 + pct * 68).toFixed(1);
      const xShift = (16 + Math.sin(pct * Math.PI * 1.5) * 32).toFixed(1);
      aura.style.background =
        `radial-gradient(520px circle at ${xShift}% ${yShift}%, rgba(167, 243, 208, ${(0.09 + pct * 0.06).toFixed(3)}), transparent 70%),` +
        `radial-gradient(640px circle at ${(100 - Number(xShift)).toFixed(1)}% ${(yShift * 0.85).toFixed(1)}%, rgba(186, 230, 253, 0.11), transparent 72%)`;
    }

    if (heroParallax) {
      const heroFactor = Math.min(1.4, lerpedY / Math.max(420, window.innerHeight * 0.8));
      const shiftY = (heroFactor * -26).toFixed(2);
      const scale = (1 - Math.min(0.06, heroFactor * 0.035)).toFixed(4);
      heroParallax.style.transform = `translate3d(0, ${shiftY}px, 0) scale(${scale})`;
    }

    if (coreOrbSpin && coreParallax) {
      const r = coreParallax.getBoundingClientRect();
      const centerRatio = (r.top + r.height * 0.5 - window.innerHeight * 0.5) / Math.max(1, window.innerHeight);
      const clamped = Math.max(-1, Math.min(1, centerRatio));
      const rotZ = (-clamped * 12).toFixed(2);
      const rotY = (clamped * 14).toFixed(2);
      const orbScale = (1 + (1 - Math.abs(clamped)) * 0.04).toFixed(4);
      coreOrbSpin.style.transform = `perspective(900px) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${orbScale})`;
    }

    // Editorial rows focal band spotlight in #services
    if (editorialRows.length) {
      const focalCenter = window.innerHeight * 0.48;
      let bestRow = null;
      let bestDist = Infinity;
      editorialRows.forEach((row) => {
        const rr = row.getBoundingClientRect();
        if (rr.bottom < 80 || rr.top > window.innerHeight - 60) return;
        const dist = Math.abs(rr.top + rr.height * 0.5 - focalCenter);
        if (dist < bestDist) {
          bestDist = dist;
          bestRow = row;
        }
      });
      editorialRows.forEach((row) => row.classList.toggle("is-focal", row === bestRow));
    }

    checkReveals();
    updateActiveSectionFromScroll();
    requestAnimationFrame(renderFrame);
  }

  window.addEventListener("resize", () => {
    if (activeNavId) setActiveNavTab(activeNavId);
  });

  checkReveals();
  requestAnimationFrame(renderFrame);

  if (window.location.hash) {
    const hashId = window.location.hash.replace("#", "");
    if (document.getElementById(hashId)) {
      setTimeout(() => scrollToSection(hashId), 80);
    }
  }
}

applyTheme(localStorage.getItem("pavitra_theme") || "dark");
renderSimulator("clinic", false);
renderIndustries();
setCompareMode("after");
renderFaqs();
runCalc();
checkAuthSession();
initVisitPopup();
initMagicScroll();
Object.values(PLAYBOOKS).forEach((pb) => {
  const pre = new Image();
  pre.src = pb.photo;
});
