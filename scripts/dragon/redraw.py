"""The whole print at four times its size: lines redrawn, washes even, its own grain back on top. Writes public/hero/print.webp at two times."""
import os
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'): os.environ[k]='1'
from lib import *; from multiprocessing import Pool
SRC=PUB+'print.jpg'; TW,TH,M=140,118,12
P=None
def init(): 
    global P; P=np.pad(np.load('p1.npy'),((M,M),(M,M),(0,0)),mode='reflect')
def f(a):
    x,y=a; h=min(TH,P.shape[0]-2*M-y); w=min(TW,P.shape[1]-2*M-x); r=redraw(P[y:y+h+2*M,x:x+w+2*M],4,10,.55,seed=x*7+y); s=M*4; return x,y,r[s:-s,s:-s].round().astype(np.uint8)
if __name__=='__main__':
    p=load(SRC); np.save('p1.npy',p); H,W=p.shape[:2]; O=np.zeros((H*4,W*4,3),np.uint8)
    with Pool(max(2,(os.cpu_count() or 4)-4),init) as q:
        for x,y,r in q.imap_unordered(f,[(x,y) for y in range(0,H,TH) for x in range(0,W,TW)]): O[y*4:y*4+r.shape[0],x*4:x*4+r.shape[1]]=r
    np.save('p4.npy',O); print(O.shape); save(PUB+'print.webp',O.reshape(H*2,2,W*2,2,3).astype(np.float32).mean((1,3)),80)
