-- Migration 0004: Full Lead Management System + Operations for Clinic & Gym Automations

CREATE TABLE IF NOT EXISTS demo_clinic_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Meta Ad', -- Meta Ad | Google Maps | Website | Walk-In
  treatment_interest TEXT NOT NULL,
  ai_score INTEGER NOT NULL DEFAULT 80,
  stage TEXT NOT NULL DEFAULT 'NEW_ENQUIRY', -- NEW_ENQUIRY | AI_QUALIFIED | FOLLOW_UP_DRIP | APPOINTMENT_BOOKED | VISITED | CONVERTED | LOST
  drip_step INTEGER NOT NULL DEFAULT 0,
  assigned_doctor TEXT NOT NULL DEFAULT 'Dr. Ananya Rao',
  next_followup TEXT NOT NULL DEFAULT '',
  last_message TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS demo_gym_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Instagram Ad', -- Instagram Ad | Google Maps | Walk-In | Referral
  fitness_goal TEXT NOT NULL,
  ai_score INTEGER NOT NULL DEFAULT 82,
  stage TEXT NOT NULL DEFAULT 'NEW_LEAD', -- NEW_LEAD | AI_QUALIFIED | TRIAL_BOOKED | TRIAL_ATTENDED | JOINED | LOST
  drip_step INTEGER NOT NULL DEFAULT 0,
  trial_slot TEXT NOT NULL DEFAULT '',
  assigned_trainer TEXT NOT NULL DEFAULT 'Coach Vikram',
  last_message TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

ALTER TABLE demo_clinic_appointments ADD COLUMN doctor_name TEXT NOT NULL DEFAULT 'Dr. Ananya Rao';
ALTER TABLE demo_clinic_appointments ADD COLUMN fee_inr INTEGER NOT NULL DEFAULT 1500;
