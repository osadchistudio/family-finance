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
test -s private/offsite/restore-tested
cmp -s private/offsite/recipient ops/.ff-recipient
cmp -s private/offsite/cron.expected /etc/cron.d/family-finance-offsite
vault=private/drive
install -d -m 700 "$vault"
if [ ! -x "$vault/rclone" ]; then
  pkg="$vault/rclone-v1.76.1-linux-amd64.zip"
  curl --proto '=https' --proto-redir '=https' --max-time 100 -fsSL https://downloads.rclone.org/v1.76.1/rclone-v1.76.1-linux-amd64.zip -o "$pkg"
  printf '%s  %s\n' 76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31 "$pkg" | sha256sum --check - >/dev/null
  python3 - "$pkg" <<'PY'
import zipfile,sys,os
with zipfile.ZipFile(sys.argv[1]) as z:
    with open('private/drive/rclone.new','wb') as f: f.write(z.read('rclone-v1.76.1-linux-amd64/rclone'))
os.chmod('private/drive/rclone.new',0o700)
os.replace('private/drive/rclone.new','private/drive/rclone')
PY
fi
"$vault/rclone" version | grep -Fx 'rclone v1.76.1' >/dev/null
echo 'Verified transfer utility and unchanged active backup'
if [ ! -s "$vault/rclone.conf" ]; then
  test -s "$vault/transport.key"
  test -s ops/.sealed-drive
  private/offsite/age -d -i "$vault/transport.key" ops/.sealed-drive | node ops/drive.cjs setup
else
  node ops/drive.cjs preflight
fi
# Both the original offsite schedule and its archives remain in place.
bash ops/backup.sh --verify
bash ops/drive.sh --prove
test -s private/drive/restore-tested
cmp -s private/drive/restore-tested private/drive/latest
node ops/drive.cjs audit
cmp -s private/offsite/cron.expected /etc/cron.d/family-finance-offsite
echo 'Drive recovery proved before any schedule change'
