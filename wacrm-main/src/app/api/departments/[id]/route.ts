import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/account';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const ctx = await requireRole('admin');

    const { id: departmentId } = await params;
    const body = await req.json();

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.description !== undefined) updates.description = body.description ? String(body.description).trim() : null;
    if (body.color !== undefined) updates.color = String(body.color).trim();

    const { data: updatedDept, error: updateErr } = await supabase
      .from('departments')
      .update(updates)
      .eq('id', departmentId)
      .eq('account_id', ctx.accountId)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    // Handle channel assignment if channel_ids provided
    if (Array.isArray(body.channel_ids)) {
      await supabase
        .from('whatsapp_channels')
        .update({ department_id: null })
        .eq('department_id', departmentId)
        .eq('account_id', ctx.accountId);

      if (body.channel_ids.length > 0) {
        await supabase
          .from('whatsapp_channels')
          .update({ department_id: departmentId })
          .in('id', body.channel_ids)
          .eq('account_id', ctx.accountId);
      }
    }

    // Handle pipeline assignment if pipeline_ids provided
    if (Array.isArray(body.pipeline_ids)) {
      await supabase
        .from('pipelines')
        .update({ department_id: null })
        .eq('department_id', departmentId)
        .eq('account_id', ctx.accountId);

      if (body.pipeline_ids.length > 0) {
        await supabase
          .from('pipelines')
          .update({ department_id: departmentId })
          .in('id', body.pipeline_ids)
          .eq('account_id', ctx.accountId);
      }
    }

    return NextResponse.json({ department: updatedDept });
  } catch (err: any) {
    console.error('[departments PATCH] Unexpected error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    await requireRole('admin');

    const { id: departmentId } = await params;

    // whatsapp_channels has ON DELETE SET NULL, so channels safely unassign
    const { error: delErr } = await supabase
      .from('departments')
      .delete()
      .eq('id', departmentId);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[departments DELETE] Unexpected error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
