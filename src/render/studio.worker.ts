import font from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url'
import type { Kit } from './human'
import { setRoot } from './assets'
import { type Shot, type Sitter, Studio } from './studio'

/** Player pictures are taken here, beside the page and never on it, so scrolling and tapping stay smooth however slow the device draws. */
export type Ask = { root: string } | { k: string; p: Sitter; kit: Kit; shot: Shot }
export type Answer = { ready: true } | { bad: string } | { k: string; b: Blob | null; took: number }
let S: Studio | null = null
const say = (m: Answer) => (self as unknown as { postMessage(m: Answer): void }).postMessage(m)
self.onmessage = async (e: MessageEvent<Ask>) => {
  const m = e.data
  try {
    if ('root' in m) { setRoot(m.root); S = new Studio(); const f = new FontFace('Barlow Condensed', `url(${font})`, { weight: '800' }); await Promise.all([S.ready(), f.load().then(x => (self as unknown as { fonts: FontFaceSet }).fonts.add(x), () => {})]); say({ ready: true }) }
    else { const t = performance.now(), b = await S!.shoot(m.p, m.kit, m.shot); say({ k: m.k, b, took: performance.now() - t }) }
  } catch (x) { say({ bad: String((x as Error)?.message ?? x) }) }
}
