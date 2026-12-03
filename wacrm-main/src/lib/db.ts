import { Pool } from 'pg'

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:Login%40123@127.0.0.1:5432/wacrm_local'

const globalForPg = globalThis as unknown as {
  pgPool: Pool | undefined
}

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPg.pgPool = pool
}

export async function query<T = any>(text: string, params: any[] = []): Promise<T[]> {
  const result = await pool.query(text, params)
  return result.rows
}

