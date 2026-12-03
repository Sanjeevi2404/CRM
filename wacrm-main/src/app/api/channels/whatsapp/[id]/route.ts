import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/account'

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, accountId } = await requireRole('admin')
    const { id } = await params

    // Check if channel exists
    const { data: channel } = await supabase
      .from('whatsapp_channels')
      .select('id, is_default, phone_number_id')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    // Delete the channel
    const { error: delErr } = await supabase
      .from('whatsapp_channels')
      .delete()
      .eq('id', id)
      .eq('account_id', accountId)

    if (delErr) {
      return NextResponse.json({ error: 'Failed to delete channel' }, { status: 500 })
    }

    // If it was default, designate another channel as default
    if (channel.is_default) {
      const { data: remaining } = await supabase
        .from('whatsapp_channels')
        .select('id, phone_number_id, waba_id, access_token')
        .eq('account_id', accountId)
        .order('created_at', { ascending: true })
        .limit(1)

      if (remaining && remaining.length > 0) {
        await supabase
          .from('whatsapp_channels')
          .update({ is_default: true })
          .eq('id', remaining[0].id)

        try {
          await supabase
            .from('whatsapp_config')
            .upsert(
              {
                account_id: accountId,
                phone_number_id: remaining[0].phone_number_id,
                waba_id: remaining[0].waba_id,
                access_token: remaining[0].access_token,
                status: 'connected',
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'account_id' }
            )
        } catch {}
      } else {
        // No remaining channels, mark whatsapp_config disconnected
        try {
          await supabase
            .from('whatsapp_config')
            .update({ status: 'disconnected' })
            .eq('account_id', accountId)
        } catch {}
      }
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[channels/whatsapp/[id] DELETE] Error:', err)
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, accountId } = await requireRole('admin')
    const { id } = await params
    const body = await request.json().catch(() => null)

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    }

    const { data: channel } = await supabase
      .from('whatsapp_channels')
      .select('*')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }

    if (typeof body.channel_name === 'string' && body.channel_name.trim()) {
      updates.channel_name = body.channel_name.trim()
    }

    if (body.is_default === true) {
      // Unset previous defaults
      await supabase
        .from('whatsapp_channels')
        .update({ is_default: false })
        .eq('account_id', accountId)

      updates.is_default = true

      // Sync to whatsapp_config
      try {
        await supabase
          .from('whatsapp_config')
          .upsert(
            {
              account_id: accountId,
              phone_number_id: channel.phone_number_id,
              waba_id: channel.waba_id,
              access_token: channel.access_token,
              status: 'connected',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'account_id' }
          )
      } catch {}
    }

    const { data: updated, error: upErr } = await supabase
      .from('whatsapp_channels')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle()

    if (upErr) {
      return NextResponse.json({ error: 'Failed to update channel' }, { status: 500 })
    }

    return NextResponse.json({ success: true, channel: updated })
  } catch (err: any) {
    console.error('[channels/whatsapp/[id] PATCH] Error:', err)
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 })
  }
}
