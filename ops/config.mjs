// Runs only on the deployment host. No credentials pass through the runner.
import { createRequire } from 'node:module'
import { randomBytes, scryptSync } from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root = '/var/lib/family-finance'
const old = '/root/family-finance'
const dotenv = createRequire(old + '/package.json')('dotenv')
const read = path => fs.readFileSync(path, 'utf8').trim()
const env = dotenv.parse(read(old + '/.env'))
const secret = name => {
  const file = root + '/private/' + name
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(48).toString('hex'), { flag: 'wx', mode: 0o600 })
  return read(file)
}
assert(env.AUTH_USERNAME?.trim() && /^[a-f0-9]{64}$/i.test(env.AUTH_PASSWORD_SHA256?.trim()))
const salt = randomBytes(16)
const hash = scryptSync(env.AUTH_PASSWORD_SHA256.trim().toLowerCase(),salt,32,{N:32768,r:8,p:3,maxmem:67108864})
const local = fs.existsSync(root + '/private/migrated')
const cfg = {
  APP_BASE_URL: 'https://osadchi-systems.com',
  AUTH_USERNAME: env.AUTH_USERNAME.trim(),
  AUTH_PASSWORD_SCRYPT: salt.toString('hex')+':'+hash.toString('hex'),
  AUTH_COOKIE_TOKEN: secret('session-v1'),
  ENCRYPTION_SECRET: env.ENCRYPTION_SECRET?.trim().length>=32 ? env.ENCRYPTION_SECRET.trim() : secret('encryption-v1'),
  DATABASE_URL: local ? 'postgresql://ff_app:'+read(root+'/private/application')+'@localhost/finance?host=%2Fvar%2Frun%2Fpostgresql' : env.DATABASE_URL,
  RECEIPT_STORAGE_ROOT: '/data',
  RECEIPT_IMAGE_STORAGE_BACKEND: local ? 'local' : env.RECEIPT_IMAGE_STORAGE_BACKEND || 'local'
}
assert(cfg.DATABASE_URL && cfg.DATABASE_URL.startsWith('postgres'))
for (const k of ['MOBILE_APP_API_TOKEN','OPENAI_API_KEY','OPENAI_MODEL','RECEIPT_IMAGE_CLEANUP_SECRET',
    'RECEIPT_IMAGE_RETENTION_DAYS','TELEGRAM_ALLOWED_CHAT_IDS','TELEGRAM_BOT_TOKEN',
    'TELEGRAM_REMINDER_SECRET','TELEGRAM_WEBHOOK_SECRET']) if(env[k]) cfg[k] = env[k]
if(!local && cfg.RECEIPT_IMAGE_STORAGE_BACKEND==='supabase') {
  for(const k of ['SUPABASE_PROJECT_REF','SUPABASE_URL','SUPABASE_RECEIPTS_BUCKET','SUPABASE_SERVICE_ROLE_KEY']) if(env[k])cfg[k]=env[k]
}
fs.writeFileSync('runtime.json',JSON.stringify(cfg),{mode:0o600,flag:'wx'})
