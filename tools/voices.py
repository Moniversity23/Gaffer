"""Pre-renders commentary with Kokoro-82M (Apache-2.0). Usage: voices.py <kokoro dir> <out dir>"""
import json,sys,os,time,subprocess,struct,re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
K,OUT=sys.argv[1],sys.argv[2]; os.makedirs(OUT,exist_ok=True)
R=os.path.join(os.path.dirname(__file__),'../src/data')
k=Kokoro(K+'/kokoro.onnx',K+'/voices.bin')
S=k.voices
LEAD=S['bm_george']*.72+S['am_michael']*.28
COL=S['bm_lewis']*.6+S['bm_daniel']*.4
SPEED={'L0':1.04,'L1':1.06,'L2':1.16,'L3':1.2,'C':1.05}
def trim(a,th=.012,pad=360):
    i=np.where(np.abs(a)>th)[0]
    return a if len(i)==0 else a[max(0,i[0]-pad):i[-1]+pad*4]
def level(a,db=-17):
    r=np.sqrt(np.mean(a[np.abs(a)>.01]**2)) if np.any(np.abs(a)>.01) else 1
    a=a*(10**(db/20)/r); return np.tanh(a*1.15)/1.05
def say(t,voice,sp,lang='en-gb'):
    try: a,sr=k.create(t,voice=voice.astype(np.float32),speed=sp,lang=lang)
    except Exception as e: a,sr=k.create(t,voice=voice.astype(np.float32),speed=sp,lang='en-gb')
    return level(trim(a)),sr
def job(path,fn):
    p=os.path.join(OUT,path)
    if os.path.exists(p): return
    a,sr=fn(); sf.write(p,a,sr)
if __name__=='__main__':
    C=json.load(open(R+'/commentary.json')); N=json.load(open(R+'/names.json')); B=json.load(open(R+'/clubs.json'))
    t0=time.time(); n=0
    for key,ls in C.items():
        for i,(v,t) in enumerate(ls):
            job(f'l_{key}_{i}.wav',lambda:say(t,COL if v=='C' else LEAD,SPEED[v])); n+=1
    print('lines',n,time.time()-t0,flush=True)
    for g,d in N.items():
        for i,s in enumerate(d['last']): job(f'n_{g}_{i}.wav',lambda:say(s+'.',LEAD,1.06,d['lang']))
    print('names',time.time()-t0,flush=True)
    for g,d in B.items():
        for i,s in enumerate(d['t1']+d['t2']): job(f'c_{g}_{i}.wav',lambda:say(s+'.',LEAD,1.06,d['lang']))
    print('done',time.time()-t0,flush=True)
