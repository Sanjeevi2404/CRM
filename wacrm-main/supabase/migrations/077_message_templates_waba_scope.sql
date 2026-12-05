-- ============================================================
-- 077_message_templates_waba_scope.sql
-- Scope WhatsApp message templates per WABA (`waba_id`) so each
-- connected WhatsApp number only displays and sends templates
-- approved on its own Meta WhatsApp Business Account.
-- ============================================================

ALTER TABLE public.message_templates
  ADD COLUMN IF NOT EXISTS waba_id TEXT;

-- Drop legacy single-user uniqueness so different WABAs in the same account
-- can each hold their own copy of standard templates (e.g. hello_world).
DROP INDEX IF EXISTS public.message_templates_user_name_language_key;

CREATE INDEX IF NOT EXISTS idx_message_templates_waba
  ON public.message_templates (account_id, waba_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_message_templates_account_waba_name_lang
  ON public.message_templates (account_id, COALESCE(waba_id, ''), name, COALESCE(language, ''));
