import type { QuerySpec } from './types'
import { executeLocalQuery, QueryContext } from './query-executor'
import { getUserFromCookies } from '@/lib/auth/local-auth'
import { getUserDepartmentScope } from '@/lib/auth/department-scope'
import { pool } from '@/lib/db'

export class ServerQueryBuilder<T = any> implements PromiseLike<{ data: any; error: any; count?: number | null }> {
  private spec: QuerySpec
  private context?: QueryContext

  constructor(table: string, context?: QueryContext) {
    this.spec = {
      table,
      action: 'select',
      filters: [],
      orders: [],
    }
    this.context = context
  }

  select(columns: string = '*', options?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }) {
    this.spec.columns = columns
    if (options?.count) this.spec.countType = options.count
    if (options?.head) this.spec.headOnly = true
    return this
  }

  insert(values: any) {
    this.spec.action = 'insert'
    this.spec.values = values
    return this
  }

  update(values: any) {
    this.spec.action = 'update'
    this.spec.values = values
    return this
  }

  delete() {
    this.spec.action = 'delete'
    return this
  }

  upsert(values: any, options?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.spec.action = 'upsert'
    this.spec.values = values
    if (options?.onConflict) this.spec.onConflict = options.onConflict
    if (options?.ignoreDuplicates) this.spec.ignoreDuplicates = options.ignoreDuplicates
    return this
  }

  eq(column: string, value: any) {
    this.spec.filters?.push({ type: 'eq', column, value })
    return this
  }

  neq(column: string, value: any) {
    this.spec.filters?.push({ type: 'neq', column, value })
    return this
  }

  gt(column: string, value: any) {
    this.spec.filters?.push({ type: 'gt', column, value })
    return this
  }

  gte(column: string, value: any) {
    this.spec.filters?.push({ type: 'gte', column, value })
    return this
  }

  lt(column: string, value: any) {
    this.spec.filters?.push({ type: 'lt', column, value })
    return this
  }

  lte(column: string, value: any) {
    this.spec.filters?.push({ type: 'lte', column, value })
    return this
  }

  like(column: string, pattern: string) {
    this.spec.filters?.push({ type: 'like', column, value: pattern })
    return this
  }

  ilike(column: string, pattern: string) {
    this.spec.filters?.push({ type: 'ilike', column, value: pattern })
    return this
  }

  is(column: string, value: any) {
    this.spec.filters?.push({ type: 'is', column, value })
    return this
  }

  in(column: string, values: any[]) {
    this.spec.filters?.push({ type: 'in', column, value: values })
    return this
  }

  contains(column: string, value: any) {
    this.spec.filters?.push({ type: 'contains', column, value })
    return this
  }

  filter(column: string, operator: string, value: any) {
    if (operator === 'eq') return this.eq(column, value)
    if (operator === 'neq') return this.neq(column, value)
    if (operator === 'gt') return this.gt(column, value)
    if (operator === 'gte') return this.gte(column, value)
    if (operator === 'lt') return this.lt(column, value)
    if (operator === 'lte') return this.lte(column, value)
    if (operator === 'in') return this.in(column, value)
    if (operator === 'like') return this.like(column, value)
    if (operator === 'ilike') return this.ilike(column, value)
    if (operator === 'is') return this.is(column, value)
    if (operator === 'contains') return this.contains(column, value)
    this.spec.filters?.push({ type: operator, column, value })
    return this
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.spec.orders?.push({
      column,
      ascending: options?.ascending !== false,
      nullsFirst: options?.nullsFirst,
    })
    return this
  }

  or(filters: string) {
    this.spec.orFilters = filters
    return this
  }

  not(column: string, operator: string, value: any) {
    this.spec.filters?.push({ type: 'not', column, operator, value })
    return this
  }

  limit(count: number) {
    this.spec.limit = count
    return this
  }

  range(from: number, to: number) {
    this.spec.offset = from
    this.spec.limit = to - from + 1
    return this
  }

  single() {
    this.spec.single = true
    return this
  }

  maybeSingle() {
    this.spec.maybeSingle = true
    return this
  }

  then<TResult1 = { data: any; error: any; count?: number | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    const execute = async () => {
      if (this.context?.isAdmin) {
        return executeLocalQuery<T>(this.spec, this.context)
      }
      let userId = this.context?.userId
      let accountId = this.context?.accountId
      let scope = this.context?.scope

      if (!accountId) {
        const user = await getUserFromCookies()
        if (user?.id) {
          userId = user.id
          const res = await pool.query(
            'SELECT account_id, account_role FROM public.profiles WHERE user_id = $1 LIMIT 1',
            [user.id]
          )
          accountId = res.rows[0]?.account_id
          const accRole = res.rows[0]?.account_role as string | undefined
          if (accountId && accRole !== 'owner' && accRole !== 'admin') {
            scope = await getUserDepartmentScope(accountId, user.id, accRole)
          }
        }
      }

      return executeLocalQuery<T>(this.spec, { userId, accountId, isAdmin: this.context?.isAdmin, scope })
    }

    return execute().then(onfulfilled, onrejected)
  }
}
