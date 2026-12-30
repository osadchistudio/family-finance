#!/bin/bash
set -Eeuo pipefail
umask 077
base=/var/lib/family-finance
cd "$base"
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
exec 8>release.lock; flock -n 8
trap 'echo "Validation stopped at line $LINENO"' ERR
test -s private/migrated
out=$(cat private/migrated)
[[ "$out" =~ ^backups/source-[0-9TZ-]+-[a-f0-9]{16}$ ]]
test -f "$out/target-verified"
(cd "$out" && sha256sum --check SHA256SUMS >/dev/null)
test "$(stat -c %u:%a .)" = 0:700
test "$(stat -c %u:%a "$out")" = 0:700
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' family-finance-db)" = none
test "$(docker inspect -f '{{.State.Running}}' ff-web)" = true
test "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' ff-web)" = true
grep -Fq '22 2 * * * root test ! -s /var/lib/family-finance/private/migrated || /bin/bash /var/lib/family-finance/ops/backup.sh' /etc/cron.d/family-finance-private-backup
systemctl is-active --quiet cron
release=$(readlink -f current)
[[ "$release" == "$base"/releases/release-* ]]
test -f "$release/app/server.js"
echo 'Private backup permissions, network isolation and schedule confirmed'
# Use a throwaway instance with no network and no real session keys.
# Run the normal login handler against one random test credential in memory.
image=$(docker inspect -f '{{.Image}}' ff-web)
docker run -i --rm --network none --user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --log-driver none --tmpfs /tmp:rw,noexec,nosuid,size=64m --memory 320m --pids-limit 96 \
  -v "$release/app:/app:ro" -v "$base/socket:/var/run/postgresql:ro" \
  -v "$release/runtime.json:/run/finance.json:ro" -w /app "$image" node - <<'JS'
const {spawn}=require('node:child_process')
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const cfg=JSON.parse(fs.readFileSync('/run/finance.json'))
const url=new URL(cfg.DATABASE_URL)
assert.equal(url.searchParams.get('host'),'/var/run/postgresql')
assert.equal(url.username,'ff_app')
assert.equal(url.pathname,'/finance')
assert.equal(cfg.RECEIPT_IMAGE_STORAGE_BACKEND,'local')
assert(!Object.keys(cfg).some(k=>k.startsWith('SUPABASE_')))
assert(cfg.AUTH_PASSWORD_SCRYPT&&cfg.AUTH_COOKIE_TOKEN&&!cfg.LOCAL_AUTH_BYPASS)
url.searchParams.set('options','-c default_transaction_read_only=on')
const nonce=()=>crypto.randomBytes(32).toString('hex')
const username=nonce(),password=nonce(),salt=crypto.randomBytes(16)
const digest=crypto.createHash('sha256').update(password).digest('hex')
const proof=crypto.scryptSync(digest,salt,32,{N:32768,r:8,p:3,maxmem:67108864})
const base='http://127.0.0.1:3000'
const server=spawn(process.execPath,['server.js'],{stdio:'ignore',env:{
  NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',APP_BASE_URL:base,HOSTNAME:'127.0.0.1',PORT:'3000',
  DATABASE_URL:url.href,AUTH_USERNAME:username,AUTH_COOKIE_TOKEN:nonce(),ENCRYPTION_SECRET:nonce(),
  AUTH_PASSWORD_SCRYPT:salt.toString('hex')+':'+proof.toString('hex')
}})
const request=(route,opts={})=>fetch(base+route,{redirect:'error',signal:AbortSignal.timeout(12000),...opts})
async function verify(){
  let ready=false
  for(let i=0;i<30;i++){
    if(await request('/login').then(r=>r.ok).catch(()=>false)){ready=true;break}
    await new Promise(resolve=>setTimeout(resolve,500))
  }
  assert(ready)
  assert.equal((await request('/api/transactions?limit=1')).status,401)
  const r=await request('/api/auth/login',{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify({username,password})})
  assert.equal(r.status,200)
  const cookie=r.headers.get('set-cookie')
  assert(cookie.includes('HttpOnly')&&cookie.includes('Secure'))
  const options={headers:{cookie:cookie.split(';')[0]}}
  const health=await request('/api/system/health',options)
  assert(health.ok&&(await health.json()).dbState==='up')
  const res=await request('/api/transactions?limit=1',options)
  assert(res.ok)
  const data=await res.json()
  assert(data.transactions.length===1&&data.total>0&&data.transactions[0].account.id===data.transactions[0].accountId)
  console.log('Isolated sign-in, health, transaction and account query passed')
}
verify().catch(()=>{process.exitCode=1}).finally(()=>server.kill('SIGKILL'))
JS
# Capture private post-migration checks. No user records or results go to CI.
node ops/transfer.cjs verify-source "$out"
node ops/transfer.cjs verify-target "$out"
node - "$out" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict')
const env=require('/root/family-finance/node_modules/dotenv').parse(fs.readFileSync('/root/family-finance/.env'))
const {Client}=require('/root/family-finance/node_modules/pg')
const dir=process.argv[2],meta=JSON.parse(fs.readFileSync(dir+'/snapshot.json'))
async function review(){
  const c=new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,query_timeout:18000})
  await c.connect()
  try {
    await c.query('BEGIN READ ONLY')
    const {rows}=await c.query(`SELECT t.relname, t.relrowsecurity, t.relacl::text AS acl,
      EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=t.oid) AS policies,
      has_table_privilege('anon',t.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') OR
      has_table_privilege('authenticated',t.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') AS grants
      FROM pg_class t WHERE t.relnamespace='public'::regnamespace AND t.relkind='r'
        AND t.relname=ANY($1::text[])`,[meta.inventory])
    assert.equal(rows.length,meta.inventory.length)
    const storage=await c.query("SELECT EXISTS(SELECT FROM storage.objects) AS files")
    await c.query('ROLLBACK')
    const report={checked:new Date().toISOString(),sourceAndTargetVerified:true,structure:rows,
      storageReview:storage.rows[0].files,dates:meta.dates,tables:meta.tables}
    fs.writeFileSync(dir+'/verification.json',JSON.stringify(report),{mode:0o600,flag:'wx'})
    if(rows.some(r=>r.grants&&(!r.relrowsecurity||r.policies)))console.log('Legacy permission review required')
    else console.log('Legacy access review complete')
    if(report.storageReview)console.log('Provider object review required')
    else console.log('Provider storage reconciliation complete')
  }finally{await c.end()}
}
review().catch(()=>{process.exitCode=1})
JS
