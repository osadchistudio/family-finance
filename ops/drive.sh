#!/bin/bash
# Independent of both the web process and the nightly local backup.
set -Eeuo pipefail
umask 077
cd /var/lib/family-finance
vault=private/drive
test -s private/migrated
exec 6>offsite.lock; flock -n 6 || exit 0
trap 'date -u +%FT%TZ > "$vault/last-failure"; echo "Drive backup stopped at step $LINENO"' ERR
stamp=$(find backups -mindepth 2 -maxdepth 2 -name complete -printf '%h\n' | sed -n 's|^backups/\(20[0-9]\{6\}T[0-9]\{6\}\)$|\1|p' | LC_ALL=C sort | tail -1)
[[ "$stamp" =~ ^20[0-9]{6}T[0-9]{6}$ ]]
source_dir=backups/$stamp
test -n "$(find "$source_dir/complete" -mmin -1440 -print)"
if [ -s "$vault/latest" ] && [ "$stamp" = "$(cat "$vault/latest")" ]; then exit 0; fi
test -s "$source_dir/finance.dump"
test -s "$source_dir/receipts.tgz"
(cd "$source_dir"; sha256sum -c SHA256SUMS >/dev/null; tar -tzf receipts.tgz >/dev/null)
test "$(du -bc "$source_dir/finance.dump" "$source_dir/receipts.tgz" | tail -1 | cut -f1)" -le 99500000
test "$(df -Pk . | tail -1 | awk '{print $4}')" -gt 900000
work=$(mktemp -d "$vault/work.XXXXXXXX")
cleanup(){
  unset proof
  rm -f -- "$work/archive.age" "$work/readback.age" "$work/finance.dump" "$work/receipts.tgz" "$work/SHA256SUMS"
  rmdir -- "$work"
}
trap cleanup EXIT
options=(-R "private/offsite/recipient")
if [ "${1:-}" = --prove ]; then
  # The initial drill uses a second, one-time identity held only in memory.
  # Regular backups have exactly one recipient: the owner's Mac key.
  test -f "$source_dir/verified"
  proof=$("private/offsite/age-keygen" 2>/dev/null | grep '^AGE-SECRET-KEY-PQ-')
  temporary=$(printf '%s\n' "$proof" | "private/offsite/age-keygen" -y)
  options+=(-r "$temporary")
fi
tar -C "$source_dir" -cf - finance.dump receipts.tgz SHA256SUMS | "private/offsite/age" "${options[@]}" -o "$work/archive.age"
node ops/drive.cjs transfer "$stamp" "$work"
cmp -s "$work/archive.age" "$work/readback.age"
if [ "${1:-}" = --prove ]; then
  printf '%s\n' "$proof" | "private/offsite/age" -d -i - "$work/readback.age" | tar -C "$work" -xf - finance.dump receipts.tgz SHA256SUMS
  unset proof
  cmp -s "$work/SHA256SUMS" "$source_dir/SHA256SUMS"
  (cd "$work"; sha256sum --check SHA256SUMS >/dev/null; tar -tzf receipts.tgz >/dev/null)
  admin(){
    docker exec -i family-finance-db sh -c 'export PGPASSWORD="$(cat /run/secrets/owner)" PGUSER=ff_owner; exec "$@"' sh "$@"
  }
  scratch="drive_restore_$(openssl rand -hex 8)"
  admin createdb "$scratch"
  trap 'admin dropdb "$scratch"; cleanup' EXIT
  admin pg_restore --single-transaction --no-owner --no-acl -d "$scratch" < "$work/finance.dump"
  admin psql -XAtq -v ON_ERROR_STOP=1 -d "$scratch" <<'SQL' | sha256sum | cmp -s - "$source_dir/finance.check"
SELECT format('SELECT %L, to_jsonb(t)::text FROM public.%I t ORDER BY id COLLATE "C";', tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"
\gexec
SQL
  printf '%s\n' "$stamp" > "$vault/restore-tested"
  echo 'Downloaded backup decrypted and restored with full content parity'
fi
printf '%s\n' "$stamp" > "$vault/latest.tmp"
mv "$vault/latest.tmp" "$vault/latest"
date -u +%FT%TZ > "$vault/last-success"
