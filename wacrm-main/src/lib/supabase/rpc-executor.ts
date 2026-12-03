import { pool } from '@/lib/db'
import { getUserDepartmentScope } from '@/lib/auth/department-scope'

export async function executeLocalRpc(
  fnName: string,
  args: Record<string, any> = {},
  userId?: string
): Promise<{ data: any; error: { message: string; code?: string } | null }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (userId) {
      await client.query('SELECT set_config($1, $2, true)', ['request.jwt.claim.sub', userId])
      await client.query('SELECT set_config($1, $2, true)', [
        'request.jwt.claims',
        JSON.stringify({ sub: userId, role: 'authenticated' }),
      ])
    }

    const sanitizedFn = fnName.replace(/[^a-zA-Z0-9_]/g, '')

    // Fast-path for bump_conversation_on_inbound to avoid stored-procedure signature mismatch
    if (sanitizedFn === 'bump_conversation_on_inbound') {
      const convId = args.p_conversation_id
      const lastText = args.p_last_message_text || ''
      const lastAt = args.p_last_message_at || new Date().toISOString()
      await client.query(`
        UPDATE public.conversations
        SET unread_count = COALESCE(unread_count, 0) + 1,
            last_message_text = $2,
            last_message_at = $3,
            updated_at = NOW()
        WHERE id = $1
      `, [convId, lastText, lastAt])
      await client.query('COMMIT')
      return { data: null, error: null }
    }
    if (sanitizedFn === 'filter_contacts_by_tags' && userId) {
      const pRes = await client.query(
        'SELECT account_id, account_role FROM public.profiles WHERE user_id = $1 LIMIT 1',
        [userId],
      )
      const accId = pRes.rows[0]?.account_id as string | undefined
      const accRole = pRes.rows[0]?.account_role as string | undefined
      if (accId) {
        const tagIds = Array.isArray(args.p_tag_ids) ? args.p_tag_ids : []
        const search = args.p_search || null
        const limit = Number(args.p_limit ?? 25)
        const offset = Number(args.p_offset ?? 0)
        const scope =
          accRole && accRole !== 'owner' && accRole !== 'admin'
            ? await getUserDepartmentScope(accId, userId, accRole)
            : null

        const deptClause =
          scope && !scope.unrestricted
            ? `AND (
                c.department_id = ANY($5::uuid[])
                OR EXISTS (
                  SELECT 1 FROM public.conversations cv
                  WHERE cv.contact_id = c.id
                    AND (cv.department_id = ANY($5::uuid[]) OR cv.channel_id = ANY($6::uuid[]) OR cv.phone_number_id = ANY($7::text[]))
                )
                OR EXISTS (
                  SELECT 1 FROM public.deals dl
                  WHERE dl.contact_id = c.id
                    AND dl.pipeline_id = ANY($8::uuid[])
                )
              )`
            : ''

        const sqlParams: any[] = [accId, tagIds, search, limit, ...(scope && !scope.unrestricted ? [scope.departmentIds, scope.channelIds, scope.phoneNumberIds, scope.pipelineIds] : []), offset]
        const offsetParam = scope && !scope.unrestricted ? '$9' : '$5'

        const sql = `
          WITH matched AS (
            SELECT DISTINCT c.id, c.created_at
            FROM public.contacts c
            JOIN public.contact_tags ct ON ct.contact_id = c.id
            WHERE c.account_id = $1
              AND ct.tag_id = ANY($2::uuid[])
              AND (
                $3::text IS NULL
                OR c.name ILIKE '%' || $3 || '%'
                OR c.phone ILIKE '%' || $3 || '%'
                OR c.email ILIKE '%' || $3 || '%'
              )
              ${deptClause}
          ),
          page AS (
            SELECT id, count(*) OVER() AS total_count
            FROM matched
            ORDER BY created_at DESC, id
            LIMIT $4 OFFSET ${offsetParam}
          )
          SELECT row_to_json(c.*) AS contact, page.total_count
          FROM page
          JOIN public.contacts c ON c.id = page.id
          ORDER BY c.created_at DESC, c.id
        `
        const res = await client.query(sql, sqlParams)
        await client.query('COMMIT')
        return { data: res.rows, error: null }
      }
    }

    const keys = Object.keys(args)
    const params: any[] = []
    let callSql = ''

    if (keys.length === 0) {
      callSql = `SELECT * FROM public."${sanitizedFn}"()`
    } else {
      const argParts = keys.map((k, idx) => {
        const sanitizedKey = k.replace(/[^a-zA-Z0-9_]/g, '')
        const val = args[k]
        if (val !== null && val !== undefined && typeof val === 'object') {
          if (!Array.isArray(val)) {
            params.push(JSON.stringify(val))
          } else {
            const hasObjectElements = val.some((item) => typeof item === 'object' && item !== null)
            const isJsonParamName = /(?:node|param|json|payload|metadata|config)/i.test(sanitizedKey)
            if (hasObjectElements || isJsonParamName) {
              params.push(JSON.stringify(val))
            } else {
              params.push(val)
            }
          }
        } else {
          params.push(val)
        }
        return `"${sanitizedKey}" := $${idx + 1}`
      })
      callSql = `SELECT * FROM public."${sanitizedFn}"(${argParts.join(', ')})`
    }

    const res = await client.query(callSql, params)
    await client.query('COMMIT')

    let data: any = res.rows
    if (res.rows.length === 1 && Object.keys(res.rows[0]).length === 1) {
      data = Object.values(res.rows[0])[0]
    }

    return { data, error: null }
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {})
    console.error(`[executeLocalRpc] ${fnName} error:`, err)
    return { data: null, error: { message: err.message, code: err.code } }
  } finally {
    client.release()
  }
}
