#!/bin/bash
set -Eeuo pipefail
umask 077
base=/var/lib/family-finance
cd "$base"
exec 2>>setup.log
exec 9>setup.lock; flock -n 9
exec 8>release.lock; flock -n 8
test ! -e private/migrated
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' family-finance-db)" = none
test "$(df -Pk . | tail -1 | awk '{print $4}')" -gt 1200000
suffix=$(openssl rand -hex 8)
out="backups/source-$(date -u +%Y%m%dT%H%M%SZ)-$suffix"
mkdir -m 0700 "$out"
node ops/transfer.cjs snapshot "$out"
(cd "$out" && sha256sum -- * > SHA256SUMS && sha256sum --check SHA256SUMS >/dev/null)
echo 'Private source backup sealed'
admin() {
  docker exec -i family-finance-db sh -c 'export PGPASSWORD="$(cat /run/secrets/owner)" PGUSER=ff_owner; exec "$@"' sh "$@"
}
export CHECK_DB="ff_rehearsal_$suffix"
admin createdb "$CHECK_DB"
trap 'admin dropdb "$CHECK_DB"' EXIT
admin psql -qX -v ON_ERROR_STOP=1 -d "$CHECK_DB" < "$out/schema.sql" >/dev/null
node ops/transfer.cjs rehearse "$out"
node ops/transfer.cjs verify-source "$out"
touch "$out/rehearsed"
printf '%s\n' "$out" > private/rehearsed.tmp
mv private/rehearsed.tmp private/rehearsed
