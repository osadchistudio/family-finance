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
cmp -s private/offsite/recipient ops/.ff-recipient
vault=private/drive
test -s "$vault/restore-tested"
test -s "$vault/latest"
test -s "$vault/rclone.conf"
proof=$(cat "$vault/restore-tested")
[[ "$proof" =~ ^20[0-9]{6}T[0-9]{6}$ ]]
test -f "backups/$proof/verified"
test -f "backups/$proof/finance.check"
test "$(stat -c %u:%a "$vault/rclone.conf")" = 0:600
job=/etc/cron.d/family-finance-offsite
next="$vault/cron.expected"
cat > "$next" <<'CRON'
SHELL=/bin/sh
PATH=/usr/local/bin:/usr/bin:/bin
45 2,8,14,20 * * * root umask 077; /bin/bash /var/lib/family-finance/ops/drive.sh >>/var/lib/family-finance/private/drive/cron.log 2>&1
CRON
run_backup(){
  env -i SHELL=/bin/sh HOME=/root LOGNAME=root USER=root PATH=/usr/local/bin:/usr/bin:/bin /bin/bash /var/lib/family-finance/ops/drive.sh
}
node <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync('private/drive/'+file,'utf8').trim()
const state=JSON.parse(read('ledger.json'))
assert(state.folder===JSON.parse(read('target.json')).folder)
assert(state.history.some(v=>v.stamp===read('restore-tested')&&v.at>Date.now()-86400000))
JS
if ! cmp -s "$next" "$job"; then
  cmp -s private/offsite/cron.expected "$job"
  # Test an ordinary single-recipient archive in the exact cron environment.
  bash ops/backup.sh
  run_backup
  test "$(cat "$vault/latest")" != "$proof"
  test -s "backups/$(cat "$vault/latest")/finance.dump"
  test "$(cat "$vault/latest")" = "$(find backups -mindepth 2 -maxdepth 2 -name complete -printf '%h\n' | sed -n 's|^backups/\(20[0-9]\{6\}T[0-9]\{6\}\)$|\1|p' | LC_ALL=C sort | tail -1)"
  ledger=$(sha256sum "$vault/ledger.json")
  run_backup
  test "$ledger" = "$(sha256sum "$vault/ledger.json")"
  echo 'Regular Drive backup and duplicate suppression verified'
  exec 6>offsite.lock; flock -n 6
  cmp -s private/offsite/cron.expected "$job"
  cp -n "$job" "$vault/previous.cron"
  tmp=$(mktemp /etc/cron.d/.ff-drive.XXXXXXXX)
  install -m 0644 -o root -g root "$next" "$tmp"
  mv -f "$tmp" "$job"
  echo 'Backup schedule changed after successful restore'
fi
cmp -s "$next" "$job"
test "$(stat -c %u:%g:%a "$job")" = 0:0:644
systemctl is-active --quiet cron
test -s private/offsite/ledger.json
cmp -s private/offsite/cron.expected "$vault/previous.cron"
# Discard only temporary transport artifacts, never the backup recovery key.
rm -f -- "$vault/transport.key" ops/.sealed-drive
if grep -sE '^[^#].*family-finance/ops/offsite\.sh' /etc/crontab /etc/cron.d/* /var/spool/cron/crontabs/root >/dev/null; then exit 1; fi
date -u +%FT%TZ > "$vault/schedule-verified"
echo 'Drive-only offsite schedule and unchanged local backup confirmed'
