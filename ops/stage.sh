#!/bin/bash
set -Eeuo pipefail
umask 077
cd /var/lib/family-finance
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
exec 8>release.lock; flock -n 8
trap 'echo "Import stopped at line $LINENO"' ERR
test ! -e private/migrated
test -f private/rehearsed
out=$(cat private/rehearsed)
[[ "$out" =~ ^backups/source-[0-9TZ-]+-[a-f0-9]{16}$ ]]
test -f "$out/rehearsed"
(cd "$out" && sha256sum --check SHA256SUMS >/dev/null)
test -f /etc/cron.d/family-finance-private-backup
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' family-finance-db)" = none
node ops/transfer.cjs verify-source "$out"
node <<'JS'
const fs=require('node:fs'), crypto=require('node:crypto'),assert=require('node:assert/strict')
const dir=fs.readFileSync('private/rehearsed','utf8').trim()
for(const ref of JSON.parse(fs.readFileSync(dir+'/assets.json'))){
  assert(!ref.cloud && /^receipts\/[a-zA-Z0-9_-]+\/[A-Za-z0-9._-]+$/.test(ref.rel))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync('runtime-data/'+ref.rel)).digest('hex'),ref.digest)
}
JS
if [ ! -f "$out/target-imported" ]; then
   node ops/transfer.cjs import "$out"
   touch "$out/target-imported"
fi
node ops/transfer.cjs verify-target "$out"
bash ops/backup.sh --verify
echo 'PostgreSQL backup restored and compared in independent database'
node ops/transfer.cjs verify-source "$out"
node ops/transfer.cjs verify-target "$out"
touch "$out/target-verified"
