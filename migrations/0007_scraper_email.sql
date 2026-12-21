-- Migration 0007: Add email column to scraped_candidates for verified email extraction

ALTER TABLE scraped_candidates ADD COLUMN email TEXT NOT NULL DEFAULT '';
