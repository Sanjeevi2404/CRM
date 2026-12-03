import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'

export async function GET(req: Request) {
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
      return NextResponse.json({ audience: [], total: 0 })
    }

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')?.trim()
    const status = searchParams.get('status')?.trim()

    let query = supabase
      .from('instagram_audience')
      .select('*', { count: 'exact' })
      .eq('account_id', profile.account_id)
      .order('created_at', { ascending: false })

    if (status && status !== 'all') {
      query = query.eq('dm_status', status)
    }

    if (search) {
      const term = `%${search}%`
      query = query.or(`username.ilike.${term},name.ilike.${term},trigger_source.ilike.${term},last_comment_text.ilike.${term}`)
    }

    const { data, count, error } = await query

    if (error) {
      console.error('[contacts/instagram-audience GET] Error:', error)
      return NextResponse.json({ error: 'Failed to load Instagram audience' }, { status: 500 })
    }

    return NextResponse.json({
      audience: data || [],
      total: count ?? (data?.length || 0),
    })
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
      return NextResponse.json({ error: 'No active account' }, { status: 400 })
    }

    const body = await req.json()
    const rawUsername = (body.username || '').replace(/^@/, '').trim()
    if (!rawUsername) {
      return NextResponse.json({ error: 'Instagram @username is required' }, { status: 400 })
    }

    const { data: newMember, error: insertErr } = await supabase
      .from('instagram_audience')
      .insert({
        account_id: profile.account_id,
        username: rawUsername,
        name: body.name?.trim() || null,
        followers_count: Number(body.followers_count) || 0,
        trigger_source: body.trigger_source?.trim() || 'Manual Add',
        last_comment_text: body.last_comment_text?.trim() || null,
        last_dm_text: body.last_dm_text?.trim() || null,
        dm_status: body.dm_status || 'sent',
        tags: Array.isArray(body.tags) ? body.tags : [],
        notes: body.notes?.trim() || null,
      })
      .select()
      .single()

    if (insertErr) {
      console.error('[contacts/instagram-audience POST] Insert error:', insertErr)
      return NextResponse.json({ error: insertErr.message || 'Failed to save Instagram audience member' }, { status: 500 })
    }

    return NextResponse.json({ member: newMember }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
