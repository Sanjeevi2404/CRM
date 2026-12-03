-- ============================================================
-- Migration 068: Instagram Professional Accounts & Creator Automations
-- Additive only — no destructive drops.
-- ============================================================

-- 1. Instagram Connected Accounts
CREATE TABLE IF NOT EXISTS instagram_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  instagram_business_id TEXT NOT NULL,
  page_id TEXT,
  username TEXT NOT NULL,
  name TEXT,
  profile_picture_url TEXT,
  followers_count INTEGER DEFAULT 0,
  access_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'expired', 'error')),
  is_default BOOLEAN NOT NULL DEFAULT false,
  connected_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_instagram_accounts_account_ig_id UNIQUE (account_id, instagram_business_id)
);

CREATE INDEX IF NOT EXISTS idx_instagram_accounts_account_id ON instagram_accounts(account_id);
CREATE INDEX IF NOT EXISTS idx_instagram_accounts_ig_id ON instagram_accounts(instagram_business_id);

-- 2. Instagram Creator Automation Rules (Comment-to-DM, Story Mentions, Keywords)
CREATE TABLE IF NOT EXISTS instagram_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  instagram_account_id UUID REFERENCES instagram_accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rule_type TEXT NOT NULL DEFAULT 'comment_to_dm' CHECK (rule_type IN ('comment_to_dm', 'story_mention', 'story_reply', 'keyword_dm')),
  target_type TEXT NOT NULL DEFAULT 'all_posts' CHECK (target_type IN ('all_posts', 'specific_post')),
  post_id_or_url TEXT,
  trigger_keywords TEXT[] DEFAULT '{}',
  match_type TEXT DEFAULT 'contains' CHECK (match_type IN ('contains', 'exact', 'any')),
  public_replies TEXT[] DEFAULT '{}',
  dm_message TEXT NOT NULL,
  dm_button_text TEXT,
  dm_button_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  hit_count INTEGER NOT NULL DEFAULT 0,
  dispatched_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instagram_rules_account_id ON instagram_rules(account_id);
CREATE INDEX IF NOT EXISTS idx_instagram_rules_active ON instagram_rules(account_id, is_active);

-- 3. Instagram Automation Execution Logs
CREATE TABLE IF NOT EXISTS instagram_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  rule_id UUID REFERENCES instagram_rules(id) ON DELETE SET NULL,
  instagram_account_id UUID REFERENCES instagram_accounts(id) ON DELETE SET NULL,
  comment_id TEXT,
  comment_text TEXT,
  commenter_username TEXT,
  commenter_id TEXT,
  public_reply_sent TEXT,
  dm_sent TEXT,
  status TEXT NOT NULL DEFAULT 'dispatched',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instagram_logs_account_id ON instagram_logs(account_id);
CREATE INDEX IF NOT EXISTS idx_instagram_logs_created_at ON instagram_logs(created_at DESC);
