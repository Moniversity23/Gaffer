"""npz -> flat binary the node packer can read"""
import numpy as np,sys,glob,os,json
O=sys.argv[1];o=open(O+'/raw.bin','wb');idx={}
for f in sorted(glob.glob(O+'/*.npz')):
    d=np.load(f);b=os.path.basename(f)[:-4];idx[b]={}
    for k in d.files:
        a=d[k];a=a.astype(np.float32) if a.dtype.kind=='f' else a.astype(np.int32);idx[b][k]=[o.tell(),list(a.shape),'f' if a.dtype.kind=='f' else 'i'];o.write(a.tobytes())
json.dump(idx,open(O+'/raw.json','w'))
