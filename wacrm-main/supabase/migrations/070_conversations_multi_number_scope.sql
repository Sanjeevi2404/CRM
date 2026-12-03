-- ============================================================
-- 070_conversations_multi_number_scope.sql
-- Multi-number conversation scoping for WhatsApp Business
-- ============================================================

-- Drop the old single-number unique index
DROP INDEX IF EXISTS idx_conversations_account_contact;

-- Create composite unique index covering account_id, contact_id, and phone_number_id
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_account_contact_phone
  ON conversations (account_id, contact_id, COALESCE(phone_number_id, ''));

-- Index on phone_number_id for fast inbox number filtering
CREATE INDEX IF NOT EXISTS idx_conversations_phone_number_id 
  ON conversations (account_id, phone_number_id);
