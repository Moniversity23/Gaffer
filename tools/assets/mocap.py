"""Retargets CMU motion capture (free for commercial use, mocap.cs.cmu.edu) to the footballer rig and packs loops and one-shots."""
import sys,os,json,gzip,numpy as np
sys.path.insert(0,os.path.dirname(__file__));sys.path.insert(0,'/home/claude/src')
from bvh import load
from mh import BONES,PAR
from scipy.spatial.transform import Rotation as Rot, Slerp
O=sys.argv[1];meta=json.load(open(O+'/meta.json'));J=np.array(meta['joints']);nb=len(BONES);B={b:i for i,b in enumerate(BONES)}
def align(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);d=a@b
    if np.linalg.norm(c)<1e-8: return np.eye(3)
    return Rot.from_rotvec(c/np.linalg.norm(c)*np.arccos(np.clip(d,-1,1))).as_matrix()
CH={'LeftArm':'LeftForeArm','LeftForeArm':'LeftHand','RightArm':'RightForeArm','RightForeArm':'RightHand','LeftUpLeg':'LeftLeg','LeftLeg':'LeftFoot','RightUpLeg':'RightLeg','RightLeg':'RightFoot'}
HIP=J[0,1];LEG=np.linalg.norm(J[B['LeftLeg']]-J[B['LeftUpLeg']])+np.linalg.norm(J[B['LeftFoot']]-J[B['LeftLeg']])
def fk(G,hip):
    P=np.zeros((len(G),nb,3));P[:,0]=hip
    for b in range(1,nb): P[:,b]=P[:,PAR[b]]+np.einsum('nij,j->ni',G[:,PAR[b]],J[b]-J[PAR[b]])
    return P
def retarget(c,tgt=6):
    """captures disagree about where the neck rests, so level every clip's average gaze to a target pitch (degrees down)"""
    G,h,dt=retarget0(c);hf=G[:,B['Head'],:,2];pit=np.median(np.degrees(np.arcsin(np.clip(-hf[:,1],-1,1))))-tgt
    G=G.copy();G[:,B['Head']]=G[:,B['Head']]@Rot.from_euler('x',-pit,degrees=True).as_matrix();G[:,B['Neck']]=G[:,B['Neck']]@Rot.from_euler('x',-pit*.45,degrees=True).as_matrix();return G,h,dt
def retarget0(c):
    q=load(c);T=q.P[0];C=np.tile(np.eye(3),(nb,1,1))
    for a,b in CH.items():
        C[B[a]]=align(J[B[b]]-J[B[a]],T[q.i[b]]-T[q.i[a]])
    C[B['LeftHand']]=C[B['LeftForeArm']];C[B['RightHand']]=C[B['RightForeArm']]
    G=np.zeros((q.n,nb,3,3));gi=[q.i[b] for b in BONES];G0=q.G[0,gi]
    for k in range(nb): G[:,k]=q.G[:,gi[k]]@G0[k].T@C[k]
    leg=np.linalg.norm(T[q.i['LeftLeg']]-T[q.i['LeftUpLeg']])+np.linalg.norm(T[q.i['LeftFoot']]-T[q.i['LeftLeg']])
    hip=q.P[:,0]*(LEG/leg);return G[1:],hip[1:],q.dt
def yawfix(G,h,yaw):
    R=Rot.from_euler('y',-yaw).as_matrix();return R@G,(h@R.T)
FT=[B['LeftFoot'],B['RightFoot'],B['LeftToeBase'],B['RightToeBase']];REST=J[FT,1]
def ground(G,h,pc=4):
    P=fk(G,h);lo=(P[:,FT,1]-REST).min(1);h=h.copy();h[:,1]-=np.percentile(lo,pc);return h
def toq(G): # local quats xyzw
    L=np.zeros_like(G)
    for b in range(nb): L[:,b]=G[:,b] if PAR[b]<0 else np.swapaxes(G[:,PAR[b]],1,2)@G[:,b]
    q=Rot.from_matrix(L.reshape(-1,3,3)).as_quat().reshape(len(G),nb,4)
    for i in range(1,len(q)): s=np.sum(q[i]*q[i-1],1)<0;q[i][s]*=-1
    return q
