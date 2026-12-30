#!/bin/bash
# Switch only the runtime configuration of the already tested release.
set -Eeuo pipefail
umask 077
base=/var/lib/family-finance
cd "$base"
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
exec 8>release.lock; flock -n 8
trap 'echo "Preflight stopped at line $LINENO"' ERR
test ! -e private/migrated
out=$(cat private/rehearsed)
[[ "$out" =~ ^backups/source-[0-9TZ-]+-[a-f0-9]{16}$ ]]
test -f "$out/target-verified"
(cd "$out" && sha256sum --check SHA256SUMS >/dev/null)
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' family-finance-db)" = none
test "$(docker inspect -f '{{.State.Running}}' ff-web)" = true
release=$(readlink -f current)
[[ "$release" == "$base"/releases/release-* ]]
mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/run/finance.json"}}{{.Source}}{{end}}{{end}}' ff-web)
test "$mount" = "$release/runtime.json"
test -s "$mount"
node ops/transfer.cjs verify-target "$out"
node ops/transfer.cjs verify-source "$out"
# Keep rollback settings private. Only the application account is granted to the web container.
stamp=$(openssl rand -hex 8)
before="$base/private/runtime-before-$stamp.json"
cp "$mount" "$before"
chmod 600 "$before"
next="$release/verified-$stamp.json"
node - "$mount" "$next" <<'JS'
const fs=require('fs'),assert=require('assert/strict')
const cfg=JSON.parse(fs.readFileSync(process.argv[2]))
const env=require('/root/family-finance/node_modules/dotenv').parse(fs.readFileSync('/root/family-finance/.env'))
assert.equal(cfg.DATABASE_URL,env.DATABASE_URL)
const pw=fs.readFileSync('private/application','utf8').trim()
assert(/^[0-9a-f]{72}$/.test(pw))
cfg.DATABASE_URL='postgresql://ff_app:'+pw+'@localhost/finance?host=%2Fvar%2Frun%2Fpostgresql'
cfg.RECEIPT_IMAGE_STORAGE_BACKEND='local'
for(const k of Object.keys(cfg))if(k.startsWith('SUPABASE_')||k==='DIRECT_URL')delete cfg[k]
fs.writeFileSync(process.argv[3],JSON.stringify(cfg),{mode:0o600,flag:'wx'})
JS
chown 1000:1000 "$next"
test -f /etc/cron.d/family-finance-private-backup
systemctl is-active --quiet cron
image=$(docker inspect -f '{{.Image}}' ff-web)
validate_client(){
  "$@" node - <<'JS'
const fs=require('fs'),assert=require('assert/strict')
const {Client}=require('pg')
const cfg=JSON.parse(fs.readFileSync('/run/finance.json'))
assert(!Object.keys(cfg).some(k=>k.startsWith('SUPABASE_')))
async function check(){
 const c=new Client({connectionString:cfg.DATABASE_URL,connectionTimeoutMillis:7000,query_timeout:10000})
 await c.connect()
 try {
   await c.query('BEGIN READ ONLY')
   const {rows:[v]}=await c.query(`SELECT current_database()='finance' AND current_user='ff_app' AND inet_server_addr() IS NULL AND EXISTS (SELECT 1 FROM public."Transaction" t JOIN public."Account" a ON a.id=t."accountId") AS ok`)
   assert(v.ok)
   await c.query('SELECT t."isRecurring", a."cardNumber", f."source", r."storeId" FROM public."Transaction" t JOIN public."Account" a ON t."accountId"=a.id LEFT JOIN public."FileUpload" f ON f.id=t."fileUploadId" LEFT JOIN public."Receipt" r ON false LIMIT 1')
   await c.query('ROLLBACK')
 } finally{await c.end()}
}
check().catch(()=>{process.exitCode=1})
JS
}
validate_client docker run -i --rm --network none --user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges -v "$release/app:/app:ro" -v "$base/socket:/var/run/postgresql:ro" -v "$next:/run/finance.json:ro" -w /app "$image"
echo 'Isolated application connection confirmed'
probe(){
  for i in $(seq 1 20); do
    if curl -fsS --max-time 4 http://127.0.0.1:3000/login | grep -i 'family finance' >/dev/null; then return 0;fi
    sleep 1
  done
  return 1
}
rollback(){
  trap - ERR
  cp "$before" "$mount.rollback"
  chmod 600 "$mount.rollback"
  chown 1000:1000 "$mount.rollback"
  mv "$mount.rollback" "$mount"
  docker restart ff-web >/dev/null
  echo 'Previous runtime restored'
  exit 1
}
# Recheck the source with the application stopped, so even the last write is accounted for.
trap rollback ERR
docker stop --time 15 ff-web >/dev/null
node ops/transfer.cjs verify-source "$out"
mv "$next" "$mount"
docker start ff-web >/dev/null
probe
validate_client docker exec -i ff-web
test "$(curl -sS --max-time 7 https://osadchi-systems.com/api/system/health -o /dev/null -w '%{http_code}')" = 401
curl -fsS --retry 2 --max-time 8 https://osadchi-systems.com/login -D - -o /dev/null | grep -i '^x-frame-options: DENY' >/dev/null
printf '%s\n' "$out" > private/migrated.tmp
mv private/migrated.tmp private/migrated
trap - ERR
echo 'Private PostgreSQL active and HTTPS verified'
