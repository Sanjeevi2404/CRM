import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { deleteContactSafely } from '@/lib/contacts/contact-delete';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('agent');
    const { id: contactId } = await params;

    if (!contactId) {
      return NextResponse.json({ error: 'Contact ID is required' }, { status: 400 });
    }

    const deleted = await deleteContactSafely(contactId, ctx.accountId);
    if (!deleted) {
      return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, success: true });
  } catch (error) {
    console.error('[DELETE /api/contacts/[id]] error:', error);
    return toErrorResponse(error);
  }
}
