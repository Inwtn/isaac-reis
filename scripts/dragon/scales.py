"""The scales of the flank, redrawn one by one the way the print draws them: a cream rim, a line of ink under it, an indigo wash with grain.
The drawing itself is too broken for a body that passes this close; its colours and proportions are kept."""
import numpy as np, scipy.ndimage as ND
def noise(rng,h,w,cy,cx,o=3):
    """soft noise that repeats along x"""
    r=0; a=1.; t=0
    for i in range(o):
        g=rng.standard_normal((max(2,int(h/cy*2**i))+3,max(2,round(w/cx*2**i)))); Y,X=np.mgrid[0:h,0:w].astype(np.float32); r=r+a*ND.map_coordinates(np.pad(g,((0,0),(3,3)),mode='wrap'),[Y/h*(g.shape[0]-3)+1,X/w*g.shape[1]+3],order=3,mode='nearest'); t+=a*a; a*=.55
    return r/np.sqrt(t)
def scales(w=1920,h=504,cols=30,rows=8,seed=5):
    rng=np.random.default_rng(seed); ss=2; W,H=w*ss,h*ss; dx,dv=W/cols,H/rows; Y,X=np.mgrid[0:H,0:W].astype(np.float32)
    # a hand is not a ruler
    X=X+noise(rng,H,W,H/3,W/14)*dx*.055+noise(rng,H,W,H/14,W/60,2)*dx*.018; Y=Y+noise(rng,H,W,H/3,W/14)*dv*.050+noise(rng,H,W,H/14,W/60,2)*dv*.018
    J=2*rows+4; jit=rng.standard_normal((J,cols,6)); best=np.full((H,W),1e9,np.float32); ID=np.zeros((H,W,2),np.int32); D=np.zeros((H,W),np.float32); U=np.zeros((H,W),np.float32); Vv=np.zeros((H,W),np.float32); cov=np.full((H,W),1e9,np.float32)
    LX,LV=1.52,.545                                # length and half width of a whole scale, in cells
    jr=np.round(Y/(dv/2)).astype(int)
    for oj in range(-2,3):
        j=jr+oj; sh=(j%2)*.5; ir=np.floor(X/dx-sh).astype(int)
        for oi in range(-2,1):
            i=ir+oi; q=jit[(j+2)%J,i%cols]; u=(X/dx-sh-i+q[...,0]*.018)/LX; v=(Y/dv-j*.5+q[...,1]*.016)/(LV*(1+.03*q[...,2]))
            e=np.where(u>.42,((u-.42)/.58),0.); r=np.sqrt(e**2.0+np.abs(v)**2.0+1e-6); d=(1-r)*dv*LV; d=np.where(u<0,-1e3,d)      # px to the rim, inside positive
            key=(i+sh).astype(np.float32); ins=d>0; top=ins&(key<best)
            best=np.where(top,key,best); D=np.where(top,d,D); U=np.where(top,u,U); Vv=np.where(top,v,Vv); ID[top]=np.stack([(j+2)%J,i%cols],-1)[top]
    # the shadow of the scale on top: how far to the nearest rim that covers this one
    lab=(ID[...,0]*1000+ID[...,1]); P=np.pad(lab,((0,0),(64,64)),mode='wrap'); PD=np.pad(D,((0,0),(64,64)),mode='wrap')
    edge=np.zeros(P.shape,bool); edge[:,1:]|=P[:,1:]!=P[:,:-1]; edge[1:]|=P[1:]!=P[:-1]; near=ND.distance_transform_edt(~edge)[:,64:-64].astype(np.float32)
    q=jit[ID[...,0],ID[...,1]]; back=Y/H; k=dv/126.                    # 1 at the size this was tuned
    w1=noise(rng,H,W,H/10,W/40,2); rim=(5.7+1.2*w1+.6*q[...,3])*k; ink=(5.2+1.7*noise(rng,H,W,H/8,W/32,2)+1.5*Vv)*k
    aa=lambda x:np.clip(x/1.4+.5,0,1)
    grain=noise(rng,H,W,3.2,3.2,2); wood=noise(rng,H,W,3.,90.,2); blot=noise(rng,H,W,40,60,3)
    deep,mid,pale=np.array([17,36,58.]),np.array([27,54,81.]),np.array([112,134,148.])
    t=np.clip(.40+.10*q[...,4]+.22*(U-.62)*2+.12*blot+.05*wood,0,1)[...,None]; c=deep*(1-t)+mid*t
    lo=np.clip((back-.66)/.34,0,1)**1.3; c=c*(1-.78*lo[...,None])+pale*(.78*lo[...,None])                       # paler towards the belly, as printed
    # a crescent of lighter wash inside the rim, dry at its edge
    cr=aa((13+4*blot+2.4*grain)*k-np.abs(D-24*k))*np.clip((U-.52)*5,0,1)*.34; c=c*(1-cr[...,None])+(np.array([92,126,150.])*(1-lo[...,None])+np.array([168,178,176.])*lo[...,None])*cr[...,None]
    # fine strokes from the root
    an=Vv/np.maximum(.30,1.02-.42*U)*4.6+.35*q[...,5]+.10*w1; st=np.abs(an-np.round(an)); ln=aa((.115-st)*15*k-0.0)*np.clip((.80+.09*q[...,3]+.07*np.sin(np.round(an)*2.7+q[...,4]*5)-U)*9,0,1)*np.clip((near/k-9)/6,0,1); c=c*(1-.62*ln[...,None])+np.array([13,20,32.])*.62*ln[...,None]
    c*=(1+.055*grain+.03*wood)[...,None]
    # wash of shade and the line of ink where a scale slips under the next
    under=near-0*D; own=D<near+2.5; sha=np.clip(1-(near/k-4)/30,0,1)**1.6*np.where(own,0,1); c*=(1-.50*sha)[...,None]
    dark=np.array([15,17,22.]); m=np.where(own,0,aa(ink*1.25-near)); c=c*(1-m[...,None])+dark*m[...,None]
    m=np.where(own,aa(rim+ink*.72-D),0); c=c*(1-m[...,None])+dark*m[...,None]
    worn=np.clip((noise(rng,H,W,14,18,3)-1.75)*2.2,0,1)*.55; cream=np.array([233,212,172.])*(1+.035*grain+.03*blot)[...,None]*(1-.10*np.clip(1-back*2.2,0,1))[...,None]; m=np.where(own,aa(rim-D),0)*(1-worn); c=c*(1-m[...,None])+cream*m[...,None]
    c=ND.gaussian_filter(np.pad(c,((0,0),(8,8),(0,0)),mode='wrap'),(.8,.8,0))[:,8:-8]; return c.reshape(h,ss,w,ss,3).mean((1,3)).clip(0,255).astype(np.float32)
if __name__=='__main__':
    from lib import save; s=scales(); save("scales.jpg",s); np.save("scales.npy",s)
