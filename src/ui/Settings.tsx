import { useEffect, useState } from 'react'
import { music } from '../audio/music'
import * as db from '../state/db'
import { bump, commit, S, settle, toast, useGame, W } from '../state/store'
import { seasonName } from '../world/season'
import { ask, Ic, Seg, Sld } from './bits'
import { Vol } from './Match'

let prompt0: any = null; if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt0 = e; bump() })
const MusicBox = () => <><div className="row"><div className="g"><b>{music.on ? music.title || 'Music is on' : 'Music is off'}</b><div className="mu sm">{music.on ? 'Plays in the menus and rests during a match you watch.' : 'The menus are quiet.'}</div></div><button className={'btn s' + (music.on ? '' : ' p')} aria-pressed={music.on} onClick={() => music.toggle()}><Ic n={music.on ? 'off' : 'note'} s={20} />{music.on ? 'Turn off' : 'Turn on'}</button></div><label className="f">Music volume</label><input type="range" min={0} max={1} step={0.05} value={music.on ? music.vol : 0} aria-label="Music volume" onChange={e => music.set(+e.target.value)} /></>
export function Settings() {
  useGame(); const w = W(), [L, setL] = useState<db.Meta[]>([]), re = () => db.slots().then(setL).catch(() => {}); useEffect(() => { void re() }, [])
  return <><div className="pn"><h3>Picture quality</h3><Seg v={w.prefs.quality} set={q => { w.prefs.quality = q; commit() }} o={[['saver', 'Battery saver'], ['balanced', 'Balanced'], ['ultra', 'Ultra']]} /><p className="mu sm" style={{ margin: 0 }}>{({ saver: 'Half frame rate, lighter crowd, no shadows. Longest battery life.', balanced: 'Full crowd and shadows. Best for most phones and tablets.', ultra: 'Sharpest picture and densest crowd, for recent flagship phones.' } as any)[w.prefs.quality]} The match lowers its resolution by itself if your device struggles.</p></div>
    <div className="pn"><h3>Music</h3><MusicBox /></div>
    <div className="pn"><h3>Match sound</h3><Vol /></div>
    {prompt0 && <button className="btn p full" style={{ marginBottom: 12 }} onClick={() => { prompt0.prompt(); prompt0 = null; bump() }}>Install on this phone</button>}
    <div className="pn"><h3>Your career</h3><p className="mu sm" style={{ margin: '0 0 12px' }}>The game saves itself after every change, on this device only. Start or load another career and this one waits for you under Load. Export a copy to keep it safe or move it.</p><div className="grid2"><button className="btn" onClick={async () => { try { await db.save('s' + Date.now(), w, null); toast('Copy saved'); void re() } catch (e) { toast((e as Error).message, 'bad') } }}>Save a copy</button><button className="btn" onClick={async () => { const b = await db.exportJson(w), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `gaffer-${w.C[w.user].name.toLowerCase().replace(/[^a-z]+/g, '-')}-${w.yr}.json${b.type ? '' : '.gz'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }}>Export</button></div>
      {L.filter(x => x.slot !== 'auto').map(x => <div className="row" key={x.slot} style={{ marginTop: 11 }}><div className="g"><b>{x.club}</b><div className="mu sm">{seasonName(x.yr)}, saved {new Date(x.at).toLocaleString()}</div></div><button className="btn s" onClick={() => ask('Delete this copy?', 'Delete', () => void db.remove(x.slot).then(re))}>Delete</button></div>)}</div>
    <button className="btn full" onClick={async () => { await settle(); S.w = null; S.stack = []; S.resume = null; bump() }}>Back to the title screen</button>
    <div className="pn sm mu" style={{ marginTop: 14 }}>Every club, player and competition here is invented. Body shapes: MakeHuman (CC0). Movement: data from mocap.cs.cmu.edu, created with funding from NSF EIA-0196217. Commentary voices: Kokoro (Apache 2.0). Faces: built from head models made with Tripo AI (tripo3d.ai). None of them is a real person. Slogan lettering: Kaushan Script (OFL). Songs: “Welcome, Gaffer” and “Weaving a Legacy”, brought in by the maker of this game. Award night sounds: written for this game.</div></>
}
void Sld
