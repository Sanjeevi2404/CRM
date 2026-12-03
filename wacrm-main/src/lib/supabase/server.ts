import type { SupabaseClient } from '@supabase/supabase-js'
import { ServerQueryBuilder } from './server-query-builder'
import { getUserFromCookies } from '@/lib/auth/local-auth'

class LocalServerClient {
  from(table: string): any {
    return new ServerQueryBuilder(table)
  }

  auth = {
    getUser: async () => {
      const user = await getUserFromCookies()
      return { data: { user }, error: null }
    },

    getSession: async () => {
      const user = await getUserFromCookies()
      return {
        data: {
          session: user ? { user, access_token: 'local-token' } : null,
        },
        error: null,
      }
    },
  }

  rpc = async (fnName: string, args: Record<string, any> = {}) => {
    const user = await getUserFromCookies()
    const { executeLocalRpc } = await import('./rpc-executor')
    return executeLocalRpc(fnName, args, user?.id)
  }

  storage = {
    from: (_bucket: string) => ({
      upload: async () => ({ data: { path: 'local-path' }, error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `/uploads/${path}` } }),
      remove: async () => ({ data: null, error: null }),
    }),
  }
}

export async function createClient(): Promise<SupabaseClient> {
  return new LocalServerClient() as unknown as SupabaseClient
}
