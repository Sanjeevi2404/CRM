import { replyToInstagramComment, sendInstagramDirectMessage } from './meta-graph-api';
import type { InstagramRule } from '@/types';

export interface CommentEvent {
  commentId: string;
  commentText: string;
  commenterUsername: string;
  commenterId: string;
  mediaId?: string;
  permalink?: string;
  instagramBusinessId: string;
}

/**
 * Match a comment text against trigger keywords using the rule's match_type
 */
export function matchesKeywords(
  commentText: string,
  keywords: string[],
  matchType: 'contains' | 'exact' | 'any' = 'contains'
): boolean {
  if (!keywords || keywords.length === 0) return true;
  const normalizedText = commentText.trim().toLowerCase();

  return keywords.some((kw) => {
    const normalizedKw = kw.trim().toLowerCase();
    if (!normalizedKw) return false;

    if (matchType === 'exact') {
      return normalizedText === normalizedKw;
    }
    // 'contains' or 'any'
    return normalizedText.includes(normalizedKw);
  });
}

/**
 * Pick a rotating public reply from the configured options to avoid Instagram spam detection
 */
export function pickRotatingReply(replies: string[]): string {
  if (!replies || replies.length === 0) {
    return 'Sent you a DM! Check your requests 📩';
  }
  const idx = Math.floor(Math.random() * replies.length);
  return replies[idx];
}

/**
 * Process an inbound Instagram comment through the Creator Comment-to-DM engine
 */
export async function processCommentAutomation({
  supabaseAdmin,
  accountId,
  accessToken,
  event,
}: {
  supabaseAdmin: any;
  accountId: string;
  accessToken: string;
  event: CommentEvent;
}) {
  try {
    // 1. Fetch active rules for this account
    const { data: rules, error: rulesErr } = await supabaseAdmin
      .from('instagram_rules')
      .select('*')
      .eq('account_id', accountId)
      .eq('is_active', true);

    if (rulesErr || !rules || rules.length === 0) {
      return { triggered: false, reason: 'No active rules found' };
    }

    // 2. Find first matching rule
    const matchingRule = (rules as InstagramRule[]).find((rule) => {
      // Check target post if specific_post is selected
      if (
        rule.target_type === 'specific_post' &&
        rule.post_id_or_url &&
        event.mediaId &&
        !rule.post_id_or_url.includes(event.mediaId)
      ) {
        return false;
      }
      return matchesKeywords(event.commentText, rule.trigger_keywords, rule.match_type);
    });

    if (!matchingRule) {
      return { triggered: false, reason: 'No rule matched comment text' };
    }

    let publicReplySent = '';
    let dmSent = '';

    // 3. Send Public Reply if configured
    if (matchingRule.public_replies && matchingRule.public_replies.length > 0) {
      publicReplySent = pickRotatingReply(matchingRule.public_replies);
      await replyToInstagramComment({
        commentId: event.commentId,
        replyText: publicReplySent,
        accessToken,
      });
    }

    // 4. Send Instant Private Direct Message
    if (matchingRule.dm_message) {
      dmSent = matchingRule.dm_message;
      await sendInstagramDirectMessage({
        accessToken,
        recipientId: event.commenterId,
        messageText: dmSent,
        buttonText: matchingRule.dm_button_text,
        buttonUrl: matchingRule.dm_button_url,
      });
    }

    // 5. Update Rule hit & dispatched counts
    await supabaseAdmin
      .from('instagram_rules')
      .update({
        hit_count: (matchingRule.hit_count || 0) + 1,
        dispatched_count: (matchingRule.dispatched_count || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', matchingRule.id);

    // 6. Record Execution Log
    await supabaseAdmin.from('instagram_logs').insert({
      account_id: accountId,
      rule_id: matchingRule.id,
      comment_id: event.commentId,
      comment_text: event.commentText,
      commenter_username: event.commenterUsername,
      commenter_id: event.commenterId,
      public_reply_sent: publicReplySent || null,
      dm_sent: dmSent || null,
      status: 'dispatched',
    });

    // 7. Add or update commenter in Instagram Audience
    const triggerSource = `Rule: ${matchingRule.name}`;
    await supabaseAdmin.from('instagram_audience').upsert(
      {
        account_id: accountId,
        username: event.commenterUsername.replace(/^@/, ''),
        trigger_source: triggerSource,
        last_comment_text: event.commentText,
        last_dm_text: dmSent,
        dm_status: 'sent',
        tags: [matchingRule.name],
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'account_id,username' }
    );

    return {
      triggered: true,
      ruleName: matchingRule.name,
      publicReply: publicReplySent,
      dm: dmSent,
    };
  } catch (err: any) {
    console.error('[processCommentAutomation] Error:', err);
    return { triggered: false, error: err.message };
  }
}
