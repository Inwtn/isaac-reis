"""Every part of the dragon, cut out and laid on one sheet: public/hero/dragon.webp (and atlas.json, which mesh.py reads)."""
import os
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS'): os.environ[k]='4'
from lib import *; from trace import *; from mask import smooth,poly,st; import json
from scipy.interpolate import CubicSpline
def tidy_arm(m):
    """no loose threads, and a clean cut where the arm goes into the body"""
    H,W=941,1672; yy,xx=np.mgrid[0:2*H,0:2*W]/2.; root=(xx>931)|((xx-931)**2+(yy-589)**2<42**2); k=np.hypot(*np.mgrid[-5:6,-5:6])<=5.2; o=ND.binary_opening(m,k); low=(yy>572)&(xx<1012); m=np.where(low,o,m)&root; lab,n=ND.label(m); return lab==1+np.argmax(ND.sum(m,lab,range(1,n+1)))
K=3.5; H,W=941,1672; p4=np.load('p4.npy'); L4=np.load('layers4.npz'); MK=dict(np.load('masks_final.npz')); MK['arm']=tidy_arm(MK['arm']); mc=lambda im,y,x,o=1:np.stack([ND.map_coordinates(im[...,c],[y,x],order=o,mode='nearest') for c in range(im.shape[2])],-1)
def bleed(rgb,a): i=ND.distance_transform_edt(a<.5,return_distances=False,return_indices=True); return np.where((a>.5)[...,None],rgb,rgb[i[0],i[1]])
def sheet(name,img,m,k):
    ys,xs=np.nonzero(m); p=3; x0,x1,y0,y1=max(0,xs.min()/2-p),min(W,xs.max()/2+p),max(0,ys.min()/2-p),min(H,ys.max()/2+p); w,h=int((x1-x0)*k),int((y1-y0)*k)
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32); X,Y=x0+(xx+.5)/k,y0+(yy+.5)/k; f=G(m.astype(np.float32),1.1); a=np.clip((ND.map_coordinates(f,[Y*2-.5,X*2-.5],order=1)-.5)*k*.9+.5,0,1)
    s=4/k; src=G(img[int(y0*4):int(y1*4)+8,int(x0*4):int(x1*4)+8].astype(np.float32),.32*s) if s>1.15 else img[int(y0*4):int(y1*4)+8,int(x0*4):int(x1*4)+8].astype(np.float32)
    rgb=mc(src,Y*4-.5-int(y0*4),X*4-.5-int(x0*4)); return name,bleed(rgb,a),a,[float(x0),float(y0),float(x1),float(y1)]
def loft(a,b,k,hpx,v0=0.,v1=1.,lean=0.):
    """straightens the strip between two edges"""
    n=600; f=lambda p:CubicSpline(np.r_[0,np.cumsum(np.linalg.norm(np.diff((np.array(a)+np.array(b))/2,axis=0),axis=1))],np.array(p,float)); T=np.linalg.norm(np.diff((np.array(a)+np.array(b))/2,axis=0),axis=1).sum(); t=np.linspace(0,T,int(T*k)); A,B=f(a)(t),f(b)(np.clip(t+lean,0,T)); v=(v0+(v1-v0)*(np.arange(hpx)+.5)/hpx)[:,None]
    return mc(p4,(A[:,1]*(1-v)+B[:,1]*v)*4-.5,(A[:,0]*(1-v)+B[:,0]*v)*4-.5).astype(np.float32),T
def quilt(parts,ov):
    """joins strips along the path where they differ least; the last one closes on the first"""
    def join(a,b):
        d=((G(a[:,-ov:],1)-G(b[:,:ov],1))**2).sum(2); h=d.shape[0]; E=d.copy()
        for y in range(1,h): p=np.pad(E[y-1],1,constant_values=1e12); E[y]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
        c=np.zeros(h,int); c[-1]=E[-1].argmin()
        for y in range(h-2,-1,-1): j=c[y+1]; lo=max(0,j-1); c[y]=lo+E[y,lo:j+2].argmin()
        m=np.clip((np.arange(ov)[None]-c[:,None])/2+.5,0,1)[...,None]; return np.concatenate([a[:,:-ov],a[:,-ov:]*(1-m)+b[:,:ov]*m,b[:,ov:]],1)
    r=parts[0]
    for q in parts[1:]: r=join(r,q)
    h=r.shape[1]//2; r=join(r[:,h:],r[:,:h]); return r
