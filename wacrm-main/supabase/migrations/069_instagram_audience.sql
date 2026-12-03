-- ============================================================
-- Migration 069: Instagram Audience for Creator Studio
-- Additive only — strictly separate from WhatsApp phone contacts
-- ============================================================

CREATE TABLE IF NOT EXISTS instagram_audience (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  instagram_account_id UUID REFERENCES instagram_accounts(id) ON DELETE SET NULL,
  username TEXT NOT NULL,
  name TEXT,
  profile_picture_url TEXT,
  followers_count INTEGER DEFAULT 0,
  trigger_source TEXT DEFAULT 'Comment to DM',
  last_comment_text TEXT,
  last_dm_text TEXT,
  dm_status TEXT DEFAULT 'sent' CHECK (dm_status IN ('sent', 'replied', 'qualified', 'customer')),
  tags TEXT[] DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_instagram_audience_account_username UNIQUE (account_id, username)
);

CREATE INDEX IF NOT EXISTS idx_instagram_audience_account_id ON instagram_audience(account_id);
CREATE INDEX IF NOT EXISTS idx_instagram_audience_username ON instagram_audience(account_id, username);
CREATE INDEX IF NOT EXISTS idx_instagram_audience_created_at ON instagram_audience(created_at DESC);
