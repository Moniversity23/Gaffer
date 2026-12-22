// screenshot helper: node tools/shot.mjs <url> <out.png> [w] [h] [waitTitle]
import { chromium } from 'playwright'
const [, , url, out, w = 1500, h = 800, scale = 1] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] })
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale }); p.on('console', m => { const t = m.text(); if (!/vite|DevTools|GPU stall|GL Driver/.test(t)) console.log(m.type(), t.slice(0, 600)) }); p.on('pageerror', e => console.log('ERR', e.message.slice(0, 600)))
await p.goto(url); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 180000 }).catch(e => console.log('timeout')); await p.screenshot({ path: out }); await b.close()
