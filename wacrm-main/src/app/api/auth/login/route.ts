import { NextRequest, NextResponse } from 'next/server'
import { authenticateUser, signToken, AUTH_COOKIE_NAME } from '@/lib/auth/local-auth'

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 })
    }

    const { user, error } = await authenticateUser(email, password)
    if (error || !user) {
      return NextResponse.json({ error: error || 'Invalid credentials' }, { status: 401 })
    }

    const token = signToken(user)
    const response = NextResponse.json({ user, error: null })

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    })

    return response
  } catch (err: any) {
    console.error('[API /auth/login] Error:', err)
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
