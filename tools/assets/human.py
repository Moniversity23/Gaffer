"""Builds the footballer: an athletic MakeHuman body (CC0) dressed in a kit cut from its own body-suit helper,
with face-shape targets, hair, eyes and brows. Output: raw/*.npy + meta consumed by pack.mjs."""
import sys,os,json,gzip,numpy as np,trimesh
sys.path.insert(0,os.path.dirname(__file__))
from mh import *
sys.path.insert(0,'/tmp')
from glb import glb
HF=os.environ.get('HF','/home/claude/src/humanforge/assets/human/');OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
v0,vt,G=obj();n=len(v0);A=athlete(v0);WT=weights(n);J,tail=joints(A,G);B={b:i for i,b in enumerate(BONES)}
def param(p,a,b): d=b-a;return ((p-a)@d)/(d@d)
def dom(*b): return WT[:,[B[x] for x in b]].sum(1)
T=G['helper-tights'];BD=G['body'];P=A
neckw=dom('Neck','Head')
armt={s:param(P,J[B[s+'Arm']],J[B[s+'ForeArm']]) for s in('Left','Right')}
fore={s:param(P,J[B[s+'ForeArm']],J[B[s+'Hand']]) for s in('Left','Right')}
thi={s:param(P,J[B[s+'UpLeg']],J[B[s+'Leg']]) for s in('Left','Right')}
shin={s:param(P,J[B[s+'Leg']],J[B[s+'Foot']]) for s in('Left','Right')}
side=np.where(P[:,0]>0,'Left','Right')
pick=lambda d:np.where(P[:,0]>0,d['Left'],d['Right'])
AT,FT,TT,ST=pick(armt),pick(fore),pick(thi),pick(shin)
armw=dom('LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand')
legw=dom('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase')
onarm=(armw>.5);onhand=dom('LeftForeArm','RightForeArm','LeftHand','RightHand')>.5
SLEEVE,HEMT,SOCK=.74,.74,.2
def fsel(F,mask): return F[mask[F[:,:,0]].all(1)]
def fany(F,mask): return F[mask[F[:,:,0]].any(1)]
torso=(P[:,1]>2.05)&(neckw<.42)&~onhand&(~onarm|(AT<SLEEVE+.04))&(P[:,1]<7.0)
shorts=(P[:,1]<2.1)&(TT<HEMT+.05)&~onarm&(P[:,1]>-6)
sock=(ST>SOCK-.03)&(P[:,1]<-3)&(ST<1.0)
boot=(P[:,1]<-7.0)&((dom('LeftFoot','RightFoot','LeftToeBase','RightToeBase')>.4)|(ST>.95))
def cloth(mask,iters,margin,keepz=None,skip=None):
    F=fsel(T,mask);u,inv=np.unique(F[:,:,0],return_inverse=True);f=inv.reshape(-1,4);X=P[u].copy()
    tri=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]]);m=trimesh.Trimesh(X,tri,process=False);N=np.array(m.vertex_normals)
    # adjacency
    E=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]);E=np.unique(np.sort(E,1),axis=0);E=E[E[:,0]!=E[:,1]];k=len(u)
    cnt=np.zeros(k);np.add.at(cnt,E.ravel(),1)
    es=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]),1);uq,c=np.unique(es,axis=0,return_counts=True);be=uq[(c==1)&(uq[:,0]!=uq[:,1])];bd=np.zeros(k,bool);bd[be.ravel()]=1
    S=X.copy()
    for _ in range(iters):
        a=np.zeros_like(S);np.add.at(a,E[:,0],S[E[:,1]]);np.add.at(a,E[:,1],S[E[:,0]]);L=a/cnt[:,None]-S
        L[bd]*=0;S+=.6*L
    # boundary rings smooth only along themselves
    nb=[[] for _ in range(k)]
    for a,b in be: nb[a].append(b);nb[b].append(a)
    bi=[i for i in np.where(bd)[0] if len(nb[i])==2]
    for _ in range(10):
        Q=S.copy()
        for i in bi: Q[i]=.5*S[i]+.25*(S[nb[i][0]]+S[nb[i][1]])
        S=Q
    mg=margin(X,N,u);d=np.sum((S-X)*N,1);S=S+N*np.maximum(0,mg-d)[:,None]
    return u,f,S,N,bd,be
