import { pool } from '@/lib/db'

export interface DepartmentScope {
  unrestricted: boolean
  role: string
  departmentIds: string[]
  channelIds: string[]
  phoneNumberIds: string[]
  pipelineIds: string[]
}

/**
 * Resolve the effective department/channel/pipeline scope for a user in an account.
 * Owners and admins are unrestricted (`unrestricted: true`).
 * Agents and viewers are strictly restricted to departments assigned in `department_members`.
 */
export async function getUserDepartmentScope(
  accountId: string,
  userId: string,
  role?: string | null,
): Promise<DepartmentScope> {
  let effectiveRole = role ?? null
  if (!effectiveRole) {
    const res = await pool.query(
      'SELECT account_role FROM public.profiles WHERE user_id = $1 AND account_id = $2 LIMIT 1',
      [userId, accountId],
    )
    effectiveRole = (res.rows[0]?.account_role as string | undefined) ?? 'viewer'
  }

  if (effectiveRole === 'owner' || effectiveRole === 'admin') {
    return {
      unrestricted: true,
      role: effectiveRole,
      departmentIds: [],
      channelIds: [],
      phoneNumberIds: [],
      pipelineIds: [],
    }
  }

  const dmRes = await pool.query(
    'SELECT DISTINCT department_id FROM public.department_members WHERE account_id = $1 AND user_id = $2',
    [accountId, userId],
  )
  const departmentIds = dmRes.rows.map((r) => r.department_id as string).filter(Boolean)

  if (departmentIds.length === 0) {
    return {
      unrestricted: false,
      role: effectiveRole,
      departmentIds: [],
      channelIds: [],
      phoneNumberIds: [],
      pipelineIds: [],
    }
  }

  const [chRes, pipRes] = await Promise.all([
    pool.query(
      'SELECT id, phone_number_id FROM public.whatsapp_channels WHERE account_id = $1 AND department_id = ANY($2::uuid[])',
      [accountId, departmentIds],
    ),
    pool.query(
      'SELECT id FROM public.pipelines WHERE account_id = $1 AND department_id = ANY($2::uuid[])',
      [accountId, departmentIds],
    ),
  ])

  const channelIds = chRes.rows.map((r) => r.id as string).filter(Boolean)
  const phoneNumberIds = chRes.rows.map((r) => r.phone_number_id as string).filter(Boolean)
  const pipelineIds = pipRes.rows.map((r) => r.id as string).filter(Boolean)

  return {
    unrestricted: false,
    role: effectiveRole,
    departmentIds,
    channelIds,
    phoneNumberIds,
    pipelineIds,
  }
}

/**
 * Resolve scope for a specific department ID (used when an admin explicitly filters by department).
 */
export async function getSingleDepartmentScope(
  accountId: string,
  departmentId: string,
): Promise<DepartmentScope> {
  const [chRes, pipRes] = await Promise.all([
    pool.query(
      'SELECT id, phone_number_id FROM public.whatsapp_channels WHERE account_id = $1 AND department_id = $2',
      [accountId, departmentId],
    ),
    pool.query(
      'SELECT id FROM public.pipelines WHERE account_id = $1 AND department_id = $2',
      [accountId, departmentId],
    ),
  ])

  return {
    unrestricted: false,
    role: 'admin',
    departmentIds: [departmentId],
    channelIds: chRes.rows.map((r) => r.id as string).filter(Boolean),
    phoneNumberIds: chRes.rows.map((r) => r.phone_number_id as string).filter(Boolean),
    pipelineIds: pipRes.rows.map((r) => r.id as string).filter(Boolean),
  }
}
