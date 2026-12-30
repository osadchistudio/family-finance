'use strict'
// This module runs on the application host only. Never log a credential, URL or response.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {createRequire}=require('node:module')
const app=createRequire('/root/family-finance/package.json')
const env=app('dotenv').parse(fs.readFileSync('/root/family-finance/.env'))
const ref=env.SUPABASE_PROJECT_REF
const digest=data=>crypto.createHash('sha256').update(data).digest('hex')
const read=p=>fs.readFileSync(p,'utf8').trim()
const base='/var/lib/family-finance'
let stage='setup'
process.umask(0o077)
async function storage(){
  stage='provider identity'
  assert.equal(process.cwd(),base)
  assert(/^[a-z0-9]{20}$/.test(ref)&&env.SUPABASE_MANAGEMENT_TOKEN)
  const url=new URL(env.DATABASE_URL)
  assert(url.hostname==='db.'+ref+'.supabase.co'||(url.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(url.username).endsWith('.'+ref)))
  const mgmt=async path=>{
    const res=await fetch('https://api.supabase.com/v1/'+path,{redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+env.SUPABASE_MANAGEMENT_TOKEN}})
    assert(res.ok)
    return res.json()
  }
  const project=await mgmt('projects/'+ref)
  assert((project.ref===ref||project.id===ref)&&project.status==='ACTIVE_HEALTHY')
  stage='free plan confirmation'
  const orgRef=project.organization_slug||project.organization_id
  assert(orgRef)
  const org=await mgmt('organizations/'+encodeURIComponent(orgRef))
  assert.equal(org.plan,'free')
  stage='storage authorization'
  let key=env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key||key.startsWith('replace-')){
    const keys=await mgmt('projects/'+ref+'/api-keys?reveal=true')
    key=keys.find(k=>k.name==='service_role')?.api_key||keys.find(k=>k.type==='secret')?.api_key
  }
  assert(key&&key.length>30)
  const headers={apikey:key}
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
  const api=async(path,method='GET',data)=>{
    const options={method,headers:{...headers},redirect:'error',signal:AbortSignal.timeout(90000)}
    if(Buffer.isBuffer(data)){
      options.body=data
      options.headers['content-type']='application/octet-stream'
      options.headers['x-upsert']='false'
      options.headers['cache-control']='no-store'
    }else if(data){
      options.body=JSON.stringify(data)
      options.headers['content-type']='application/json'
    }
    const res=await fetch('https://'+ref+'.supabase.co/storage/v1/'+path,options)
    if(!res.ok)throw new Error('provider refused request')
    return res
  }
  const buckets=await (await api('bucket')).json()
  assert(Array.isArray(buckets))
  return {api,buckets}
}
async function preflight(){
  await storage()
  console.log('Free storage and server-side authorization confirmed')
  stage='private storage controls'
  const {Client}=app('pg')
  const c=new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,query_timeout:15000})
  await c.connect()
  try {
    await c.query('BEGIN READ ONLY')
    const {rows:[r]}=await c.query("SELECT relrowsecurity AND NOT EXISTS(SELECT 1 FROM pg_policy WHERE polrelid='storage.objects'::regclass) AS restricted FROM pg_class WHERE oid='storage.objects'::regclass")
    assert(r.restricted)
    await c.query('ROLLBACK')
  }finally{await c.end()}
  console.log('Default private storage policies confirmed')
}
function failed(){console.log('Offsite check stopped at '+stage);process.exitCode=1}
if(process.argv[2]==='preflight')preflight().catch(failed)
