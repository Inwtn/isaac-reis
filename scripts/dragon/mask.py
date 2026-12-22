from lib import *; from trace import *; import time
st=ND.generate_binary_structure(2,1); st8=np.ones((3,3),bool)
def poly(pts,W,H,k):
    """filled polygon, even-odd, numpy only"""
    P=np.array(pts,float)*k; m=np.zeros((H,W),bool); Q=np.roll(P,-1,0); y0=max(0,int(P[:,1].min())); y1=min(H-1,int(P[:,1].max())+1)
    for y in range(y0,y1+1):
        c=(P[:,1]<=y+.5)!=(Q[:,1]<=y+.5); x=np.sort(P[c,0]+(y+.5-P[c,1])/(Q[c,1]-P[c,1])*(Q[c,0]-P[c,0]))
        for a,b in zip(x[::2],x[1::2]): m[y,max(0,int(np.ceil(a-.5))):max(0,min(W,int(np.floor(b-.5))+1))]=True
    return m
def smooth(pts,n):
    """points along a smooth line, evenly spaced"""
    from scipy.interpolate import PchipInterpolator as I, CubicSpline as C
    p=np.array(pts,float); s=np.r_[0,np.cumsum(np.maximum(1e-6,np.linalg.norm(np.diff(p[:,:2],axis=0),axis=1)**.5))]; f=C(s,p); q=f(np.linspace(0,s[-1],n*4)); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q[:,:2],axis=0),axis=1))]
    t=np.linspace(0,L[-1],n); return np.stack([np.interp(t,L,q[:,k]) for k in range(q.shape[1])],1)
def stroke(m,pts,w,k,tip=.12):
    n=220; q=smooth(pts,n); H,W=m.shape
    for i,(x,y) in enumerate(q):
        r=max(.6,w*min(1,tip+i/(n-1)*1.6))*k; x*=k;y*=k; a,b=int(max(0,y-r-1)),int(y+r+2); c,d=int(max(0,x-r-1)),int(x+r+2); yy,xx=np.mgrid[a:min(b,H),c:min(d,W)]; m[a:b,c:d]|=(xx-x)**2+(yy-y)**2<=r*r
def cut(box,core,L,k,ink=78,wall=2,seeds=None):
    """what the ink encloses inside a rough border: the sheet floods in from the border and stops at the lines"""
    H,W=L.shape; dark=L<ink; w=ND.binary_dilation(dark|core,st,iterations=wall); out=~box
    bg=ND.binary_propagation(out,structure=st,mask=out|~w); bg=ND.binary_dilation(bg,st,iterations=wall+1)&~dark&~core
    m=box&~bg; lab,n=ND.label(m,st8); 
    if n>1: sz=ND.sum(m,lab,range(1,n+1)); m=np.isin(lab,1+np.nonzero(sz>sz.max()*.02)[0])
    return ND.binary_fill_holes(m) if seeds is None else m
