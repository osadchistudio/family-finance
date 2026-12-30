#!/bin/bash
set -Eeu -o pipefail
trap 'echo "Check stopped at backup line $LINENO"' ERR
umask 077
cd /var/lib/family-finance
exec 7>backup.lock
flock -n 7 || exit 1
pg=family-finance-db
stamp=$(date -u +%Y%m%dT%H%M%S)
out=backups/"$stamp"
mkdir "$out"
admin() {
  docker exec -i "$pg" sh -c 'export PGPASSWORD="$(cat /run/secrets/owner)" PGUSER=ff_owner; exec "$@"' sh "$@"
}
admin pg_dump -Fc --no-owner --no-acl -d finance > "$out/finance.dump"
test -s "$out/finance.dump"
admin pg_restore -l < "$out/finance.dump" >/dev/null
if [ -d runtime-data ]; then tar -czf "$out/receipts.tgz" runtime-data; fi
(cd "$out"; sha256sum * > SHA256SUMS; sha256sum -c SHA256SUMS >/dev/null)
if [ "${1:-}" = --verify ]; then
    # A separate, unique validation database, never the live database.
    scratch="verify_${stamp,,}_$RANDOM"
    admin createdb "$scratch"
    trap 'admin dropdb "$scratch"' EXIT
    admin pg_restore --single-transaction --no-owner --no-acl -d "$scratch" < "$out/finance.dump"
    for db in finance "$scratch"; do
        admin psql -XAtq -v ON_ERROR_STOP=1 -d "$db" <<'SQL' | sha256sum > "$out/$db.check"
SELECT format('SELECT %L, to_jsonb(t)::text FROM public.%I t ORDER BY id COLLATE "C";', tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"
\gexec
SQL
    done
    cmp -s "$out/finance.check" "$out/$scratch.check"
    touch "$out/verified"
fi
touch "$out/complete"
# Retain all verified cutover snapshots and the latest month of regular backups.
for dir in backups/20??????T??????; do
    [ -f "$dir/complete" ] && [ ! -f "$dir/verified" ] || continue
    if find "$dir/complete" -mtime +31 -print | grep -q .; then
        rm -f "$dir/finance.dump" "$dir/receipts.tgz" "$dir/SHA256SUMS" "$dir/complete"
        rmdir "$dir"
    fi
done
