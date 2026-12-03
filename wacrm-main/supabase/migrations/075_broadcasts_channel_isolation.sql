-- 075_broadcasts_channel_isolation.sql — Add channel_id and channel_ids to broadcasts
ALTER TABLE public.broadcasts 
  ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.whatsapp_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel_ids TEXT[] DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_broadcasts_channel_id ON public.broadcasts(channel_id);
CREATE INDEX IF NOT EXISTS idx_broadcasts_channel_ids ON public.broadcasts USING GIN (channel_ids);
