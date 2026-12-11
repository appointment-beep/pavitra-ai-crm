-- Migration 0002: Rich Proposal Blueprints & Extended Agency Integrations (No Payment/UPI)

ALTER TABLE proposals ADD COLUMN problem_statement TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN deliverables_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN roadmap_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN terms_text TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN expected_roi TEXT NOT NULL DEFAULT '';

ALTER TABLE agency_settings ADD COLUMN whatsapp_provider TEXT NOT NULL DEFAULT 'meta_cloud_api';
ALTER TABLE agency_settings ADD COLUMN whatsapp_phone_number_id TEXT NOT NULL DEFAULT '';
ALTER TABLE agency_settings ADD COLUMN ai_language_mode TEXT NOT NULL DEFAULT 'hinglish_english';
ALTER TABLE agency_settings ADD COLUMN ai_model_name TEXT NOT NULL DEFAULT 'gemini-2.5-flash';
ALTER TABLE agency_settings ADD COLUMN email_webhook_url TEXT NOT NULL DEFAULT '';
ALTER TABLE agency_settings ADD COLUMN slack_telegram_webhook_url TEXT NOT NULL DEFAULT '';
