#!/bin/bash
set -eu
umask 077
cd /var/lib/family-finance
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
test ! -e private/migrated
test -s current/runtime.json
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.State.Running}}' ff-web)" = true
cd /root/family-finance
node <<'JS'
const fs=require('fs')
const e=require('dotenv').parse(fs.readFileSync('.env'))
const runtime=JSON.parse(fs.readFileSync('/var/lib/family-finance/current/runtime.json'))
const ref=e.SUPABASE_PROJECT_REF
const creds=e.SUPABASE_MANAGEMENT_TOKEN
const request=(path,method='GET')=>fetch('https://api.supabase.com/v1/'+path,{method,headers:{Authorization:'Bearer '+creds},redirect:'error',signal:AbortSignal.timeout(30000)})
const meta=async path=>{const r=await request(path); if(!r.ok)throw Error();return r.json()}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function run(){
  if(!runtime.AUTH_PASSWORD_SCRYPT||runtime.AUTH_COOKIE_TOKEN?.length<32||runtime.DATABASE_URL!==e.DATABASE_URL)throw Error()
  const db=new URL(e.DATABASE_URL)
  if(!/^[a-z0-9]{20}$/.test(ref)||!creds||!(db.hostname==='db.'+ref+'.supabase.co'||
    (db.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(db.username).endsWith('.'+ref))))throw Error()
  const path='projects/'+ref
  let project=await meta(path)
  if(project.id!==ref&&project.ref!==ref)throw Error()
  const orgRef=project.organization_slug||project.organization_id
  if(!orgRef)throw Error()
  const org=await meta('organizations/'+encodeURIComponent(orgRef))
  if(org.plan!=='free'){console.log('Free plan not confirmed, stopped');process.exitCode=45;return}
  console.log('Application identity and free tier verified')
  if(['INACTIVE','PAUSED'].includes(project.status)){
    const r=await request(path+'/restore','POST')
    if(!r.ok){
      const msg=await r.text()
      if(/90 days|expired|frozen|cannot be restored|not restorable|no longer|too long/i.test(msg)) console.log('Archive recovery required')
      else if(/limit|maximum|exceed|upgrade/i.test(msg))console.log('Free plan limit')
      else console.log('Resume declined',r.status)
      process.exitCode=47;return
    }
    console.log('Provider accepted free resume')
  }
  for(let i=0;project.status!=='ACTIVE_HEALTHY'&&i<34;i++){
    await delay(10000)
    project=await meta(path)
    if(i===0 && /RESTOR|COMING_UP|ACTIVATING/.test(project.status))console.log('Resume in progress')
  }
  if(project.status!=='ACTIVE_HEALTHY'){console.log('Provider still pending');process.exitCode=48;return}
  console.log('Provider healthy')
  const {Client}=require('pg')
  const c=new Client({connectionString:e.DATABASE_URL,connectionTimeoutMillis:20000,query_timeout:30000})
  await c.connect()
  try {
    await c.query('BEGIN READ ONLY')
    const q=await c.query('SELECT EXISTS(SELECT FROM public."Transaction") AND EXISTS(SELECT FROM public."Account") AS valid')
    if(!q.rows[0].valid)throw Error()
    console.log('Financial history accessible')
    const names=['Account','Category','CategoryKeyword','RecurringKeyword','Store','Product','ProductAlias','FileUpload','Transaction','Receipt','ReceiptItem','PriceObservation','Setting']
    const {rows}=await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")
    if(names.every(n=>rows.some(r=>r.tablename===n)))console.log('Expected application tables confirmed')
    if(rows.some(r=>![...names,'_prisma_migrations'].includes(r.tablename)))console.log('Review additional public tables')
    await c.query('ROLLBACK')
  }finally{await c.end()}
}
run().catch(()=>{console.log('Verification incomplete');process.exitCode=49})
JS
