import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/account';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('account_id, account_role')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!profile?.account_id) {
      return NextResponse.json({ departments: [] });
    }

    // 1. Fetch departments
    const { data: departments, error: deptErr } = await supabase
      .from('departments')
      .select('*')
      .eq('account_id', profile.account_id)
      .order('created_at', { ascending: true });

    if (deptErr) {
      console.error('[departments GET] Error:', deptErr);
      return NextResponse.json({ error: 'Failed to load departments' }, { status: 500 });
    }

    // 2. Fetch whatsapp channels to nest under departments
    const { data: channels } = await supabase
      .from('whatsapp_channels')
      .select('id, channel_name, phone_number_id, display_phone_number, verified_name, is_default, department_id')
      .eq('account_id', profile.account_id);

    // 3. Fetch pipelines to nest under departments
    const { data: pipelines } = await supabase
      .from('pipelines')
      .select('id, name, department_id')
      .eq('account_id', profile.account_id)
      .order('created_at', { ascending: true });

    // 4. Fetch member counts per department
    const { data: members } = await supabase
      .from('department_members')
      .select('department_id, user_id, role')
      .eq('account_id', profile.account_id);

    const safeChannels = channels || [];
    const safePipelines = pipelines || [];
    const safeMembers = members || [];

    const role = (profile.account_role || 'viewer') as string;
    const isAdminOrOwner = role === 'owner' || role === 'admin';
    const userDeptIds = new Set(
      safeMembers.filter((m: any) => m.user_id === user.id).map((m: any) => m.department_id)
    );

    const visibleDepartments = isAdminOrOwner
      ? (departments || [])
      : (departments || []).filter((d: any) => userDeptIds.has(d.id));

    const enriched = visibleDepartments.map((dept: any) => ({
      ...dept,
      channels: safeChannels.filter((c: any) => c.department_id === dept.id),
      pipelines: safePipelines.filter((p: any) => p.department_id === dept.id),
      member_count: safeMembers.filter((m: any) => m.department_id === dept.id).length,
    }));

    return NextResponse.json({ departments: enriched });
  } catch (err: any) {
    console.error('[departments GET] Unexpected error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const ctx = await requireRole('admin');
    const userId = ctx.userId;
    const accountId = ctx.accountId;

    const body = await req.json();
    const name = (body.name || '').trim();
    const description = (body.description || '').trim() || null;
    const color = (body.color || '#10b981').trim();
    const channelIds: string[] = Array.isArray(body.channel_ids) ? body.channel_ids : [];
    const pipelineIds: string[] = Array.isArray(body.pipeline_ids) ? body.pipeline_ids : [];

    if (!name) {
      return NextResponse.json({ error: 'Department name is required' }, { status: 400 });
    }

    // Insert department
    const { data: newDept, error: insertErr } = await supabase
      .from('departments')
      .insert({
        account_id: accountId,
        name,
        description,
        color,
      })
      .select()
      .single();

    if (insertErr) {
      console.error('[departments POST] Insert error:', insertErr);
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    // Add creator as lead member
    await supabase.from('department_members').insert({
      account_id: accountId,
      department_id: newDept.id,
      user_id: userId,
      role: 'lead',
    });

    // Assign any passed channels to this department
    if (channelIds.length > 0) {
      await supabase
        .from('whatsapp_channels')
        .update({ department_id: newDept.id })
        .in('id', channelIds)
        .eq('account_id', accountId);
    }

    // Assign any passed pipelines to this department
    if (pipelineIds.length > 0) {
      await supabase
        .from('pipelines')
        .update({ department_id: newDept.id })
        .in('id', pipelineIds)
        .eq('account_id', accountId);
    }

    return NextResponse.json({ department: newDept });
  } catch (err: any) {
    console.error('[departments POST] Unexpected error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
