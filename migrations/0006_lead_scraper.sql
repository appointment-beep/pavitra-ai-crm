-- Migration 0006: Lead Generator / Scraper Staging Queue & Optional Google Places / Serper Keys

CREATE TABLE IF NOT EXISTS scraped_candidates (
  candidate_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'clinic',
  clinic_type TEXT NOT NULL DEFAULT 'growth_specialty',
  chairs_count INTEGER NOT NULL DEFAULT 3,
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'OSM Scraper',
  google_rating REAL,
  review_count INTEGER NOT NULL DEFAULT 0,
  website TEXT NOT NULL DEFAULT '',
  icp_skip INTEGER NOT NULL DEFAULT 0,
  icp_reason TEXT NOT NULL DEFAULT '',
  raw_tags_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scraped_status ON scraped_candidates(status, created_at DESC);

ALTER TABLE agency_settings ADD COLUMN google_places_api_key TEXT NOT NULL DEFAULT '';
ALTER TABLE agency_settings ADD COLUMN serper_api_key TEXT NOT NULL DEFAULT '';
