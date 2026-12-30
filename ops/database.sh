#!/usr/bin/env bash
# New, isolated database on the existing application host. No public ports.
set -euo pipefail
umask 077
base=/var/lib/family-finance
pg=family-finance-db
[ "$(id -u)" = 0 ] && [ -f /root/family-finance/.env ] || exit 20
if [ ! -d "$base" ]; then install -d -m 0700 "$base"; fi
[ "$(stat -c %u:%a "$base")" = 0:700 ] || exit 21
exec 9>"$base/setup.lock"; flock -n 9 || exit 22
exec 2>>"$base/setup.log"
cd "$base"
[ "$(df -Pk . | tail -1 | awk '{print $4}')" -gt 2500000 ] || exit 23
mkdir -p backups private
if ! docker inspect "$pg" >/dev/null 2>&1; then
    [ ! -e pgdata/PG_VERSION ] || exit 24
    docker pull postgres:17-bookworm >/dev/null
    for name in admin application; do
        if [ ! -s "private/$name" ]; then openssl rand -hex 36 > "private/$name"; fi
    done
    mkdir -p pgdata socket
    chown 999:999 private/admin
    docker run --detach --restart unless-stopped --network none --name "$pg" \
      --label finance.managed=postgres17 -e POSTGRES_USER=ff_owner \
      -e POSTGRES_DB=finance -e POSTGRES_PASSWORD_FILE=/run/secrets/owner \
      -e POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 \
      -v "$base/private/admin:/run/secrets/owner:ro" \
      -v "$base/pgdata:/var/lib/postgresql/data" \
      -v "$base/socket:/var/run/postgresql" \
      postgres:17-bookworm -c listen_addresses='' -c shared_buffers=32MB -c max_connections=40 >/dev/null
fi
test "$(docker inspect -f '{{index .Config.Labels "finance.managed"}}:{{.HostConfig.NetworkMode}}' "$pg")" = postgres17:none
# Root reads the mounted password. It never enters a command argument or a hosted log.
psql_owner() {
  docker exec -i "$pg" sh -c 'export PGPASSWORD="$(cat /run/secrets/owner)"; exec psql -qAtX -v ON_ERROR_STOP=1 -U ff_owner -d finance'
}
for i in $(seq 1 45); do
  if docker exec "$pg" sh -c 'test "$(cat /proc/1/comm)" = postgres' && [ "$(echo 'SELECT 1' | psql_owner)" = 1 ]; then break; fi
  sleep 2
done
[ "$(echo 'SELECT 1' | psql_owner)" = 1 ]
[ -S socket/.s.PGSQL.5432 ]
echo 'Private database running'
if [ "$(echo "SELECT count(*) FROM pg_roles WHERE rolname='ff_app'" | psql_owner)" = 0 ]; then
   passwd=$(cat private/application)
   [[ "$passwd" =~ ^[a-f0-9]{72}$ ]]
   printf "CREATE ROLE ff_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '%s';\n" "$passwd" | psql_owner >/dev/null
   unset passwd
fi
psql_owner <<'SQL' >/dev/null
REVOKE ALL ON DATABASE finance FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE finance TO ff_app;
GRANT USAGE ON SCHEMA public TO ff_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ff_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ff_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ff_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ff_app;
SQL
[ "$(echo "SELECT NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls FROM pg_roles WHERE rolname='ff_app'" | psql_owner)" = t ]
echo 'Role separation confirmed'