def ring(be): # ordered boundary loops
    nb={}
    for a,b in be: nb.setdefault(a,[]).append(b);nb.setdefault(b,[]).append(a)
    L=[];seen=set()
    for s in nb:
        if s in seen: continue
        l=[s];seen.add(s);c=s
        while True:
            nx=[q for q in nb[c] if q not in seen]
            if not nx: break
            c=nx[0];seen.add(c);l.append(c)
        L.append(l)
    return L
parts=[] # (srcVertex, pos, faces(quads), partId, uv)
def add(u,X,f,pid,uv=None): parts.append((np.array(u),np.array(X,float),np.array(f),pid,uv))
def ring_open(f):
    f=np.array(f);es=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]),1);uq,c=np.unique(es,axis=0,return_counts=True);return ring(uq[(c==1)&(uq[:,0]!=uq[:,1])])
def extrude(u,f,S,be,test,fn):
    """append rings below/along an open edge"""
    u=list(u);S=[*S];f=[*map(list,f)]
    for l in ring(be):
        if not test(np.array([S[i] for i in l])): continue
        prev=l
        for off in fn:
            c=np.mean([S[i] for i in l],0);new=[]
            for i,p in zip(l,prev): u.append(u[p]);S.append(off(np.array(S[i]),c));new.append(len(S)-1)
            for a in range(len(l)): b=(a+1)%len(l);f.append([prev[a],prev[b],new[b],new[a]])
            prev=new
    return np.array(u),np.array(S),np.array(f)
# shirt
def ms(X,N,u):
    y=X[:,1];arm=onarm[u];m=np.where(arm,.1+.17*np.clip(AT[u],0,1),np.interp(y,[0,1.2,2.2,3.2,4.6,5.3,6.6],[.5,.46,.38,.32,.15,.07,.05]))
    return m+np.where((N[:,2]<-.3)&~arm,.07,0)
u,f,S,N,bd,be=cloth(torso,16,ms)
# below the waist a shirt hangs: one smooth tube round the hips, not a second skin
S=np.array(S);tor=~onarm[u]&(S[:,1]<3.0)
def hang(y):
    q=tor&(np.abs(S[:,1]-y)<.45);X=S[q];cz=.5*(X[:,2].max()+X[:,2].min());a_=np.arctan2(X[:,0],X[:,2]-cz);r_=np.hypot(X[:,0],X[:,2]-cz);F_=np.stack([np.ones_like(a_),np.cos(a_),np.cos(2*a_),np.cos(4*a_)],1);k_=np.linalg.lstsq(F_,r_,rcond=None)[0]
    for _ in range(4): w_=np.where(r_>F_@k_,3.,1.);k_=np.linalg.lstsq(F_*w_[:,None],r_*w_,rcond=None)[0]
    return cz,k_
S0=S;tor0=tor;S=P[np.unique(fsel(T,(P[:,1]>.2)&(P[:,1]<3.2)&~onarm)[:,:,0])]*np.array([1.15,1,1.24])+np.array([0,0,.03]);tor=np.ones(len(S),bool);ys=np.linspace(.6,3.0,9);HG=[hang(y) for y in ys];S=S0;tor=tor0
def tube(p,fl=1.):
    y=np.clip(p[1],ys[0],ys[-1]);cz=np.interp(y,ys,[h[0] for h in HG]);k_=[np.interp(y,ys,[h[1][i] for h in HG]) for i in range(4)];a_=np.arctan2(p[0],p[2]-cz);r_=(k_[0]+k_[1]*np.cos(a_)+k_[2]*np.cos(2*a_)+k_[3]*np.cos(4*a_)+.05)*fl;return np.array([np.sin(a_)*r_,p[1],cz+np.cos(a_)*r_])
