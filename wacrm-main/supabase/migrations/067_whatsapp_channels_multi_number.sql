-- ============================================================
-- 067_whatsapp_channels_multi_number.sql
-- Multi-number WhatsApp channel architecture (additive)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.whatsapp_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  user_id UUID,
  channel_name TEXT,
  phone_number_id TEXT NOT NULL,
  waba_id TEXT NOT NULL,
  display_phone_number TEXT,
  verified_name TEXT,
  quality_rating TEXT DEFAULT 'UNKNOWN',
  messaging_limit_tier TEXT,
  access_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected',
  is_default BOOLEAN NOT NULL DEFAULT false,
  source TEXT DEFAULT 'manual', -- 'embedded_signup' | 'manual' | 'business_app'
  connected_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT whatsapp_channels_account_phone_unique UNIQUE(account_id, phone_number_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_account_id ON public.whatsapp_channels(account_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_phone_number_id ON public.whatsapp_channels(phone_number_id);

-- Additive channel columns on conversations
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.whatsapp_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel_type TEXT DEFAULT 'whatsapp',
  ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

CREATE INDEX IF NOT EXISTS idx_conversations_channel_id ON public.conversations(channel_id);
CREATE INDEX IF NOT EXISTS idx_conversations_phone_number_id ON public.conversations(phone_number_id);

-- Backfill from existing whatsapp_config
INSERT INTO public.whatsapp_channels (
  account_id,
  user_id,
  channel_name,
  phone_number_id,
  waba_id,
  access_token,
  status,
  is_default,
  source,
  connected_at
)
SELECT
  wc.account_id,
  wc.user_id,
  COALESCE('WhatsApp ' || SUBSTRING(wc.phone_number_id FROM 1 FOR 6), 'WhatsApp Primary'),
  wc.phone_number_id,
  wc.waba_id,
  wc.access_token,
  COALESCE(wc.status, 'connected'),
  true,
  'manual',
  COALESCE(wc.connected_at, now())
FROM public.whatsapp_config wc
WHERE wc.account_id IS NOT NULL AND wc.phone_number_id IS NOT NULL
ON CONFLICT (account_id, phone_number_id) DO NOTHING;

-- Backfill existing conversations with channel_id and phone_number_id
UPDATE public.conversations c
SET
  channel_id = ch.id,
  phone_number_id = ch.phone_number_id
FROM public.whatsapp_channels ch
WHERE c.account_id = ch.account_id AND ch.is_default = true AND c.channel_id IS NULL;
