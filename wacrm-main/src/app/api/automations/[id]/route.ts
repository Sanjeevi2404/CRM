import { NextResponse } from 'next/server'
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import {
  loadStepsTree,
  replaceSteps,
  type BuilderStepInput,
} from '@/lib/automations/steps-tree'
import {
  validateStepsForActivation,
  validateTriggerForActivation,
} from '@/lib/automations/validate'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

// ------------------------------------------------------------
// Tenancy note (GHSA-xvrq-88hg-44q6)
//
// Every handler here reads/writes through the service-role client,
// which bypasses the account-scoped `automations_*` RLS policies. So
// the row has to be matched on `account_id` — the tenancy column
// migration 017 introduced — and NOT on `user_id`, which records the
// original *author* and is never rewritten.
//
// `user_id` is not an authorization fact: `remove_account_member`
// (migration 018) moves a removed member into a fresh personal account
// as its `owner`, which clears `requireRole('agent')` trivially while
// leaving `automations.user_id` pointing at them. Matching on it let an
// ex-member keep full CRUD over automations they had authored inside
// the account they were removed from.
// ------------------------------------------------------------

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  // Reading is open to any member (`automations_select` has no role
  // floor) but is still account-scoped.
  let accountId: string
  let userId: string
  let role: string
  try {
    const ctx = await getCurrentAccount()
    accountId = ctx.accountId
    userId = ctx.userId
    role = ctx.role
  } catch (err) {
    return toErrorResponse(err)
  }

  const admin = supabaseAdmin()
  const { data: automation, error } = await admin
    .from('automations')
    .select('*')
    .eq('id', id)
    .eq('account_id', accountId)
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!automation) return NextResponse.json({ error: t('common.notFound') }, { status: 404 })

  if (role === 'agent' || role === 'viewer') {
    const { data: dmRows } = await admin
      .from('department_members')
      .select('department_id')
      .eq('account_id', accountId)
      .eq('user_id', userId)
    const allowedDepts = (dmRows ?? []).map((r: any) => r.department_id as string).filter(Boolean)
    const inDept = automation.department_id && allowedDepts.includes(automation.department_id)
    if (!inDept) {
      return NextResponse.json({ error: t('common.notFound') }, { status: 404 })
    }
  }

  const steps = await loadStepsTree(id)
  return NextResponse.json({ automation, steps })
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  // Editing an automation is a write — the RLS automations_update policy
  // requires `agent`, but this route mutates via the service-role client
  // which bypasses RLS, so enforce the role here.
  let accountId: string
  let userId: string
  let role: string
  try {
    const ctx = await requireRole('agent')
    accountId = ctx.accountId
    userId = ctx.userId
    role = ctx.role
  } catch (err) {
    return toErrorResponse(err)
  }

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: t('common.invalidJson') }, { status: 400 })

  const admin = supabaseAdmin()

  // Tenancy check before we touch anything. Load the fields we need
  // to compute the post-patch "effective" state for validation.
  const { data: existing } = await admin
    .from('automations')
    .select('id, account_id, department_id, is_active, trigger_type, trigger_config')
    .eq('id', id)
    .eq('account_id', accountId)
    .maybeSingle()
  if (!existing) {
    return NextResponse.json({ error: t('common.notFound') }, { status: 404 })
  }

  let allowedDepts: string[] | null = null
  if (role === 'agent' || role === 'viewer') {
    const { data: dmRows } = await admin
      .from('department_members')
      .select('department_id')
      .eq('account_id', accountId)
      .eq('user_id', userId)
    const userDeptIds = (dmRows ?? []).map((r: any) => r.department_id as string).filter(Boolean)
    allowedDepts = userDeptIds
    if (!existing.department_id || !userDeptIds.includes(existing.department_id)) {
      return NextResponse.json({ error: t('common.notFound') }, { status: 404 })
    }
  }

  const update: Record<string, unknown> = {}
  for (const k of [
    'name',
    'description',
    'trigger_type',
    'trigger_config',
    'is_active',
  ] as const) {
    if (k in body) update[k] = body[k]
  }

  if ('channel_ids' in body) {
    let arr = Array.isArray(body.channel_ids)
      ? body.channel_ids.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id))
      : []
    if (allowedDepts !== null) {
      const { data: chRows } = await admin
        .from('whatsapp_channels')
        .select('id, department_id')
        .eq('account_id', accountId)
        .in('department_id', allowedDepts)
      const allowedChIds = new Set((chRows ?? []).map((r: any) => r.id as string))
      arr = arr.filter((cid: string) => allowedChIds.has(cid))
      if (arr.length === 0 && chRows && chRows.length > 0) {
        arr = [chRows[0].id as string]
      }
    }
    update.channel_ids = arr
    update.channel_id = arr[0] || null
  } else if ('channel_id' in body) {
    const cid = typeof body.channel_id === 'string' && body.channel_id ? body.channel_id : null
    update.channel_id = cid
    update.channel_ids = cid ? [cid] : []
  }

  if ('department_id' in body) {
    if (allowedDepts !== null) {
      const requestedDept = typeof body.department_id === 'string' ? body.department_id : null
      update.department_id =
        requestedDept && allowedDepts.includes(requestedDept)
          ? requestedDept
          : (allowedDepts[0] ?? existing.department_id)
    } else {
      update.department_id = body.department_id || null
    }
  }

  // If this PATCH leaves the automation active (either explicitly
  // activating it OR editing an already-active one), validate the
  // merged configuration first. Activation is the natural gate — drafts
  // are still allowed to be incomplete.
  const willBeActive =
    typeof update.is_active === 'boolean' ? update.is_active : existing.is_active
  if (willBeActive) {
    const mergedTriggerType = (update.trigger_type ?? existing.trigger_type) as string
    const mergedTriggerConfig = update.trigger_config ?? existing.trigger_config
    const mergedSteps = Array.isArray(body.steps)
      ? (body.steps as { step_type: string; step_config: Record<string, unknown> }[])
      : await loadStepsTree(id)
    const issues = [
      ...validateTriggerForActivation(mergedTriggerType, mergedTriggerConfig),
      ...validateStepsForActivation(mergedSteps),
    ]
    if (issues.length > 0) {
      return NextResponse.json(
        {
          error: t('automations.invalidActiveConfig'),
          issues,
        },
        { status: 400 },
      )
    }
  }

  if (Object.keys(update).length > 0) {
    const { error: updErr } = await admin
      .from('automations')
      .update(update)
      .eq('id', id)
      .eq('account_id', accountId)
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 })
  }

  if (Array.isArray(body.steps)) {
    const err = await replaceSteps(id, body.steps as BuilderStepInput[])
    if (err) return NextResponse.json({ error: err }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  // Deleting an automation is a write — enforce `agent` (the service-role
  // client below bypasses the agent-gated automations_delete RLS).
  let accountId: string
  let userId: string
  let role: string
  try {
    const ctx = await requireRole('agent')
    accountId = ctx.accountId
    userId = ctx.userId
    role = ctx.role
  } catch (err) {
    return toErrorResponse(err)
  }

  const admin = supabaseAdmin()
  if (role === 'agent' || role === 'viewer') {
    const { data: existing } = await admin
      .from('automations')
      .select('id, department_id')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()
    const { data: dmRows } = await admin
      .from('department_members')
      .select('department_id')
      .eq('account_id', accountId)
      .eq('user_id', userId)
    const allowedDepts = (dmRows ?? []).map((r: any) => r.department_id as string).filter(Boolean)
    if (!existing || !existing.department_id || !allowedDepts.includes(existing.department_id)) {
      return NextResponse.json({ error: t('common.notFound') }, { status: 404 })
    }
  }

  const { data: deleted, error } = await admin
    .from('automations')
    .delete()
    .eq('id', id)
    .eq('account_id', accountId)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!deleted || deleted.length === 0) {
    return NextResponse.json({ error: t('common.notFound') }, { status: 404 })
  }
  return NextResponse.json({ ok: true })
}
