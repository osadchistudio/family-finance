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
test -s "$out/verification.json"
node ops/transfer.cjs verify-source "$out"
node - "$out" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const dir=process.argv[2]
const report=JSON.parse(fs.readFileSync(dir+'/verification.json'))
const meta=JSON.parse(fs.readFileSync(dir+'/snapshot.json'))
const cfg=JSON.parse(fs.readFileSync('current/runtime.json'))
assert(report.sourceAndTargetVerified && !report.storageReview)
assert.equal(new URL(cfg.DATABASE_URL).searchParams.get('host'),'/var/run/postgresql')
const env=require('/root/family-finance/node_modules/dotenv').parse(fs.readFileSync('/root/family-finance/.env'))
const {Client}=require('/root/family-finance/node_modules/pg')
const allowed=['Account','Category','CategoryKeyword','RecurringKeyword','FileUpload','Transaction','Setting','_prisma_migrations']
const roles=['anon','authenticated']
assert(meta.inventory.every(name=>allowed.includes(name)))
assert(['Account','Transaction'].every(name=>meta.inventory.includes(name)))
const c=new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,query_timeout:18000})
const state=async()=> (await c.query(`SELECT t.relname, t.relrowsecurity, t.relacl::text AS acl,
      t.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) AS owned,
      EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=t.oid) AS policies,
      has_table_privilege('anon',t.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') OR
      has_table_privilege('authenticated',t.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') OR
      has_any_column_privilege('anon',t.oid,'SELECT, INSERT, UPDATE') OR
      has_any_column_privilege('authenticated',t.oid,'SELECT, INSERT, UPDATE') AS grants
      FROM pg_class t WHERE t.relnamespace='public'::regnamespace AND t.relkind='r'
        AND t.relname=ANY($1::text[]) ORDER BY t.relname`,[meta.inventory])).rows
async function harden(){
  await c.connect()
  try {
    await c.query('BEGIN')
    await c.query("SET LOCAL lock_timeout='4s'")
    await c.query("SET LOCAL statement_timeout='10s'")
    const before=await state()
    assert.equal(before.length,meta.inventory.length)
    const inverse=['BEGIN;']
    for(const r of before){
      const prior=report.structure.find(s=>s.relname===r.relname)
      assert(prior&&prior.acl===r.acl&&prior.relrowsecurity===r.relrowsecurity&&prior.policies===r.policies)
      assert(allowed.includes(r.relname)&&r.owned)
      const relation='public."'+r.relname+'"'
      const {rows}=await c.query(`SELECT p.rolname, a.privilege_type, a.is_grantable
        FROM pg_class t CROSS JOIN LATERAL aclexplode(t.relacl) a JOIN pg_roles p ON p.oid=a.grantee
        WHERE t.relnamespace='public'::regnamespace AND t.relname=$1 AND p.rolname=ANY($2::text[])`,[r.relname,roles])
      for(const g of rows){
        assert(roles.includes(g.rolname)&&/^[A-Z]+$/.test(g.privilege_type))
        inverse.push('GRANT '+g.privilege_type+' ON TABLE '+relation+' TO '+g.rolname+(g.is_grantable?' WITH GRANT OPTION':'')+';')
      }
      if(!r.relrowsecurity&&!r.policies)inverse.push('ALTER TABLE '+relation+' DISABLE ROW LEVEL SECURITY;')
    }
    inverse.push('COMMIT;')
    const name=dir+'/prior-access-'+crypto.randomBytes(8).toString('hex')
    fs.writeFileSync(name+'.sql',inverse.join('\n')+'\n',{flag:'wx',mode:0o600})
    for(const r of before){
      const relation='public."'+r.relname+'"'
      if(r.grants)await c.query('REVOKE ALL PRIVILEGES ON TABLE '+relation+' FROM anon, authenticated RESTRICT')
      if(!r.relrowsecurity&&!r.policies)await c.query('ALTER TABLE '+relation+' ENABLE ROW LEVEL SECURITY')
      await c.query('SELECT 1 FROM '+relation+' LIMIT 0')
    }
    const after=await state()
    assert.equal(after.length,before.length)
    assert(after.every(r=>!r.grants&&(r.relrowsecurity||r.policies)))
    await c.query('COMMIT')
    const final=await state()
    assert.deepEqual(final,after)
    fs.writeFileSync(name+'.json',JSON.stringify({checked:new Date().toISOString(),before,after}),{flag:'wx',mode:0o600})
    console.log('Legacy API role restrictions verified')
  } catch(err){
    await c.query('ROLLBACK').catch(()=>{})
    throw err
  } finally {await c.end()}
}
harden().catch(err=>{
  if(['42501','55P03','2BP01','ERR_ASSERTION'].includes(err.code))console.log('Review',err.code)
  process.exitCode=1
})
JS
node ops/transfer.cjs verify-source "$out"
echo 'Source content unchanged after permission checks'
