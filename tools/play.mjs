// plays through the real interface in a phone-sized browser: node tools/play.mjs <url> <outdir>
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const [, , url = 'http://127.0.0.1:5199/', out = '/tmp/play'] = process.argv; mkdirSync(out, { recursive: true })
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const x = await b.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true }), p = await x.newPage(); let bad = 0
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!/GPU stall|GL Driver|swiftshader|404/i.test(t)) { console.log(m.type(), t.slice(0, 500)); bad++ } } }); p.on('pageerror', e => { console.log('PAGE ERROR', e.stack?.slice(0, 900)); bad++ })
let n = 0; const shot = async t => { await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${t}.png` }) }, tap = async (t, o = {}) => p.getByRole('button', { name: t, ...o }).first().click(), W = ms => p.waitForTimeout(ms)
const t0 = Date.now(), lap = s => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', s)
await p.goto(url); await W(1200); await shot('title'); await tap('New career'); await W(300); await p.getByPlaceholder('First and last name').fill('Promise Test'); await W(7000); await shot('manager'); await tap('Choose a club'); await p.waitForSelector('.li', { timeout: 60000 }); await W(300); await shot('clubs'); await p.locator('.li').first().click(); await W(3500); await shot('difficulty'); await tap(/Take charge/); await p.waitForSelector('.tabs', { timeout: 60000 }); lap('career ready'); await W(5000); await shot('home')
for (const [t, s] of [['Squad', 'tactics'], ['Transfers', 'market'], ['World', 'table'], ['Club', 'club']]) { await p.locator('.tabs button', { hasText: t }).click(); await W(4500); await shot(s) }
await p.locator('.tabs button', { hasText: 'Squad' }).click(); await p.getByRole('tab', { name: 'Players' }).click(); await tap('Show as cards'); await W(6500); await shot('cards'); await p.locator('.card').first().click(); await W(1500); await shot('player'); await p.getByRole('tab', { name: 'Attributes' }).click(); await W(300); await shot('attributes')
await p.locator('.tabs button', { hasText: 'Transfers' }).click(); await W(300); await p.locator('.li').nth(2).click(); await W(2500); await shot('target'); await tap(/Make an offer/); await W(300); await tap(/Send the offer/); await W(400); await shot('bid')
console.log('problems', bad); await x.storageState({ path: out + '/state.json' }); await b.close()
