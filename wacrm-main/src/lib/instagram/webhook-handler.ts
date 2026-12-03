import crypto from 'crypto';

/**
 * Verify HMAC-SHA256 signature for incoming Instagram Webhook
 */
export function verifyInstagramWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret?: string
): boolean {
  const secret = appSecret || process.env.META_APP_SECRET;
  if (!secret) {
    // If no secret configured in local dev, allow
    return true;
  }
  if (!signatureHeader) {
    return false;
  }

  const [method, signature] = signatureHeader.split('=');
  if (method !== 'sha256' || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signature, 'utf-8'),
    Buffer.from(expected, 'utf-8')
  );
}

export interface InboundInstagramChange {
  field: string;
  value: {
    id?: string;
    text?: string;
    from?: {
      id: string;
      username: string;
    };
    media?: {
      id: string;
      media_product_type?: string;
    };
    message?: {
      mid: string;
      text: string;
    };
    sender?: {
      id: string;
    };
    recipient?: {
      id: string;
    };
  };
}

/**
 * Parse an incoming Meta Instagram webhook body
 */
export function parseInstagramWebhookPayload(body: any): {
  isInstagram: boolean;
  comments: Array<{
    commentId: string;
    text: string;
    fromUsername: string;
    fromId: string;
    mediaId?: string;
    instagramBusinessId: string;
  }>;
  messages: Array<{
    messageId: string;
    text: string;
    senderId: string;
    recipientId: string;
  }>;
} {
  const result = {
    isInstagram: body?.object === 'instagram',
    comments: [] as any[],
    messages: [] as any[],
  };

  if (!result.isInstagram || !Array.isArray(body?.entry)) {
    return result;
  }

  for (const entry of body.entry) {
    const instagramBusinessId = entry.id;

    // Handle comments or feed changes
    if (Array.isArray(entry.changes)) {
      for (const change of entry.changes) {
        if (change.field === 'comments' && change.value) {
          const val = change.value;
          result.comments.push({
            commentId: val.id,
            text: val.text || '',
            fromUsername: val.from?.username || '',
            fromId: val.from?.id || '',
            mediaId: val.media?.id,
            instagramBusinessId,
          });
        }
      }
    }

    // Handle incoming DMs (messaging changes)
    if (Array.isArray(entry.messaging)) {
      for (const msg of entry.messaging) {
        if (msg.message && msg.message.text) {
          result.messages.push({
            messageId: msg.message.mid,
            text: msg.message.text,
            senderId: msg.sender?.id,
            recipientId: msg.recipient?.id,
          });
        }
      }
    }
  }

  return result;
}
