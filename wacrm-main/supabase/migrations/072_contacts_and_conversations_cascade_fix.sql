-- ============================================================
-- Migration 072: Ensure safe contact and conversation cascade/set-null
-- Fixes "Failed to delete contact" by making foreign keys cleanly
-- SET NULL or CASCADE instead of blocking on deletion.
-- ============================================================

-- 1. deals
ALTER TABLE deals ALTER COLUMN contact_id DROP NOT NULL;
ALTER TABLE deals ALTER COLUMN conversation_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_contact_id_fkey') THEN
    ALTER TABLE deals DROP CONSTRAINT deals_contact_id_fkey;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_conversation_id_fkey') THEN
    ALTER TABLE deals DROP CONSTRAINT deals_conversation_id_fkey;
  END IF;
END $$;

ALTER TABLE deals
  ADD CONSTRAINT deals_contact_id_fkey
    FOREIGN KEY (contact_id) REFERENCES contacts(id)
    ON DELETE SET NULL;

ALTER TABLE deals
  ADD CONSTRAINT deals_conversation_id_fkey
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE SET NULL;

-- 2. appointments
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'appointments') THEN
    ALTER TABLE appointments ALTER COLUMN contact_id DROP NOT NULL;
    ALTER TABLE appointments ALTER COLUMN conversation_id DROP NOT NULL;
    ALTER TABLE appointments ALTER COLUMN deal_id DROP NOT NULL;

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_contact_id_fkey') THEN
      ALTER TABLE appointments DROP CONSTRAINT appointments_contact_id_fkey;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_conversation_id_fkey') THEN
      ALTER TABLE appointments DROP CONSTRAINT appointments_conversation_id_fkey;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_deal_id_fkey') THEN
      ALTER TABLE appointments DROP CONSTRAINT appointments_deal_id_fkey;
    END IF;

    ALTER TABLE appointments
      ADD CONSTRAINT appointments_contact_id_fkey
        FOREIGN KEY (contact_id) REFERENCES contacts(id)
        ON DELETE SET NULL;

    ALTER TABLE appointments
      ADD CONSTRAINT appointments_conversation_id_fkey
        FOREIGN KEY (conversation_id) REFERENCES conversations(id)
        ON DELETE SET NULL;

    ALTER TABLE appointments
      ADD CONSTRAINT appointments_deal_id_fkey
        FOREIGN KEY (deal_id) REFERENCES deals(id)
        ON DELETE SET NULL;
  END IF;
END $$;

-- 3. broadcast_recipients
ALTER TABLE broadcast_recipients ALTER COLUMN contact_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'broadcast_recipients_contact_id_fkey') THEN
    ALTER TABLE broadcast_recipients DROP CONSTRAINT broadcast_recipients_contact_id_fkey;
  END IF;
END $$;

ALTER TABLE broadcast_recipients
  ADD CONSTRAINT broadcast_recipients_contact_id_fkey
    FOREIGN KEY (contact_id) REFERENCES contacts(id)
    ON DELETE SET NULL;

-- 4. flow_runs
ALTER TABLE flow_runs ALTER COLUMN contact_id DROP NOT NULL;
ALTER TABLE flow_runs ALTER COLUMN conversation_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flow_runs_contact_id_fkey') THEN
    ALTER TABLE flow_runs DROP CONSTRAINT flow_runs_contact_id_fkey;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flow_runs_conversation_id_fkey') THEN
    ALTER TABLE flow_runs DROP CONSTRAINT flow_runs_conversation_id_fkey;
  END IF;
END $$;

ALTER TABLE flow_runs
  ADD CONSTRAINT flow_runs_contact_id_fkey
    FOREIGN KEY (contact_id) REFERENCES contacts(id)
    ON DELETE SET NULL;

ALTER TABLE flow_runs
  ADD CONSTRAINT flow_runs_conversation_id_fkey
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE SET NULL;
