-- ============================================================
-- Migration 073: Fix conversation last_message_at timestamp
-- Uses the actual WhatsApp message timestamp (receivedAt) instead
-- of the server wall-clock time (NOW()) when a webhook arrives.
-- ============================================================

-- Drop existing signatures first to allow changing argument count
DROP FUNCTION IF EXISTS public.bump_conversation_on_inbound(UUID, TEXT);
DROP FUNCTION IF EXISTS public.bump_conversation_on_inbound(UUID, TEXT, TIMESTAMPTZ);

CREATE OR REPLACE FUNCTION public.bump_conversation_on_inbound(
  p_conversation_id UUID,
  p_last_message_text TEXT,
  p_last_message_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE conversations
  SET unread_count      = COALESCE(unread_count, 0) + 1,
      last_message_text = p_last_message_text,
      last_message_at   = COALESCE(p_last_message_at, NOW()),
      updated_at        = NOW()
  WHERE id = p_conversation_id;
$$;

REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT, TIMESTAMPTZ) FROM anon;
REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT, TIMESTAMPTZ) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT, TIMESTAMPTZ) TO service_role;

-- Repair any out-of-sync last_message_at on conversations using the actual latest message timestamp
UPDATE conversations c
SET last_message_at = m.created_at
FROM (
  SELECT conversation_id, MAX(created_at) as created_at
  FROM messages
  GROUP BY conversation_id
) m
WHERE c.id = m.conversation_id
  AND c.last_message_at IS DISTINCT FROM m.created_at;