def build(a,k):
    """masks of all parts; a: the print enlarged k times"""
    H,W=a.shape[:2]; M={}; full=lambda:np.zeros((H,W),bool)
    def part(name,box,core,drop=None,inkmin=None):
        ys,xs=np.nonzero(box); p=4*k; s=np.s_[max(0,ys.min()-p):ys.max()+p,max(0,xs.min()-p):xs.max()+p]; q=a[s].astype(np.float32); L=q@np.array([.3,.59,.11],np.float32); c=core[s]
        dark=np.ones(L.shape,bool)&(L<78)
        if inkmin is not None: dark&=~((q[...,2]-q[...,0]>inkmin)&(L<80))|c
        w=ND.binary_dilation(dark|c,st,iterations=k); out=~box[s]; bg=ND.binary_propagation(out,structure=st,mask=out|~w); bg=ND.binary_dilation(bg,st,iterations=k+1)&~dark&~c
        m=box[s]&~bg
        if inkmin is not None: m&=dark|c|(L>=80)
        if drop is not None: m&=~drop[s]
        m=ND.binary_opening(m,st)|(m&c); lab,n=ND.label(m,st8)
        if n>1: sz=ND.sum(m,lab,range(1,n+1)); m=np.isin(lab,1+np.nonzero(sz>sz.max()*.02)[0])
        o=full(); o[s]=m; M[name]=o
    P=lambda p:poly(p,W,H,k); er=lambda b,n:ND.binary_erosion(b,st,iterations=n*k); di=lambda b,n:ND.binary_dilation(b,st,iterations=n*k)
    c=P(MANE)
    for n,(p,w) in LOCKS.items(): stroke(c,p,w*.62,k)
    x=a.astype(np.float32); drop=(x[...,0]-x[...,1]>46); 
    for p in SCALES: drop|=P(p)
    near=di(P(MANE),9)
    for n,(p,w) in LOCKS.items(): stroke(near,p,w*1.35+3.5,k,.5)
    part('mane',P(MANE_BOX)&near,c,drop)
    for n,p in (('horn',HORN),('horn2',HORN2)): b=P(p); part(n,di(b,1),er(b,2))
    b=P(SKULL); c=er(b,3)&~P(FACE_CUT)|P(MOUST)
    for p,w in FANGS: stroke(c,p,w*.6,k)
    part('skull',di(b,2),c)
    b=P(JAW); c=P(JAW_CORE)
    for p,w in BEARD: stroke(c,p,w*.6,k)
    part('jaw',di(b,3),c)
    c=full(); stroke(c,[(1085,575),(1064,560),(1042,560),(1026,569),(1013,562),(1022,545)],7,k,.2); part('arm',di(P(ARM),4),c); b=P(THUMB); part('thumb',di(b,1),er(b,3))
    c=full(); near=full()
    for n,(p,w) in PLUME.items(): stroke(c,p,w*.72,k); stroke(near,p,w*1.25+3,k,.35)
    part('plume',P(PLUME_BOX)&near,c,None,20)
    return M
if __name__=='__main__':
    a=np.load('p2.npy').astype(np.float32); H,W=a.shape[:2]; k=2; Z=lambda:np.zeros((H,W),bool); M=build(a,2)
    np.savez_compressed('masks2.npz',**M)
    v=a*.35+np.array([255,255,255])*.3; col=dict(mane=(60,190,90),horn=(255,170,0),horn2=(255,90,0),skull=(40,120,255),jaw=(230,40,160),arm=(40,200,200),thumb=(255,60,60),plume=(150,80,255))
    for n,m in M.items():
        v[m]=a[m]*.6+np.array(col[n])*.4; e=m&~ND.binary_erosion(m,st,iterations=1); v[e]=col[n]
    for p in (WHISK1,WHISK2):
        m=Z(); stroke(m,p,1,2,1); v[m]=(255,0,0)
    s=smooth(SPINE,400)
    for i in range(0,400,2):
        x,y,w=s[i]; t=s[min(i+2,399),:2]-s[max(i-2,0),:2]; t/=np.linalg.norm(t); n_=np.array([-t[1],t[0]])
        for g in (-1,0,1):
            X,Y=(np.array([x,y])+n_*w*g)*2
            if 2<Y<H-3 and 2<X<W-3: v[int(Y)-2:int(Y)+3,int(X)-2:int(X)+3]=(255,0,255) if g else (255,255,0)
    f=np.full_like(a,(255,60,255)); u=Z()
    for q in M.values(): u|=q
    f[u]=a[u]; save('m_cut.jpg',f[0:1080,840:2520]); save('m_cut2.jpg',f[980:1882,2260:3344])
    save('m_head.jpg',v[0:1080,840:2260]); save('m_tail.jpg',v[980:1880,2260:3344]); save('m_all.jpg',v[::2,::2]); save('m_arm.jpg',v[760:1300,1740:2520])
