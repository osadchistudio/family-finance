#!/bin/bash
set -eu
cd /var/lib/family-finance
umask 077
exec 2>>setup.log
python3 - <<'PY'
import subprocess,re,ipaddress,json,pathlib
def cmd(*args):
 return subprocess.run(args,capture_output=True,text=True,timeout=12).stdout
target='osadchi-systems.com'
ips={i['local'] for n in json.loads(cmd('ip','-j','-4','addr')) if n.get('ifname','').startswith(('br-','docker')) for i in n.get('addr_info',[]) if ipaddress.ip_address(i['local']).is_private}
candidates=set()
for row in cmd('docker','ps','--format','{{.ID}} {{.Image}}').splitlines():
 cid,image=row.split(' ',1)
 if 'nginx' in image:
  print('Nginx proxy')
  conf=cmd('docker','exec',cid,'nginx','-T')
  blocks=[part for part in re.split('(?m)^# configuration file ',conf) if target in part]
 elif 'caddy' in image:
  print('Caddy proxy')
  conf=cmd('docker','exec',cid,'cat','/etc/caddy/Caddyfile')
  blocks=[part for part in re.split(r'\n\}',conf) if target in part]
 elif 'traefik' in image:
  print('Traefik proxy')
  continue
 else: continue
 for block in blocks:
  if not re.search(r'\b3000\b',block):continue
  print('Matched application route')
  for ip in ips:
   if re.search(r'(?<![\d.])'+re.escape(ip)+r'(?![\d.])',block):candidates.add(ip)
  if 'host.docker.internal' in block:
   for line in cmd('docker','exec',cid,'cat','/etc/hosts').splitlines():
    if 'host.docker.internal' in line and line.split()[0] in ips:candidates.add(line.split()[0])
  if target+':3000' in block:print('Service hostname used')
if len(candidates)==1:
 gateway=candidates.pop()
 if 'family finance' in cmd('curl','--max-time','5','-fsS','http://'+gateway+':3000/login').lower():
  pathlib.Path('private/web-bridge').write_text(gateway+'\n')
  print('Confirmed existing private proxy address')
else:
 print('No unambiguous bridge match')
PY
