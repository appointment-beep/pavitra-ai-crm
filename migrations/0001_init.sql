-- Cloudflare D1 Schema for PavitraAI Agency & CRM

CREATE TABLE IF NOT EXISTS leads (
  lead_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'clinic', -- clinic | gym | restaurant | ca | lawyer | other
  phone TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'Manual',
  google_rating REAL,
  review_count INTEGER NOT NULL DEFAULT 0,
  website TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL DEFAULT 5,
  pain_point TEXT NOT NULL DEFAULT '',
  icebreaker_whatsapp TEXT NOT NULL DEFAULT '',
  icebreaker_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'NEW', -- NEW | ATTEMPTED | CONNECTED | DEMO_SCHEDULED | PROPOSAL_SENT | NEGOTIATION | CLOSED_WON | LOST
  last_disposition TEXT NOT NULL DEFAULT '',
  next_followup_at TEXT NOT NULL DEFAULT '',
  followup_stage INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_called_at TEXT,
  closed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(next_followup_at);

CREATE TABLE IF NOT EXISTS call_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL,
  disposition TEXT NOT NULL,
  stage_after TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  next_followup_at TEXT NOT NULL DEFAULT '',
  logged_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_call_logs_lead ON call_logs(lead_id, logged_at DESC);

CREATE TABLE IF NOT EXISTS meetings (
  meeting_id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  business_name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  meeting_mode TEXT NOT NULL DEFAULT 'Google Meet',
  agenda TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED | COMPLETED | RESCHEDULED | CANCELLED
  gcal_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_meetings_scheduled ON meetings(scheduled_at);

CREATE TABLE IF NOT EXISTS proposals (
  proposal_id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT 'Founder',
  category TEXT NOT NULL DEFAULT 'clinic',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'India',
  title TEXT NOT NULL DEFAULT 'AI Automation Proposal & Quotation',
  scope_summary TEXT NOT NULL DEFAULT '',
  line_items_json TEXT NOT NULL DEFAULT '[]',
  subtotal_inr INTEGER NOT NULL DEFAULT 0,
  discount_inr INTEGER NOT NULL DEFAULT 0,
  gst_percent INTEGER NOT NULL DEFAULT 0,
  gst_inr INTEGER NOT NULL DEFAULT 0,
  total_inr INTEGER NOT NULL DEFAULT 0,
  timeline TEXT NOT NULL DEFAULT '72 Hours Go-Live',
  valid_until TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'SENT', -- DRAFT | SENT | ACCEPTED | DECLINED
  accepted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clients (
  client_slug TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  lead_id TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'clinic',
  city TEXT NOT NULL DEFAULT 'India',
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  monthly_retainer_inr INTEGER NOT NULL DEFAULT 4999,
  google_sheet_url TEXT NOT NULL DEFAULT '',
  whatsapp_phone_id TEXT NOT NULL DEFAULT 'YOUR_WHATSAPP_PHONE_NUMBER_ID',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  onboarded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS client_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_slug TEXT NOT NULL,
  month_ym TEXT NOT NULL,
  leads_automated INTEGER NOT NULL DEFAULT 0,
  bookings_recovered INTEGER NOT NULL DEFAULT 0,
  hours_saved INTEGER NOT NULL DEFAULT 0,
  revenue_impact_inr INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  target TEXT NOT NULL,
  client_name TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agency_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  brand_name TEXT NOT NULL DEFAULT 'PavitraAI',
  tagline TEXT NOT NULL DEFAULT 'Your Business, On Autopilot',
  admin_phone TEXT NOT NULL DEFAULT '+919800000000',
  admin_email TEXT NOT NULL DEFAULT 'admin@pavitraai.in',
  default_setup_fee_inr INTEGER NOT NULL DEFAULT 9500,
  default_monthly_retainer_inr INTEGER NOT NULL DEFAULT 4999,
  cal_booking_url TEXT NOT NULL DEFAULT 'https://cal.com/pavitraai/audit',
  n8n_inbound_webhook_url TEXT NOT NULL DEFAULT '',
  n8n_outreach_webhook_url TEXT NOT NULL DEFAULT '',
  n8n_meeting_webhook_url TEXT NOT NULL DEFAULT '',
  n8n_proposal_webhook_url TEXT NOT NULL DEFAULT '',
  n8n_digest_webhook_url TEXT NOT NULL DEFAULT '',
  google_sheet_sync_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO agency_settings (id, updated_at) VALUES (1, datetime('now'));
