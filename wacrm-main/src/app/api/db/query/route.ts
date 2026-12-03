import { NextRequest, NextResponse } from 'next/server'
import { executeLocalQuery, QuerySpec } from '@/lib/supabase/query-executor'
import { verifyToken, AUTH_COOKIE_NAME } from '@/lib/auth/local-auth'
import { getUserDepartmentScope, type DepartmentScope } from '@/lib/auth/department-scope'
import { pool } from '@/lib/db'

export async function POST(req: NextRequest) {
  try {
    const spec = (await req.json()) as QuerySpec
    const token = req.cookies.get(AUTH_COOKIE_NAME)?.value
    let userId: string | undefined
    let accountId: string | undefined
    let scope: DepartmentScope | undefined

    if (token) {
      const user = verifyToken(token)
      if (user?.id) {
        userId = user.id
        const res = await pool.query(
          'SELECT account_id, account_role FROM public.profiles WHERE user_id = $1 LIMIT 1',
          [userId]
        )
        const accId = res.rows[0]?.account_id as string | undefined
        const accRole = res.rows[0]?.account_role as string | undefined
        if (accId) {
          accountId = accId
          if (accRole !== 'owner' && accRole !== 'admin') {
            scope = await getUserDepartmentScope(accId, userId, accRole)
          }
        }
      }
    }

    const result = await executeLocalQuery(spec, { userId, accountId, scope })
    return NextResponse.json(result, { status: result.status })
  } catch (err: any) {
    return NextResponse.json(
      {
        data: null,
        error: { message: err.message || 'Internal Server Error' },
        status: 500,
        statusText: 'Internal Server Error',
      },
      { status: 500 }
    )
  }
}
