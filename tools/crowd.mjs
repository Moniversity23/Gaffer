import { chromium } from 'playwright'; import fs from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 2060, height: 800 } }); p.on('pageerror', e => console.log(e.message)); await p.goto('http://127.0.0.1:5199/dev/crowd.html'); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 180000 })
fs.writeFileSync('/tmp/crowd.png', Buffer.from((await p.evaluate(() => window.png)).split(',')[1], 'base64')); await b.close()
