export interface FilterItem {
  type: string
  column: string
  value?: any
  operator?: string
}

export interface OrderItem {
  column: string
  ascending?: boolean
  nullsFirst?: boolean
}

export interface QuerySpec {
  table: string
  schema?: string
  action: 'select' | 'insert' | 'update' | 'delete' | 'upsert'
  columns?: string
  values?: any
  filters?: FilterItem[]
  orFilters?: string
  orders?: OrderItem[]
  limit?: number
  offset?: number
  single?: boolean
  maybeSingle?: boolean
  countType?: 'exact' | 'planned' | 'estimated'
  headOnly?: boolean
  onConflict?: string
  ignoreDuplicates?: boolean
}

export interface QueryResult<T = any> {
  data: T | null
  error: { message: string; code?: string; details?: string } | null
  count?: number | null
  status: number
  statusText: string
}
