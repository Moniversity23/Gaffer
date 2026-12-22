import type { MsgAct, World } from './types'
export function mail(w: World, k: string, title: string, body: string, o: { who?: number; club?: number; act?: MsgAct; from?: string } = {}) { w.msg.unshift({ id: w.mid++, day: w.day, yr: w.yr, k, title, body, who: o.who ?? -1, club: o.club ?? -1, read: 0, act: o.act ?? null, from: o.from ?? '' }); if (w.msg.length > 160) w.msg.length = 160 }
export function news(w: World, t: string, k: string, c = -1, p = -1) { w.news.unshift({ day: w.day, yr: w.yr, t, k, c, p }); if (w.news.length > 140) w.news.length = 140 }
