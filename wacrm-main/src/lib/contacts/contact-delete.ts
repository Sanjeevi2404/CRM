import { pool } from '@/lib/db';

/**
 * Safely and atomically deletes a contact and all associated child entities
 * without violating any foreign key constraints.
 */
export async function deleteContactSafely(contactId: string, accountId: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 0. Verify if contact exists
    const checkRes = await client.query(
      `SELECT id FROM contacts WHERE id = $1 AND account_id = $2`,
      [contactId, accountId]
    );
    if (checkRes.rowCount === 0) {
      // If contact doesn't exist in this account, check if it exists at all
      const existsAny = await client.query(`SELECT id FROM contacts WHERE id = $1`, [contactId]);
      await client.query('COMMIT');
      // If it doesn't exist anywhere, it's already deleted (idempotent success)
      return existsAny.rowCount === 0;
    }

    // 1. Unlink deals from conversations of this contact
    await client.query(
      `
      UPDATE deals
      SET conversation_id = NULL
      WHERE conversation_id IN (
        SELECT id FROM conversations WHERE contact_id = $1 AND account_id = $2
      )
    `,
      [contactId, accountId]
    );

    // 2. Unlink deals directly attached to this contact
    await client.query(
      `
      UPDATE deals
      SET contact_id = NULL
      WHERE contact_id = $1 AND account_id = $2
    `,
      [contactId, accountId]
    );

    // 3. Unlink appointments from conversations / contact
    await client.query(
      `
      UPDATE appointments
      SET conversation_id = NULL, contact_id = NULL
      WHERE (contact_id = $1 OR conversation_id IN (SELECT id FROM conversations WHERE contact_id = $1))
        AND account_id = $2
    `,
      [contactId, accountId]
    );

    // 4. Clean up flow runs and events for this contact
    await client.query(
      `
      DELETE FROM flow_run_events
      WHERE flow_run_id IN (
        SELECT id FROM flow_runs
        WHERE (contact_id = $1 OR conversation_id IN (SELECT id FROM conversations WHERE contact_id = $1))
          AND account_id = $2
      )
    `,
      [contactId, accountId]
    );

    await client.query(
      `
      DELETE FROM flow_runs
      WHERE (contact_id = $1 OR conversation_id IN (SELECT id FROM conversations WHERE contact_id = $1))
        AND account_id = $2
    `,
      [contactId, accountId]
    );

    // 5. Clean up notifications
    await client.query(
      `
      DELETE FROM notifications
      WHERE (contact_id = $1 OR conversation_id IN (SELECT id FROM conversations WHERE contact_id = $1))
        AND account_id = $2
    `,
      [contactId, accountId]
    );

    // 6. Clean up tags, custom values, notes, broadcast_recipients, automation logs
    await client.query(`DELETE FROM contact_tags WHERE contact_id = $1`, [contactId]);
    await client.query(`DELETE FROM contact_custom_values WHERE contact_id = $1`, [contactId]);
    await client.query(`DELETE FROM contact_notes WHERE contact_id = $1`, [contactId]);
    await client.query(`DELETE FROM broadcast_recipients WHERE contact_id = $1`, [contactId]);
    await client.query(`UPDATE automation_pending_executions SET contact_id = NULL WHERE contact_id = $1`, [contactId]);
    await client.query(`UPDATE automation_logs SET contact_id = NULL WHERE contact_id = $1`, [contactId]);

    // 7. Clean up messages and conversations
    await client.query(
      `
      DELETE FROM messages
      WHERE conversation_id IN (SELECT id FROM conversations WHERE contact_id = $1 AND account_id = $2)
    `,
      [contactId, accountId]
    );

    await client.query(
      `
      DELETE FROM conversations
      WHERE contact_id = $1 AND account_id = $2
    `,
      [contactId, accountId]
    );

    // 8. Finally delete the contact
    const delRes = await client.query(
      `
      DELETE FROM contacts
      WHERE id = $1 AND account_id = $2
      RETURNING id
    `,
      [contactId, accountId]
    );

    await client.query('COMMIT');
    return (delRes.rowCount ?? 0) > 0;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    console.error('[deleteContactSafely] failed:', err);
    throw err;
  } finally {
    client.release();
  }
}