if __name__=='__main__':
    R=[]
    R.append(sheet('skull',p4,MK['skull'],4)); R.append(sheet('jaw',L4['jaw'],MK['jaw'],4)); R.append(sheet('horn',p4,MK['horn'],K)); R.append(sheet('horn2',p4,MK['horn2'],3)); R.append(sheet('mane',L4['mane'],MK['mane'],K))
    R.append(sheet('arm',L4['arm'],MK['arm'],K)); R.append(sheet('thumb',p4,MK['thumb'],K)); R.append(sheet('plume',p4,MK['plume'],2.4))
    pick=lambda B,i,j,a=0,b=99:[s[i] for s in B[a:b]]
    hf=336; ks=3.1; ov=int(26*ks); fs=np.load('scales.npy'); R.append(('flank',fs,np.ones(fs.shape[:2]),[fs.shape[1]/3.3,95.]))
    bl=[(462,197),(412,201),(378,213),(350,230),(325,250),(308,275),(298,302),(291,330),(290,360),(298,395),(313,430),(338,465),(372,497),(420,540),(462,570)]; br=[(466,240),(425,247),(403,260),(388,277),(377,298),(372,318),(370,336),(372,352),(377,372),(386,394),(404,424),(432,450),(470,478),(512,505),(560,527)]
    b,T=loft(bl,br,ks,288,0.,1.,-32.); b=b[:,int(34*ks):]; 
    dk=ND.binary_dilation(b.mean(2)<118,st,iterations=2); lab,n=ND.label(dk); bx=ND.find_objects(lab); spot=np.isin(lab,[i+1 for i,s in enumerate(bx) if s[0].stop-s[0].start<96 and s[0].start>4 and s[0].stop<b.shape[0]-4]); spot=ND.binary_dilation(spot,st,iterations=4); w_=(~spot).astype(np.float32)[...,None]; fill=ND.gaussian_filter(b*w_,(16,7,0))/np.maximum(ND.gaussian_filter(w_,(16,7,0)),1e-3); b=np.where(spot[...,None],fill+(np.roll(b,40,0)-ND.gaussian_filter(np.roll(b,40,0),(6,6,0)))*.3,b)
    b=quilt([b],ov); R.append(('belly',b,np.ones(b.shape[:2]),[b.shape[1]/ks,90.]))
    f=CubicSpline(np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(FIN_BC),axis=0),axis=1))],np.array(FIN_BC,float)); T=np.linalg.norm(np.diff(np.array(FIN_BC),axis=0),axis=1).sum(); kf=3.0; t=np.linspace(20,T-10,int((T-30)*kf)); C=f(t); D=ND.gaussian_filter1d(f(t,1),60,axis=0); D/=np.linalg.norm(D,axis=1,keepdims=True); N=np.stack([D[:,1],-D[:,0]],1); hh=int(88*kf); v=(np.arange(hh)+.5)/kf-6
    v=v[::-1,None]; im=mc(p4,(C[:,1]+N[:,1]*v)*4-.5,(C[:,0]+N[:,0]*v)*4-.5).astype(np.float32); red=(im[...,0]-im[...,1]>48)&(im[...,0]>105); red=ND.binary_opening(red,st,iterations=2); lab,n=ND.label(ND.binary_dilation(red,st,iterations=5)); sz=ND.sum(red,lab,range(1,n+1)); big=np.isin(lab,1+np.nonzero(sz>2500)[0]); red&=big
    ink=im.mean(2)<85; m=ND.binary_dilation(red,st,iterations=8)&(ink|red); m=ND.binary_closing(m,st,iterations=4); low=v[:,0]<15; m[low]|=np.cumsum(m[low],0)>0; m[v[:,0]<2]=True; m=ND.binary_opening(m,st,iterations=2); a=np.clip(G(m.astype(np.float32),1.2)*3-1,0,1); q=quilt([np.dstack([bleed(im,a),a*255])[:,8:]],int(46*kf)); lab,n=ND.label(np.hstack([q[...,3]]*2)>90); big=np.argmax(ND.sum(np.ones(lab.shape),lab,range(1,n+1)))+1; w2=q.shape[1]; q[...,3]*=ND.binary_dilation((lab[:,:w2]==big)|(lab[:,w2:]==big),st,iterations=2); R.append(('fin',q[...,:3],np.clip((q[...,3]/255-.5)*1.6+.5,0,1),[q.shape[1]/kf,88.]))
    for n,p,h in (('w1',WHISK1,11.),('w2',WHISK2[4:],11.)):
        q=smooth(p,int(len(p)*60)); k=4.; L=np.linalg.norm(np.diff(q[:,:2],axis=0),axis=1).sum(); t=np.linspace(0,len(q)-1,min(2684,int(L*k))); C=np.stack([np.interp(t,np.arange(len(q)),q[:,i]) for i in (0,1)],1); D=np.gradient(ND.gaussian_filter1d(C,8,axis=0),axis=0); D/=np.linalg.norm(D,axis=1,keepdims=True); v=((np.arange(int(h*k))+.5)/k-h/2)[:,None]
        im=mc(p4,(C[:,1]+D[:,0]*v)*4-.5,(C[:,0]-D[:,1]*v)*4-.5).astype(np.float32)
        # centre the drawn whisker on the strip: follow its two ink lines
        g=G(im.mean(2),1.); n_=g.shape[0]; S_=[]; off=np.arange(-14,15)      # template: ink, wash, ink
        P=np.pad(g,((40,40),(0,0)),mode='edge'); y=n_//2+40
        for o in off: S_.append(np.minimum(P[y+o-17],P[y+o-15])*.0+P[y+o-16]+P[y+o-15]+P[y+o+15]+P[y+o+16]-1.0*(P[y+o-6]+P[y+o]+P[y+o+6])+abs(o)*1.5)
        E=np.array(S_).T; D_=E.copy(); 
        for i in range(1,len(E)): p=np.pad(D_[i-1],1,constant_values=1e9); D_[i]+=np.minimum(np.minimum(p[:-2]+6,p[1:-1]),p[2:]+6)
        c=np.zeros(len(E),int); c[-1]=D_[-1].argmin()
        for i in range(len(E)-2,-1,-1): lo=max(0,c[i+1]-1); c[i]=lo+(D_[i,lo:c[i+1]+2]+6*np.abs(np.arange(lo,min(len(off),c[i+1]+2))-c[i+1])).argmin()
        o=ND.gaussian_filter1d(off[c].astype(float),10)/k; v=((np.arange(int(9.4*k))+.5)/k-4.7)[:,None]+o[None]
        im=mc(p4,(C[:,1]+D[:,0]*v)*4-.5,(C[:,0]-D[:,1]*v)*4-.5).astype(np.float32); im[:3]=im[-3:]=(22,20,22); R.append((n,im,np.ones(im.shape[:2]),[L,9.4]))
    R.append(('dark',np.zeros((32,32,3))+(46,20,20),np.ones((32,32)),[1,1]))
    # shelves
    A=4096; pad=6; y=x=sh=0; rects={}; order=sorted(R,key=lambda r:-r[1].shape[0]); pos=[]
    for n,rgb,a,meta in order:
        h,w=a.shape
        if w+pad>A: s=(A-pad)/w; assert False,(n,w)
        if x+w+pad>A: y+=sh+pad; x=0; sh=0
        pos.append((x,y)); x+=w+pad; sh=max(sh,h)
    TH=int(np.ceil((y+sh)/256)*256); T=np.zeros((TH,A,4),np.float32); T[...,:3]=(120,110,100)
    for (n,rgb,a,meta),(x,y) in zip(order,pos): h,w=a.shape; T[y:y+h,x:x+w,:3]=rgb; T[y:y+h,x:x+w,3]=a*255; rects[n]=dict(r=[x,y,w,h],m=meta)
    print(TH,{n:(r['r'],[round(q) for q in r['m']]) for n,r in rects.items()}); json.dump(dict(w=A,h=TH,rects=rects),open('atlas.json','w')); np.save('atlas.npy',T.round().clip(0,255).astype(np.uint8))
    save(PUB+'dragon.webp',T,82)
    v=T[...,:3]*(T[...,3:]/255)+np.array([255,60,255])*(1-T[...,3:]/255); save('atlas.jpg',v[::2,::2]);
