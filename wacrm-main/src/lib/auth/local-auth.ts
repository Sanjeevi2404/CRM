import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { pool } from '@/lib/db'

const JWT_SECRET = process.env.NEXTAUTH_SECRET || 'wacrm-local-secret-key-32-chars-min-length-12345'
export const AUTH_COOKIE_NAME = 'wacrm_session'

export interface LocalUser {
  id: string
  email: string
  role?: string
  raw_user_meta_data?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export function signToken(user: LocalUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      user_metadata: user.raw_user_meta_data || {},
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  )
}

export function verifyToken(token: string): LocalUser | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as any
    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      raw_user_meta_data: payload.user_metadata,
    }
  } catch {
    return null
  }
}

export async function getUserFromCookies(): Promise<LocalUser | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value
    if (!token) return null
    return verifyToken(token)
  } catch {
    return null
  }
}

export async function authenticateUser(email: string, password: string): Promise<{ user: LocalUser | null; error?: string }> {
  try {
    const res = await pool.query(
      'SELECT id, email, encrypted_password, raw_user_meta_data, created_at, updated_at FROM auth.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    )

    if (res.rows.length === 0) {
      return { user: null, error: 'Invalid login credentials' }
    }

    const row = res.rows[0]
    if (!row.encrypted_password) {
      return { user: null, error: 'No password set for user' }
    }

    const valid = await bcrypt.compare(password, row.encrypted_password)
    if (!valid) {
      return { user: null, error: 'Invalid login credentials' }
    }

    const user: LocalUser = {
      id: row.id,
      email: row.email,
      raw_user_meta_data: row.raw_user_meta_data || {},
      created_at: row.created_at,
      updated_at: row.updated_at,
    }

    return { user }
  } catch (err: any) {
    console.error('[authenticateUser] Error:', err)
    return { user: null, error: err.message || 'Database error during authentication' }
  }
}
