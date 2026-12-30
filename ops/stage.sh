#!/bin/bash
set -eu
cd /var/lib/family-finance
exec 2>>setup.log
if command -v nginx >/dev/null; then
   echo 'Nginx on host'
   nginx -T 2>/dev/null | python3 -c 'import sys,re
s=sys.stdin.read()
for m in re.finditer(r"proxy_pass\s+http://([^/;\s]+)",s):
 u=m.group(1)
 if ":3000" not in u:continue
 print("Upstream", "localhost" if u.startswith("localhost:") else "IPv4 loopback" if "127.0.0.1" in u else "IPv6 loopback" if "[::1]" in u else "other")
'
fi
if docker ps --format '{{.Image}}' | grep -Eq 'nginx|traefik|caddy'; then echo 'Proxy container detected'; fi
if systemctl is-active --quiet caddy; then echo 'Caddy on host'; fi
if systemctl is-active --quiet apache2; then echo 'Apache on host'; fi
if grep -q 'curl: (60)' release.log; then echo 'Local TLS trust check needed'; fi
if grep -q 'curl: (6)' release.log; then echo 'Local DNS check needed'; fi
if grep -q '502' release.log; then echo 'Gateway reported transient upstream failure'; fi
if grep -q 'curl: (7)' release.log; then echo 'Local HTTPS connection unavailable'; fi
if grep -qi 'address already in use' release.log; then echo 'Port contention detected'; fi
if grep -qi 'permission denied' release.log; then echo 'Permissions check needed'; fi
for url in 'http://127.0.0.1:3000/login' 'http://[::1]:3000/login' 'https://osadchi-systems.com/login'; do
    code=$(curl -sSL --max-time 8 --output /dev/null -w '%{http_code}' "$url" || true)
    printf 'Baseline %s %s\n' "$url" "$code"
done
