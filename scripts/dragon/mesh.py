"""Lifts the cut-out parts into relief and lays body, belly and fins along the spine: public/hero/dragon.bin."""
from lib import *; from trace import *; from mask import poly,smooth,st; import json,gzip,struct
from scipy.interpolate import RBFInterpolator
A=json.load(open('atlas.json')); MK=dict(np.load('masks_final.npz')); from atlas import tidy_arm; MK['arm']=tidy_arm(MK['arm']); H,W=941,1672; one=lambda m:m.reshape(H,2,W,2).mean((1,3))
UP=[(.2,1,.1)]*3+[(.15,1,0)]*2+[(.1,1,0)]*2+[(-.2,1,0),(-.45,.9,0),(-.7,.7,0),(-.85,.5,0),(-.95,.3,0),(-1,.1,0),(-1,0,0),(-1,-.1,-.15),(-.95,-.1,-.3),(-.7,-.1,-.7),(-.3,.1,-.95),(0,.4,-.9),(.1,.65,-.75),(.1,.8,-.6),(.15,.9,-.4),(.2,.95,-.3),(.3,.95,-.25),(.45,.88,-.2),(.65,.75,-.15),(.75,.65,-.1),(.87,.5,0),(.9,.42,0),(.75,.65,0),(.4,.9,0),(0,1,0),(-.34,.94,0),(-.6,.8,0),(-.6,.8,0),(-.5,.85,0),(-.4,.92,0),(-.15,1,0),(0,1,0),(.15,1,0),(.4,.92,0),(.65,.76,0),(.85,.53,0),(.92,.38,0),(.97,.24,0),(1,0,0),(1,0,0),(1,-.1,0),(.9,-.4,0),(.6,-.8,0),(.1,-1,0),(0,-1,0),(-.1,-1,0),(-.1,-1,0)]
assert len(UP)==len(SPINE),(len(UP),len(SPINE))
sp=smooth(SPINE,1600); seg=np.r_[0,np.cumsum(np.linalg.norm(np.diff(sp[:,:2],axis=0),axis=1))]; LEN=seg[-1]; print('length',LEN)
V=dict(p=[],n=[],uv=[],s=[],k=[]); I=[]; cnt=0
SPIN,HEAD,JAWB,MANEB,LIMB,PLUM=0,1,2,3,4,8
def add(p,n,uv,s,bone,kind,loose,tri):
    global cnt; N=len(p); V['p'].append(p); V['n'].append(n); V['uv'].append(uv); V['s'].append(np.broadcast_to(s,(N,)).astype(float)); V['k'].append(np.stack([np.broadcast_to(bone,(N,)),np.broadcast_to(kind,(N,)),np.broadcast_to(loose,(N,))],1)); I.append(tri+cnt); cnt+=N
