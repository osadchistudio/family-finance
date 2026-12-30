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

const directory='private/offsite'
const stateFile=directory+'/ledger.json'
const partSize=16000000
const maxBytes=100000000
const keepBytes=650000000
const maxVersions=14
function persist(file,data){
  const tmp=file+'.'+crypto.randomBytes(6).toString('hex')
  fs.writeFileSync(tmp,JSON.stringify(data),{flag:'wx',mode:0o600})
  fs.renameSync(tmp,file)
}
function chunks(stamp,body){
  assert(/^20\d{6}T\d{6}$/.test(stamp))
  assert(body.length>0&&body.length<=maxBytes)
  const stem='ff-'+stamp+'-'+digest(body).slice(0,20)+'.tar.age'
  const parts=[]
  for(let pos=0;pos<body.length;pos+=partSize){
    const block=body.subarray(pos,pos+partSize)
    const name=body.length<=partSize?stem:stem+'.'+String(parts.length+1).padStart(3,'0')
    parts.push({name,bytes:block.length,sha256:digest(block)})
  }
  return parts
}
function expired(history){
  let sum=0
  return [...history].sort((a,b)=>b.stamp.localeCompare(a.stamp)).filter((v,i)=>{
    sum+=v.bytes
    return i>=maxVersions||sum>keepBytes
  })
}
async function transfer(){
  stage='archive validation'
  const [stamp,work]=process.argv.slice(3)
  assert(/^20\d{6}T\d{6}$/.test(stamp))
  assert(/^private\/offsite\/work\.[a-zA-Z0-9]+$/.test(work))
  const body=fs.readFileSync(work+'/archive.age')
  assert(body.subarray(0,22).toString().startsWith('age-encryption.org/v1\n'))
  const parts=chunks(stamp,body)
  const bucket='ff-offsite-'+digest(read(directory+'/recipient')).slice(0,16)
  const {api,buckets}=await storage()
  stage='private bucket'
  const known=fs.existsSync(stateFile)
  const ledger=known?JSON.parse(read(stateFile)):{bucket,history:[],pending:[]}
  assert.equal(ledger.bucket,bucket)
  if(!buckets.some(b=>b.id===bucket)){
    assert(!known)
    await api('bucket','POST',{id:bucket,name:bucket,public:false,file_size_limit:partSize,allowed_mime_types:['application/octet-stream']})
  }
  const conf=await (await api('bucket/'+bucket)).json()
  assert(conf.id===bucket&&conf.public===false&&Number(conf.file_size_limit)===partSize)
  assert(!ledger.history.some(v=>v.stamp===stamp))
  stage='capacity guard'
  async function listing(){
    const list=await (await api('object/list/'+bucket,'POST',{prefix:'',offset:0,limit:1000})).json()
    assert(Array.isArray(list)&&list.length<1000)
    const entries=new Map()
    for(const item of list){
      const n=Number(item.metadata?.size)
      assert(Number.isSafeInteger(n)&&n>0)
      entries.set(item.name,n)
    }
    return entries
  }
  const current=await listing()
  assert([...current.values()].reduce((a,b)=>a+b,0)+body.length<=850000000)
  assert(parts.every(p=>!current.has(p.name)))
  const record={stamp,bytes:body.length,sha256:digest(body),parts}
  ledger.pending.push(record)
  persist(stateFile,ledger)
  const fd=fs.openSync(work+'/readback.age','wx',0o600)
  try{
    for(const [i,p] of parts.entries()){
      stage='encrypted upload'
      await api('object/'+bucket+'/'+p.name,'POST',body.subarray(i*partSize,i*partSize+p.bytes))
      stage='authenticated read-back'
      const remote=await api('object/authenticated/'+bucket+'/'+p.name)
      const data=Buffer.from(await remote.arrayBuffer())
      assert(data.length===p.bytes&&digest(data)===p.sha256)
      fs.writeFileSync(fd,data)
    }
    fs.fsyncSync(fd)
  }finally{fs.closeSync(fd)}
  assert.equal(digest(fs.readFileSync(work+'/readback.age')),record.sha256)
  const check=await listing()
  assert(parts.every(p=>check.get(p.name)===p.bytes))
  console.log('Private encrypted object verified by download')
  record.checked=new Date().toISOString()
  ledger.history.push(record)
  ledger.pending=ledger.pending.filter(v=>v!==record)
  persist(stateFile,ledger)
  stage='verified retention'
  // Only rotate our own named archives after the newest copy passed read-back.
  const old=expired(ledger.history)
  assert(!old.includes(record))
  const discarded=old.concat(ledger.pending)
  const names=discarded.flatMap(v=>v.parts).filter(p=>check.get(p.name)===p.bytes).map(p=>p.name)
  const retained=ledger.history.filter(v=>!old.includes(v))
  const protectedNames=new Set(retained.flatMap(v=>v.parts.map(p=>p.name)))
  assert(names.every(n=>/^ff-20\d{6}T\d{6}-[a-f0-9]{20}\.tar\.age(?:\.\d{3})?$/.test(n)&&!protectedNames.has(n)))
  if(names.length){
    await api('object/'+bucket,'DELETE',{prefixes:names})
    const remaining=await listing()
    assert(names.every(n=>!remaining.has(n))&&parts.every(p=>remaining.get(p.name)===p.bytes))
  }
  ledger.history=retained
  ledger.pending=[]
  persist(stateFile,ledger)
}
if(process.argv[2]==='transfer')transfer().catch(failed)
