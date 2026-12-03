import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()

    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('account_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!profile?.account_id) {
      return NextResponse.json({ rules: [] })
    }

    const { data: rules, error: rulesErr } = await supabase
      .from('instagram_rules')
      .select('*')
      .eq('account_id', profile.account_id)
      .order('created_at', { ascending: false })

    if (rulesErr) {
      console.error('[automations/instagram/rules GET] Error:', rulesErr)
      return NextResponse.json({ error: 'Failed to load rules' }, { status: 500 })
    }

    return NextResponse.json({ rules: rules || [] })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()

    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
      await requireRole('agent')
    } catch {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('account_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!profile?.account_id) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 })
    }

    const body = await req.json()
    const name = (body.name || '').trim()
    const ruleType = body.rule_type || 'comment_to_dm'
    const targetType = body.target_type || 'all_posts'
    const postIdOrUrl = body.post_id_or_url?.trim() || null
    const triggerKeywords = Array.isArray(body.trigger_keywords)
      ? body.trigger_keywords.map((k: string) => k.trim().toUpperCase()).filter(Boolean)
      : []
    const matchType = body.match_type || 'contains'
    const publicReplies = Array.isArray(body.public_replies)
      ? body.public_replies.map((r: string) => r.trim()).filter(Boolean)
      : []
    const dmMessage = (body.dm_message || '').trim()
    const dmButtonText = body.dm_button_text?.trim() || null
    const dmButtonUrl = body.dm_button_url?.trim() || null
    const instagramAccountId = body.instagram_account_id || null

    if (!name || !dmMessage) {
      return NextResponse.json(
        { error: 'Rule name and private DM message are required.' },
        { status: 400 }
      )
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('instagram_rules')
      .insert({
        account_id: profile.account_id,
        instagram_account_id: instagramAccountId,
        name,
        rule_type: ruleType,
        target_type: targetType,
        post_id_or_url: postIdOrUrl,
        trigger_keywords: triggerKeywords,
        match_type: matchType,
        public_replies: publicReplies,
        dm_message: dmMessage,
        dm_button_text: dmButtonText,
        dm_button_url: dmButtonUrl,
        is_active: true,
        hit_count: 0,
        dispatched_count: 0,
      })
      .select()
      .single()

    if (insertErr) {
      console.error('[automations/instagram/rules POST] Error:', insertErr)
      return NextResponse.json({ error: 'Failed to create rule' }, { status: 500 })
    }

    return NextResponse.json({ success: true, rule: inserted })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
