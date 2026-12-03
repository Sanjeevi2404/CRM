-- ============================================================
-- 074_departments_and_teams.sql
-- Multi-Department & Team Isolation Architecture
-- ============================================================

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#10b981',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT departments_account_name_unique UNIQUE(account_id, name)
);

CREATE INDEX IF NOT EXISTS idx_departments_account_id ON public.departments(account_id);

-- 2. Department Members Table
CREATE TABLE IF NOT EXISTS public.department_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'agent' CHECK (role IN ('lead', 'agent')),
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT department_user_unique UNIQUE(department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_department_members_dept ON public.department_members(department_id);
CREATE INDEX IF NOT EXISTS idx_department_members_user ON public.department_members(user_id);
CREATE INDEX IF NOT EXISTS idx_department_members_account ON public.department_members(account_id);

-- 3. Add department_id to Channels, Conversations, Flows, Broadcasts, Pipelines, Automations
ALTER TABLE public.whatsapp_channels
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

ALTER TABLE public.flows
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.whatsapp_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel_ids TEXT[] DEFAULT '{}'::text[];

ALTER TABLE public.broadcasts
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

ALTER TABLE public.pipelines
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

ALTER TABLE public.automations
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_department_id ON public.whatsapp_channels(department_id);
CREATE INDEX IF NOT EXISTS idx_conversations_department_id ON public.conversations(department_id);
CREATE INDEX IF NOT EXISTS idx_flows_department_id ON public.flows(department_id);
CREATE INDEX IF NOT EXISTS idx_flows_channel_id ON public.flows(channel_id);
CREATE INDEX IF NOT EXISTS idx_broadcasts_department_id ON public.broadcasts(department_id);
CREATE INDEX IF NOT EXISTS idx_pipelines_department_id ON public.pipelines(department_id);

-- 4. Enable RLS
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_members ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'departments' AND policyname = 'departments_account_member') THEN
    CREATE POLICY departments_account_member ON public.departments
      FOR ALL USING (is_account_member(account_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'department_members' AND policyname = 'department_members_account_member') THEN
    CREATE POLICY department_members_account_member ON public.department_members
      FOR ALL USING (is_account_member(account_id));
  END IF;
END $$;

-- 5. Auto-seed initial "Sales" and "Support" departments for all existing accounts
DO $$
DECLARE
  acc RECORD;
  sales_id UUID;
  support_id UUID;
  ch RECORD;
  ch_idx INT;
BEGIN
  FOR acc IN SELECT id FROM public.accounts LOOP
    -- Create Sales department if it doesn't exist
    SELECT id INTO sales_id FROM public.departments WHERE account_id = acc.id AND name = 'Sales';
    IF sales_id IS NULL THEN
      INSERT INTO public.departments (account_id, name, description, color)
      VALUES (acc.id, 'Sales', 'Sales, inbound lead qualification, and inquiries', '#10b981')
      RETURNING id INTO sales_id;
    END IF;

    -- Create Support department if it doesn't exist
    SELECT id INTO support_id FROM public.departments WHERE account_id = acc.id AND name = 'Support';
    IF support_id IS NULL THEN
      INSERT INTO public.departments (account_id, name, description, color)
      VALUES (acc.id, 'Support', 'Customer service, troubleshooting, and tickets', '#3b82f6')
      RETURNING id INTO support_id;
    END IF;

    -- Assign account owner/admins to both departments
    INSERT INTO public.department_members (account_id, department_id, user_id, role)
    SELECT p.account_id, sales_id, p.user_id, 'lead'
    FROM public.profiles p
    WHERE p.account_id = acc.id AND p.account_role IN ('owner', 'admin')
    ON CONFLICT (department_id, user_id) DO NOTHING;

    INSERT INTO public.department_members (account_id, department_id, user_id, role)
    SELECT p.account_id, support_id, p.user_id, 'lead'
    FROM public.profiles p
    WHERE p.account_id = acc.id AND p.account_role IN ('owner', 'admin')
    ON CONFLICT (department_id, user_id) DO NOTHING;

    -- Assign channels: primary/default or 1st channel -> Sales, 2nd channel -> Support
    ch_idx := 0;
    FOR ch IN SELECT id, is_default FROM public.whatsapp_channels WHERE account_id = acc.id ORDER BY is_default DESC, created_at ASC LOOP
      IF ch_idx = 0 THEN
        UPDATE public.whatsapp_channels SET department_id = sales_id WHERE id = ch.id AND department_id IS NULL;
      ELSE
        UPDATE public.whatsapp_channels SET department_id = support_id WHERE id = ch.id AND department_id IS NULL;
      END IF;
      ch_idx := ch_idx + 1;
    END LOOP;

    -- Backfill conversations department_id from channel's department_id
    UPDATE public.conversations c
    SET department_id = wc.department_id
    FROM public.whatsapp_channels wc
    WHERE c.channel_id = wc.id AND c.department_id IS NULL AND wc.department_id IS NOT NULL;

  END LOOP;
END $$;
