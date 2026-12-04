import { pool } from '@/lib/db'
import type { DepartmentScope } from '@/lib/auth/department-scope'
import type { QuerySpec, QueryResult, FilterItem, OrderItem } from './types'

export type { QuerySpec, QueryResult, FilterItem, OrderItem }

function sanitizeIdentifier(name: string): string {
  if (!name || typeof name !== 'string') return ''
  return name.replace(/[^a-zA-Z0-9_.]/g, '')
}

function serializeDbParam(val: any, colName?: string): any {
  if (val === null || val === undefined) return val
  if (typeof val === 'object') {
    if (Array.isArray(val)) {
      const hasObjectElements = val.some((item) => typeof item === 'object' && item !== null)
      const isJsonCol = colName
        ? /(?:json|config|payload|metadata|settings|nodes|param|variable|filter|policy|option)/i.test(colName)
        : false
      if (hasObjectElements || isJsonCol) {
        return JSON.stringify(val)
      }
      return val
    }
    return JSON.stringify(val)
  }
  return val
}

function buildWhereClause(
  filters: FilterItem[] = [],
  orFilters?: string,
  startParamIdx = 1,
  currentTable = '',
  accountId?: string,
  scope?: DepartmentScope,
): { sql: string; params: any[] } {
  const clauses: string[] = []
  const params: any[] = []
  let paramIdx = startParamIdx
  const plainTable = currentTable.replace(/^public\./, '').replace(/"/g, '').trim()

  if (accountId) {
    if (plainTable === 'messages') {
      clauses.push(`"conversation_id" IN (SELECT id FROM public.conversations WHERE "account_id" = $${paramIdx++})`)
      params.push(accountId)
    } else if (plainTable === 'pipeline_stages') {
      clauses.push(`"pipeline_id" IN (SELECT id FROM public.pipelines WHERE "account_id" = $${paramIdx++})`)
      params.push(accountId)
    } else if (plainTable === 'broadcast_recipients') {
      clauses.push(`"broadcast_id" IN (SELECT id FROM public.broadcasts WHERE "account_id" = $${paramIdx++})`)
      params.push(accountId)
    } else if (plainTable === 'contact_tags') {
      clauses.push(`"contact_id" IN (SELECT id FROM public.contacts WHERE "account_id" = $${paramIdx++})`)
      params.push(accountId)
    }
  }

  if (scope && !scope.unrestricted) {
    const deptIds = scope.departmentIds
    const chanIds = scope.channelIds
    const phoneIds = scope.phoneNumberIds
    const pipeIds = scope.pipelineIds

    if (plainTable === 'whatsapp_channels') {
      clauses.push(`"department_id" = ANY($${paramIdx++}::uuid[])`)
      params.push(deptIds)
    } else if (plainTable === 'conversations') {
      clauses.push(
        `("department_id" = ANY($${paramIdx++}::uuid[]) OR "channel_id" = ANY($${paramIdx++}::uuid[]) OR "phone_number_id" = ANY($${paramIdx++}::text[]))`,
      )
      params.push(deptIds, chanIds, phoneIds)
    } else if (plainTable === 'messages') {
      clauses.push(
        `"conversation_id" IN (SELECT id FROM public.conversations WHERE "department_id" = ANY($${paramIdx++}::uuid[]) OR "channel_id" = ANY($${paramIdx++}::uuid[]) OR "phone_number_id" = ANY($${paramIdx++}::text[]))`,
      )
      params.push(deptIds, chanIds, phoneIds)
    } else if (plainTable === 'pipelines') {
      clauses.push(`"department_id" = ANY($${paramIdx++}::uuid[])`)
      params.push(deptIds)
    } else if (plainTable === 'pipeline_stages' || plainTable === 'deals') {
      clauses.push(`"pipeline_id" = ANY($${paramIdx++}::uuid[])`)
      params.push(pipeIds)
    } else if (plainTable === 'flows' || plainTable === 'automations' || plainTable === 'broadcasts') {
      clauses.push(
        `("department_id" = ANY($${paramIdx++}::uuid[]) OR "channel_id" = ANY($${paramIdx++}::uuid[]) OR "channel_ids" && $${paramIdx++}::text[])`,
      )
      params.push(deptIds, chanIds, chanIds)
    } else if (plainTable === 'contacts') {
      clauses.push(
        `("department_id" = ANY($${paramIdx++}::uuid[]) OR EXISTS (SELECT 1 FROM public.conversations cv WHERE cv.contact_id = public.contacts.id AND (cv.department_id = ANY($${paramIdx++}::uuid[]) OR cv.channel_id = ANY($${paramIdx++}::uuid[]) OR cv.phone_number_id = ANY($${paramIdx++}::text[]))) OR EXISTS (SELECT 1 FROM public.deals dl WHERE dl.contact_id = public.contacts.id AND dl.pipeline_id = ANY($${paramIdx++}::uuid[])))`,
      )
      params.push(deptIds, deptIds, chanIds, phoneIds, pipeIds)
    }
  }

  for (const f of filters) {
    const rawCol = f.column

    // 1. JSONB arrow operator: "payload->>meta_message_id"
    let col = ''
    if (rawCol.includes('->>')) {
      const [jsonCol, jsonProp] = rawCol.split('->>')
      col = `"${sanitizeIdentifier(jsonCol)}"->>'${sanitizeIdentifier(jsonProp)}'`
    } else if (rawCol.includes('->')) {
      const [jsonCol, jsonProp] = rawCol.split('->')
      col = `"${sanitizeIdentifier(jsonCol)}"->'${sanitizeIdentifier(jsonProp)}'`
    } else if (rawCol.includes('.')) {
      // 2. Embedded dot notation: "broadcasts.account_id", "conversations.account_id", "tag_filter.tag_id"
      const [foreignTable, colName] = rawCol.split('.')
      const cleanForeign = sanitizeIdentifier(foreignTable)
      const cleanCol = sanitizeIdentifier(colName)

      if (currentTable.includes('broadcast_recipients') && (cleanForeign === 'broadcasts' || cleanForeign === 'broadcast')) {
        clauses.push(`"broadcast_id" IN (SELECT id FROM public.broadcasts WHERE "${cleanCol}" = $${paramIdx++})`)
        params.push(f.value)
        continue
      }
      if (currentTable.includes('messages') && (cleanForeign === 'conversations' || cleanForeign === 'conversation')) {
        clauses.push(`"conversation_id" IN (SELECT id FROM public.conversations WHERE "${cleanCol}" = $${paramIdx++})`)
        params.push(f.value)
        continue
      }
      if (currentTable.includes('contacts') && cleanForeign === 'tag_filter') {
        clauses.push(`"id" IN (SELECT contact_id FROM public.contact_tags WHERE "${cleanCol}" = $${paramIdx++})`)
        params.push(f.value)
        continue
      }

      col = `"${cleanForeign}"."${cleanCol}"`
    } else {
      col = `"${sanitizeIdentifier(rawCol)}"`
    }

    const op = f.type === 'not' ? 'not' : (f.operator || f.type)
    switch (op) {
      case 'eq':
        if (f.value === null) {
          clauses.push(`${col} IS NULL`)
        } else {
          clauses.push(`${col} = $${paramIdx++}`)
          params.push(f.value)
        }
        break
      case 'neq':
        if (f.value === null) {
          clauses.push(`${col} IS NOT NULL`)
        } else {
          clauses.push(`${col} != $${paramIdx++}`)
          params.push(f.value)
        }
        break
      case 'gt':
        clauses.push(`${col} > $${paramIdx++}`)
        params.push(f.value)
        break
      case 'gte':
        clauses.push(`${col} >= $${paramIdx++}`)
        params.push(f.value)
        break
      case 'lt':
        clauses.push(`${col} < $${paramIdx++}`)
        params.push(f.value)
        break
      case 'lte':
        clauses.push(`${col} <= $${paramIdx++}`)
        params.push(f.value)
        break
      case 'like':
        clauses.push(`${col} LIKE $${paramIdx++}`)
        params.push(f.value)
        break
      case 'ilike':
        clauses.push(`${col} ILIKE $${paramIdx++}`)
        params.push(f.value)
        break
      case 'is':
        if (f.value === null) {
          clauses.push(`${col} IS NULL`)
        } else if (f.value === true) {
          clauses.push(`${col} IS TRUE`)
        } else if (f.value === false) {
          clauses.push(`${col} IS FALSE`)
        } else {
          clauses.push(`${col} IS NOT DISTINCT FROM $${paramIdx++}`)
          params.push(f.value)
        }
        break
      case 'in':
        if (Array.isArray(f.value) && f.value.length > 0) {
          const placeholders = f.value.map(() => `$${paramIdx++}`).join(', ')
          clauses.push(`${col} IN (${placeholders})`)
          params.push(...f.value)
        } else {
          clauses.push('1 = 0')
        }
        break
      case 'contains':
        clauses.push(`${col} @> $${paramIdx++}`)
        if (Array.isArray(f.value)) {
          params.push(f.value)
        } else {
          params.push(typeof f.value === 'object' && f.value !== null ? JSON.stringify(f.value) : f.value)
        }
        break
      case 'containedBy':
        clauses.push(`${col} <@ $${paramIdx++}`)
        if (Array.isArray(f.value)) {
          params.push(f.value)
        } else {
          params.push(typeof f.value === 'object' && f.value !== null ? JSON.stringify(f.value) : f.value)
        }
        break
      case 'not':
        if (f.operator === 'is' || f.value === null) {
          clauses.push(`${col} IS NOT NULL`)
        } else if (f.operator === 'in' && Array.isArray(f.value)) {
          if (f.value.length > 0) {
            const placeholders = f.value.map(() => `$${paramIdx++}`).join(', ')
            clauses.push(`${col} NOT IN (${placeholders})`)
            params.push(...f.value)
          }
        } else {
          clauses.push(`NOT (${col} = $${paramIdx++})`)
          params.push(f.value)
        }
        break
      default:
        clauses.push(`${col} = $${paramIdx++}`)
        params.push(f.value)
        break
    }
  }

  if (orFilters && typeof orFilters === 'string') {
    // Parse Supabase .or("name.ilike.%foo%,phone.ilike.%foo%")
    const parts = orFilters.split(',')
    const orClauses: string[] = []
    for (const part of parts) {
      const match = part.trim().match(/^([a-zA-Z0-9_]+)\.(eq|neq|ilike|like)\.(.*)$/)
      if (match) {
        const [, col, op, val] = match
        const sanitizedCol = sanitizeIdentifier(col)
        let sqlOp = '='
        if (op === 'neq') sqlOp = '!='
        if (op === 'ilike') sqlOp = 'ILIKE'
        if (op === 'like') sqlOp = 'LIKE'
        orClauses.push(`${sanitizedCol} ${sqlOp} $${paramIdx++}`)
        params.push(val)
      }
    }
    if (orClauses.length > 0) {
      clauses.push(`(${orClauses.join(' OR ')})`)
    }
  }

  const sql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  return { sql, params }
}

export interface QueryContext {
  userId?: string
  accountId?: string
  isAdmin?: boolean
  scope?: DepartmentScope
}

const ACCOUNT_SCOPED_TABLES = new Set([
  'conversations',
  'contacts',
  'pipelines',
  'deals',
  'flows',
  'automations',
  'automation_logs',
  'broadcasts',
  'tags',
  'custom_fields',
  'whatsapp_config',
  'whatsapp_channels',
  'instagram_accounts',
  'instagram_rules',
  'instagram_logs',
  'instagram_audience',
  'appointments',
  'notifications',
  'ai_configs',
  'quick_replies',
  'webhook_endpoints',
  'api_keys',
  'ai_knowledge_documents',
  'ai_knowledge_chunks',
  'member_presence',
  'flow_runs',
  'pending_message_statuses',
  'automation_pending_executions',
  'contact_notes',
])

const TABLES_WITH_USER_ID = new Set([
  'automation_logs',
  'automation_pending_executions',
  'automations',
  'broadcasts',
  'contact_notes',
  'contacts',
  'conversations',
  'custom_fields',
  'deals',
  'flow_runs',
  'flows',
  'member_presence',
  'notifications',
  'pipelines',
  'quick_replies',
  'tags',
  'whatsapp_config',
  'whatsapp_channels',
  'instagram_accounts',
  'instagram_rules',
  'instagram_logs',
])

const TABLES_WITH_CREATED_BY = new Set([
  'ai_configs',
  'webhook_endpoints',
  'api_keys',
  'ai_knowledge_documents',
])

export async function executeLocalQuery<T = any>(
  spec: QuerySpec,
  context?: QueryContext
): Promise<QueryResult<T>> {
  try {
    if (!spec || !spec.table || typeof spec.table !== 'string') {
      return {
        data: null,
        error: { message: 'Table name is required' },
        count: null,
        status: 400,
        statusText: 'Bad Request',
      }
    }
    const table = sanitizeIdentifier(spec.table)
    if (!table) {
      return {
        data: null,
        error: { message: 'Invalid table name' },
        count: null,
        status: 400,
        statusText: 'Bad Request',
      }
    }
    const tableName = table.includes('.') ? table : `public."${table}"`

    const isTenantScoped = ACCOUNT_SCOPED_TABLES.has(table)

    // Unauthenticated guard: if querying a tenant-scoped table without an account, return empty
    if (
      !context?.isAdmin &&
      !context?.accountId &&
      (isTenantScoped ||
        table === 'accounts' ||
        table === 'messages' ||
        table === 'pipeline_stages' ||
        table === 'broadcast_recipients' ||
        table === 'contact_tags')
    ) {
      return { data: [] as any, error: null, count: 0, status: 200, statusText: 'OK' }
    }

    if (!context?.isAdmin && context?.accountId) {
      if (isTenantScoped) {
        spec.filters = spec.filters || []
        const existingAccFilter = spec.filters.find((f) => f.column === 'account_id')
        if (existingAccFilter) {
          existingAccFilter.value = context.accountId
          existingAccFilter.type = 'eq'
          existingAccFilter.operator = 'eq'
        } else {
          spec.filters.push({ type: 'eq', column: 'account_id', value: context.accountId })
        }

        if (spec.action === 'insert' || spec.action === 'upsert') {
          const stampRow = (v: any) => {
            if (v && typeof v === 'object') {
              v.account_id = context.accountId
              if (context.userId) {
                if (TABLES_WITH_USER_ID.has(table) && !v.user_id) {
                  v.user_id = context.userId
                } else if (TABLES_WITH_CREATED_BY.has(table) && !v.created_by) {
                  v.created_by = context.userId
                }
              }
              // Auto-scope writes for restricted agent/viewer roles
              const sc = context.scope
              if (sc && !sc.unrestricted && sc.departmentIds.length > 0) {
                if (
                  table === 'contacts' ||
                  table === 'pipelines' ||
                  table === 'flows' ||
                  table === 'automations' ||
                  table === 'broadcasts' ||
                  table === 'conversations'
                ) {
                  if (!v.department_id || !sc.departmentIds.includes(v.department_id)) {
                    v.department_id = sc.departmentIds[0]
                  }
                }
                if (
                  sc.channelIds.length > 0 &&
                  (table === 'flows' || table === 'automations' || table === 'broadcasts' || table === 'conversations')
                ) {
                  if (!v.channel_id || !sc.channelIds.includes(v.channel_id)) {
                    v.channel_id = sc.channelIds[0]
                  }
                }
              }
            }
          }

          if (Array.isArray(spec.values)) {
            spec.values.forEach(stampRow)
          } else if (spec.values && typeof spec.values === 'object') {
            stampRow(spec.values)
          }
        }
      } else if (table === 'accounts') {
        spec.filters = spec.filters || []
        const existingId = spec.filters.find((f) => f.column === 'id')
        if (existingId) {
          existingId.value = context.accountId
          existingId.type = 'eq'
        } else {
          spec.filters.push({ type: 'eq', column: 'id', value: context.accountId })
        }
      } else if (table === 'profiles') {
        const userF = spec.filters?.find((f) => f.column === 'user_id' && f.value === context.userId)
        if (!userF) {
          spec.filters = spec.filters || []
          const accF = spec.filters.find((f) => f.column === 'account_id')
          if (accF) {
            accF.value = context.accountId
          } else {
            spec.filters.push({ type: 'eq', column: 'account_id', value: context.accountId })
          }
        }
      }
    }

    if (spec.action === 'select') {
      let selectCols = '*'
      if (spec.columns && typeof spec.columns === 'string' && spec.columns.trim() && spec.columns.trim() !== '*') {
        // Strip PostgREST modifiers or nested parens for basic selection
        const baseCols = spec.columns
          .split(',')
          .map((c) => c.trim())
          .filter((c) => !c.includes('(')) // Skip complex sub-resource joins for now

        // Auto-include FK columns if embedded joins are requested in spec.columns
        if (spec.columns.includes('contacts(') || spec.columns.includes('contact:contacts')) {
          if (!baseCols.includes('contact_id') && !baseCols.includes('*')) baseCols.push('contact_id')
        }
        if (spec.columns.includes('pipeline_stages(') || spec.columns.includes('stage:pipeline_stages')) {
          if (!baseCols.includes('stage_id') && !baseCols.includes('*')) baseCols.push('stage_id')
        }
        if (spec.columns.includes('profiles') && !baseCols.includes('assigned_to') && !baseCols.includes('user_id') && !baseCols.includes('*')) {
          baseCols.push('assigned_to')
        }
        if (spec.columns.includes('automations(') || spec.columns.includes('automation:automations')) {
          if (!baseCols.includes('automation_id') && !baseCols.includes('*')) baseCols.push('automation_id')
        }

        selectCols = baseCols.join(', ') || '*'
      }

      let count: number | null = null
      if (spec.countType === 'exact') {
        const { sql: countWhere, params: countParams } = buildWhereClause(
          spec.filters,
          spec.orFilters,
          1,
          tableName,
          context?.accountId,
          context?.isAdmin ? undefined : context?.scope,
        )
        const countRes = await pool.query(`SELECT COUNT(*)::int as total FROM ${tableName} ${countWhere}`, countParams)
        count = countRes.rows[0]?.total ?? 0
      }

      if (spec.headOnly) {
        return { data: [] as any, error: null, count, status: 200, statusText: 'OK' }
      }

      const { sql: whereSql, params } = buildWhereClause(
        spec.filters,
        spec.orFilters,
        1,
        tableName,
        context?.accountId,
        context?.isAdmin ? undefined : context?.scope,
      )
      let querySql = `SELECT ${selectCols} FROM ${tableName} ${whereSql}`

      if (spec.orders && Array.isArray(spec.orders) && spec.orders.length > 0) {
        const orderClauses = spec.orders
          .filter((o) => o && o.column)
          .map((o) => {
            const col = sanitizeIdentifier(o.column)
            const dir = o.ascending === false ? 'DESC' : 'ASC'
            const nulls = o.nullsFirst ? 'NULLS FIRST' : 'NULLS LAST'
            return `"${col}" ${dir} ${nulls}`
          })
        if (orderClauses.length > 0) {
          querySql += ` ORDER BY ${orderClauses.join(', ')}`
        }
      }

      if (typeof spec.limit === 'number') {
        querySql += ` LIMIT ${spec.limit}`
      }
      if (typeof spec.offset === 'number') {
        querySql += ` OFFSET ${spec.offset}`
      }

      const result = await pool.query(querySql, params)
      let data: any = result.rows

      // Resolve PostgREST embedded joins if requested in spec.columns
      if (spec.columns && data.length > 0) {
        const colsStr = spec.columns

        // 1. contact:contacts(...)
        if (colsStr.includes('contact:contacts') || colsStr.includes('contacts(')) {
          const contactIds = Array.from(new Set(data.map((r: any) => r.contact_id).filter(Boolean)))
          if (contactIds.length > 0) {
            const contactsRes = await pool.query(
              'SELECT * FROM public.contacts WHERE id = ANY($1)',
              [contactIds]
            )
            const contacts = contactsRes.rows

            // Check if tags are also embedded: contact_tags(tags(*))
            if (colsStr.includes('contact_tags')) {
              const tagsRes = await pool.query(
                `SELECT ct.contact_id, ct.id as contact_tag_id, row_to_json(t.*) as tags 
                 FROM public.contact_tags ct 
                 JOIN public.tags t ON t.id = ct.tag_id 
                 WHERE ct.contact_id = ANY($1)`,
                [contactIds]
              )
              const tagsByContact = new Map<string, any[]>()
              for (const tRow of tagsRes.rows) {
                if (!tagsByContact.has(tRow.contact_id)) tagsByContact.set(tRow.contact_id, [])
                tagsByContact.get(tRow.contact_id)!.push({ tags: tRow.tags })
              }
              for (const c of contacts) {
                c.contact_tags = tagsByContact.get(c.id) || []
              }
            }

            const contactMap = new Map(contacts.map((c: any) => [c.id, c]))
            for (const row of data) {
              row.contact = contactMap.get(row.contact_id) || null
            }
          }
        }

        // 2. stage:pipeline_stages(...)
        if (colsStr.includes('stage:pipeline_stages') || colsStr.includes('pipeline_stages(')) {
          const stageIds = Array.from(new Set(data.map((r: any) => r.stage_id).filter(Boolean)))
          if (stageIds.length > 0) {
            const stagesRes = await pool.query(
              'SELECT * FROM public.pipeline_stages WHERE id = ANY($1)',
              [stageIds]
            )
            const stageMap = new Map(stagesRes.rows.map((s: any) => [s.id, s]))
            for (const row of data) {
              row.stage = stageMap.get(row.stage_id) || null
            }
          }
        }

        // 3. assignee:profiles(...)
        if (colsStr.includes('assignee:profiles') || colsStr.includes('profiles!deals_assigned_to_fkey')) {
          const userIds = Array.from(new Set(data.map((r: any) => r.assigned_to).filter(Boolean)))
          if (userIds.length > 0) {
            const profilesRes = await pool.query(
              'SELECT * FROM public.profiles WHERE user_id = ANY($1)',
              [userIds]
            )
            const profileMap = new Map(profilesRes.rows.map((p: any) => [p.user_id, p]))
            for (const row of data) {
              row.assignee = profileMap.get(row.assigned_to) || null
            }
          }
        }

        // 4. automation:automations(...)
        if (colsStr.includes('automation:automations') || colsStr.includes('automations(')) {
          const autoIds = Array.from(new Set(data.map((r: any) => r.automation_id).filter(Boolean)))
          if (autoIds.length > 0) {
            const autoRes = await pool.query(
              'SELECT * FROM public.automations WHERE id = ANY($1)',
              [autoIds]
            )
            const autoMap = new Map(autoRes.rows.map((a: any) => [a.id, a]))
            for (const row of data) {
              row.automation = autoMap.get(row.automation_id) || null
            }
          }
        }

        // 5. contact_tags(tags(*)) when querying contacts directly
        if (spec.table === 'contacts' && colsStr.includes('contact_tags')) {
          const contactIds = data.map((r: any) => r.id).filter(Boolean)
          if (contactIds.length > 0) {
            const tagsRes = await pool.query(
              `SELECT ct.contact_id, ct.id as contact_tag_id, row_to_json(t.*) as tags 
               FROM public.contact_tags ct 
               JOIN public.tags t ON t.id = ct.tag_id 
               WHERE ct.contact_id = ANY($1)`,
              [contactIds]
            )
            const tagsByContact = new Map<string, any[]>()
            for (const tRow of tagsRes.rows) {
              if (!tagsByContact.has(tRow.contact_id)) tagsByContact.set(tRow.contact_id, [])
              tagsByContact.get(tRow.contact_id)!.push({ tags: tRow.tags, contact_tag_id: tRow.contact_tag_id })
            }
            for (const row of data) {
              row.contact_tags = tagsByContact.get(row.id) || []
            }
          }
        }
      }

      if (spec.single) {
        if (data.length === 0) {
          return {
            data: null,
            error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' },
            count,
            status: 406,
            statusText: 'Not Acceptable',
          }
        }
        data = data[0]
      } else if (spec.maybeSingle) {
        data = data.length > 0 ? data[0] : null
      }

      return { data, error: null, count, status: 200, statusText: 'OK' }
    }

    if (spec.action === 'insert') {
      const rows = Array.isArray(spec.values) ? spec.values : [spec.values]
      if (rows.length === 0) {
        return { data: [] as any, error: null, status: 201, statusText: 'Created' }
      }

      const keys = Object.keys(rows[0])
      const colNames = keys.map((k) => `"${sanitizeIdentifier(k)}"`).join(', ')
      const valueSets: string[] = []
      const params: any[] = []
      let pIdx = 1

      for (const row of rows) {
        const placeholders: string[] = []
        for (const k of keys) {
          placeholders.push(`$${pIdx++}`)
          const val = row[k]
          params.push(serializeDbParam(val, k))
        }
        valueSets.push(`(${placeholders.join(', ')})`)
      }

      const querySql = `INSERT INTO ${tableName} (${colNames}) VALUES ${valueSets.join(', ')} RETURNING *`
      const result = await pool.query(querySql, params)
      const data = (spec.single || spec.maybeSingle)
        ? (result.rows[0] ?? null)
        : (Array.isArray(spec.values) || spec.columns ? result.rows : (result.rows[0] ?? null))
      return { data, error: null, status: 201, statusText: 'Created' }
    }

    if (spec.action === 'update') {
      const keys = Object.keys(spec.values || {})
      if (keys.length === 0) {
        return { data: null, error: null, status: 200, statusText: 'OK' }
      }

      const setClauses: string[] = []
      const params: any[] = []
      let pIdx = 1

      for (const k of keys) {
        setClauses.push(`"${sanitizeIdentifier(k)}" = $${pIdx++}`)
        const val = spec.values[k]
        params.push(serializeDbParam(val, k))
      }

      const { sql: whereSql, params: whereParams } = buildWhereClause(
        spec.filters,
        spec.orFilters,
        pIdx,
        tableName,
        context?.accountId,
        context?.isAdmin ? undefined : context?.scope,
      )
      params.push(...whereParams)

      const querySql = `UPDATE ${tableName} SET ${setClauses.join(', ')} ${whereSql} RETURNING *`
      const result = await pool.query(querySql, params)
      const data = (spec.single || spec.maybeSingle) ? (result.rows[0] ?? null) : result.rows
      return { data, error: null, status: 200, statusText: 'OK' }
    }

    if (spec.action === 'delete') {
      const { sql: whereSql, params } = buildWhereClause(
        spec.filters,
        spec.orFilters,
        1,
        tableName,
        context?.accountId,
        context?.isAdmin ? undefined : context?.scope,
      )
      const querySql = `DELETE FROM ${tableName} ${whereSql} RETURNING *`
      const result = await pool.query(querySql, params)
      const data = (spec.single || spec.maybeSingle) ? (result.rows[0] ?? null) : result.rows
      return { data, error: null, status: 200, statusText: 'OK' }
    }

    if (spec.action === 'upsert') {
      const rows = Array.isArray(spec.values) ? spec.values : [spec.values]
      if (rows.length === 0) {
        return { data: [] as any, error: null, status: 200, statusText: 'OK' }
      }

      const keys = Object.keys(rows[0])
      const colNames = keys.map((k) => `"${sanitizeIdentifier(k)}"`).join(', ')
      const rawConflict = spec.onConflict || 'id'
      const conflictColList = rawConflict.split(',').map((c) => c.trim()).filter(Boolean)
      const conflictColsSql = conflictColList.map((c) => `"${sanitizeIdentifier(c)}"`).join(', ')

      const valueSets: string[] = []
      const params: any[] = []
      let pIdx = 1

      for (const row of rows) {
        const placeholders: string[] = []
        for (const k of keys) {
          placeholders.push(`$${pIdx++}`)
          const val = row[k]
          params.push(serializeDbParam(val, k))
        }
        valueSets.push(`(${placeholders.join(', ')})`)
      }

      let conflictClause = ''
      if (spec.ignoreDuplicates) {
        conflictClause = `ON CONFLICT (${conflictColsSql}) DO NOTHING`
      } else {
        const updateSet = keys
          .filter((k) => !conflictColList.includes(k))
          .map((k) => `"${sanitizeIdentifier(k)}" = EXCLUDED."${sanitizeIdentifier(k)}"`)
          .join(', ')
        conflictClause = `ON CONFLICT (${conflictColsSql}) DO UPDATE SET ${updateSet || `"${sanitizeIdentifier(conflictColList[0])}" = EXCLUDED."${sanitizeIdentifier(conflictColList[0])}"`}`
      }

      const querySql = `INSERT INTO ${tableName} (${colNames}) VALUES ${valueSets.join(', ')} 
        ${conflictClause} 
        RETURNING *`

      const result = await pool.query(querySql, params)
      const data = (spec.single || spec.maybeSingle)
        ? (result.rows[0] ?? null)
        : (Array.isArray(spec.values) || spec.columns ? result.rows : (result.rows[0] ?? null))
      return { data, error: null, status: 200, statusText: 'OK' }
    }

    return {
      data: null,
      error: { message: `Unsupported action: ${spec.action}` },
      status: 400,
      statusText: 'Bad Request',
    }
  } catch (err: any) {
    const errMessage =
      err?.message ||
      (Array.isArray(err?.errors) && err.errors.length > 0
        ? err.errors.map((e: any) => e?.message || String(e)).join('; ')
        : '') ||
      err?.code ||
      'Database query error'
    if (err?.code === '23505') {
      console.warn(`[executeLocalQuery] Unique conflict on ${spec.table} (${err.constraint || err.detail || '23505'})`)
    } else {
      console.error('[executeLocalQuery] Error:', errMessage)
    }
    return {
      data: null,
      error: { message: errMessage, code: err?.code, details: err?.detail },
      status: 500,
      statusText: 'Internal Server Error',
    }
  }
}
