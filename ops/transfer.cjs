// All rows stay on the database host, under a root-only directory.
// A portable snapshot is captured and read back before any target insert.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {createRequire} = require('node:module')
const app = createRequire('/root/family-finance/package.json')
const {Client} = app('pg')
const env = app('dotenv').parse(fs.readFileSync('/root/family-finance/.env'))
const root = '/var/lib/family-finance'
const read = file => fs.readFileSync(file,'utf8').trim()
const target = {host:root+'/socket',database:'finance',user:'ff_app',password:read(root+'/private/application')}
const src = {connectionString:env.DATABASE_URL}
const tables = ['Account','Category','CategoryKeyword','RecurringKeyword','Store','Product','ProductAlias',
 'FileUpload','Transaction','Receipt','ReceiptItem','PriceObservation','Setting']
const mode=process.argv[2], out=process.argv[3]
let step='initialization'
function guard(ok){ if(!ok)throw new Error('Stopped for verification') }
const hash = buf => createHash('sha256').update(buf).digest('hex')
function save(file,obj){fs.writeFileSync(path.join(out,file),JSON.stringify(obj),{flag:'wx',mode:0o600})}
async function connect(opts, writable=false){
  const c = new Client({...opts,connectionTimeoutMillis:15000,query_timeout:65000})
  await c.connect()
  try {
    await c.query(writable?'BEGIN ISOLATION LEVEL SERIALIZABLE':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    await c.query("SET LOCAL TIME ZONE 'UTC'")
    await c.query("SET LOCAL lock_timeout='5s'")
    await c.query("SET LOCAL statement_timeout='55s'")
    await c.query("SET LOCAL row_security=off")
    return c
  } catch(error){await c.end();throw error}
}
async function layout(c) {
  const {rows}=await c.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY($1::text[]) ORDER BY table_name COLLATE \"C\",column_name COLLATE \"C\"",[tables])
  return rows
}
const core=['Account','Transaction','Category','FileUpload','CategoryKeyword']
const additions=new Map([['Account.cardNumber','NULL'],['Transaction.isRecurring','false'],['FileUpload.source',"'WEB'"]])
function names(meta,table){
  const cols=meta.layout.filter(r=>r.table_name===table).map(r=>r.column_name)
  guard(cols.includes('id')&&cols.every(col=>/^[a-zA-Z][a-zA-Z0-9_]*$/.test(col)))
  return cols.map(c=>'"'+c+'"').join(',')
}
async function compatible(c,meta,source=false){
  const cols=await layout(c)
  guard(core.every(t=>meta.tables[t])&&meta.tables.Transaction.count>0&&meta.tables.Account.count>0)
  guard(meta.inventory.every(t=>tables.includes(t)||t==='_prisma_migrations'))
  if(source){
    const now=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename)
    guard(JSON.stringify(now)===JSON.stringify(meta.inventory)&&JSON.stringify(cols)===JSON.stringify(meta.layout))
    return
  }
  const key=r=>r.table_name+'.'+r.column_name
  const sourceCols=new Set(meta.layout.map(key)),targetCols=new Set(cols.map(key))
  guard([...sourceCols].every(k=>targetCols.has(k)))
  for(const table of tables){
    guard(targetCols.has(table+'.id'))
    if(!meta.tables[table]){
      if(mode==='rehearse')console.log('New schema table: '+table)
      continue
    }
    for(const k of targetCols)if(k.startsWith(table+'.')&&!sourceCols.has(k)){
      guard(additions.has(k))
      if(mode==='rehearse')console.log('Apply schema default: '+k)
    }
  }
}
async function tableData(c,table,write=false,projection='*') {
  guard(tables.includes(table)||table==='_prisma_migrations')
  const name='public."'+table+'"'
  const sig=createHash('sha256')
  let count=0
  const file=path.join(out,table+'.ndjson')
  const fd=write?fs.openSync(file,'wx',0o600):null
  try {
    await c.query('DECLARE ff_rows NO SCROLL CURSOR FOR SELECT to_jsonb(t)::text AS data FROM (SELECT '+projection+' FROM '+name+') t ORDER BY id COLLATE "C"')
    for(;;){
      const {rows}=await c.query('FETCH FORWARD 250 FROM ff_rows')
      if(!rows.length)break
      const block=rows.map(r=>r.data+'\n').join('')
      if(write)fs.writeFileSync(fd,block)
      sig.update(block)
      count+=rows.length
    }
    await c.query('CLOSE ff_rows')
  }finally{if(write){fs.fsyncSync(fd);fs.closeSync(fd)}}
  const digest=sig.digest('hex')
  if(write)guard(hash(fs.readFileSync(file))===digest)
  return {count,digest}
}
async function fileRows(table,meta,fn) {
  const raw=fs.readFileSync(path.join(out,table+'.ndjson'))
  guard(hash(raw)===meta.digest)
  const lines=raw.toString().split('\n')
  guard(lines.pop()==='' && lines.length===meta.count)
  for(let i=0;i<lines.length;i+=200)await fn(lines.slice(i,i+200))
}
async function snapshot(){
  step='source connection'
  const c=await connect(src)
  try{
    step='source inventory'
    const inventory=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename)
    const meta={version:1,created:new Date().toISOString(),inventory,layout:await layout(c),tables:{},images:[]}
    save('inventory.json',inventory)
    step='read-only application snapshot'
    for(const table of [...tables,'_prisma_migrations']){
      if(inventory.includes(table))meta.tables[table]=await tableData(c,table,true)
    }
    guard(meta.tables.Transaction?.count>0 && meta.tables.Account?.count>0)
    meta.dates=(await c.query('SELECT min(date)::text AS first,max(date)::text AS last FROM public."Transaction"')).rows[0]
    await c.query('ROLLBACK')
    save('snapshot.json',meta)
    fs.copyFileSync('ops/empty-schema.sql',path.join(out,'schema.sql'),fs.constants.COPYFILE_EXCL)
    console.log('Read-only snapshot and file digests verified')
    if(inventory.some(t=>![...tables,'_prisma_migrations'].includes(t)))console.log('Additional table review needed')
    if(tables.some(t=>!inventory.includes(t)))console.log('Source has older schema')
    step='asset inventory'
    const refs=[]
    if(meta.tables.Receipt) await fileRows('Receipt',meta.tables.Receipt,async lines=>{
      for(const line of lines){
        const r=JSON.parse(line)
        for(const key of [r.imageStorageKey,r.thumbnailStorageKey])if(key)refs.push(key)
      }
    })
    const assets=[]
    for(const key of new Set(refs)){
      let data
      const cloud=key.startsWith('supabase://')
      const rel=key.replace(/^supabase:\/\/[^/]+\//,'').replace(/^local:\/\//,'')
      guard(/^receipts\/[a-zA-Z0-9_-]+\/[A-Za-z0-9._-]+$/.test(rel))
      if(cloud){
        const bucket=key.slice(11).split('/')[0]
        guard(bucket===env.SUPABASE_RECEIPTS_BUCKET && env.SUPABASE_SERVICE_ROLE_KEY && /^[a-z0-9]{20}$/.test(env.SUPABASE_PROJECT_REF))
        const token=env.SUPABASE_SERVICE_ROLE_KEY
        const url='https://'+env.SUPABASE_PROJECT_REF+'.supabase.co/storage/v1/object/authenticated/'+encodeURIComponent(bucket)+'/'+rel
        const r=await fetch(url,{headers:{apikey:token,Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'})
        guard(r.ok)
        data=Buffer.from(await r.arrayBuffer())
      }else{
        const fname=path.join(root,'runtime-data',rel)
        guard(fs.realpathSync(fname)===fname)
        data=fs.readFileSync(fname)
      }
      guard(data.length>0)
      const digest=hash(data)
      const file=path.join(out,'asset-'+digest)
      if(!fs.existsSync(file))fs.writeFileSync(file,data,{flag:'wx',mode:0o600})
      guard(hash(fs.readFileSync(file))===digest)
      assets.push({key,rel,digest,cloud})
    }
    save('assets.json',assets)
    if(assets.some(a=>a.cloud))console.log('Storage remapping required')
    console.log('Referenced media check passed')
  }finally{await c.end()}
}
async function verify(c,meta,source=false){
  await compatible(c,meta,source)
  for(const name of tables){
    if(!meta.tables[name]){
      if(!source)guard(!(await c.query('SELECT 1 FROM public."'+name+'" LIMIT 1')).rowCount)
      continue
    }
    const data=await tableData(c,name,false,names(meta,name))
    guard(data.digest===meta.tables[name].digest && data.count===meta.tables[name].count)
    if(!source)for(const [k,value] of additions){
      const [table,column]=k.split('.')
      if(table===name&&!meta.layout.some(r=>r.table_name===name&&r.column_name===column)){
        guard(!(await c.query('SELECT 1 FROM public."'+name+'" WHERE "'+column+'" IS DISTINCT FROM '+value+' LIMIT 1')).rowCount)
      }
    }
  }
  if(source&&meta.tables._prisma_migrations){
    const data=await tableData(c,'_prisma_migrations')
    guard(data.digest===meta.tables._prisma_migrations.digest&&data.count===meta.tables._prisma_migrations.count)
  }
}
async function restore(rehearsal) {
  const meta=JSON.parse(read(out+'/snapshot.json'))
  step='schema agreement'
  guard(meta.inventory.every(t=>tables.includes(t)||t==='_prisma_migrations'))

  const opts=rehearsal?{...target,user:'ff_owner',database:process.env.CHECK_DB,password:read(root+'/private/admin')}:target
  if(rehearsal) guard(/^ff_rehearsal_[a-f0-9]{16}$/.test(opts.database))
  const c=await connect(opts,true)
  try {
    await compatible(c,meta)
    step='target empty check'
    for(const table of tables) guard(!(await c.query('SELECT 1 FROM public."'+table+'" LIMIT 1')).rowCount)
    step='replay'
    for(const table of tables){
      if(!meta.tables[table])continue
      const cols=names(meta,table)
      await fileRows(table,meta.tables[table],async lines=>{
        await c.query('INSERT INTO public."'+table+'" ('+cols+') SELECT '+cols+' FROM jsonb_populate_recordset(NULL::public."'+table+'", $1::jsonb)', ['['+lines.join(',')+']'])
      })
    }
    step='restored data parity'
    await verify(c,meta)
    const broken=await c.query('SELECT 1 FROM public."Transaction" t LEFT JOIN public."Account" a ON a.id=t."accountId" LEFT JOIN public."FileUpload" u ON u.id=t."fileUploadId" WHERE a.id IS NULL OR (t."fileUploadId" IS NOT NULL AND u.id IS NULL) LIMIT 1')
    guard(broken.rowCount===0)
    await c.query('COMMIT')
    console.log(rehearsal?'Independent restore and full content comparison passed':'Private import and relationship checks passed')
  } finally {await c.end()}
}
async function run(){
  process.umask(0o077)
  guard(process.cwd()===root && /^backups\/source-[0-9TZ-]+-[a-f0-9]{16}$/.test(out))
  guard(mode.startsWith('verify-')||!fs.existsSync(root+'/private/migrated'))
  const source=new URL(env.DATABASE_URL)
  guard(/^[a-z0-9]{20}$/.test(env.SUPABASE_PROJECT_REF) &&
    (source.hostname==='db.'+env.SUPABASE_PROJECT_REF+'.supabase.co'||(source.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(source.username).endsWith('.'+env.SUPABASE_PROJECT_REF))))
  if(mode==='snapshot')return snapshot()
  if(mode==='rehearse')return restore(true)
  if(mode==='import')return restore(false)
  if(mode==='verify-source'||mode==='verify-target'){
    step='live comparison'
    const c=await connect(mode==='verify-source'?src:target)
    try{await verify(c,JSON.parse(read(out+'/snapshot.json')),mode==='verify-source');await c.query('ROLLBACK')}finally{await c.end()}
    console.log(mode==='verify-source'?'Source still matches snapshot':'Target still matches snapshot')
    return
  }
  throw Error()
}
run().catch(e=>{
  console.log('Check stopped at '+step)
  if(['42P01','42703','42501','23505','23503','23502','22P02','ETIMEDOUT','ENOTFOUND','ENOENT'].includes(e.code))console.log('Class',e.code)
  process.exitCode=1
})
