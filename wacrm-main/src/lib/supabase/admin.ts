import { ServerQueryBuilder } from './server-query-builder'
import { executeLocalRpc } from './rpc-executor'

export class LocalAdminClient {
  from(table: string): any {
    return new ServerQueryBuilder(table, { isAdmin: true })
  }

  rpc = async (fnName: string, args: Record<string, any> = {}) => {
    return executeLocalRpc(fnName, args)
  }

  storage = {
    from: (_bucket: string) => ({
      upload: async (_path: string, _body: Uint8Array | Buffer, _options?: any) => {
        return { error: { message: 'Local storage not configured' } }
      },
      getPublicUrl: (path: string) => ({
        data: { publicUrl: `/uploads/${path}` },
      }),
    }),
  }

  auth = {
    admin: {
      createUser: async (_attributes: any) => {
        return { data: null, error: { message: 'Use local signup API' } }
      },
    },
  }
}

let _adminClient: LocalAdminClient | null = null

export function supabaseAdmin(): any {
  if (!_adminClient) {
    _adminClient = new LocalAdminClient()
  }
  return _adminClient
}
