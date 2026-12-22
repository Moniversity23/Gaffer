"""Packs commentary clips into per-category mp3 bundles and synthesises the crowd, whistle, kicks and net from scratch (no samples)."""
import sys,os,json,glob,subprocess,struct,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
V,O=sys.argv[1],'public/assets/audio/';os.makedirs(O,exist_ok=True);R=np.random.default_rng(4);SR=24000
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,min(b,SR/2-100)],'bandpass',fs=SR,output='sos'),x)
def lp(x,a,o=2): return sosfilt(butter(o,a,'lowpass',fs=SR,output='sos'),x)
def mp3(x,p,k='56k',st=False):
    sf.write('/tmp/_a.wav',np.clip(x,-1,1),SR);subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/_a.wav','-ar',str(SR),'-ac','1','-b:a',k,p],check=True);return open(p,'rb').read()
C=json.load(open('src/data/commentary.json'));N=json.load(open('src/data/names.json'));B=json.load(open('src/data/clubs.json'))
def bundle(name,items):
    out=[];idx={};o=0
    for key,f,ex in items:
        x,sr=sf.read(V+'/'+f)
        if ex: # lift the pitch and lean into the gate for the big moments
            x=resample_poly(x,100,100+ex);x=np.tanh(x*1.5)*.82
        ir=np.exp(-np.arange(int(SR*.09))/(SR*.02))*R.normal(size=int(SR*.09));ir[0]=9;ir/=np.abs(ir).sum()*.3;w=fftconvolve(x,ir)[:len(x)+1500];w=np.pad(x,(0,len(w)-len(x)))*.93+w*.10
        d=mp3(w,'/tmp/_c.mp3','40k');idx[key]=[o,len(d),round(len(w)/SR,3)];out.append(d);o+=len(d)
    j=json.dumps(idx,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(O+name+'.vox','wb').write(struct.pack('<I',len(j))+j+b''.join(out));print(name,len(items),o//1024,'KB')
bundle('lines',[(f'{k}_{i}',f'l_{k}_{i}.wav',{'L3':7,'L2':4}.get(l[0],0)) for k,L in C.items() for i,l in enumerate(L)])
bundle('names',[(f'{g}_{i}',f'n_{g}_{i}.wav',0) for g,d in N.items() for i in range(len(d['last']))])
bundle('clubs',[(f'{g}_{i}',f'c_{g}_{i}.wav',0) for g,d in B.items() for i in range(32)])
# ---- crowd: thousands of tiny vowel voices, each with its own pitch, vowel and moment ----
FM={'a':[(730,1),(1090,.5),(2440,.18)],'o':[(480,1),(850,.55),(2400,.1)],'e':[(530,1),(1840,.4),(2480,.2)],'u':[(330,1),(870,.3),(2240,.06)]}
def voice(dur,f0,f1,vow,seed):
    r=np.random.default_rng(seed);n=int(dur*SR);t=np.arange(n)/SR;f=np.linspace(f0,f1,n)*(1+.012*np.sin(2*np.pi*(4.5+r.random()*2)*t+r.random()*6))*(1+.01*lp(r.normal(size=n),12)*8);ph=np.cumsum(f)/SR+r.random()
    s=(2*(ph%1)-1);s=s-.0*s+.25*r.normal(size=n);y=sum(a*bp(s,q*.88,q*1.14,1) for q,a in FM[vow]);e=np.minimum(1,t/(.05+r.random()*.12))*np.minimum(1,(dur-t)/(.15+r.random()*.35)).clip(0);return y*e
BANK=[voice(.7+R.random()*1.5,*(lambda b:(b*(1+R.random()*.15),b*(.85+R.random()*.3)))(110+R.random()*150 if R.random()<.8 else 220+R.random()*150),'aoeu'[int(R.integers(4))],int(k)) for k in range(150)]
def loopmix(L,density,amp,air):
    n=int(L*SR);y=np.zeros(n);
    for _ in range(int(density*L)):
        v=BANK[int(R.integers(len(BANK)))];p=int(R.integers(n));g=amp*R.lognormal(0,.5);i=(np.arange(len(v))+p)%n;y[i]+=v*g
    a=R.normal(size=n+SR);a=bp(a,180,1500,1)*.8+bp(a,1500,5000,1)*.22;a=a[SR//2:SR//2+n];k=int(.6*SR);w=np.linspace(0,1,k);a[:k]=a[:k]*np.sqrt(w)+a[-k:]*np.sqrt(1-w);
    m=1+.22*np.interp(np.arange(n),np.linspace(0,n,17),np.r_[(q:=R.normal(size=16)),q[0]]);return lp(y+a*air*m,6500)
def norm(x,p): return x/np.abs(x).max()*p
rv=np.exp(-np.arange(int(SR*1.7))/(SR*.38))*R.normal(size=int(SR*1.7));rv/=np.sqrt((rv**2).sum())
wet=lambda x,w,loop=False:(lambda y:x*(1-w*.5)+y*w)(np.real(np.fft.ifft(np.fft.fft(x)*np.fft.fft(rv,len(x)))) if loop else fftconvolve(np.pad(x,(0,SR)),rv)[:len(x)+SR][:len(x)])
mp3(norm(wet(loopmix(14,26,.05,.10),.5,True),.62),O+'amb.mp3','64k');mp3(norm(wet(loopmix(9,130,.07,.20),.45,True),.8),O+'loud.mp3','64k')
def burst(L,vow,f0,f1,n,att,dec,air):
    N_=int(L*SR);y=np.zeros(N_)
    for k in range(n):
        d=L*(.45+R.random()*.4);b=(105+R.random()*150) if R.random()<.82 else 230+R.random()*140;v=voice(d,b*f0,b*f1,vow if R.random()<.8 else 'a',9000+k);p=int(abs(R.normal(0,.10))*SR);m=min(len(v),N_-p);y[p:p+m]+=v[:m]
    a=R.normal(size=N_);y=y/np.abs(y).max()+bp(a,250,4000,1)*air;t=np.arange(N_)/SR;return y*np.minimum(1,t/att)*np.exp(-np.maximum(0,t-L*.35)/dec)
mp3(norm(wet(np.pad(burst(6.5,'e',1.25,1.05,260,.12,2.6,.8),(0,SR)),.5),.97),O+'goal.mp3','64k');mp3(norm(wet(np.pad(burst(2.6,'o',1.25,.78,170,.10,.8,.3),(0,SR)),.5),.85),O+'ooh.mp3','56k');mp3(norm(wet(np.pad(burst(3.4,'u',.86,.76,170,.35,1.4,.25),(0,SR)),.5),.7),O+'boo.mp3','56k')
def clap(L,bpm,pat,crowd):
    n=int(L*SR);y=np.zeros(n)
    for b in pat:
        for _ in range(crowd):
            p=int((b*60/bpm+abs(R.normal(0,.022)))*SR);d=int(.05*SR);c=R.normal(size=d)*np.exp(-np.arange(d)/(SR*(.006+R.random()*.008)))
            if p+d<n:y[p:p+d]+=c*R.random()
    return bp(y,700,5200,1)
def sing(L,notes,bpm,n,vow='o'):
    N_=int(L*SR);y=np.zeros(N_)
    for k in range(n):
        o=.5 if R.random()<.85 else 1.;det=1+R.normal(0,.013);lag=R.normal(0,.045)
        for b,d,m in notes:
            f=220*2**(m/12)*o*det;v=voice(d*60/bpm*.96,f*.97,f,vow if R.random()<.7 else 'e',int(R.integers(1e9)));p=max(0,int((b*60/bpm+lag+.08)*SR));m_=min(len(v),N_-p);
            if m_>0:y[p:p+m_]+=v[:m_]*(.6+R.random()*.6)
    return y
# three original terrace tunes: a call, a sway and a clap-along
A=[(0,1,0),(1,1,0),(2,1,3),(3,1,5),(4,2,3),(6,1,0),(7,1,-2),(8,1,0),(9,1,0),(10,1,3),(11,1,5),(12,4,7)];Bn=[(0,1.5,7),(1.5,.5,7),(2,1,5),(3,1,3),(4,1.5,5),(5.5,.5,3),(6,2,0),(8,1.5,7),(9.5,.5,8),(10,1,7),(11,1,5),(12,3.6,3)]
mp3(norm(wet(sing(9.4,A,112,70),.55),.8),O+'chant1.mp3','64k');mp3(norm(wet(sing(8.9,Bn,118,70,'a'),.55),.8),O+'chant2.mp3','64k');mp3(norm(wet(clap(5.8,128,[0,1,2,2.5,3,4,5,6,6.5,7,8,9,10,10.5,11],60)*1.+sing(5.8,[(7.5,.5,5),(3.4,.6,5),(11.4,.6,7)],128,60)*.25,.35),.75),O+'chant3.mp3','64k')
# ---- close sounds ----
def whistle(ds):
    y=[]
    for d,g in ds:
        n=int(d*SR);t=np.arange(n)/SR;trill=1+.022*np.sign(np.sin(2*np.pi*31*t));s=np.sin(2*np.pi*np.cumsum(2850*trill)/SR)+.6*np.sin(2*np.pi*np.cumsum(3040*trill)/SR);s+=.18*R.normal(size=n);s*=(.72+.28*np.sin(2*np.pi*31*t))*np.minimum(1,t/.012)*np.minimum(1,(d-t)/.03);y+=[s,np.zeros(int(g*SR))]
    return norm(wet(np.pad(np.concatenate(y),(0,SR//2)),.22),.6)
mp3(whistle([(.42,.1)]),O+'whistle.mp3');mp3(whistle([(.3,.12),(.3,.14),(1.05,.1)]),O+'whistle3.mp3')
def thud(f,d,n_,g=1):
    n=int(.28*SR);t=np.arange(n)/SR;return norm(np.sin(2*np.pi*np.cumsum(f*(1+1.6*np.exp(-t*70)))/SR)*np.exp(-t/d)+bp(R.normal(size=n),900,4200,1)*np.exp(-t/.008)*n_+lp(R.normal(size=n),500)*np.exp(-t/.03)*.8,g)
mp3(thud(92,.045,1.7,.95),O+'kick.mp3');mp3(thud(120,.03,.9,.6),O+'tap.mp3')
n=int(1.3*SR);t=np.arange(n)/SR;mp3(norm(sum(a*np.sin(2*np.pi*f*t+k)*np.exp(-t/d) for k,(f,a,d) in enumerate([(412,1,.34),(873,.7,.22),(1391,.5,.16),(2210,.35,.09),(3320,.2,.05)]))+bp(R.normal(size=n),800,5000,1)*np.exp(-t/.01),.85),O+'post.mp3')
n=int(.55*SR);t=np.arange(n)/SR;mp3(norm(bp(R.normal(size=n),1200,6500,1)*np.exp(-((t-.07)/.07)**2)+bp(R.normal(size=n),500,2500,1)*np.exp(-t/.12)*.5,.55),O+'net.mp3')
print({f.split('/')[-1]:os.path.getsize(f)//1024 for f in sorted(glob.glob(O+'*'))})
