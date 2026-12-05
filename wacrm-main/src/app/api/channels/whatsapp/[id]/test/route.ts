import { NextResponse } from 'next/server'
import {
  ForbiddenError,
  UnauthorizedError,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account'
import { decrypt } from '@/lib/whatsapp/encryption'
import { getSubscribedApps, verifyPhoneNumber } from '@/lib/whatsapp/meta-api'
import { explainMetaError } from '@/lib/whatsapp/meta-error-explain'

/**
 * POST /api/channels/whatsapp/[id]/test
 *
 * Decrypts the channel's stored access token, pings Meta's Graph API
 * to verify the phone number is reachable, checks WABA app
 * subscription, and updates `whatsapp_channels.status` accordingly.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, accountId } = await requireRole('admin')
    const { id } = await params

    const { data: channel, error: chErr } = await supabase
      .from('whatsapp_channels')
      .select('id, phone_number_id, waba_id, access_token, verified_name, display_phone_number, status')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()

    if (chErr) {
      return NextResponse.json({ error: 'Failed to load channel' }, { status: 500 })
    }

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    let accessToken: string
    try {
      accessToken = decrypt(channel.access_token)
    } catch {
      return NextResponse.json({
        connected: false,
        error: 'Stored access token could not be decrypted. Please update the access token.',
      })
    }

    try {
      const phoneInfo = await verifyPhoneNumber({
        phoneNumberId: channel.phone_number_id,
        accessToken,
      })

      let wabaSubscribed: boolean | null = null
      if (channel.waba_id) {
        try {
          const apps = await getSubscribedApps({
            wabaId: channel.waba_id,
            accessToken,
          })
          wabaSubscribed = apps.length > 0
        } catch {
          wabaSubscribed = null
        }
      }

      await supabase
        .from('whatsapp_channels')
        .update({
          status: 'connected',
          verified_name: phoneInfo.verified_name || channel.verified_name,
          display_phone_number: phoneInfo.display_phone_number || channel.display_phone_number,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('account_id', accountId)

      return NextResponse.json({
        connected: true,
        verified_name: phoneInfo.verified_name || channel.verified_name,
        display_phone_number: phoneInfo.display_phone_number || channel.display_phone_number,
        waba_subscribed: wabaSubscribed,
      })
    } catch (err) {
      const explained = explainMetaError(err, 'verify_number', {
        phoneNumberId: channel.phone_number_id,
        wabaId: channel.waba_id,
      })

      await supabase
        .from('whatsapp_channels')
        .update({
          status: 'failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('account_id', accountId)

      return NextResponse.json({
        connected: false,
        error: explained.summary,
        meta: {
          code: explained.code,
          subcode: explained.subcode,
          fbtrace_id: explained.fbtraceId,
        },
      })
    }
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
      return toErrorResponse(error)
    }
    console.error('[channels/whatsapp/[id]/test POST] Error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal Server Error' },
      { status: 500 }
    )
  }
}
