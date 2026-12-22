"""The sheet: an exact cut-out of the dragon (map.png, red) and the print without it (plate.jpg)."""
from lib import *; from trace import *; from mask import poly,smooth,stroke,cut,st
R=PUB; H,W=941,1672
p2=np.load('p2.npy').astype(np.float32); p1=np.load('p1.npy').astype(np.float32); M=np.load('masks2.npz'); L=p2@np.array([.3,.59,.11],np.float32); m=np.zeros((H*2,W*2),bool)
for n in M.files: m|=M[n]
for p,e in ((BODY_SEEN,3),(CLAW2,2),(KNEE,3),(TAIL,3)):
    b=poly(p,W*2,H*2,2); m|=cut(ND.binary_dilation(b,st,iterations=4),ND.binary_erosion(b,st,iterations=2*e),L,2)
for w in (WHISK1,WHISK2): b=np.zeros_like(m); stroke(b,w,8,2,1); m|=cut(b,np.zeros_like(m),L,2,ink=90); stroke(m,w,4.2,2,1)
for q in ([(495,104),(545,108),(590,118),(620,150),(640,200),(600,255),(560,242),(495,243)],[(1470,604),(1500,612),(1535,640),(1560,690),(1572,730),(1560,745),(1535,760),(1540,700),(1515,660),(1480,625)]): m|=poly(q,W*2,H*2,2)
back=np.zeros_like(m); 
for l in (FIN,FIN_BC): stroke(back,l,88,2,1)
back&=~ND.binary_erosion(poly(BODY_SEEN,W*2,H*2,2),st,iterations=6)
red=(p2[...,0]-p2[...,1]>44)&(p2[...,0]>100)&back; red=ND.binary_opening(red,st,iterations=2); m|=ND.binary_closing(ND.binary_dilation(red,st,iterations=5)&(red|(L<90)),st,iterations=3)&back
foot=np.zeros_like(m)
for l in (FIN,FIN_BC): stroke(foot,l,5,2,1)
m|=foot
m=ND.binary_opening(ND.binary_closing(m,st,iterations=2),st,iterations=1); lab,n=ND.label(~m); sz=ND.sum(~m,lab,range(1,n+1)); m|=np.isin(lab,1+np.nonzero(sz<260)[0]); lab,n=ND.label(m); sz=ND.sum(m,lab,range(1,n+1)); m&=np.isin(lab,1+np.nonzero(sz>900)[0]); np.save('hero2.npy',m)
a=G(m.astype(np.float32),1.).reshape(H,2,W,2).mean((1,3)); old=load(R+'map.png').astype(np.float32)   # green and blue come from scripts/hero_masks.py; written so that a second run changes nothing
yy,xx=np.mgrid[0:H,0:W]; plume=M['plume'].reshape(H,2,W,2).mean((1,3))*np.clip((np.hypot(xx-1500,yy-640)-60)/330,0,1)*130
out=np.stack([a*255,np.maximum(old[...,1],G(plume.astype(np.float32),2)),np.minimum(old[...,2],255*(1-np.clip(a*1.5,0,1)))],-1); save(R+'map.png',out)
hole=ND.binary_dilation(a>.02,st,iterations=2); d,i=ND.distance_transform_edt(hole,return_indices=True); ry,rx=np.clip(2*i[0]-yy,0,H-1),np.clip(2*i[1]-xx,0,W-1); bad=hole[ry,rx]; ry[bad],rx[bad]=i[0][bad],i[1][bad]
pl=p1[ry,rx]; far=np.clip((d-10)/20,0,1)[...,None]; pl=pl*(1-far)+far*G(pl,9); save(R+'plate.jpg',np.where(hole[...,None],pl,p1),88)
v=p1.copy(); v=v*(1-a[...,None]*.55)+np.array([255,40,200])*a[...,None]*.55; save('hero_m.jpg',np.vstack([v,np.where(hole[...,None],pl,p1)]))
