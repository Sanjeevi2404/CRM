import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/auth/account'
import { encrypt } from '@/lib/whatsapp/encryption'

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
      return NextResponse.json({ accounts: [] })
    }

    const { data: accounts, error: accErr } = await supabase
      .from('instagram_accounts')
      .select('id, account_id, instagram_business_id, page_id, username, name, profile_picture_url, followers_count, status, is_default, connected_at, created_at')
      .eq('account_id', profile.account_id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (accErr) {
      console.error('[channels/instagram GET] Error:', accErr)
      return NextResponse.json({ error: 'Failed to load Instagram accounts' }, { status: 500 })
    }

    return NextResponse.json({ accounts: accounts || [] })
  } catch (err: any) {
    console.error('[channels/instagram GET] Unexpected error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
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

    const { data: profile } = await supabase
      .from('profiles')
      .select('account_id, role')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!profile?.account_id) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Role check: Admins and Owners can manage channels
    try {
      await requireRole('admin')
    } catch {
      return NextResponse.json(
        { error: 'Only administrators can connect Instagram accounts' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const instagramBusinessId = (body.instagram_business_id || '').trim()
    const accessToken = (body.access_token || '').trim()
    const pageId = (body.page_id || '').trim() || null
    let customUsername = (body.username || '').trim().replace(/^@/, '')
    const isDefault = Boolean(body.is_default)

    if (!instagramBusinessId || !accessToken) {
      return NextResponse.json(
        { error: 'Instagram Business Account ID and Access Token are required' },
        { status: 400 }
      )
    }

    // Validate account against Meta Graph API
    let metaProfile: any = null
    try {
      const graphRes = await fetch(
        `https://graph.facebook.com/v21.0/${instagramBusinessId}?fields=id,username,name,profile_picture_url,followers_count&access_token=${accessToken}`
      )
      const graphData = await graphRes.json()

      if (!graphRes.ok || graphData.error) {
        console.warn('[channels/instagram POST] Meta validation error:', graphData.error)
        // If meta call failed due to permissions or mock token, allow fallback if username provided
        if (!customUsername) {
          return NextResponse.json(
            { error: graphData.error?.message || 'Failed to verify Instagram account with Meta' },
            { status: 400 }
          )
        }
      } else {
        metaProfile = graphData
      }
    } catch (err: any) {
      console.warn('[channels/instagram POST] Meta Graph API unreachable:', err.message)
      if (!customUsername) {
        return NextResponse.json(
          { error: 'Could not reach Meta Graph API to verify account' },
          { status: 502 }
        )
      }
    }

    const finalUsername = metaProfile?.username || customUsername || `ig_${instagramBusinessId.slice(-6)}`
    const finalName = metaProfile?.name || body.name || null
    const finalPic = metaProfile?.profile_picture_url || null
    const followers = metaProfile?.followers_count || 0

    // Encrypt token for database storage
    const encryptedToken = encrypt(accessToken)

    // Check if this is the first account for the tenant
    const { count: existingCount } = await supabase
      .from('instagram_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', profile.account_id)

    const shouldBeDefault = isDefault || (existingCount === 0)

    if (shouldBeDefault) {
      await supabase
        .from('instagram_accounts')
        .update({ is_default: false })
        .eq('account_id', profile.account_id)
    }

    // Upsert into instagram_accounts
    const { data: inserted, error: insertErr } = await supabase
      .from('instagram_accounts')
      .upsert(
        {
          account_id: profile.account_id,
          user_id: user.id,
          instagram_business_id: instagramBusinessId,
          page_id: pageId,
          username: finalUsername,
          name: finalName,
          profile_picture_url: finalPic,
          followers_count: followers,
          access_token: encryptedToken,
          status: 'connected',
          is_default: shouldBeDefault,
          connected_at: new Date().toISOString(),
        },
        { onConflict: 'account_id,instagram_business_id' }
      )
      .select()
      .single()

    if (insertErr) {
      console.error('[channels/instagram POST] Insert error:', insertErr)
      return NextResponse.json({ error: 'Failed to save Instagram account' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      account: {
        id: inserted.id,
        username: inserted.username,
        name: inserted.name,
        profile_picture_url: inserted.profile_picture_url,
        status: inserted.status,
        is_default: inserted.is_default,
      },
    })
  } catch (err: any) {
    console.error('[channels/instagram POST] Error:', err)
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
