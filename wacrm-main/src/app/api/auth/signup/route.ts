import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { pool } from '@/lib/db'
import { signToken, AUTH_COOKIE_NAME, LocalUser } from '@/lib/auth/local-auth'

export async function POST(req: NextRequest) {
  try {
    const { email, password, options } = await req.json()
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 })
    }

    // Check if user already exists
    const existing = await pool.query('SELECT id FROM auth.users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email])
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: 'User already registered' }, { status: 400 })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const fullName = options?.data?.full_name || options?.data?.name || email.split('@')[0]
    const userMeta = { ...(options?.data || {}), full_name: fullName }

    const res = await pool.query(
      `INSERT INTO auth.users (
        id,
        instance_id,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        is_super_admin,
        created_at,
        updated_at
      ) VALUES (
        gen_random_uuid(),
        '00000000-0000-0000-0000-000000000000',
        $1,
        $2,
        NOW(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        $3::jsonb,
        false,
        NOW(),
        NOW()
      ) RETURNING id, email, raw_user_meta_data, created_at, updated_at`,
      [email, hashedPassword, JSON.stringify(userMeta)]
    )

    const row = res.rows[0]
    const user: LocalUser = {
      id: row.id,
      email: row.email,
      raw_user_meta_data: row.raw_user_meta_data,
      created_at: row.created_at,
      updated_at: row.updated_at,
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
      maxAge: 60 * 60 * 24 * 30,
    })

    return response
  } catch (err: any) {
    console.error('[API /auth/signup] Error:', err)
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