def uvmap(r,x,y): R=A['rects'][r]; a,b,c,d=R['m']; X,Y,w,h=R['r']; return np.stack([(X+np.clip((x-a)/(c-a),0,1)*w)/A['w'],(Y+np.clip((y-b)/(d-b),0,1)*h)/A['h']],1)
def fold(R,edge): return np.sqrt(np.clip(1-(1-np.clip(edge/R,0,1))**2,0,1))
def rbf(an,sm=2.):
    P=np.array(an,float); g=np.mgrid[0:H//8+2,0:W//8+2]; q=np.stack([g[1].ravel()*8,g[0].ravel()*8],1).astype(float); f=RBFInterpolator(P[:,:2]/100,P[:,2],smoothing=sm*1e-3,kernel='linear')(q/100).reshape(g.shape[1:]); return ND.zoom(G(f,1.),8,order=1,grid_mode=False)[:H,:W] if False else ND.map_coordinates(G(f,.8),[np.mgrid[0:H,0:W][0]/8,np.mgrid[0:H,0:W][1]/8],order=1)
def sheet(rect,mask,z,step,bone,kind,s=0.,loose=0.,org=(0,0),flip=False,xf=None,smo=1.2):
    """a grid over the drawn part, lifted to z (print pixels towards the reader)"""
    m=one(mask) if mask.shape[0]!=H else mask.astype(float); a,b,c,d=A['rects'][rect]['m']; nx,ny=int(np.ceil((c-a)/step)),int(np.ceil((d-b)/step)); xs,ys=np.linspace(a,c,nx+1),np.linspace(b,d,ny+1); X,Y=np.meshgrid(xs,ys)
    big=ND.maximum_filter(m,int(step)+3); cy,cx=(ys[:-1]+ys[1:])/2,(xs[:-1]+xs[1:])/2; keep=ND.map_coordinates(big,[np.repeat(cy,nx)-.5,np.tile(cx,ny)-.5],order=0,mode='nearest').reshape(ny,nx)>.05
    z=G(np.asarray(z,float),smo); gy,gx=np.gradient(G(z,1.5)); sam=lambda f:ND.map_coordinates(f,[Y.ravel()-.5,X.ravel()-.5],order=1,mode='nearest')
    Z,nX,nY=sam(z),-sam(gx),sam(gy); sg=-1 if flip else 1; n=np.stack([nX,nY,np.ones_like(nX)],1); n/=np.linalg.norm(n,axis=1,keepdims=True); n[:,2]*=sg
    p=np.stack([(X.ravel()-org[0])/100,-(Y.ravel()-org[1])/100,sg*Z/100],1); uv=uvmap(rect,X.ravel(),Y.ravel())
    J,Q=np.nonzero(keep); i=J*(nx+1)+Q; t=np.concatenate([np.stack([i,i+nx+1,i+1],1),np.stack([i+1,i+nx+1,i+nx+2],1)]); t=t[:,::-1] if flip else t
    u,inv=np.unique(t,return_inverse=True); t=inv.reshape(t.shape); f=lambda v:(v(X.ravel()[u],Y.ravel()[u]) if callable(v) else v)
    P=p[u]; 
    if xf: P,n2=xf(P,n[u]); 
    else: n2=n[u]
    add(P,n2,uv[u],f(s),bone,kind,f(loose),t)
# ---- the head: how far each place stands out towards the reader
M1={k:one(MK[k]) for k in MK}; allm=ND.binary_closing((M1['skull']+M1['mane']+M1['jaw']*0)>.4,iterations=3); edt=lambda m:ND.distance_transform_edt(m)
SK=[(1060,300,13),(1100,332,10),(1015,312,34),(985,300,37),(1040,295,20),(960,275,27),(966,271,14),(970,235,6),(945,215,10),(915,235,62),(930,262,60),(905,272,45),(925,275,40),(860,260,66),(880,200,42),(870,170,24),(900,150,20),(820,310,80),(855,315,64),(880,315,50),(930,322,42),(1000,340,42),(1050,342,26),(990,370,38),(1035,368,28),(790,260,74),(696,184,104),(740,240,94),(745,300,86),(805,205,54),(830,180,40),(780,340,74),(770,215,66)]
JA=[(860,330,54),(850,345,56),(905,372,44),(940,412,42),(985,430,28),(1004,428,16),(940,470,30),(1000,480,18),(935,522,26),(915,345,20),(935,362,14),(960,400,14),(1005,400,6),(985,412,14),(870,400,46),(860,415,50),(820,320,40)]
d=edt(M1['skull']>.5); hull=edt(allm|(M1['jaw']>.5)); zs=rbf(SK)*(.25+.75*fold(24,hull))+7*fold(9,d); lum=np.load('p1.npy').astype(float).mean(2); rel=G(lum,2.2)-G(lum,11); zs+=np.clip(rel,-40,40)*.10
sheet('skull',MK['skull'],zs,4,HEAD,3); sheet('skull',MK['skull'],zs,5,HEAD,3,flip=True)
dj=edt(M1['jaw']>.5); zj=rbf(JA)*(.3+.7*fold(14,dj)); sheet('jaw',MK['jaw'],zj,4,JAWB,3); sheet('jaw',MK['jaw'],zj,5,JAWB,3,flip=True)
HO=[(808,205,50),(770,170,56),(740,140,62),(690,105,72),(650,75,82),(610,12,98),(642,105,92)]
dh=edt(M1['horn']>.5); tk=1.15*dh**.92; zc=rbf(HO); 
for sg,fl in ((1,False),(-1,True)):
    sheet('horn',MK['horn'],(zc+tk)*1. if not fl else -(zc-tk),4,HEAD,3,flip=fl)
dh=edt(M1['horn2']>.5); tk=1.15*dh**.92; zc=rbf([(850,160,-22),(800,100,-36),(735,20,-66)])
for fl in (False,True): sheet('horn2',MK['horn2'],zc+tk if not fl else -(zc-tk),4,HEAD,3,flip=fl)
# the dark of the open mouth
q=[(846,316),(880,314),(920,322),(944,331),(934,342),(905,350),(872,344)]; m=poly(q,W,H,1).astype(float)
def dark(P,n): return P,n
R=A['rects']['dark']['r']; u0=len(V['uv']); A['rects']['mouth']=dict(r=R,m=[840,308,966,376]); sheet('mouth',m,np.full((H,W),7.),8,HEAD,7); V['uv'][-1][:]=((R[0]+16)/A['w'],(R[1]+16)/A['h'])
# ---- the mane, three sheets deep; behind the ears it hangs on the spine
NK=int(np.searchsorted(seg,385))   # the neck only: further on the curve comes back
def near(x,y):
    o=np.empty(len(x)); 
    for i in range(0,len(x),4000): o[i:i+4000]=((x[i:i+4000,None]-sp[None,:NK,0])**2+(y[i:i+4000,None]-sp[None,:NK,1])**2).argmin(1)
    return o.astype(int)
ms=lambda x,y:seg[near(x,y)]/LEN
loose=lambda x,y:np.clip((np.hypot(x-800,(y-250)*1.15)-110)/270,0,1)**1.3*100
yy,xx=np.mgrid[0:H,0:W]; sub=near(xx[::4,::4].ravel().astype(float),yy[::4,::4].ravel().astype(float)); dd=np.hypot(xx[::4,::4].ravel()-sp[sub,0],yy[::4,::4].ravel()-sp[sub,1]).reshape(xx[::4,::4].shape); dax=ND.map_coordinates(dd,[yy/4,xx/4],order=1)
zm=26+46*np.exp(-(dax/78)**2)+np.clip(rel,-40,40)*.22+6*np.sin(yy*.05+xx*.012); zm*=.35+.65*fold(16,edt(M1['mane']>.5))
sheet('mane',MK['mane'],zm,5,MANEB,4,s=ms,loose=loose); sheet('mane',MK['mane'],zm*.95,6,MANEB,4,s=ms,loose=loose,flip=True); sheet('mane',MK['mane'],zm*.25-6,7,MANEB,12,s=ms,loose=lambda x,y:np.minimum(100,loose(x,y)*1.3+6))
# ---- limbs: the drawn arm, rounded; origin at the shoulder
S0=(908,598); da=edt(M1['arm']>.5); ta=G(1.25*da**.9,1.); zc=rbf([(905,600,0),(1000,520,8),(1070,480,16),(1230,430,34),(1230,520,30),(1050,570,4)]); dt=edt(M1['thumb']>.5); tt=G(1.2*dt**.9,1.); zt=rbf([(1105,445,20),(1120,500,32),(1125,575,36)])
for L in range(4):
    fine=5 if L==0 else 6
    for fl in (False,True):
        sheet('arm',MK['arm'],zc+ta if not fl else -(zc-ta),fine,LIMB+L,6,s=0,org=S0,flip=fl); sheet('thumb',MK['thumb'],zt+tt if not fl else -(zt-tt),fine,LIMB+L,6,s=0,org=S0,flip=fl)
# ---- plume of the haunch: hangs on the spine
rng=(seg/LEN); a0,a1=np.searchsorted(sp[:,0].cumsum()*0+seg,[LEN*.45,LEN*.80])
def psn(x,y): q=slice(a0,a1); i=((x[:,None]-sp[None,q,0])**2+(y[:,None]-sp[None,q,1])**2).argmin(1)+a0; return seg[i]/LEN
pd=np.array([1.]); root=lambda x,y:np.clip((np.hypot(x-1500,y-640)-60)/330,0,1)**1.2*90
dp=edt(M1['plume']>.5); bd=np.min([np.hypot(xx-x,yy-y) for x,y in sp[a0:a1:12,:2]],0); zp=(18+44*np.exp(-(bd/60)**2))*(.4+.6*fold(12,dp))+np.clip(rel,-40,40)*.12
PS=float(psn(np.array([1484.]),np.array([700.]))[0]); print('plume at',PS); sheet('plume',MK['plume'],zp,7,PLUM,14,s=PS,loose=root); sheet('plume',MK['plume'],zp,8,PLUM,14,s=PS,loose=root,flip=True)
# ---- the tuft at the end of the tail: the mane again, streaming off the last ring, in two crossed planes
def tuft(ax,sc,off):
    def f(P,n):
        al=(7.35-P[:,0])*sc; q=np.clip(al/(1.9*sc),0,1); la=(P[:,1]+2.05-.12*al)*sc*(.012+.658*q*q*(3-2*q)); z=P[:,2]*.5*q
        return (np.stack([z,la,-al-off],1) if ax==0 else np.stack([la,z,-al-off],1)),(np.stack([n[:,2],n[:,1],-n[:,0]],1) if ax==0 else np.stack([n[:,1],n[:,2],-n[:,0]],1))
    return f
mt=MK['mane'].copy(); mt[:,2*735:]=False; mt[:2*20]=False
for ax,sc,of in ((0,1.0,-.45),(1,.85,-.3),(0,.7,-1.0)): sheet('mane',mt,zm*.4,8,SPIN,4,s=.985,loose=lambda x,y:np.clip((720-x)/280,0,1)**1.2*100,xf=tuft(ax,sc,of))
# ---- body, belly, fins: straight along the spine (side, back, 0)
hw=lambda s:np.interp(s*LEN,seg,sp[:,2])*np.interp(s,[0,.02,.05,.90,.96,1],[.55,.8,1,1,.72,.16])/100
def tube(rect,th0,th1,n,bone_kind,per_mirror):
    R=A['rects'][rect]; X,Y,w,h=R['r']; unit=R['m'][0]; ref=R['m'][1]
    ds=.0042; s=0.; rows=[]; u=0.
    while s<1: rows.append((s,u)); g=float(hw(s))*100; u+=ds*LEN/unit*(74/max(g,16)) ; s+=ds
    rows.append((1.,u)); rows=np.array(rows)
    if per_mirror<0: rows[:,1]+=.5
    # cut where the strip starts again
    st_=[]; k0=np.floor(rows[0,1])
    cuts=[rows[0]]; blocks=[]
    for a,b in zip(rows[:-1],rows[1:]):
        if np.floor(b[1])>np.floor(a[1]): f=(np.floor(b[1])-a[1])/(b[1]-a[1]); c=a+(b-a)*f; cuts.append(np.array([c[0],np.floor(b[1])-1e-6])); blocks.append(np.array(cuts)); cuts=[np.array([c[0],np.floor(b[1])])]
        cuts.append(b)
    blocks.append(np.array(cuts))
    for B in blocks:
        m=len(B); t=np.linspace(0,1,n+1); S,Tt=np.repeat(B[:,0],n+1),np.tile(t,m); U=np.repeat(B[:,1]-np.floor(B[0,1]+1e-9),n+1); g=hw(S); th=np.radians(th0+(th1-th0)*Tt)*per_mirror
        fl=1-.10*np.clip(-np.cos(th),0,1); p=np.stack([np.sin(th)*g*.86,np.cos(th)*g*fl,np.zeros_like(g)],1); nn=np.stack([np.sin(th),np.cos(th)*.9,np.zeros_like(g)],1)
        uv=np.stack([(X+1+np.clip(U,0,1)*(w-2))/A['w'],(Y+1.5+Tt*(h-3))/A['h']],1); i=(np.arange(m-1)[:,None]*(n+1)+np.arange(n)[None]).ravel(); tr=np.concatenate([np.stack([i,i+n+1,i+1],1),np.stack([i+1,i+n+1,i+n+2],1)]); add(p,nn,uv,S,SPIN,bone_kind,0,tr if per_mirror>0 else tr[:,::-1])
tube('flank',0,118,10,0,1); tube('flank',0,118,10,0,-1); tube('belly',118,242,8,1,1)
def fin():
    R=A['rects']['fin']; X,Y,w,h=R['r']; unit=R['m'][0]; ds=.0038; s=.045; u=0.; rows=[]
    while s<.985: rows.append((s,u)); g=float(hw(s))*100; u-=ds*LEN/unit*(70/max(g,22)); s+=ds
    rows=np.array(rows); rows[:,1]+=np.ceil(-rows[-1,1]); blocks=[]; cuts=[rows[0]]
    for a,b in zip(rows[:-1],rows[1:]):
        if np.floor(b[1])<np.floor(a[1]): e=np.floor(a[1]); f=(a[1]-e)/(a[1]-b[1]); c=a+(b-a)*f; cuts.append(np.array([c[0],e])); blocks.append((np.array(cuts),e)); cuts=[np.array([c[0],e])]
        cuts.append(b)
    blocks.append((np.array(cuts),np.floor(cuts[-1][1])))
    n=5
    for B,e in blocks:
        m=len(B); t=np.linspace(0,1,n+1); S,Tt=np.repeat(B[:,0],n+1),np.tile(t,m); U=np.repeat(B[:,1]-e,n+1); g=hw(S); hh=np.clip(g*1.12,.16,.95)*np.interp(S,[.045,.09,1],[.4,1,1]); p=np.stack([np.zeros_like(g),g*.95+Tt*hh,np.zeros_like(g)],1); nn=np.tile([1.,.3,0],(len(p),1))
        uv=np.stack([(X+1+np.clip(U,0,1)*(w-2))/A['w'],(Y+h-19-Tt*(h-20))/A['h']],1); i=(np.arange(m-1)[:,None]*(n+1)+np.arange(n)[None]).ravel(); add(p,nn,uv,S,SPIN,2,Tt**1.5*42,np.concatenate([np.stack([i,i+n+1,i+1],1),np.stack([i+1,i+n+1,i+n+2],1)]))
fin()
# ---- whiskers: tubes that keep the drawn wash and its two ink lines
def whisk(rect,path,bone,z0,z1,side,far):
    q=smooth(path,140 if not far else 90); n=6; m=len(q); C=np.stack([q[:,0]/100,-q[:,1]/100,np.linspace(z0,z1,m)/100],1); C[:,2]+=.10*np.sin(np.linspace(0,7,m))*np.linspace(0,1,m); 
    if far: C[:,2]*=-1
    T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); N=np.stack([-T[:,1],T[:,0],0*T[:,0]],1); N/=np.linalg.norm(N,axis=1,keepdims=True); B=np.cross(T,N); r=.047*np.interp(np.linspace(0,1,m),[0,.06,.75,1],[.9,1,.95,.18]); th=np.linspace(0,2*np.pi,n+1); ct,sn=np.cos(th),np.sin(th)
    p=(C[:,None]+(N[:,None]*ct[None,:,None]+B[:,None]*sn[None,:,None])*r[:,None,None]).reshape(-1,3); nn=(N[:,None]*ct[None,:,None]+B[:,None]*sn[None,:,None]).reshape(-1,3); R=A['rects'][rect]; X,Y,w,h=R['r']; uv=np.stack([(X+1+np.repeat(np.linspace(0,1,m),n+1)*(w-2))/A['w'],(Y+h*(.5+.47*np.tile(ct*side,m)))/A['h']],1)
    i=(np.arange(m-1)[:,None]*(n+1)+np.arange(n)[None]).ravel(); add(p,nn,uv,0.,bone,5,np.repeat(np.linspace(0,1,m)**1.2*100,n+1),np.concatenate([np.stack([i,i+n+1,i+1],1),np.stack([i+1,i+n+1,i+n+2],1)]))
