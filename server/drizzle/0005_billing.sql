ALTER TABLE projects ADD COLUMN tier text DEFAULT 'free' NOT NULL;
ALTER TABLE projects ADD COLUMN stripe_customer_id text;
ALTER TABLE projects ADD COLUMN stripe_subscription_id text;
