/**
 * Instagram Graph API Client
 * Meta Graph API v21.0 for Instagram Professional & Creator accounts.
 */

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

export interface SendInstagramMessageParams {
  accessToken: string;
  recipientId: string;
  messageText: string;
  buttonText?: string | null;
  buttonUrl?: string | null;
}

export interface InstagramApiResponse {
  success: boolean;
  messageId?: string;
  recipientId?: string;
  error?: string;
  details?: any;
}

/**
 * Send a Direct Message to an Instagram user via Instagram Messaging API
 */
export async function sendInstagramDirectMessage({
  accessToken,
  recipientId,
  messageText,
  buttonText,
  buttonUrl,
}: SendInstagramMessageParams): Promise<InstagramApiResponse> {
  try {
    let messagePayload: any = { text: messageText };

    // If button text and url are provided, send an interactive generic template
    if (buttonText && buttonUrl) {
      messagePayload = {
        attachment: {
          type: 'template',
          payload: {
            template_type: 'generic',
            elements: [
              {
                title: messageText.slice(0, 80),
                subtitle: 'Tap the button below to continue',
                buttons: [
                  {
                    type: 'web_url',
                    url: buttonUrl,
                    title: buttonText.slice(0, 20),
                  },
                ],
              },
            ],
          },
        },
      };
    }

    const res = await fetch(`${GRAPH_API_BASE}/me/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: messagePayload,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error('[sendInstagramDirectMessage] Meta API Error:', data);
      return {
        success: false,
        error: data.error?.message || 'Failed to send Instagram Direct Message',
        details: data.error,
      };
    }

    return {
      success: true,
      messageId: data.message_id,
      recipientId: data.recipient_id,
    };
  } catch (err: any) {
    console.error('[sendInstagramDirectMessage] Exception:', err);
    return {
      success: false,
      error: err.message || 'Network error communicating with Instagram Graph API',
    };
  }
}

/**
 * Reply publicly to an Instagram post/reel comment
 */
export async function replyToInstagramComment({
  commentId,
  replyText,
  accessToken,
}: {
  commentId: string;
  replyText: string;
  accessToken: string;
}): Promise<InstagramApiResponse> {
  try {
    const res = await fetch(`${GRAPH_API_BASE}/${commentId}/replies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: replyText,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error('[replyToInstagramComment] Meta API Error:', data);
      return {
        success: false,
        error: data.error?.message || 'Failed to reply to comment',
        details: data.error,
      };
    }

    return {
      success: true,
      messageId: data.id,
    };
  } catch (err: any) {
    console.error('[replyToInstagramComment] Exception:', err);
    return {
      success: false,
      error: err.message || 'Network error replying to Instagram comment',
    };
  }
}

/**
 * Fetch Instagram account details using Meta Graph API
 */
export async function getInstagramAccountDetails(
  instagramBusinessId: string,
  accessToken: string
) {
  try {
    const fields = 'id,username,name,profile_picture_url,followers_count';
    const res = await fetch(
      `${GRAPH_API_BASE}/${instagramBusinessId}?fields=${fields}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || 'Failed to fetch Instagram account details');
    }
    return data;
  } catch (err: any) {
    console.error('[getInstagramAccountDetails] Error:', err);
    return null;
  }
}
