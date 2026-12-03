-- ============================================================
-- Migration 066: Allow contact & conversation deletion by setting
-- deals.conversation_id to NULL on delete.
--
-- Migration 004 updated deals.contact_id to ON DELETE SET NULL,
-- but deals.conversation_id still used Postgres default NO ACTION.
-- When a contact is deleted, conversations is deleted via CASCADE,
-- which was blocked with:
--   ERROR 23503: update or delete on table "conversations" violates
--   foreign key constraint "deals_conversation_id_fkey" on table "deals"
--
-- Adding ON DELETE SET NULL allows conversations (and contacts)
-- to be deleted cleanly while preserving historical deal records.
-- ============================================================

ALTER TABLE deals
  ALTER COLUMN conversation_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'deals_conversation_id_fkey'
      AND conrelid = 'deals'::regclass
  ) THEN
    ALTER TABLE deals
      DROP CONSTRAINT deals_conversation_id_fkey;
  END IF;
END $$;

ALTER TABLE deals
  ADD CONSTRAINT deals_conversation_id_fkey
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE SET NULL;