for i in np.where(tor)[0]: w_=np.clip((2.9-S[i,1])/1.1,0,1);S[i]=S[i]*(1-w_)+tube(S[i])*w_
# straight hem and square sleeves
u,S,f=extrude(u,f,S,be,lambda r:r[:,1].mean()<2.6 and abs(r[:,0].mean())<.8,[(lambda y_,k_:lambda p,c:tube(np.array([p[0],y_,p[2]]),k_))(y_,k_) for y_,k_ in((1.65,1.),(1.2,1.),(.75,1.01),(.3,1.02),(-.12,1.035),(-.55,1.05))])
def slv(p,c):
    s='Left' if p[0]>0 else 'Right';a,b=J[B[s+'Arm']],J[B[s+'ForeArm']];d=(b-a)/np.linalg.norm(b-a);t=(p-a)@d;r=p-a-d*t;return a+d*(.8*np.linalg.norm(b-a))+r*1.04
u,S,f=extrude(u,f,S,be,lambda r:abs(r[:,0].mean())>1.5,[slv])
# neckline: replace the ragged mesh edge by a smooth closed curve that sits on the neck, then roll a ribbed collar
S=np.array(S);nl=[l for l in ring_open(f) if S[l][:,1].mean()>5.5 and abs(S[l][:,0].mean())<.6][0]
R_=S[nl];c0=R_.mean(0);an=np.unwrap(np.arctan2(R_[:,0]-c0[0],R_[:,2]-c0[2]));sg=np.sign(an[-1]-an[0]);seg=np.linalg.norm(np.roll(R_,-1,0)-R_,axis=1);cum=np.concatenate([[0],np.cumsum(seg)[:-1]])/seg.sum();an2=an[0]+sg*cum*2*np.pi;an=.35*np.maximum.accumulate(an*sg)*sg+.65*(an2+np.mean(an-an2));rad=np.hypot(R_[:,0]-c0[0],R_[:,2]-c0[2])
Fm=np.stack([np.ones_like(an),np.cos(an),np.cos(2*an),np.cos(3*an)],1);cr=np.linalg.lstsq(Fm,rad,rcond=None)[0];cy=np.linalg.lstsq(Fm[:,:3],R_[:,1],rcond=None)[0]
rr=Fm@cr*.9;yy=Fm[:,:3]@cy+.02
S[nl]=np.stack([c0[0]+np.sin(an)*rr,yy,c0[2]+np.cos(an)*rr],1)
u=list(u);S=[*S];f=[*map(list,f)];prev=nl
for k_,dy in((.965,.13),(.90,.15),(.86,.02)):
    new=[]
    for i,q in enumerate(nl): u.append(u[q]);S.append(np.array([c0[0]+np.sin(an[i])*rr[i]*k_,yy[i]+dy,c0[2]+np.cos(an[i])*rr[i]*k_]));new.append(len(S)-1)
    for i in range(len(nl)): j=(i+1)%len(nl);f.append([prev[i],prev[j],new[j],new[i]])
    prev=new
u,S,f=np.array(u),np.array(S),np.array(f)
add(u,S,f,1,np.stack([np.where((onarm[u]|(S[:,1]>4.95))&(np.abs(S[:,0])>.9),np.clip((AT[u]+.3)/1.4,0,1),0),np.zeros(len(u))],1))
# shorts
def mh(X,N,u):
    inner=np.where(np.sign(X[:,0])*N[:,0]<-.35,.35,1);return np.interp(TT[u],[-.3,0,.12,.3,.8],[.03,.05,.12,.3,.48])*inner
