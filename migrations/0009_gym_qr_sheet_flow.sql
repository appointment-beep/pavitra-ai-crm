ALTER TABLE demo_gym_members ADD COLUMN plan_fee_inr INTEGER NOT NULL DEFAULT 4500;
ALTER TABLE demo_gym_members ADD COLUMN start_date TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_gym_members ADD COLUMN expiry_date TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_gym_members ADD COLUMN whatsapp_opt_in INTEGER NOT NULL DEFAULT 1;
ALTER TABLE demo_gym_members ADD COLUMN fee_status TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE demo_gym_members ADD COLUMN payment_link TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_gym_members ADD COLUMN reminder_sent INTEGER NOT NULL DEFAULT 0;