def G_of(q):
    L=Rot.from_quat(q.reshape(-1,4)).as_matrix().reshape(len(q),nb,3,3);G=np.zeros_like(L)
    for b in range(nb): G[:,b]=L[:,b] if PAR[b]<0 else G[:,PAR[b]]@L[:,b]
    return G
def nl(a,b,t):
    b=np.where(np.sum(a*b,-1,keepdims=True)<0,-b,b);r=a*(1-t)+b*t;return r/np.linalg.norm(r,axis=-1,keepdims=True)
SW=[B[b.replace('Left','#').replace('Right','Left').replace('#','Right')] for b in BONES]
def mirror(q,h): r=q[:,SW]*np.array([1,-1,-1,1]);return r,h*np.array([-1,1,1])
CL={}
def cycle(name,c,dirn=0.,pr=(.5,1.4),rng=(0,1),sym=True,n=32,rev=False,pose=None):
    G,h,dt=retarget(c,{'walk':7,'side':3}.get(name,9));a,b=int(rng[0]*len(G)),int(rng[1]*len(G));G,h=G[a:b],h[a:b]
    v=h[-1]-h[0]; yaw=np.arctan2(v[0],v[2])-dirn;G,h=yawfix(G,h,yaw)
    q=toq(G);N=len(q);best=(9e9,)
    W=np.ones(nb);W[[B[x] for x in('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg')]]=3
    for P_ in range(int(pr[0]/dt),min(int(pr[1]/dt),N-4)):
        for s in range(0,N-P_-1,3):
            d=np.sum(W*(1-np.abs(np.sum(q[s]*q[s+P_],1))))+.4*np.sum(W*(1-np.abs(np.sum(q[s+1]*q[s+P_+1],1)))) if s+P_+1<N else 9
            if d<best[0]: best=(d,s,P_)
    d,s,P_=best;Q=q[s:s+P_+1].copy();H=h[s:s+P_+1].copy();vel=np.linalg.norm((H[-1]-H[0])[[0,2]])/(P_*dt)
    t=np.linspace(0,1,P_+1)[:,None]
    H[:,[0,2]]-=H[0,[0,2]]+t*(H[-1]-H[0])[[0,2]]-0;H[:,1]-=t[:,0]*(H[-1,1]-H[0,1])
    # close the seam: distribute the difference
    dq=(Rot.from_quat(Q[-1])*Rot.from_quat(Q[0]).inv()).as_rotvec()
    for i in range(P_+1): Q[i]=(Rot.from_rotvec(-dq*(t[i,0]-.5))*Rot.from_quat(Q[i])).as_quat()
    if rev: Q=Q[::-1];H=H[::-1]
    P=fk(G_of(Q),H);z=P[:,B['LeftFoot'],2]-P[:,B['RightFoot'],2] if abs(dirn)<.1 else P[:,B['LeftFoot'],0]-P[:,B['RightFoot'],0]
    ph=np.argmax(z[:-1]);u=(np.arange(n)/n+ph/P_)%1
    def samp(A): x=u*P_;i=x.astype(int);f=(x-i);j=(i+1);return A[i],A[j],f
    a,b,f=samp(Q);R=nl(a,b,f[:,None,None]);a,b,f=samp(H);h2=a+(b-a)*f[:,None]
    if sym:
        m,mh=mirror(R,h2);R=nl(R,np.roll(m,n//2,0),.5);h2=(h2+np.roll(mh,n//2,0))/2
    if pose: R,h2=pose(R,h2)
    h2[:,[0,2]]-=h2[:,[0,2]].mean(0);h2=ground(G_of(R),h2,3)
    CL[name]=dict(q=R,h=h2,T=P_*dt,v=float(vel),loop=1);print(name,c,'period %.2f speed %.2f err %.3f'%(P_*dt,vel,d),'hip %.2f-%.2f'%(h2[:,1].min(),h2[:,1].max()))
def shot(name,c,a,b,contact=None,face=None,fps=30,inplace=True,g=True,pc=4):
    G,h,dt=retarget(c,{'shot':22,'pass':24,'strike2':22,'idle':5}.get(name,6));t=np.arange(a,b,1/fps);i=np.clip((t/dt).astype(int),0,len(G)-1)
    if face is None: # direction = movement of the striking foot at contact
        P=fk(G,h);k=int(contact/dt);d=P[k+3,B['RightFoot']]-P[k-3,B['RightFoot']];yaw=np.arctan2(d[0],d[2])
    else: 
        f=G[int(face/dt),0][:,2];yaw=np.arctan2(f[0],f[2])
    G,h=yawfix(G,h,yaw)
    if g:h=ground(G,h,pc)
    G,h=G[i],h[i].copy()
    if inplace:
        k=np.arange(len(h));w=np.hanning(9);w/=w.sum()
        for x in(0,2): s=np.convolve(np.pad(h[:,x],4,'edge'),w,'valid');h[:,x]-=s
    else: h[:,[0,2]]-=h[0,[0,2]]
    CL[name]=dict(q=toq(G),h=h,T=len(t)/fps,v=0.,loop=0,c=(contact-a) if contact else 0.);print(name,c,len(t),'contact',CL[name]['c'],'hip %.2f-%.2f'%(h[:,1].min(),h[:,1].max()))
def idle(name,c,a,b,face):
    shot(name,c,a,b,face=face,fps=15);d=CL[name];q,h=d['q'],d['h'];k=12;n=len(q)
    for i in range(k): f=(i+1)/(k+1);q[n-k+i]=nl(q[n-k+i],q[i]*1.0,f*.5);q[i]=nl(q[n-k+i],q[i],.5+f*.5)
    d['loop']=1
def sprint(R,h):
    m=R.mean(0);m/=np.linalg.norm(m,axis=1)[:,None]
    k=np.ones(nb)
    for b,x in(('UpLeg',1.2),('Leg',1.12),('Arm',1.25),('ForeArm',1.1)):
        for s in('Left','Right'): k[B[s+b]]=x
    out=R.copy()
    for b in range(nb):
        rv=(Rot.from_quat(m[b]).inv()*Rot.from_quat(R[:,b])).as_rotvec()*k[b];out[:,b]=(Rot.from_quat(m[b])*Rot.from_rotvec(rv)).as_quat()
    out[:,B['Spine']]=(Rot.from_quat(out[:,B['Spine']])*Rot.from_euler('x',5,degrees=True)).as_quat();return out,h
cycle('walk','07_01');cycle('jog','35_17');cycle('run','127_08',pr=(.45,.8));cycle('sprint','127_08',pr=(.45,.8),pose=sprint);CL['sprint']['v']=8.6;CL['sprint']['T']=.5
cycle('back','35_17',rev=True);cycle('side','78_29',dirn=-np.pi/2,rng=(.35,1),pr=(.35,.8),sym=False)
idle('idle','77_02',1.,5.5,1.)
shot('shot','11_01',2.62,4.3,contact=3.38);shot('pass','10_01',4.35,5.85,contact=4.99);shot('strike2','10_03',.45,1.9,contact=1.14)
shot('jump','16_01',.55,2.05,face=.2);shot('fall','90_18',.55,2.2,face=.2,pc=60);shot('header','90_16',2.3,3.3,face=2)
shot('happy','79_69',.7,5.6,face=.3);shot('happy2','104_12',0.,2.4,face=.8);shot('fistpump','80_43',.6,6.4,face=.1)
for k in CL: assert not np.isnan(CL[k]['q']).any()
hd={};bl=[];o=0
for k,d in CL.items():
    a=np.round(d['q']*32767).astype(np.int16);h=np.round(d['h']*8192).astype(np.int16);hd[k]=dict(n=len(a),T=round(d['T'],4),v=round(d['v'],3),loop=d['loop'],c=round(d.get('c',0),3),q=o,h=o+a.size);o+=a.size+h.size;bl+=[a.tobytes(),h.tobytes()]
j=json.dumps(hd).encode();j+=b' '*((4-len(j)%4)%4);raw=len(j).to_bytes(4,'little')+j+b''.join(bl);z=gzip.compress(raw,9);open('public/assets/moves.bin','wb').write(z);print('raw',len(raw),'gz',len(z))
