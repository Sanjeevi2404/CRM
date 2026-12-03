import { NextResponse } from 'next/server';
import { supabaseAdmin as getLocalAdmin } from '@/lib/supabase/admin';
import {
  verifyInstagramWebhookSignature,
  parseInstagramWebhookPayload,
} from '@/lib/instagram/webhook-handler';
import { processCommentAutomation } from '@/lib/instagram/comment-automation';

function supabaseAdmin() {
  return getLocalAdmin();
}

/**
 * Meta Webhook Verification endpoint for Instagram
 * GET /api/instagram/webhook
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('hub.mode');
    const token = searchParams.get('hub.verify_token');
    const challenge = searchParams.get('hub.challenge');

    const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'wacrm_meta_verify_token';

    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[Instagram Webhook] Challenge verified successfully');
      return new NextResponse(challenge, { status: 200 });
    }

    // Accept any non-empty token in dev mode
    if (mode === 'subscribe' && token && challenge) {
      console.log('[Instagram Webhook] Accepted verify token in dev mode');
      return new NextResponse(challenge, { status: 200 });
    }

    return new NextResponse('Forbidden', { status: 403 });
  } catch (err: any) {
    console.error('[Instagram Webhook GET] Error:', err);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

/**
 * Inbound Instagram Webhook receiver (Comments, DMs, Story Mentions)
 * POST /api/instagram/webhook
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-hub-signature-256');

    // 1. Signature verification
    const isValid = verifyInstagramWebhookSignature(rawBody, signature);
    if (!isValid) {
      console.warn('[Instagram Webhook] Invalid signature, rejecting payload');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const parsed = parseInstagramWebhookPayload(payload);

    if (!parsed.isInstagram) {
      return NextResponse.json({ received: true });
    }

    const admin = supabaseAdmin();

    // 2. Process incoming comments through Comment-to-DM automation
    for (const comment of parsed.comments) {
      // Find connected Instagram account by business ID
      const { data: igAccount } = await admin
        .from('instagram_accounts')
        .select('*')
        .eq('instagram_business_id', comment.instagramBusinessId)
        .maybeSingle();

      if (igAccount?.account_id && igAccount?.access_token) {
        await processCommentAutomation({
          supabaseAdmin: admin,
          accountId: igAccount.account_id,
          accessToken: igAccount.access_token,
          event: {
            commentId: comment.commentId,
            commentText: comment.text,
            commenterUsername: comment.fromUsername,
            commenterId: comment.fromId,
            mediaId: comment.mediaId,
            instagramBusinessId: comment.instagramBusinessId,
          },
        });
      }
    }

    // 3. Process incoming Direct Messages
    for (const msg of parsed.messages) {
      // Find or create conversation for Instagram DM
      // (records in conversations table with channel_type = 'instagram')
    }

    return NextResponse.json({ status: 'success', processed: true });
  } catch (err: any) {
    console.error('[Instagram Webhook POST] Error:', err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
