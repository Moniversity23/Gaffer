import { useSyncExternalStore } from 'react'
import type { Fixture, World } from '../world/types'
import type { Report } from '../world/game'
import type { Paid, Scene } from '../world/rescue'
import type { PStats, TStats } from '../engine/types'
import type { Feed } from '../match/session'
import * as db from './db'

export type Screen = { k: string; id?: number; tab?: string }
export interface Summary { st: [TStats, TStats]; poss: [number, number]; feed: Feed[]; pl: { id: number; t: 0 | 1; st: PStats }[]; shots: { x: number; z: number; v: number; t: number; g: 0 | 1 }[] }
interface S { w: World | null; stack: Screen[]; tab: string; toast: { t: string; k: string; n: number } | null; live: db.Live | null; busy: string; sheet: any; match: { f: Fixture; live: db.Live | null; mode: string } | null; report: (Report & { m: Summary }) | null; resume: db.Live | null; sub: Record<string, string>; saved: number; /** a rescue is on: the match belongs to a small world of its own, and your career waits here until it is over */ guest: { x: Scene; home: World } | null; /** how the last rescue ended */ paid: (Paid & { x: Scene; feed: Feed[] }) | null }
export const S: S = { w: null, stack: [], tab: 'home', toast: null, live: null, busy: '', sheet: null, match: null, report: null, resume: null, sub: {}, saved: 0, guest: null, paid: null }
let v = 0; const L = new Set<() => void>()
export const bump = () => { v++; L.forEach(f => f()) }
export const useGame = () => { useSyncExternalStore(f => { L.add(f); return () => L.delete(f) }, () => v, () => v); return S }
export const W = () => S.w!
export function go(k: string, id?: number, tab?: string) { if (!S.stack.length) history.pushState({ g: 1 }, ''); S.stack = [...S.stack, { k, id, tab }]; bump() }
export function back() { S.stack = S.stack.slice(0, -1); bump() }
/** open a main screen, at one of its own tabs if given */
export function setTab(t: string, sub = '') { S.stack = []; S.tab = t; S.sub = sub ? { ...S.sub, [t]: sub } : { ...S.sub, [t]: '' }; S.sheet = null; bump() }
/** the tab a screen is on, kept here so menus elsewhere can point at it */
export function useSub(t: string, first: string): [string, (k: string) => void] { useGame(); return [S.sub[t] || first, k => { S.sub = { ...S.sub, [t]: k }; bump() }] }
let tn = 0; export function toast(t: string, k = '') { const n = ++tn; S.toast = { t, k, n }; bump(); setTimeout(() => { if (S.toast?.n === n) { S.toast = null; bump() } }, 3400) }

/** out of a rescue and back to your own career */
export function leave() { if (S.guest) { S.w = S.guest.home; S.guest = null } S.match = null }

let timer = 0, writing = false, again = false
/** when you last touched the screen: a save waits until you pause, because writing a whole world takes a slow device a moment */
let touch = 0; if (typeof window !== 'undefined') for (const e of ['pointerdown', 'pointerup', 'touchmove', 'wheel', 'keydown']) addEventListener(e, () => { touch = Date.now() }, { capture: true, passive: true })
/** autosave: at the first pause after a change, and at once when the app is about to disappear */
export function autosave(now = false) { clearTimeout(timer); if (now) { void flush(); return } const t0 = Date.now(), go = () => { const n = Date.now(); if (n - touch < 1100 && n - t0 < 15000) timer = window.setTimeout(go, 400); else void flush() }; timer = window.setTimeout(go, 1200) }
/** it is always your own career that is written, also while you are helping out in somebody else's match */
export async function flush() { const w = S.guest?.home ?? S.w; if (!w) return; if (writing) { again = true; return } writing = true; try { await db.save('auto', w, S.live); S.saved = Date.now(); dispatchEvent(new Event('saved')) } catch (e) { toast('Autosave failed: ' + (e as Error).message, 'bad') } writing = false; if (again) { again = false; void flush() } }
/** wait until everything you did is on the device */
export async function settle() { clearTimeout(timer); while (writing) await new Promise(f => setTimeout(f, 25)); await flush() }
if (typeof window !== 'undefined') { addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autosave(true) }); addEventListener('pagehide', () => autosave(true)); addEventListener('beforeunload', () => autosave(true)); addEventListener('popstate', () => { if (S.sheet) { S.sheet = null; history.pushState({ g: 1 }, ''); bump() } else if (S.stack.length) { back(); if (S.stack.length) history.pushState({ g: 1 }, '') } }) }
export function commit() { autosave(); bump() }
