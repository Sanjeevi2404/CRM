import type { SupabaseClient } from '@supabase/supabase-js'
import { ClientQueryBuilder } from './client-query-builder'

let cachedUser: any = null

export interface LocalAuthResponse {
  data: {
    user: any | null
    session?: any | null
  }
  error: { message: string } | null
}

class LocalBrowserClient {
  from(table: string): any {
    return new ClientQueryBuilder(table)
  }

  auth = {
    getUser: async (): Promise<LocalAuthResponse> => {
      try {
        const res = await fetch('/api/auth/session')
        if (res.ok) {
          const json = await res.json()
          cachedUser = json.user
          return { data: { user: json.user }, error: null }
        }
      } catch {
        // network or server error
      }
      return { data: { user: cachedUser }, error: null }
    },

    getSession: async (): Promise<any> => {
      const { data } = await this.auth.getUser()
      return {
        data: {
          user: data.user,
          session: data.user ? { user: data.user, access_token: 'local-token' } : null,
        },
        error: null,
      }
    },

    signInWithPassword: async ({
      email,
      password,
    }: {
      email: string
      password: string
    }): Promise<LocalAuthResponse> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
        const json = await res.json()
        if (!res.ok || json.error) {
          return { data: { user: null, session: null }, error: { message: json.error || 'Login failed' } }
        }
        cachedUser = json.user
        return {
          data: {
            user: json.user,
            session: { user: json.user, access_token: 'local-token' },
          },
          error: null,
        }
      } catch (err: any) {
        return { data: { user: null, session: null }, error: { message: err.message } }
      }
    },

    signUp: async ({
      email,
      password,
      options,
    }: {
      email: string
      password: string
      options?: any
    }): Promise<LocalAuthResponse> => {
      try {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, options }),
        })
        const json = await res.json()
        if (!res.ok || json.error) {
          return { data: { user: null, session: null }, error: { message: json.error || 'Signup failed' } }
        }
        cachedUser = json.user
        return {
          data: {
            user: json.user,
            session: { user: json.user, access_token: 'local-token' },
          },
          error: null,
        }
      } catch (err: any) {
        return { data: { user: null, session: null }, error: { message: err.message } }
      }
    },

    signOut: async (): Promise<{ error: null }> => {
      try {
        await fetch('/api/auth/logout', { method: 'POST' })
      } catch {}
      cachedUser = null
      return { error: null }
    },

    onAuthStateChange: (
      _callback: (event: string, session: any) => void
    ): { data: { subscription: { unsubscribe: () => void } } } => {
      return {
        data: {
          subscription: {
            unsubscribe: () => {},
          },
        },
      }
    },
  }

  rpc = async (fnName: string, args: Record<string, any> = {}) => {
    try {
      const res = await fetch('/api/db/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fnName, args }),
      })
      return await res.json()
    } catch (err: any) {
      return { data: null, error: { message: err.message || 'RPC call failed' } }
    }
  }

  storage = {
    from: (_bucket: string) => ({
      upload: async () => ({ data: { path: 'local-path' }, error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `/uploads/${path}` } }),
      remove: async () => ({ data: null, error: null }),
    }),
  }

  channel = (_name: string) => {
    const ch: any = {
      on: (_event: string, _filter: any, _callback?: (payload: any) => void) => ch,
      subscribe: (cb?: (status: string) => void) => {
        if (cb) cb('SUBSCRIBED')
        return ch
      },
      unsubscribe: () => {},
    }
    return ch
  }

  removeChannel = (_ch?: any) => {}
}

let browserClient: any = undefined

export function createClient(): SupabaseClient {
  if (browserClient) return browserClient as unknown as SupabaseClient
  browserClient = new LocalBrowserClient()
  return browserClient as unknown as SupabaseClient
}