u,f,S,N,bd,be=cloth(shorts,7,mh)
def hem(p,c): return np.array([c[0]+(p[0]-c[0])*1.07,min(p[1],c[1])-.42,c[2]+(p[2]-c[2])*1.07])
u,S,f=extrude(u,f,S,be,lambda r:r[:,1].mean()<-.6,[hem])
add(u,S,f,2)
u,f,S,N,bd,be=cloth(sock,2,lambda X,N,u:np.interp(ST[u],[0,.24,.3,1],[.11,.11,.055,.05]))
u,S,f=extrude(u,f,S,be,lambda r:r[:,1].mean()>-5.2,[lambda p,c:np.array([c[0]+(p[0]-c[0])*.9,p[1]+.02,c[2]+(p[2]-c[2])*.9])]);add(u,S,f,3)
u,f,S,N,bd,be=cloth(boot,3,lambda X,N,u:np.where(N[:,1]<-.6,.12,.09))
low=S[:,1].min();S[:,1]=np.where(S[:,1]<low+.22,low+(S[:,1]-low)*.35,S[:,1])
u,S,f=extrude(u,f,S,be,lambda r:True,[lambda p,c:np.array([c[0]+(p[0]-c[0])*.9,p[1]+.03,c[2]+(p[2]-c[2])*.9])]);add(u,S,f,4)
ground=min(p[1][:,1].min() for p in parts)
# visible skin
vis=((neckw>.2)|(P[:,1]>6.1)&~onarm)|(onarm&(AT>SLEEVE-.16))|onhand|((TT>HEMT-.12)&(ST<SOCK+.12)&(P[:,1]<-1))
F=fsel(BD,vis);key=np.unique(F.reshape(-1,2),axis=0,return_inverse=True);k,inv=key;add(k[:,0],P[k[:,0]],inv.reshape(-1,4),0,vt[k[:,1]])
# gather
SRC=[];POS=[];PID=[];UV=[];TRI=[];o=0
for u,X,f,pid,uv in parts:
    SRC.append(u);POS.append(X);PID.append(np.full(len(u),pid));UV.append(uv if uv is not None else np.zeros((len(u),2)))
    t=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]]);t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])];TRI.append(t+o);o+=len(u)
SRC,POS,PID,UV=map(np.concatenate,(SRC,POS,PID,UV));TRI=np.concatenate(TRI)
mm=trimesh.Trimesh(POS,TRI,process=False)
for p_ in range(1,5):
    q=PID[TRI[:,0]]==p_;vv,iv=np.unique(np.round(POS*1e4).astype(int),axis=0,return_inverse=True);t_=trimesh.Trimesh(vv*1e-4,iv.ravel()[TRI[q]],process=False);b4=t_.faces.copy();trimesh.repair.fix_winding(t_);fl=(t_.faces!=b4).any(1);X=TRI[q];X[fl]=X[fl][:,::-1];TRI[q]=X;print('part',p_,'rewound',fl.sum(),'of',len(fl))
S_=.1;to=lambda X:(X-np.array([0,ground,0]))*S_
pos=to(POS);Jm=to(J)
weld=np.unique(np.round(pos*2e4).astype(np.int64)*np.array([1,1000003,1000033])@np.array([1,1,1]),return_inverse=True)[1]
w=WT[SRC].copy()
low=(PID==1)&(POS[:,1]<2.6);lg=[B[x] for x in('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg')];k0=w[low][:,lg].sum(1);w[np.ix_(low,lg)]=0;w[low,0]+=k0*.72;w[low,B['LeftUpLeg']]=k0*.28*np.clip(.5+POS[low,0]/1.6,0,1);w[low,B['RightUpLeg']]=k0*.28*np.clip(.5-POS[low,0]/1.6,0,1)
ti=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,ti,1);tw/=tw.sum(1,keepdims=True)
# ambient occlusion baked in the rest pose
m=trimesh.Trimesh(pos,TRI,process=False);N=np.array(m.vertex_normals)
r=np.random.default_rng(1);D_=r.normal(size=(64,3));D_/=np.linalg.norm(D_,axis=1)[:,None]
from trimesh.ray.ray_pyembree import RayMeshIntersector
occ=np.zeros(len(pos));cw=np.zeros(len(pos));rm=RayMeshIntersector(m)
for d in D_:
    c=N@d;i=np.where(c>.15)[0];h=rm.intersects_any(pos[i]+N[i]*.006,np.tile(d,(len(i),1)));
    loc=h;occ[i]+=c[i]*loc;cw[i]+=c[i]
