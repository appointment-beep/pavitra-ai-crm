-- Migration 0005: Align PavitraAI CRM with Dental Clinic AI Automation Sales Playbook (India)

ALTER TABLE leads ADD COLUMN clinic_type TEXT NOT NULL DEFAULT 'growth_specialty';
ALTER TABLE leads ADD COLUMN chairs_count INTEGER NOT NULL DEFAULT 3;
ALTER TABLE leads ADD COLUMN test_delay_label TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN mystery_tier TEXT NOT NULL DEFAULT 'UNSET';
ALTER TABLE leads ADD COLUMN mystery_shop_at TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN lost_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN revisit_at TEXT NOT NULL DEFAULT '';

ALTER TABLE clients ADD COLUMN package_tier TEXT NOT NULL DEFAULT 'tier_2';
ALTER TABLE clients ADD COLUMN pilot_split_status TEXT NOT NULL DEFAULT '50_UPFRONT_PAID';
ALTER TABLE clients ADD COLUMN onboarding_assets_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE clients ADD COLUMN handover_tests_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE clients ADD COLUMN week1_recall_done INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN sunday_kpi_enabled INTEGER NOT NULL DEFAULT 1;

UPDATE agency_settings
SET default_setup_fee_inr = 25000,
    default_monthly_retainer_inr = 15000,
    tagline = 'Booked Chairs, Faster Replies & Compliant Patient Growth'
WHERE id = 1;
