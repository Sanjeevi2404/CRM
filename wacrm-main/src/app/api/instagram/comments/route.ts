import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/account';
import { replyToInstagramComment } from '@/lib/instagram/meta-graph-api';

/**
 * Reply publicly to an Instagram post or reel comment
 * POST /api/instagram/comments
 */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
      await requireRole('agent');
    } catch {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('account_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!profile?.account_id) {
      return NextResponse.json({ error: 'No active account' }, { status: 400 });
    }

    const body = await req.json();
    const { comment_id, reply_text, instagram_account_id } = body;

    if (!comment_id || !reply_text) {
      return NextResponse.json(
        { error: 'comment_id and reply_text are required' },
        { status: 400 }
      );
    }

    // Get active Instagram account access token
    let query = supabase
      .from('instagram_accounts')
      .select('*')
      .eq('account_id', profile.account_id)
      .eq('status', 'connected');

    if (instagram_account_id) {
      query = query.eq('id', instagram_account_id);
    } else {
      query = query.order('is_default', { ascending: false });
    }

    const { data: igAccount, error: accErr } = await query.limit(1).maybeSingle();

    if (accErr || !igAccount?.access_token) {
      return NextResponse.json(
        { error: 'No connected Instagram account found with active access token' },
        { status: 400 }
      );
    }

    const result = await replyToInstagramComment({
      commentId: comment_id,
      replyText: reply_text,
      accessToken: igAccount.access_token,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error, details: result.details }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      commentId: comment_id,
      replyId: result.messageId,
    });
  } catch (err: any) {
    console.error('[instagram/comments POST] Error:', err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
