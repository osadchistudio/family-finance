#!/bin/bash
set -euo pipefail
umask 077
cd /var/lib/family-finance
exec 2>>setup.log
test -S socket/.s.PGSQL.5432
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' family-finance-db)" = none
test -f /etc/cron.d/family-finance-private-backup
node <<'JS'
const fs=require('node:fs')
const {Client}=require('/root/family-finance/node_modules/pg')
const c=new Client({host:'/var/lib/family-finance/socket',database:'finance',user:'ff_app',
  password:fs.readFileSync('private/application','utf8').trim(),connectionTimeoutMillis:10000})
async function run() {
  await c.connect()
  try{
    await c.query('BEGIN READ ONLY')
    const {rows:[check]}=await c.query(`
      SELECT inet_server_addr() IS NULL AS socket_only,
       NOT has_schema_privilege(current_user,'public','CREATE')
       AND NOT has_database_privilege(current_user,current_database(),'CREATE')
       AND NOT has_table_privilege(current_user,'public."Transaction"','TRUNCATE') AS limits,
       (SELECT count(*)=13 AND bool_and(has_table_privilege(current_user,c.oid,'SELECT')
                        AND has_table_privilege(current_user,c.oid,'INSERT')
                        AND has_table_privilege(current_user,c.oid,'UPDATE')
                        AND has_table_privilege(current_user,c.oid,'DELETE'))
        FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r') AS access`)
    if(!check.socket_only || !check.limits || !check.access)throw Error()
    await c.query('SELECT t.id FROM public."Transaction" t INNER JOIN public."Account" a ON a.id=t."accountId" LIMIT 0')
    await c.query('ROLLBACK')
    console.log('Private role and socket checks passed')
  }finally{await c.end()}
}
run().catch(()=>{process.exitCode=1})
JS
