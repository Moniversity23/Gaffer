"""Skins, hair, the eye/brow/lash atlas and the hair-line + beard mask. Sources: MakeHuman system assets (CC0)."""
import sys,numpy as np,cv2
from PIL import Image,ImageFilter
H=sys.argv[2]+'/';O=sys.argv[1];T='public/assets/tex/'
sv=lambda im,n,q=82:im.save(T+n+'.webp',quality=q,method=6)
for a,b in(('young_caucasian_male','skA'),('young_caucasian_male2','skB'),('young_asian_male','skC'),('young_african_male','skD'),('old_caucasian_male','skE'),('old_african_male','skF')):
    im=Image.open(H+f'skins/{a}_2k.webp').convert('RGB');w,h=im.size
    # paint over the credit strip in the unused corner so mip-maps stay clean
    a_=np.array(im);a_[int(h*.74):,int(w*.974):]=a_[4,4];im=Image.fromarray(a_)
    sv(im,b+'2',84);sv(im.resize((1024,1024),Image.LANCZOS),b+'1',80)
A=Image.new('RGBA',(2048,1536),(0,0,0,0))
for i,e in enumerate(['brown','brownlight','blue','green','grey','lightblue']): A.paste(Image.open(H+f'eyes/{e}.webp').convert('RGBA').resize((512,512)),(i%4*512,i//4*512))
for i in range(12): A.paste(Image.open(H+f'textures/eyebrows-eyebrow{i+1:03d}.webp').convert('RGBA'),(i%8*256,1024+i//8*256))
A.paste(Image.open(H+'textures/eyelashes-eyelashes02.webp').convert('RGBA'),(4*256,1024+256))
a=np.array(A);op=a[...,3]>0;sv(Image.fromarray(a),'face',88)
for a_,b in(('short01','short01'),('short02','short02'),('short03','short03'),('short04','short04'),('culturalibre_hair_02','side'),('afro01','afro'),('rehmanpolanski_hair_bun_brown','bun'),('ponytail01','pony'),('braid01','braid')):
    sv(Image.open(H+f'textures/hair-{a_}.webp').convert('RGBA').resize((512,512),Image.LANCZOS) if b in('braid',) else Image.open(H+f'textures/hair-{a_}.webp').convert('RGBA').resize((768,768),Image.LANCZOS),'h_'+b,76)
# ---- mask ----
d=np.load(O+'/body.npz');S=1024;pos=d['pos'];uv=d['uv'];pid=d['pid'];tri=d['tri'];tri=tri[pid[tri[:,0]]==0]
P=np.full((S,S,3),np.nan,np.float32)
for t in tri:
    q=uv[t]*[S,S];q[:,1]=S-q[:,1];x0,y0=np.floor(q.min(0)).astype(int);x1,y1=np.ceil(q.max(0)).astype(int)
    if x1-x0>200 or y1-y0>200: continue
    X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5);a,b,c=q;D=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(D)<1e-9: continue
    l0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/D;l1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/D;l2=1-l0-l1;m=(l0>=-.02)&(l1>=-.02)&(l2>=-.02)
    yy,xx=Y[m].astype(int).clip(0,S-1),X[m].astype(int).clip(0,S-1);P[yy,xx]=l0[m][:,None]*pos[t[0]]+l1[m][:,None]*pos[t[1]]+l2[m][:,None]*pos[t[2]]
af=np.array(Image.open(H+'skins/young_african_male_2k.webp').convert('L').resize((S,S),Image.LANCZOS)).astype(np.float32);ca=np.array(Image.open(H+'skins/young_caucasian_male_2k.webp').convert('RGB').resize((S,S),Image.LANCZOS)).astype(np.float32)
ok=~np.isnan(P[...,0]);head=ok&(P[...,1]>1.40);y=np.nan_to_num(P[...,1]);z=np.nan_to_num(P[...,2]);x=np.abs(np.nan_to_num(P[...,0]))
hy=y[head];print('head y',hy.min(),hy.max(),'z',z[head].min(),z[head].max(),'x',x[head].max())
zf_=z[head].max();lum=cv2.GaussianBlur(af,(0,0),3);top=y.max()
sc=np.clip((52-lum)/22,0,1)*head*(y>1.50)*np.clip((y-1.505)/.02,0,1)*(1-np.clip((z-(zf_-.075))/.02,0,1)*(y<1.66));sc=sc.astype(np.float32)
# mouth from the red of the lips
r=ca[...,0]-ca[...,1];lip=(r>r[head].mean()+34)&head&(x<.04)&(z>z[head].max()-.05)&(y<1.62);ly=np.median(y[lip]);lz=np.median(z[lip]);print('mouth y',ly,'z',lz,'n',lip.sum(),'top',top)
lipm=cv2.GaussianBlur(lip.astype(np.float32),(0,0),2.2)
zf=z[head].max();ear=np.clip((zf-z)/.12,0,1)      # 0 at the front of the face, 1 by the ear
topl=ly+.012+ear*.045-.006*np.clip(x/.03,0,1)*(ear<.35)          # cheek line rises to the sideburns
bot=ly-.075-ear*.0
jaw=np.clip((topl-y)/.012,0,1)*np.clip((y-bot)/.02,0,1)*np.clip((z-(zf-.135))/.02,0,1)*head
mo=np.exp(-((y-(ly+.0165))/.0062)**2)*np.clip((.034-x)/.01,0,1)*(z>zf-.06)*head
go=np.clip((.03-x)/.008,0,1)*np.clip((ly-.008-y)/.006,0,1)*np.clip((y-(ly-.062))/.012,0,1)*(z>zf-.075)*head
keep=1-np.clip(lipm*1.7,0,1);full=np.maximum(jaw,mo)*keep;gt=np.maximum(mo,go)*keep
okf=ok.astype(np.float32);B=lambda m,s:cv2.GaussianBlur(m.astype(np.float32)*okf,(0,0),s)/np.maximum(cv2.GaussianBlur(okf,(0,0),s),1e-3)
M=np.stack([B(sc,2.5),B(full,3),B(gt,2.2)],-1);Image.fromarray((np.clip(M,0,1)*255).astype(np.uint8)).save(T+'mask.png');Image.fromarray((np.clip(M,0,1)*255).astype(np.uint8)).save('/tmp/mask.png')
