const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:Login%40123@127.0.0.1:5432/wacrm_local'
});

async function test() {
  const flowId = '6feefdc5-e8c2-4585-8c86-91dd518aa111';
  const ids = ['09d13ae9-0551-417a-8e89-19088be4cc51', 'ad1c47db-d54c-4fb1-a012-d3e4b15bf18f'];

  console.log('Testing direct pool.query with JS array...');
  try {
    const res = await pool.query(`UPDATE flows SET channel_ids = $1 WHERE id = $2 RETURNING id, channel_ids`, [ids, flowId]);
    console.log('Success! Result:', res.rows[0]);
  } catch (err) {
    console.error('pool.query with array failed:', err.message);
  }

  console.log('Testing pool.query with JSON.stringify (the failing behavior)...');
  try {
    await pool.query(`UPDATE flows SET channel_ids = $1 WHERE id = $2`, [JSON.stringify(ids), flowId]);
    console.log('JSON.stringify passed?');
  } catch (err) {
    console.log('Expected error with JSON.stringify:', err.message);
  }

  await pool.end();
}
test();
