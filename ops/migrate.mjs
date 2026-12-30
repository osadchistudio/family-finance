// Move only application data. Source is always read-only, never seeded or reset.
import { Client } from 'pg'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const tables = ['Account','Category','CategoryKeyword','RecurringKeyword','Store','Product','ProductAlias',
  'FileUpload','Transaction','Receipt','ReceiptItem','PriceObservation','Setting']
async function readRows(client, name, fn) {
  assert(tables.includes(name))
  const cursor = 'rows_' + name.toLowerCase()
  await client.query('DECLARE '+cursor+' NO SCROLL CURSOR FOR SELECT to_jsonb(t)::text AS data FROM public."'+name+'" t ORDER BY id COLLATE "C"')
  const hash=createHash('sha256')
  let count=0
  for (;;) {
    const {rows}=await client.query('FETCH FORWARD 200 FROM '+cursor)
    if (!rows.length) break
    const data=rows.map(item=>item.data)
    count+=data.length
    for(const row of data) hash.update(row+'\n')
    if(fn)await fn('['+data.join(',')+']')
  }
  await client.query('CLOSE '+cursor)
  return { count, hash: hash.digest('hex') }
}
async function layout(client) {
  const { rows }=await client.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY table_name COLLATE \"C\", column_name COLLATE \"C\"",[tables])
  assert.equal(new Set(rows.map(r=>r.table_name)).size,tables.length)
  return rows
}
async function copy(sourceConfig, targetConfig, verifyOnly=false) {
  const source=new Client(sourceConfig), target=new Client(targetConfig)
  try {
    await source.connect()
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    await target.connect()
    await target.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
    for (const db of [source,target]) {
      await db.query("SET LOCAL TIME ZONE 'UTC'")
      await db.query("SET LOCAL lock_timeout='5s'")
      await db.query("SET LOCAL statement_timeout='90s'")
    }
    assert.deepEqual(await layout(source),await layout(target))
    const report={}
    for(const table of tables){
      if(!verifyOnly){
        const existing=await target.query('SELECT 1 FROM public."'+table+'" LIMIT 1')
        if(existing.rowCount) throw Error('Target must be empty')
      }
      const transfer=verifyOnly?null:async data=>{
        await target.query('INSERT INTO public."'+table+'" SELECT * FROM jsonb_populate_recordset(NULL::public."'+table+'", $1::jsonb)',[data])
      }
      const origin=await readRows(source,table,transfer)
      const result=await readRows(target,table)
      assert.deepEqual(result,origin)
      report[table]=origin
    }
    if(!report.Transaction.count||!report.Account.count)throw Error('Empty financial history')
    const missing=await target.query(`SELECT 1 FROM public."Transaction" t LEFT JOIN public."Account" a ON a.id=t."accountId" LEFT JOIN public."FileUpload" u ON u.id=t."fileUploadId" WHERE a.id IS NULL OR (t."fileUploadId" IS NOT NULL AND u.id IS NULL) LIMIT 1`)
    assert.equal(missing.rowCount,0)
    const {rows:[dates]}=await target.query('SELECT min(date) AS first, max(date) AS last FROM public."Transaction"')
    const {rows:images}=await target.query('SELECT "imageStorageKey","thumbnailStorageKey" FROM public."Receipt" WHERE "imageStorageKey" IS NOT NULL OR "thumbnailStorageKey" IS NOT NULL')
    await source.query('ROLLBACK')
    await target.query(verifyOnly?'ROLLBACK':'COMMIT')
    return {report,dates,images}
  } finally {
    await Promise.allSettled([source.end(),target.end()])
  }
}
export {copy}
