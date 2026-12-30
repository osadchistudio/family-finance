#!/bin/bash
set -Eeuo pipefail
umask 077
base=/var/lib/family-finance
old=/root/family-finance
release=$PWD
test "$release" != "$base" && [[ "$release" == "$base"/releases/* ]]
exec 2>>"$base/release.log"
exec 8>"$base/release.lock"; flock -n 8
trap 'echo "Release stopped at step $LINENO"' ERR
test -f app/server.js && test -f "$old/.env"
test -S "$base/socket/.s.PGSQL.5432"
test -f "$base/private/application"
# An unverified database is never selected. Auth hardening can ship independently.
if [ -f "$base/private/migrated" ]; then test -s "$base/private/migrated"; fi
node ops/config.mjs
chown 1000:1000 runtime.json
cp ops/launch.mjs app/launch.mjs
chmod -R a+rX app
if [ ! -d "$base/runtime-data" ]; then
  mkdir "$base/runtime-data"
  if [ -d "$old/.next/standalone/runtime-data" ]; then
    cp -a "$old/.next/standalone/runtime-data/." "$base/runtime-data/"
  fi
  chown -R 1000:1000 "$base/runtime-data"
fi
docker pull node:24-bookworm-slim > /dev/null
image=$(docker image inspect -f '{{.Id}}' node:24-bookworm-slim)
echo 'Runtime prepared'
probe() {
  for i in $(seq 1 30); do
    if curl -fsS --max-time 3 "http://127.0.0.1:$1/login" 2>/dev/null | grep -iq 'family finance'; then return 0; fi
    sleep 1
  done
  return 1
}
start_web(){
  docker run -d --name "$1" --restart "$3" --user 1000:1000 --read-only --cap-drop=ALL \
    --security-opt no-new-privileges --tmpfs /tmp:rw,noexec,nosuid,size=64m \
    --log-opt max-size=8m --log-opt max-file=3 \
    -e NODE_ENV=production -e NODE_OPTIONS=--dns-result-order=ipv4first \
    -e PORT=3000 -e HOSTNAME=0.0.0.0 -e NEXT_TELEMETRY_DISABLED=1 \
    -p "127.0.0.1:$2:3000" -v "$release/app:/app:ro" \
    -v "$release/runtime.json:/run/finance.json:ro" -v "$base/runtime-data:/data" \
    -v "$base/socket:/var/run/postgresql:ro" -w /app "$image" node launch.mjs >/dev/null
}
candidate=ff-check-$(basename "$release")
start_web "$candidate" 39176 no
trap 'docker rm -f "$candidate" >/dev/null' EXIT
probe 39176
test "$(curl --max-time 5 -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:39176/api/system/health)" = 401
echo 'New release passed private checks'
# Require the existing app to be the service on the expected port before replacing it.
probe 3000
docker rm -f "$candidate" >/dev/null
trap - EXIT
if [ "${1:-}" != --activate ]; then exit 0; fi
previous=ff-previous-$(basename "$release")
if docker inspect ff-web >/dev/null 2>&1; then
  test "$(docker inspect -f '{{.Config.WorkingDir}}' ff-web)" = /app
  docker stop ff-web >/dev/null
  docker rename ff-web "$previous"
  docker update --restart=no "$previous" >/dev/null
else
  pm2 pid family-finance | grep -E '^[1-9][0-9]*$' >/dev/null
  pm2 stop family-finance >/dev/null
  previous=pm2
fi
rollback(){
  trap - ERR
  echo 'Restoring previous application'
  docker rm -f ff-web >/dev/null 2>&1 || true
  if [ "$previous" = pm2 ]; then
    pm2 restart family-finance >/dev/null
  else
    docker rename "$previous" ff-web
    docker update --restart=unless-stopped ff-web >/dev/null
    docker start ff-web >/dev/null
  fi
  exit 1
}
trap rollback ERR
start_web ff-web 3000 unless-stopped
probe 3000
curl --max-time 10 -fsS 'https://osadchi-systems.com/login' -o /dev/null -D - | grep -qi '^x-frame-options: DENY'
if [ "$previous" = pm2 ]; then pm2 save >/dev/null; fi
ln -sfn "$release" "$base/current"
trap - ERR
echo 'HTTPS and access checks passed'
