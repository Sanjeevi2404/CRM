import type { QuerySpec } from './types'

export class ClientQueryBuilder<T = any> implements PromiseLike<{ data: any; error: any; count?: number | null }> {
  private spec: QuerySpec

  constructor(table: string) {
    this.spec = {
      table,
      action: 'select',
      filters: [],
      orders: [],
    }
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

  containedBy(column: string, value: any) {
    this.spec.filters?.push({ type: 'containedBy', column, value })
    return this
  }

  not(column: string, operator: string, value: any) {
    this.spec.filters?.push({ type: 'not', column, operator, value })
    return this
  }

  filter(column: string, operator: string, value: any) {
    this.spec.filters?.push({ type: operator, column, value, operator })
    return this
  }

  or(filters: string) {
    this.spec.orFilters = filters
    return this
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.spec.orders?.push({
      column,
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst ?? false,
    })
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
    const execute = async (): Promise<{ data: any; error: any; count?: number | null }> => {
      try {
        const res = await fetch('/api/db/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.spec),
        })
        const contentType = res.headers.get('content-type') || ''
        if (!contentType.includes('application/json')) {
          return {
            data: null,
            error: { message: `Query failed with HTTP ${res.status}`, code: String(res.status) },
          }
        }
        const json = await res.json()
        if (!res.ok && !json?.error) {
          return {
            data: null,
            error: { message: `Query failed with HTTP ${res.status}`, code: String(res.status) },
          }
        }
        return json
      } catch (err: any) {
        return {
          data: null,
          error: { message: err?.message || 'Network error executing query' },
        }
      }
    }

    return execute().then(onfulfilled, onrejected)
  }
}
