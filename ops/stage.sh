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
test "$(uname -m)" = x86_64
test -s ops/.ff-recipient
grep -Eq '^age1pq1[a-z0-9]+$' ops/.ff-recipient
install -d -m 700 private/offsite
if [ -e private/offsite/recipient ]; then
  cmp -s private/offsite/recipient ops/.ff-recipient
else
  install -m 600 ops/.ff-recipient private/offsite/recipient
fi
node ops/offsite.cjs preflight
if [ ! -x private/offsite/age ]; then
  pkg=private/offsite/age-v1.4.0-linux-amd64.tar.gz
  curl --proto '=https' --proto-redir '=https' --max-time 90 -fsSL https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz -o "$pkg"
  printf '%s  %s\n' 63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd "$pkg" | sha256sum --check - >/dev/null
  tar -xzf "$pkg" -C private/offsite --strip-components=1 age/age age/age-keygen
  chmod 700 private/offsite/age private/offsite/age-keygen
fi
test "$(private/offsite/age --version)" = v1.4.0
printf 'probe' | private/offsite/age -R private/offsite/recipient >/dev/null
echo 'Pinned encryption tool and recipient verified'
test -s private/offsite/restore-tested
test -s private/offsite/ledger.json
test -s private/offsite/latest
# Run the ordinary single-recipient path once with the scheduler's reduced environment.
run_backup(){
  env -i SHELL=/bin/sh HOME=/root LOGNAME=root USER=root PATH=/usr/local/bin:/usr/bin:/bin /bin/bash /var/lib/family-finance/ops/offsite.sh
}
if [ ! -s private/offsite/schedule-verified ]; then
  bash ops/backup.sh
  run_backup
  test "$(cat private/offsite/restore-tested)" != "$(cat private/offsite/latest)"
  test -f "backups/$(cat private/offsite/latest)/complete"
  run_backup
fi
node <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const read=n=>fs.readFileSync('private/offsite/'+n,'utf8').trim()
const data=JSON.parse(read('ledger.json'))
assert.equal(data.bucket,'ff-offsite-'+crypto.createHash('sha256').update(read('recipient')).digest('hex').slice(0,16))
assert(data.history.some(v=>v.stamp===read('latest')&&v.checked&&v.parts.length>0))
assert(data.pending.length===0)
assert(data.history.length<=14)
assert(data.history.reduce((n,v)=>n+v.bytes,0)<=650000000)
assert(new Date(read('last-success')).valueOf()>Date.now()-86400000)
JS
echo 'Normal encrypted backup and retry behavior verified'
job=/etc/cron.d/family-finance-offsite
candidate=private/offsite/cron.expected
cat > "$candidate" <<'SCHEDULE'
SHELL=/bin/sh
PATH=/usr/local/bin:/usr/bin:/bin
45 2,8,14,20 * * * root umask 077; /bin/bash /var/lib/family-finance/ops/offsite.sh >>/var/lib/family-finance/private/offsite/cron.log 2>&1
SCHEDULE
if [ ! -e "$job" ]; then
  install -o root -g root -m 644 "$candidate" "$job"
fi
cmp -s "$candidate" "$job"
test "$(stat -c %u:%g:%a "$job")" = 0:0:644
systemctl is-active --quiet cron
date -u +%FT%TZ > private/offsite/schedule-verified
echo 'Independent offsite schedule installed and verified'
