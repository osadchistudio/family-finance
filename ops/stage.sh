#!/bin/bash
set -Eeu -o pipefail
trap 'echo "Check stopped at stage line $LINENO"' ERR
umask 077
base=/var/lib/family-finance
cd "$base"
exec 2>>setup.log
cd /root/family-finance
node <<'JS'
const fs=require('fs')
const env=require('dotenv').parse(fs.readFileSync('.env'))
const ref=env.SUPABASE_PROJECT_REF
const db=new URL(env.DATABASE_URL)
async function inspectSource(){
  if (!/^[a-z0-9]{20}$/.test(ref)||!env.SUPABASE_MANAGEMENT_TOKEN||
     !(db.hostname==='db.'+ref+'.supabase.co'||(db.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(db.username).endsWith('.'+ref))))return
  console.log('Provider identity verified')
  const read=async (path,v='v1')=>{
    const r=await fetch('https://api.supabase.com/'+v+'/'+path,{headers:{Authorization:'Bearer '+env.SUPABASE_MANAGEMENT_TOKEN},redirect:'error',signal:AbortSignal.timeout(18000)})
    if(r.ok)return r.json()
    console.log('Metadata response',r.status)
    return null
  }
  const meta=await read('projects/'+ref)
  if (!meta||!(meta.id===ref||meta.ref===ref))return
  const org=await read('organizations/'+encodeURIComponent(meta.organization_slug||meta.organization_id))
  if(org?.plan==='free')console.log('Free tier verified')
  if(meta.status==='ACTIVE_HEALTHY')console.log('Source online')
  const backups=await read('projects/'+ref+'/database/backups')
  if (backups?.backups?.some(b=>b.status==='COMPLETED'))console.log('Managed restore point available')
  const archive=await read('projects/'+ref+'/backups/downloadable-backups','v2')
  if(archive){
    const complete=archive.data?.filter(x=>x.attributes?.project_ref===ref && x.attributes.status==='COMPLETED')||[]
    if (!complete.length)console.log('No completed downloadable snapshot')
    else if(complete.some(x=>!x.attributes.is_physical_backup))console.log('Logical snapshot available')
    else console.log('Physical snapshot only')
  }
  if (meta.status==='INACTIVE'||meta.status==='PAUSED')console.log('Source inactive')
}
inspectSource().catch(()=>{console.log('Metadata unavailable')})
JS
if command -v nginx >/dev/null && nginx -T 2>&1 | grep -E 'proxy_pass http://(127.0.0.1|localhost):3000[/;]' >/dev/null; then echo 'Reverse proxy compatible'; fi
if pm2 pid family-finance | grep -E '^[1-9][0-9]*$' >/dev/null; then echo 'Application manager ready'; fi
if [ "$(uname -m)" = x86_64 ]; then echo 'Build architecture compatible'; fi
if curl -sSf --max-time 6 http://127.0.0.1:3000/login 2>/dev/null | grep -i 'Family Finance' >/dev/null; then echo 'Upstream confirmed'; fi
if command -v systemctl >/dev/null && systemctl is-active --quiet cron; then echo 'Scheduler ready'; fi
