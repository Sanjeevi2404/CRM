import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'
import { encrypt, decrypt } from '@/lib/whatsapp/encryption'
import { verifyPhoneNumber, subscribeWabaToApp } from '@/lib/whatsapp/meta-api'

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
      return NextResponse.json({ channels: [] })
    }

    const { data: channels, error: chErr } = await supabase
      .from('whatsapp_channels')
      .select('*')
      .eq('account_id', profile.account_id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (chErr) {
      console.error('[channels/whatsapp GET] Error fetching channels:', chErr)
      return NextResponse.json({ error: 'Failed to load channels' }, { status: 500 })
    }

    // Query template counts per WABA for the account
    const { data: templateRows } = await supabase
      .from('message_templates')
      .select('id, waba_id, status')
      .eq('account_id', profile.account_id)

    const countByWaba = new Map<string, number>()
    let fallbackCount = 0
    for (const row of (templateRows ?? []) as Array<{ waba_id?: string | null; status?: string | null }>) {
      if (row.waba_id) {
        countByWaba.set(row.waba_id, (countByWaba.get(row.waba_id) ?? 0) + 1)
      } else {
        fallbackCount++
      }
    }

    // Strip out encrypted access_token before sending to frontend
    const safeChannels = (channels || []).map((ch: any) => ({
      id: ch.id,
      account_id: ch.account_id,
      channel_name: ch.channel_name || ch.verified_name || 'WhatsApp',
      phone_number_id: ch.phone_number_id,
      waba_id: ch.waba_id,
      display_phone_number: ch.display_phone_number || ch.phone_number_id,
      verified_name: ch.verified_name,
      quality_rating: ch.quality_rating || 'UNKNOWN',
      messaging_limit_tier: ch.messaging_limit_tier,
      status: ch.status || 'connected',
      is_default: !!ch.is_default,
      source: ch.source || 'manual',
      department_id: ch.department_id ?? null,
      connected_at: ch.connected_at,
      created_at: ch.created_at,
      templates_count: ch.waba_id ? (countByWaba.get(ch.waba_id) ?? 0) : fallbackCount,
    }))

    return NextResponse.json({ channels: safeChannels })
  } catch (err: any) {
    console.error('[channels/whatsapp GET] Unexpected error:', err)
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    let accessToken = ''
    let phoneNumberId = (body.phone_number_id || '').trim()
    let wabaId = (body.waba_id || '').trim()
    const source = body.source === 'embedded_signup' ? 'embedded_signup' : 'manual'
    let channelName = (body.channel_name || '').trim()

    // 1. Meta Embedded Signup code exchange
    if (source === 'embedded_signup') {
      const code = (body.code || '').trim()
      if (!code) {
        return NextResponse.json({ error: 'Embedded signup authorization code is required' }, { status: 400 })
      }

      const appId = process.env.NEXT_PUBLIC_META_APP_ID
      const appSecret = process.env.META_APP_SECRET
      if (!appId || !appSecret) {
        return NextResponse.json({ error: 'Meta App ID and Secret must be configured in environment' }, { status: 500 })
      }

      const tokenRes = await fetch(
        `https://graph.facebook.com/v21.0/oauth/access_token?client_id=${appId}&client_secret=${appSecret}&code=${code}`
      )
      const tokenData = await tokenRes.json().catch(() => ({}))

      if (tokenData.error || !tokenData.access_token) {
        console.error('[channels/whatsapp] OAuth code exchange failed:', tokenData)
        return NextResponse.json(
          { error: tokenData.error?.message || 'Failed to exchange Meta authorization code' },
          { status: 400 }
        )
      }
      accessToken = tokenData.access_token
    } else {
      // 2. Manual configuration
      accessToken = (body.access_token || '').trim()
      if (!phoneNumberId || !wabaId || !accessToken) {
        return NextResponse.json(
          { error: 'Phone Number ID, WABA ID, and Access Token are required' },
          { status: 400 }
        )
      }
    }

    // 3. Verify phone number and fetch info from Meta
    let verifiedName: string | undefined
    let displayPhoneNumber: string | undefined
    let qualityRating: string | undefined

    try {
      const phoneInfo = await verifyPhoneNumber({ phoneNumberId, accessToken })
      displayPhoneNumber = phoneInfo.display_phone_number
      verifiedName = phoneInfo.verified_name
      qualityRating = phoneInfo.quality_rating
    } catch (metaErr: any) {
      console.warn('[channels/whatsapp] verifyPhoneNumber check warning:', metaErr.message)
      // Allow saving even if Meta rate-limited or offline, or return error
      if (!displayPhoneNumber) {
        displayPhoneNumber = phoneNumberId
      }
    }

    // 4. Auto-subscribe WABA to our webhook app
    try {
      await subscribeWabaToApp({ wabaId, accessToken })
    } catch (subErr: any) {
      console.warn('[channels/whatsapp] WABA webhook subscription warning:', subErr.message)
    }

    // 5. Check if this is the first channel
    const { data: existingList } = await supabase
      .from('whatsapp_channels')
      .select('id, is_default')
      .eq('account_id', accountId)

    const isFirst = !existingList || existingList.length === 0
    const isDefault = isFirst || body.is_default === true

    if (isDefault && existingList && existingList.length > 0) {
      // Clear previous default
      await supabase
        .from('whatsapp_channels')
        .update({ is_default: false })
        .eq('account_id', accountId)
    }

    const encryptedToken = encrypt(accessToken)
    const finalChannelName = channelName || verifiedName || `WhatsApp ${displayPhoneNumber || phoneNumberId}`

    const { data: inserted, error: insErr } = await supabase
      .from('whatsapp_channels')
      .upsert(
        {
          account_id: accountId,
          user_id: userId,
          channel_name: finalChannelName,
          phone_number_id: phoneNumberId,
          waba_id: wabaId,
          display_phone_number: displayPhoneNumber,
          verified_name: verifiedName,
          quality_rating: qualityRating || 'UNKNOWN',
          access_token: encryptedToken,
          status: 'connected',
          is_default: isDefault,
          source: source,
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'account_id, phone_number_id' }
      )
      .select()
      .maybeSingle()

    if (insErr) {
      console.error('[channels/whatsapp POST] Insert error:', insErr)
      return NextResponse.json({ error: 'Failed to save WhatsApp channel' }, { status: 500 })
    }

    // Also synchronize default number to whatsapp_config for backward compatibility
    if (isDefault) {
      try {
        await supabase
          .from('whatsapp_config')
          .upsert(
            {
              account_id: accountId,
              user_id: userId,
              phone_number_id: phoneNumberId,
              waba_id: wabaId,
              access_token: encryptedToken,
              status: 'connected',
              connected_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'account_id' }
          )
      } catch (syncErr) {
        console.warn('[channels/whatsapp] sync to whatsapp_config failed:', syncErr)
      }
    }

    return NextResponse.json({
      success: true,
      channel: {
        id: inserted?.id,
        channel_name: finalChannelName,
        phone_number_id: phoneNumberId,
        waba_id: wabaId,
        display_phone_number: displayPhoneNumber,
        verified_name: verifiedName,
        quality_rating: qualityRating || 'UNKNOWN',
        is_default: isDefault,
        status: 'connected',
      },
    })
  } catch (err: any) {
    console.error('[channels/whatsapp POST] Error:', err)
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 })
  }
}
