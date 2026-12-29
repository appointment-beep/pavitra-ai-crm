ALTER TABLE demo_clinic_appointments ADD COLUMN visit_date TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_clinic_appointments ADD COLUMN next_visit_date TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_clinic_appointments ADD COLUMN whatsapp_opt_in INTEGER NOT NULL DEFAULT 1;
ALTER TABLE demo_clinic_appointments ADD COLUMN fee_status TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE demo_clinic_appointments ADD COLUMN payment_link TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_clinic_appointments ADD COLUMN reminder_sent INTEGER NOT NULL DEFAULT 0;
