'use strict'
// Only host-side, owner-only files. Tokens and file metadata never appear in output.
const fs=require('node:fs')
const crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const root='/var/lib/family-finance'
const vault=root+'/private/drive'
const config=vault+'/rclone.conf'
const target=vault+'/target.json'
const read=p=>fs.readFileSync(p,'utf8').trim()
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{5,150}$/.test(s)
const json=p=>JSON.parse(read(p))
let stage='local checks'
process.umask(0o077)
function save(path,obj){
  const tmp=path+'.'+crypto.randomBytes(6).toString('hex')
  fs.writeFileSync(tmp,JSON.stringify(obj),{flag:'wx',mode:0o600})
  fs.renameSync(tmp,path)
}
function setup(){
  stage='grant installation'
  const {folder,owner,token}=JSON.parse(fs.readFileSync(0,'utf8'))
  assert(id(folder)&&id(owner)&&token.access_token&&token.refresh_token)
  assert(token.token_type==='Bearer'&&Date.parse(token.expiry))
  if(fs.existsSync(target))assert.deepEqual(json(target),{owner,folder})
  else save(target,{owner,folder})
  // Force the first host run to renew the access token using the scoped grant.
  token.expiry='2000-01-01T00:00:00Z'
  if(!fs.existsSync(config))fs.writeFileSync(config,'[ffdrive]\ntype = drive\nscope = drive.file\nroot_folder_id = '+folder+'\ntoken = '+JSON.stringify(token)+'\n',{flag:'wx',mode:0o600})
}
function once(args){
  return execFileSync(vault+'/rclone',['--config',config,'--cache-dir',vault+'/cache','--retries','4','--retries-sleep','5s',
    '--low-level-retries','3','--contimeout','15s','--timeout','90s','--log-level','NOTICE',...args],
    {stdio:['ignore','pipe','pipe'],timeout:160000,encoding:'utf8'})
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms+crypto.randomInt(1200)))
async function client(args){
  for(let attempt=0;attempt<5;attempt++){
    try{return once(args)}
    catch(err){
      const limited=/rateLimitExceeded|quotaExceeded|rate limit exceeded|429|rate.limit|quota.*per minute/i.test(String(err.stderr))
      if(!limited||attempt===4)throw err
      await pause(Math.min(55000,6000*2**attempt))
    }
  }
}
function access(){
  const data=read(config)
  stage='scope verification'
  assert(/^scope\s*=\s*drive\.file\s*$/m.test(data))
  stage='refreshed token parsing'
  const token=JSON.parse(data.match(/^token\s*=\s*(.+)$/m)[1])
  stage='refreshed token lifetime'
  assert(token.refresh_token&&Date.parse(token.expiry)>Date.now())
  return token.access_token
}
async function request(path,patch){
  const headers={Authorization:'Bearer '+access()}
  const options={headers,redirect:'error'}
  if(patch){
    headers['Content-Type']='application/json'
    options.method='PATCH'
    options.body=JSON.stringify(patch)
  }
  const endpoint=path.startsWith('about')?'quota':path.includes('sha256Checksum')?'object':'folder'
  for(let attempt=0;attempt<5;attempt++){
    stage='Drive '+endpoint+' request'
    const res=await fetch('https://www.googleapis.com/drive/v3/'+path,{...options,signal:AbortSignal.timeout(25000)})
    if(res.ok)return res.json()
    const details=await res.json().catch(()=>({}))
    const reason=details?.error?.errors?.[0]?.reason
    const retry=[429,500,502,503,504].includes(res.status)||
      (res.status===403&&['rateLimitExceeded','userRateLimitExceeded','sharingRateLimitExceeded','backendError'].includes(reason))
    if(!patch&&retry&&attempt<4){
      const seconds=Math.min(60,Math.max(6*2**attempt,Number(res.headers.get('retry-after'))||0))
      await new Promise(resolve=>setTimeout(resolve,seconds*1000+crypto.randomInt(1500)))
      continue
    }
    stage='Drive '+endpoint+' HTTP '+res.status
    if(['appNotAuthorizedToFile','insufficientFilePermissions','insufficientPermissions','rateLimitExceeded','userRateLimitExceeded','forbidden','quotaExceeded','dailyLimitExceeded','accessNotConfigured','storageQuotaExceeded','downloadQuotaExceeded'].includes(reason))stage+=' '+reason
    throw Error('Provider check incomplete')
  }
}
function privateFile(f){
  assert(f.ownedByMe===true&&f.shared===false&&f.trashed===false&&id(f.id))
}
async function checkTarget(bytes){
  stage='folder identity'
  const {folder,owner}=json(target)
  assert(id(folder)&&id(owner))
  stage='protected configuration'
  assert.equal(fs.statSync(config).mode&0o077,0)
  stage='bound account folder'
  assert(read(config).match(/^root_folder_id\s*=\s*(\S+)/m)?.[1]===folder)
  stage='rclone renewal'
  // Trigger renewal with a narrow list of our folder. The official Drive
  // metadata request below checks storage quota and account ownership once.
  const token=JSON.parse(read(config).match(/^token\s*=\s*(.+)$/m)[1])
  if(!(Date.parse(token.expiry)>Date.now()+900000)){
    await client(['lsjson','ffdrive:','--max-depth','1','--files-only','--no-modtime','--no-mimetype'])
  }
  const about=await request('about?fields=user(permissionId),storageQuota(limit,usage)')
  stage='account identity'
  assert.equal(about.user.permissionId,owner)
  stage='storage headroom'
  const free=Number(about.storageQuota.limit)-Number(about.storageQuota.usage)
  assert(Number.isSafeInteger(free)&&free>bytes+100000000)
  stage='private folder'
  await pause(1200)
  const f=await request('files/'+folder+'?fields=id,mimeType,name,trashed,ownedByMe,shared')
  stage='folder privacy'
  privateFile(f)
  assert(f.id===folder&&f.mimeType==='application/vnd.google-apps.folder'&&f.name==='Family Finance Backups')
  return folder
}
async function metadata(folder,item){
  assert(id(item.id)&&/^ff-20\d{6}T\d{6}-[0-9a-f]{20}\.tar\.age$/.test(item.name))
  const file=await request('files/'+item.id+'?fields=id,name,size,parents,sha256Checksum,trashed,ownedByMe,shared')
  stage='object privacy'
  privateFile(file)
  assert(file.id===item.id&&file.name===item.name&&file.parents.length===1&&file.parents[0]===folder)
  stage='Drive checksum'
  assert(Number(file.size)===item.bytes&&file.sha256Checksum===item.digest)
}
async function transfer(){
  const [stamp,work]=process.argv.slice(3)
  assert(/^20\d{6}T\d{6}$/.test(stamp)&&/^private\/drive\/work\.[a-zA-Z0-9]+$/.test(work))
  const input=work+'/archive.age',output=work+'/readback.age'
  const bytes=fs.statSync(input).size
  assert(bytes>0&&bytes<=100000000)
  const body=fs.readFileSync(input)
  assert.equal(body.subarray(0,22).toString(),'age-encryption.org/v1\n')
  const digest=sha(body)
  const name='ff-'+stamp+'-'+digest.slice(0,20)+'.tar.age'
  const folder=await checkTarget(bytes)
  const ledger=vault+'/ledger.json'
  const state=fs.existsSync(ledger)?json(ledger):{folder,history:[]}
  assert.equal(state.folder,folder)
  stage='encrypted upload'
  const remote='ffdrive:'+name
  await client(['copyto',input,remote,'--immutable','--no-traverse','--drive-stop-on-upload-limit'])
  stage='uploaded file verification'
  await new Promise(resolve=>setTimeout(resolve,2500))
  const stat=JSON.parse(await client(['lsjson',remote,'--stat']))
  assert(stat.Name===name&&stat.Size===bytes&&!stat.IsDir&&id(stat.ID))
  const item={id:stat.ID,name,bytes,stamp,digest,at:Date.now()}
  await pause(1800)
  await metadata(folder,item)
  stage='download and integrity'
  await client(['copyto',remote,output,'--immutable','--no-traverse'])
  assert(sha(fs.readFileSync(output))===digest)
  state.history.push(item)
  save(ledger,state)
  console.log('Encrypted Drive upload and authenticated download match')
  // Only rotate unmodified items created by this job inside its own folder.
  // Retain at least two verified copies. Never empty the user's trash.
  stage='retention'
  while(state.history.length>2&&state.history[0].at<Date.now()-30*86400000){
    const oldest=state.history[0]
    assert(oldest.id!==item.id)
    await metadata(folder,oldest)
    const result=await request('files/'+oldest.id+'?fields=trashed',{trashed:true})
    assert(result.trashed)
    state.history.shift()
    save(ledger,state)
  }
}
async function run(){
  assert.equal(process.cwd(),root)
  const task=process.argv[2]
  if(task==='setup')setup()
  if(task==='transfer')return transfer()
  assert(['setup','preflight','audit'].includes(task))
  const folder=await checkTarget(0)
  if(task==='audit'){
    const ledger=json(vault+'/ledger.json')
    const latest=ledger.history.at(-1)
    assert(ledger.folder===folder&&read(vault+'/latest')===latest.stamp)
    await metadata(folder,latest)
  }
  console.log('Drive account, limited access, available space and privacy verified')
}
run().catch(err=>{
  if(err.status!==undefined) {
    console.log('Transfer utility exit status '+(Number.isInteger(err.status)?err.status:'interrupted'))
  }
  if(err.stderr){
    const detail=String(err.stderr)
    fs.appendFileSync(vault+'/client-errors.log',detail,{mode:0o600})
    if(/invalid_grant/i.test(detail))stage='authorization renewal declined'
    else if(/accessNotConfigured|insufficient.*scope/i.test(detail))stage='authorization scope'
    else if(/storageQuotaExceeded/i.test(detail))stage='account storage'
    else if(/userRateLimitExceeded/i.test(detail))stage='temporary per-user rate limit'
    else if(/rateLimitExceeded|quotaExceeded|rate limit exceeded|429/i.test(detail))stage='temporary provider rate limit'
    else if(/not.authorized.to.file|insufficient.permissions|insufficientFilePermissions|appNotAuthorizedToFile/i.test(detail))stage='application file permission'
    else if(/file not found|directory not found/i.test(detail))stage='folder lookup'
    else if(/invalid.client/i.test(detail))stage='authorization client'
    else if(/timeout|unreachable|no such host|connection refused/i.test(detail))stage='network connection'
    else if(/failed to parse|unmarshal|invalid character/i.test(detail))stage='client configuration format'
    else if(/couldn.t fetch token|oauth2|token expired/i.test(detail))stage='provider token renewal'
    else if(/permission denied|operation not permitted/i.test(detail))stage='host permission'
    else if(/unknown flag|unknown command|invalid argument/i.test(detail))stage='command syntax'
    else if(/couldn.t find root|root folder/i.test(detail))stage='root folder'
    else if(/invalid token|invalid Credentials|401/i.test(detail))stage='authentication'
    else if(/Failed to create file system/i.test(detail))stage='client initialization'
    else if(/403|forbidden/i.test(detail))stage='Google access denied'
  }
  console.log('Drive check stopped at '+stage)
  process.exitCode=1
})
