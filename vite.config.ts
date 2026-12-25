import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** writes the service worker last, with the exact list of files this build contains */
const offline = (): Plugin => ({ name: 'offline', apply: 'build', closeBundle() {
  const out = 'dist', L: string[] = [], walk = (d: string) => { for (const f of readdirSync(join(out, d))) { const p = d ? d + '/' + f : f; if (statSync(join(out, p)).isDirectory()) walk(p); else if (!/\.(map|woff)$|^sw\.js$|^check\/.*\.(bin|webp)$/.test(p)) L.push(p) } }
  walk(''); const h = createHash('sha1'); for (const f of L) h.update(f).update(readFileSync(join(out, f))); const sw = readFileSync('tools/sw.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(['./', ...L.map(f => './' + f)])); writeFileSync(join(out, 'sw.js'), sw)
} })
export default defineConfig({ base: './', plugins: [react(), offline()], build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 2048 }, server: { host: '127.0.0.1' }, test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 } } as any)
