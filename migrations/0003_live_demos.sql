-- Migration 0003: Realistic Interactive Clinic & Gym Demo Sandbox State

CREATE TABLE IF NOT EXISTS demo_clinic_appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  treatment TEXT NOT NULL,
  slot_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_CONFIRMATION', -- PENDING_CONFIRMATION | CONFIRMED | RESCHEDULED | COMPLETED
  reminder_stage TEXT NOT NULL DEFAULT 'Booked',
  rating INTEGER,
  feedback TEXT NOT NULL DEFAULT '',
  gcal_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS demo_gym_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  goal_or_plan TEXT NOT NULL,
  lead_type TEXT NOT NULL DEFAULT 'EXPIRING', -- TRIAL | EXPIRING | ABSENTEE | RENEWED
  days_metric INTEGER NOT NULL DEFAULT 2, -- days until expiry or days absent
  status TEXT NOT NULL DEFAULT 'ACTIVE_DRIP', -- ACTIVE_DRIP | RENEWED | TRIAL_BOOKED | RETURNING | PAUSED
  drip_day INTEGER NOT NULL DEFAULT 0,
  last_bot_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
