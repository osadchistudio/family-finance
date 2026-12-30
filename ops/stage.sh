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
# The local backup continues to run even if the external service is unavailable.
bash ops/backup.sh --verify
bash ops/offsite.sh --prove
test -s private/offsite/restore-tested
cmp -s private/offsite/restore-tested private/offsite/latest
echo 'Offsite recovery drill passed'
