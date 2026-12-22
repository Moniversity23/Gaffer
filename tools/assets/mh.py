"""Loads the CC0 MakeHuman/MPFB2 base mesh, its shape targets and the CMU-compatible rig."""
import numpy as np, gzip, json, os
D=os.environ.get('MPFB','/home/claude/src/mpfb2/src/mpfb/data/')
def obj():
    v=[];vt=[];F=[];g='';G={}
    for l in open(D+'3dobjs/base.obj'):
        w=l.split()
        if not w: continue
        if w[0]=='v': v.append([float(x) for x in w[1:4]])
        elif w[0]=='vt': vt.append([float(x) for x in w[1:3]])
        elif w[0]=='g': g=w[1];G.setdefault(g,[])
        elif w[0]=='f':
            q=[[int(y or 0)-1 for y in x.split('/')[:2]] for x in w[1:]]
            if len(q)==3:q.append(q[2])
            G[g].append(q)
    return np.array(v),np.array(vt),{k:np.array(x) for k,x in G.items()}
def target(path,n):
    d=np.zeros((n,3));f=gzip.open(D+'targets/'+path+'.target.gz','rt')
    for l in f:
        w=l.split()
        if len(w)==4 and w[0][0]!='#': d[int(w[0])]=[float(x) for x in w[1:]]
    return d
RIG=json.load(open(D+'rigs/standard/rig.cmu_mb.json'));W=json.load(open(D+'rigs/standard/weights.cmu_mb.json'))['weights']
BONES=['Hips','LowerBack','Spine','Spine1','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']
PAR=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,16,0,18,19,20]
MERGE={'Neck1':'Neck','LHipJoint':'Hips','RHipJoint':'Hips','LThumb':'LeftHand','LeftFingerBase':'LeftHand','LeftHandFinger1':'LeftHand','RThumb':'RightHand','RightFingerBase':'RightHand','RightHandFinger1':'RightHand'}
def weights(n):
    w=np.zeros((n,len(BONES)))
    for b,l in W.items():
        i=BONES.index(MERGE.get(b,b));a=np.array(l);w[a[:,0].astype(int),i]+=a[:,1]
    s=w.sum(1);w[s>0]/=s[s>0][:,None];return w
def joints(v,G):
    cube={k:v[np.unique(f[:,:,0])].mean(0) for k,f in G.items() if k.startswith('joint')}
    J=[]
    for b in BONES: J.append(cube[RIG[b]['head']['cube_name']])
    tail={b:cube[RIG[b]['tail']['cube_name']] for b in BONES if 'cube_name' in RIG[b]['tail']}
    return np.array(J),tail
def athlete(v):
    n=len(v);m='macrodetails/'
    out=v+sum(target(m+f'{r}-male-young',n) for r in('caucasian','african','asian'))/3
    out+=.45*target(m+'universal-male-young-averagemuscle-averageweight',n)+.55*target(m+'universal-male-young-maxmuscle-averageweight',n)
    return out
