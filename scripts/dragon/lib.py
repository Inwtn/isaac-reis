"""Shared tools: images in and out (through sharp, which comes with next), and the filters that redraw the print."""
import numpy as np, subprocess, os
from scipy import ndimage as ND
HERE=os.path.dirname(os.path.abspath(__file__)); PUB=os.path.abspath(os.path.join(HERE,'../../public/hero')).replace(os.sep,'/')+'/'; IO=os.path.join(HERE,'io.cjs')
SC=os.path.join(HERE,'work'); os.makedirs(SC,exist_ok=True); os.chdir(SC)      # everything in between lives here, out of git
def load(p):
    r=os.path.join(SC,'_%d.raw'%os.getpid()); w,h,c=map(int,subprocess.run(['node',IO,'read',p,r],capture_output=True,text=True,check=True).stdout.split()); a=np.fromfile(r,np.uint8).reshape(h,w,c); os.remove(r); return a
def save(p,a,q=90):
    a=np.clip(np.round(a),0,255).astype(np.uint8); a=a[...,None] if a.ndim==2 else a
    if a.shape[2]==1: a=np.repeat(a,3,2)
    r=os.path.join(SC,'_%d.raw'%os.getpid()); a.tofile(r); subprocess.run(['node',IO,'write',r,str(a.shape[1]),str(a.shape[0]),str(a.shape[2]),p,str(q)],check=True,capture_output=True); os.remove(r)
G=lambda a,s:ND.gaussian_filter(a,(s,s)+(0,)*(a.ndim-2),mode='nearest',truncate=3)
def up(a,k):
    """bicubic enlargement"""
    return ND.zoom(a.astype(np.float32),(k,k)+(1,)*(a.ndim-2),order=3,mode='nearest',grid_mode=True)
def shock(u,it=14,sig=1.6,rho=4.0,dt=.4,lo=.7,hi=2.2):
    """coherence-enhancing shock filter (Weickert 2003): sharpens across the line, smooths along it"""
    u=u.astype(np.float32)
    for n in range(it):
        v=G(u,sig).mean(2) if u.ndim==3 else G(u,sig)
        gy,gx=np.gradient(v); J11,J22,J12=G(gx*gx,rho),G(gy*gy,rho),G(gx*gy,rho)
        th=.5*np.arctan2(2*J12,J11-J22); wx,wy=np.cos(th),np.sin(th)
        vyy=np.gradient(gy,axis=0); vxx=np.gradient(gx,axis=1); vxy=np.gradient(gx,axis=0)
        ww=wx*wx*vxx+2*wx*wy*vxy+wy*wy*vyy; g=np.clip((np.abs(ww)-lo)/(hi-lo),0,1); s=np.sign(ww)*g*g*(3-2*g)   # only real lines, not the grain of the paper
        for c in range(u.shape[2]):
            q=u[...,c]; P=np.pad(q,1,mode='edge'); l,r,t,b=q-P[1:-1,:-2],P[1:-1,2:]-q,q-P[:-2,1:-1],P[2:,1:-1]-q
            dil=np.sqrt(np.maximum(np.maximum(-l,0),np.maximum(r,0))**2+np.maximum(np.maximum(-t,0),np.maximum(b,0))**2)
            ero=np.sqrt(np.maximum(np.maximum(l,0),np.maximum(-r,0))**2+np.maximum(np.maximum(t,0),np.maximum(-b,0))**2)
            u[...,c]=q-dt*np.where(s>0,s*ero,s*dil)
    return u
def flow(u,rho):
    v=G(u,1.2).mean(2); gy,gx=np.gradient(v); J11,J22,J12=G(gx*gx,rho),G(gy*gy,rho),G(gx*gy,rho)
    th=.5*np.arctan2(2*J12,J11-J22); lam=np.sqrt((J11-J22)**2+4*J12**2); return np.cos(th),np.sin(th),lam/(J11+J22+4.0),np.sqrt(J11+J22)
def bilateral(u,r,ss,sc):
    """colour-aware smoothing: washes become even, edges stay"""
    P=np.pad(u,((r,r),(r,r),(0,0)),mode='edge'); g=G(u,.8); Pg=np.pad(g,((r,r),(r,r),(0,0)),mode='edge'); H,W=u.shape[:2]; n=np.zeros_like(u); d=np.zeros((H,W,1),np.float32)
    for y in range(-r,r+1):
        for x in range(-r,r+1):
            if x*x+y*y>r*r: continue
            q=P[r+y:r+y+H,r+x:r+x+W]; k=Pg[r+y:r+y+H,r+x:r+x+W]
            w=np.exp(-(x*x+y*y)/(2*ss*ss)-((k-g)**2).sum(2,keepdims=True)/(2*sc*sc)).astype(np.float32); n+=w*q; d+=w
    return n/d
def along(u,L,sig,rho=3.0):
    """smooths along the ink line only: takes the stair steps out of it"""
    wx,wy,coh,_=flow(u,rho); tx,ty=-wy,wx; H,W=u.shape[:2]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); n=u.copy(); d=np.ones((H,W,1),np.float32)
    for sgn in (1,-1):
        px,py=xx.copy(),yy.copy(); dx,dy=tx*sgn,ty*sgn
        for i in range(1,L+1):
            px+=dx; py+=dy; c=[py,px]; q=np.stack([ND.map_coordinates(u[...,k],c,order=1,mode='nearest') for k in range(3)],2)
            ax=ND.map_coordinates(tx,c,order=0,mode='nearest'); ay=ND.map_coordinates(ty,c,order=0,mode='nearest'); s=np.where(ax*dx+ay*dy<0,-1,1); dx,dy=ax*s,ay*s
            w=np.exp(-i*i/(2*sig*sig)); n+=w*q; d+=w
    m=np.clip((coh-.25)/.4,0,1)[...,None]; return u*(1-m)+m*n/d
def redraw(c,k=4,it=10,grain=.55,seed=1):
    U=up(c,k); s=k/4
    B=bilateral(U,int(round(6*s)),3.2*s,17.0)                  # even washes
    B=along(B,max(3,int(9*s)),4.5*s)
    R=shock(B,it,1.5*s+.2,3.5*s,lo=1.1,hi=3.0)
    lum=R.mean(2,keepdims=True); d=G((U-G(U,2.6*s)),.7)           # the grain the print already had
    e=np.clip(np.hypot(*np.gradient(G(R.mean(2),1.5*s)))/9,0,1)[...,None]
    rng=np.random.default_rng(seed); g=G(rng.standard_normal(R.shape[:2]).astype(np.float32),.8)*3.2+G(rng.standard_normal(R.shape[:2]).astype(np.float32),2.2)*7
    return np.clip(R+(d*grain+g[...,None]*.9)*(1-e)*np.clip(lum/70,.15,1),0,255)
