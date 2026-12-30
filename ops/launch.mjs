import fs from 'node:fs'
Object.assign(process.env,JSON.parse(fs.readFileSync('/run/finance.json','utf8')))
await import('./server.js')
