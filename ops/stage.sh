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
 if 'caddy' not in image:continue
 info=json.loads(cmd('docker','inspect','--format','{{json .NetworkSettings}}',cid))
 if any(p.get('HostPort')=='443' for entries in info.get('Ports',{}).values() for p in entries or []): print('TLS proxy confirmed')
 active=cmd('docker','exec',cid,'wget','-O','-','-q','http://localhost:2019/config/apps/http/servers/')
 conf=cmd('docker','exec',cid,'cat','/etc/caddy/Caddyfile')
 print('Site in active config' if target in active else 'No active configuration match')
 print('Site in Caddyfile' if target in conf else 'No static file match')
 if '3000' in active or '3000' in conf:print('Upstream port found')
 hosts=cmd('docker','exec',cid,'cat','/etc/hosts')
 for text in (active,conf):
  if target not in text:continue
  for host in re.findall(r'([.A-Za-z0-9_-]+):3000\b',text):
   if host in ips:candidates.add(host)
   for h in hosts.splitlines():
    if host in h.split()[1:] and h.split()[0] in ips:candidates.add(h.split()[0])
   if host in ('localhost','127.0.0.1'):print('Uses loopback')
  if not candidates:
   for ip in ips:
    if ip+':3000' in text:candidates.add(ip)
 for n in info.get('Networks',{}).values():
  addr=n.get('Gateway')
  if addr in ips and 'family finance' in cmd('docker','exec',cid,'wget','-q','-T','4','-O','-','http://'+addr+':3000/login').lower():
   print('Private route from proxy to login verified')
   if not candidates and not any(x in (conf+active) for x in ['127.0.0.1:3000','localhost:3000']): candidates.add(addr)
if len(candidates)==1:
 gateway=candidates.pop()
 if 'family finance' in cmd('curl','--max-time','5','-fsS','http://'+gateway+':3000/login').lower():
  pathlib.Path('private/web-bridge').write_text(gateway+'\n')
  print('Confirmed existing private proxy address')
else:
 print('No unambiguous bridge match')
PY
