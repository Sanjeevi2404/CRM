-- Scope active flow runs per conversation instead of whole contact
-- Allows a single contact to participate in separate flow runs across multiple connected WhatsApp numbers simultaneously.

DROP INDEX IF EXISTS idx_one_active_run_per_contact;

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_run_per_conversation
  ON flow_runs(account_id, contact_id, conversation_id)
  WHERE status = 'active';