whisk('w1',WHISK1,HEAD,20,40,-1,False); whisk('w2',WHISK2[4:],HEAD,82,92,-1,False); whisk('w1',WHISK1,HEAD,20,60,-1,True); whisk('w2',WHISK2[4:],HEAD,82,120,-1,True)
# ---- file
p=np.concatenate(V['p']); n=np.concatenate(V['n']); uv=np.concatenate(V['uv']); s=np.concatenate(V['s']); k=np.concatenate(V['k']); t=np.concatenate(I); print('verts',len(p),'tris',len(t),'range',p.min(0),p.max(0)); assert np.abs(p).max()<17.2
def enc(a):
    a=np.asarray(a); a=a[:,None] if a.ndim==1 else a; d=np.diff(a.astype(np.int64),axis=0,prepend=0).T.ravel(); w=a.dtype.itemsize; b=(d&((1<<8*w)-1)).astype('<u%d'%w).view(np.uint8).reshape(-1,w); return b.T.tobytes()
clean=np.zeros((H,W),bool)
for B in (BODY_A,BODY_B,BODY_C): q=[b[0] for b in B]+[b[2] for b in B][::-1]; clean|=poly(q,W,H,1)
clean&=~ND.binary_dilation((M1['mane']+M1['arm']+M1['plume']+M1['skull'])>.3,iterations=6); clean=ND.binary_erosion(clean,iterations=2); cg=(G(clean.astype(np.float32),2.)[:936,:1672].reshape(117,8,209,8).mean((1,3))*255).astype(np.uint8)
sj=json.dumps(dict(spine=[[x,y,*u] for (x,y,_),u in zip(SPINE,UP)],shoulder=S0,len=LEN/100)).encode(); sj+=b' '*(-len(sj)%4)
body=b'DRG3'+struct.pack('<IIII',len(p),t.size,len(sj),cg.size)+sj+enc(np.round(p*1900).astype(np.int16))+enc(np.round(uv*65535).astype(np.uint16))+enc(np.round(np.clip(s,0,1)*65535).astype(np.uint16))+enc(np.round(n*127).astype(np.int8))+enc(np.round(k).astype(np.uint8))+enc(t.astype(np.uint32))+cg.tobytes()
out=PUB+'dragon.bin'; z=gzip.compress(body,9,mtime=0); open(out,'wb').write(z); print('bytes',len(body),len(z))
