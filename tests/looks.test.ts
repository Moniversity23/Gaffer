import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// the big posters (player, club, manager, player of the match) name their parts with short words: a style sheet made for another page must never restyle those words everywhere
it('no page restyles the parts of the big posters', () => {
  const sel: string[] = []
  for (const f of readdirSync('src/ui').filter(f => f.endsWith('.css'))) for (const m of readFileSync('src/ui/' + f, 'utf8').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) sel.push(...m[1].split(',').map(x => x.trim()))
  const parts = new Set(sel.filter(x => /^\.pb\S* /.test(x)).flatMap(x => [...x.slice(x.indexOf(' ')).matchAll(/\.([a-z][\w-]*)/g)].map(m => m[1])))
  expect(parts.has('who') && parts.has('rt')).toBe(true); for (const part of ['who', 'rt', 'wm', 'clb', 'big']) expect(sel.filter(x => x === '.' + part || x.startsWith(`.${part} `) || x.startsWith(`.${part}:`))).toEqual([])
})
