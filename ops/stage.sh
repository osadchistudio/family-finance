#!/bin/bash
set -Eeu -o pipefail
trap 'echo "Check stopped at stage line $LINENO"' ERR
umask 077
base=/var/lib/family-finance
cd "$base"
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
pg=family-finance-db
test "$(docker inspect -f '{{index .Config.Labels "finance.managed"}}:{{.HostConfig.NetworkMode}}' "$pg")" = postgres17:none
psql_owner() {
  docker exec -i "$pg" sh -c 'export PGPASSWORD="$(cat /run/secrets/owner)"; exec psql -qAtX -v ON_ERROR_STOP=1 -U ff_owner -d finance'
}
if [ "$(echo "SELECT count(*) FROM pg_tables WHERE schemaname='public'" | psql_owner)" = 0 ]; then
    { echo 'BEGIN;'; cat ops/empty-schema.sql; echo 'COMMIT;'; } | psql_owner >/dev/null
fi
test "$(echo "SELECT count(*) FROM pg_tables WHERE schemaname='public'" | psql_owner)" = 13
echo 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ff_app' | psql_owner >/dev/null
test "$(echo "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND has_table_privilege('ff_app',format('%I.%I',schemaname,tablename),'SELECT,INSERT,UPDATE,DELETE')" | psql_owner)" = 13
echo 'Schema ready'
bash ops/backup.sh --verify
echo 'Backup rehearsal passed'
cd /root/family-finance
node <<'JS'
const fs=require('fs')
const env=require('dotenv').parse(fs.readFileSync('.env'))
const ref=env.SUPABASE_PROJECT_REF
const db=new URL(env.DATABASE_URL)
async function inspectSource(){
  if (!/^[a-z0-9]{20}$/.test(ref)||!env.SUPABASE_MANAGEMENT_TOKEN||
     !(db.hostname==='db.'+ref+'.supabase.co'||(db.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(db.username).endsWith('.'+ref))))return
  console.log('Provider identity verified')
  const read=async path=>{
    const r=await fetch('https://api.supabase.com/v1/'+path,{headers:{Authorization:'Bearer '+env.SUPABASE_MANAGEMENT_TOKEN},redirect:'error',signal:AbortSignal.timeout(18000)})
    if(r.ok)return r.json()
    return null
  }
  const meta=await read('projects/'+ref)
  if (!meta||!(meta.id===ref||meta.ref===ref))return
  const org=await read('organizations/'+encodeURIComponent(meta.organization_slug||meta.organization_id))
  if(org?.plan==='free')console.log('Free tier verified')
  if(meta.status==='ACTIVE_HEALTHY')console.log('Source online')
  const backups=await read('projects/'+ref+'/database/backups')
  if (backups?.backups?.some(b=>b.status==='COMPLETED'))console.log('Managed restore point available')
  if (env.AUTH_COOKIE_TOKEN?.length>=32)console.log('Session prerequisite met')
}
inspectSource().catch(()=>{console.log('Metadata unavailable')})
JS
if command -v nginx >/dev/null && nginx -T 2>&1 | grep -E 'proxy_pass http://(127.0.0.1|localhost):3000[/;]' >/dev/null; then echo 'Reverse proxy compatible'; fi
if pm2 pid family-finance | grep -E '^[1-9][0-9]*$' >/dev/null; then echo 'Application manager ready'; fi
if [ "$(uname -m)" = x86_64 ]; then echo 'Build architecture compatible'; fi
