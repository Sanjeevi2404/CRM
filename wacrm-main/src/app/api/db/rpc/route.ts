import { NextRequest, NextResponse } from 'next/server'
import { executeLocalRpc } from '@/lib/supabase/rpc-executor'
import { getUserFromCookies } from '@/lib/auth/local-auth'

export async function POST(req: NextRequest) {
  try {
    const { fnName, args } = await req.json()
    if (!fnName) {
      return NextResponse.json({ data: null, error: { message: 'fnName is required' } }, { status: 400 })
    }

    const user = await getUserFromCookies()
    const result = await executeLocalRpc(fnName, args || {}, user?.id)
    return NextResponse.json(result, { status: result.error ? 400 : 200 })
  } catch (err: any) {
    return NextResponse.json(
      { data: null, error: { message: err.message || 'RPC execution failed' } },
      { status: 500 }
    )
  }
}