ao=1-occ/np.maximum(cw,1e-6)
aw=np.zeros(weld.max()+1);ac=np.zeros(weld.max()+1);np.add.at(aw,weld,ao);np.add.at(ac,weld,1);ao=(aw/ac)[weld]
ao=np.where(PID==0,ao,np.clip(ao*.55+.45,0,1))
print('verts',len(pos),'tris',len(TRI),'by part',np.bincount(PID),'height',pos[:,1].max(),'ao',ao.min(),ao.mean())
# ---- shape targets ----
mc='macrodetails/';M={}
race={r:target(mc+f'{r}-male-young',n) for r in('caucasian','african','asian')};mean=sum(race.values())/3
for r_ in race: M['race_'+r_]=race[r_]-mean
M['age']=sum(target(mc+f'{r_}-male-old',n) for r_ in race)/3-mean
um=lambda a,b:target(mc+f'universal-male-young-{a}muscle-{b}weight',n);base=.45*um('average','average')+.55*um('max','average')
M['muscle']=um('max','average')-base;M['lean']=um('average','min')-base;M['heavy']=.6*um('max','max')+.4*um('average','average')-base
def lr(p): return target(p.format('l'),n)+target(p.format('r'),n)
for a in ['head/head-oval','head/head-round','head/head-rectangular','head/head-square','head/head-triangular','head/head-invertedtriangular','head/head-diamond','head/head-fat-incr','head/head-fat-decr','head/head-scale-depth-incr','head/head-scale-horiz-decr','forehead/forehead-scale-vert-incr','forehead/forehead-scale-vert-decr','forehead/forehead-nubian-incr','forehead/forehead-temple-decr','chin/chin-prominent-incr','chin/chin-prominent-decr','chin/chin-width-incr','chin/chin-width-decr','chin/chin-height-incr','chin/chin-height-decr','chin/chin-bones-incr','chin/chin-cleft-incr','nose/nose-scale-horiz-incr','nose/nose-scale-horiz-decr','nose/nose-scale-vert-incr','nose/nose-scale-vert-decr','nose/nose-hump-incr','nose/nose-curve-concave','nose/nose-point-up','nose/nose-point-down','nose/nose-volume-incr','nose/nose-scale-depth-incr','nose/nose-nostrils-width-incr','mouth/mouth-scale-horiz-incr','mouth/mouth-scale-horiz-decr','mouth/mouth-upperlip-volume-incr','mouth/mouth-lowerlip-volume-incr','mouth/mouth-upperlip-volume-decr','mouth/mouth-lowerlip-volume-decr','mouth/mouth-trans-up','mouth/mouth-trans-down','mouth/mouth-angles-up','eyebrows/eyebrows-trans-down','eyebrows/eyebrows-trans-up','eyebrows/eyebrows-angle-up','eyebrows/eyebrows-trans-forward','neck/neck-scale-horiz-incr']: M[a.split('/')[1]]=target(a,n)
for a in ['ears/{}-ear-scale-incr','ears/{}-ear-scale-decr','ears/{}-ear-wing-incr','eyes/{}-eye-scale-incr','eyes/{}-eye-scale-decr','eyes/{}-eye-trans-in','eyes/{}-eye-trans-out','eyes/{}-eye-height2-decr','eyes/{}-eye-corner2-up','eyes/{}-eye-corner2-down','eyes/{}-eye-bag-incr','cheek/{}-cheek-bones-incr','cheek/{}-cheek-volume-incr','cheek/{}-cheek-volume-decr','cheek/{}-cheek-inner-decr']: M[a.split('/')[1].replace('{}-','')]=lr(a)
# expressions for close-ups
import glob
ex=[os.path.basename(x)[:-10] for x in glob.glob(D+'targets/expression/units/caucasian/*.target.gz')]
print('expr',ex[:80])
E=lambda *l:sum(k_*target('expression/units/caucasian/'+nm,n) for nm,k_ in l)
def has(x): return x in ex
sm=[(x,1.) for x in('mouth-corner-puller','mouth-elevation') if has(x)]
meta={'bones':BONES,'par':PAR,'joints':Jm.round(5).tolist(),'tail':{}}
body={};dj={}
for k_,d in M.items(): body[k_]=d[SRC]*S_;dj[k_]=0
np.savez(OUT+'/body.npz',pos=pos,uv=UV,pid=PID,tri=TRI,weld=weld,wi=ti,ww=tw,ao=ao,**{'m_'+k_:x for k_,x in body.items()})
# joints also move with the body-type targets
def jof(X): return to(joints(X,G)[0])
meta['jm']={k_:(jof(A+M[k_])-Jm).round(5).tolist() for k_ in('muscle','lean','heavy','race_african','race_asian','race_caucasian','age')}
# ---- things worn on the head: refer to body vertices so they follow every face ----
head=np.where((PID==0)&(pos[:,1]>Jm[4][1]-.02))[0];firstof={}
for i in head: firstof.setdefault(SRC[i],i)
from scipy.spatial import cKDTree
hk=cKDTree(pos[head])
def proxy(name,file,eye=False):
    j,acc=glb(HF+'proxies/'+file+'.glb.gz');p=j['meshes'][0]['primitives'][0];at=p['attributes'];R=acc(at['_REFS']).astype(int);rw=acc(at['_REFW']);of=acc(at['_OFFS']);t=acc(p['indices']).reshape(-1,3).astype(int);uv=acc(at['TEXCOORD_0']).astype(float)
    if j['accessors'][at['TEXCOORD_0']]['componentType']==5123: uv=uv/65535
    uv=uv.copy();uv[:,1]=1-uv[:,1]
    X=(A[R]*rw[:,:,None]).sum(1)*S_+of-np.array([0,ground*S_,0])
    if eye: # rigid with the ring of lid vertices around each eyeball
        ids=np.zeros((len(X),3),int);ww=np.full((len(X),3),1/3)
        for s in(1,-1):
            q=X[:,0]*s>0;c=X[q].mean(0);dd=np.linalg.norm(pos[head]-(c+np.array([0,0,.012])),axis=1);nr=head[np.argsort(dd)[:60]]
            a=[nr[np.argmax(pos[nr][:,0])],nr[np.argmin(pos[nr][:,0])],nr[np.argmax(pos[nr][:,1])]];ids[q]=a
    else:
        ids=np.array([[firstof.get(b,-1) for b in r] for r in R]);ww=rw.copy();bad=(ids<0).any(1)
        if bad.any(): q=hk.query(X[bad],3);ids[bad]=head[q[1]];ww[bad]=1/3
    np.savez(OUT+f'/{name}.npz',pos=X,uv=uv,tri=t,ref=ids,rw=ww);print(name,len(X),len(t),'fallback',0 if eye else int(bad.sum()))
proxy('eyes','eyes-high-poly',True)
for i in range(1,13): proxy(f'brow{i:02d}',f'eyebrows-eyebrow{i:03d}')
proxy('lash','eyelashes-eyelashes02')
for nm,fl in [('short01','hair-short01'),('short02','hair-short02'),('short03','hair-short03'),('short04','hair-short04'),('side','hair-culturalibre_hair_02'),('afro','hair-afro01'),('bun','hair-rehmanpolanski_hair_bun_brown'),('pony','hair-ponytail01'),('braid','hair-braid01')]: proxy('h_'+nm,fl)
json.dump(meta,open(OUT+'/meta.json','w'))
