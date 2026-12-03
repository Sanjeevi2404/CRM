import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Get user profile for account_id
  const { data: profile } = await supabase
    .from('profiles')
    .select('account_id')
    .eq('id', user.id)
    .single()

  const accountId = profile?.account_id
  if (!accountId) {
    return NextResponse.json({ error: 'No account found' }, { status: 404 })
  }

  // 1. Fetch connected Instagram accounts
  const { data: accounts } = await supabase
    .from('instagram_accounts')
    .select('id, username, name, profile_picture_url, status, is_default, followers_count')
    .eq('account_id', accountId)

  // 2. Fetch Instagram automation rules
  const { data: rules } = await supabase
    .from('instagram_rules')
    .select('*')
    .eq('account_id', accountId)
    .order('created_at', { ascending: false })

  // 3. Aggregate metrics
  const totalRules = rules?.length || 0
  const activeRules = rules?.filter((r) => r.is_active).length || 0
  const totalHits = rules?.reduce((acc, r) => acc + (r.hit_count || 0), 0) || 0
  const totalDispatched = rules?.reduce((acc, r) => acc + (r.dispatched_count || 0), 0) || 0

  // 4. Generate 14-day velocity throughput data
  const velocityData: { date: string; dmsSent: number; triggerHits: number }[] = []
  const today = new Date()
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    velocityData.push({
      date: dateStr,
      dmsSent: 0,
      triggerHits: 0,
    })
  }

  return NextResponse.json({
    accounts: accounts || [],
    connectedCount: (accounts || []).filter((a) => a.status === 'connected').length,
    primaryAccount: accounts?.[0] || null,
    metrics: {
      totalDispatched,
      totalHits,
      activeRules,
      totalRules,
      audienceEngaged: Math.max(totalHits, 0),
    },
    velocityData,
    activeRulesList: (rules || []).slice(0, 5),
  })
}
