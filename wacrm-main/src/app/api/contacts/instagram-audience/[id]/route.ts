import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'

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
      return NextResponse.json({ error: 'No active account' }, { status: 400 })
    }

    const body = await req.json()
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }

    if (body.dm_status !== undefined) updates.dm_status = body.dm_status
    if (body.tags !== undefined) updates.tags = body.tags
    if (body.notes !== undefined) updates.notes = body.notes
    if (body.name !== undefined) updates.name = body.name

    const { data: updated, error: updateErr } = await supabase
      .from('instagram_audience')
      .update(updates)
      .eq('id', id)
      .eq('account_id', profile.account_id)
      .select()
      .single()

    if (updateErr) {
      console.error('[contacts/instagram-audience PATCH] Update error:', updateErr)
      return NextResponse.json({ error: updateErr.message || 'Failed to update audience member' }, { status: 500 })
    }

    return NextResponse.json({ member: updated })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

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
      await requireRole('admin')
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

    const { error: deleteErr } = await supabase
      .from('instagram_audience')
      .delete()
      .eq('id', id)
      .eq('account_id', profile.account_id)

    if (deleteErr) {
      console.error('[contacts/instagram-audience DELETE] Error:', deleteErr)
      return NextResponse.json({ error: 'Failed to delete audience member' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
