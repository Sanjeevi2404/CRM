import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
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
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const { error: delErr } = await supabase
      .from('instagram_rules')
      .delete()
      .eq('id', id)
      .eq('account_id', profile.account_id)

    if (delErr) {
      console.error('[automations/instagram/rules DELETE] Error:', delErr)
      return NextResponse.json({ error: 'Failed to delete rule' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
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
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const body = await req.json()
    const updates: any = { updated_at: new Date().toISOString() }

    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active
    }
    if (typeof body.name === 'string') {
      updates.name = body.name.trim()
    }
    if (typeof body.dm_message === 'string') {
      updates.dm_message = body.dm_message.trim()
    }

    const { data: updated, error: updateErr } = await supabase
      .from('instagram_rules')
      .update(updates)
      .eq('id', id)
      .eq('account_id', profile.account_id)
      .select()
      .single()

    if (updateErr) {
      console.error('[automations/instagram/rules PATCH] Error:', updateErr)
      return NextResponse.json({ error: 'Failed to update rule' }, { status: 500 })
    }

    return NextResponse.json({ success: true, rule: updated })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
