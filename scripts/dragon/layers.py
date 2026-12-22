"""The parts that hide behind others (mane behind the horns, jaw behind the whisker) are filled in from their own strokes."""
import os
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'): os.environ[k]='2'
from lib import *; from trace import *; from mask import build,poly,smooth,stroke,st; from fill import fill; from multiprocessing import Pool; import time
def red(a): c,sd=a; M=12*4; return redraw(c,4,10,.55,seed=sd)[M:-M,M:-M].round().astype(np.uint8)
def one(job):
    name,known,hole,src=job; return name,fill(np.load('p1.npy').astype(np.float32),known,hole,src)
if __name__=='__main__':
    t0=time.time(); M=build(np.load('p2.npy').astype(np.float32),2); print('masks',time.time()-t0)
    lo={n:(m.reshape(941,2,1672,2).mean((1,3))>.5) for n,m in M.items()}; H,W=941,1672; di=lambda b,n:ND.binary_dilation(b,st,iterations=n); er=lambda b,n:ND.binary_erosion(b,st,iterations=n)
    w2=np.zeros((H,W),bool); stroke(w2,WHISK2[4:],6.5,1,1); w1=np.zeros((H,W),bool); stroke(w1,WHISK1,6,1,1)
    cover=lo['horn']|lo['horn2']|lo['skull']|lo['jaw']
    mk=er(lo['mane'],1)&~di(lo['horn']|lo['horn2']|lo['skull'],2)&~w2; mh=(di(lo['horn']|lo['horn2'],3)&poly(MANE_BOX,W,H,1))|(di(lo['skull'],2)&(ND.distance_transform_edt(~lo['mane'])<46)&(np.mgrid[0:H,0:W][1]<868))|(w2&di(lo['mane'],2)&(np.mgrid[0:H,0:W][1]<836))|(ND.binary_closing(lo['mane']|cover,st,iterations=5)&poly(MANE_BOX,W,H,1)&~lo['mane'])
    mh&=~(poly([(590,0),(664,0),(664,84),(640,98),(590,98)],W,H,1)|poly([(720,0),(800,0),(806,118),(790,122),(720,60)],W,H,1)|poly([(824,344),(900,344),(900,420),(824,420)],W,H,1))
    jk=er(lo['jaw'],1)&~w2; jh=(w2&lo['jaw'])|(di(lo['skull'],1)&(ND.distance_transform_edt(~lo['jaw'])<22)&(np.mgrid[0:H,0:W][1]<960)&(np.mgrid[0:H,0:W][0]<352))
    ak=er(lo['arm'],1)&~di(lo['thumb'],2); ah=di(lo['thumb'],2)&poly([(1080,430),(1130,430),(1135,500),(1090,515)],W,H,1)
    jobs=[('mane',mk,mh&~mk,mk),('jaw',jk,jh&~jk,jk),('arm',ak,ah&~ak,ak)]
    with Pool(3) as p: F=dict(p.map(one,jobs))
    print('fill',time.time()-t0)
    # masks of the filled layers, then everything redrawn at 4x where it changed
    mask={n:m for n,m in M.items()}; up2=lambda b:np.repeat(np.repeat(b,2,0),2,1)
    mask['mane']=(M['mane']|up2(mh)); mask['jaw']=M['jaw']|up2(jh); mask['arm']=(M['arm']&~(up2(di(lo['thumb'],1))&~up2(ah)))|up2(ah)
    p4=np.load('p4.npy'); T=96; tasks=[]; out={}
    for n,_,h,_ in jobs:
        ys,xs=np.nonzero(di(h,2)); seen=set((y//T,x//T) for y,x in zip(ys,xs)); P=np.pad(F[n],((12,T+12),(12,T+12),(0,0)),mode='reflect'); tasks+=[(n,ty*T,tx*T,P[ty*T:ty*T+T+24,tx*T:tx*T+T+24]) for ty,tx in seen]; out[n]=p4.copy()
    with Pool(max(2,(os.cpu_count() or 4)-4)) as p:
        for (n,y,x,_),r in zip(tasks,p.imap(red,[(c,y+x) for _,y,x,c in tasks])): o=out[n][y*4:y*4+T*4,x*4:x*4+T*4]; o[:]=r[:o.shape[0],:o.shape[1]]
    print('redraw',len(tasks),time.time()-t0)
    np.savez('layers4.npz',**{n:o[:2560] for n,o in out.items()}); np.savez_compressed('masks_final.npz',**mask)
    v=np.zeros((820,2900,3),np.float32)+(255,60,255)
    for (n,(x,y,w,h)),X in zip({'mane':(430,0,460,410),'jaw':(825,315,200,220),'arm':(880,395,370,235)}.items(),(0,940,1360)):
        c=out[n][y*4:(y+h)*4:2,x*4:(x+w)*4:2]; m=mask[n][y*2:(y+h)*2,x*2:(x+w)*2]; q=v[:c.shape[0],X:X+c.shape[1]]; q[m]=c[m]
    c=p4[510*4:941*4:2,1140*4:1672*4:2]; m=mask['plume'][510*2:941*2,1140*2:1672*2]; q=v[:820,2110:2110+790]; q[m[:820,:790]]=c[:820,:790][m[:820,:790]]
    save('l.jpg',v)
