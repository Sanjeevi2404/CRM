import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { deleteContactSafely } from '@/lib/contacts/contact-delete';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await request.json().catch(() => ({}));
    const ids = Array.isArray(body?.ids) ? (body.ids as string[]) : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: 'No contact IDs provided' }, { status: 400 });
    }

    let deletedCount = 0;
    for (const id of ids) {
      if (typeof id === 'string' && id.trim()) {
        const ok = await deleteContactSafely(id.trim(), ctx.accountId);
        if (ok) deletedCount++;
      }
    }

    return NextResponse.json({ ok: true, success: true, count: deletedCount });
  } catch (error) {
    console.error('[POST /api/contacts/bulk-delete] error:', error);
    return toErrorResponse(error);
  }
}
