from lib import *
def fill(img,known,hole,src,ps=9):
    """exemplar inpainting (Criminisi 2004): strokes of the drawing run on into the hole. img 1x float, src: where patches may come from"""
    r=ps//2; ys,xs=np.nonzero(known|hole); y0,y1,x0,x1=max(r,ys.min()-r),min(img.shape[0]-r,ys.max()+r+1),max(r,xs.min()-r),min(img.shape[1]-r,xs.max()+r+1); s=np.s_[y0-r:y1+r,x0-r:x1+r]
    I=img[s].astype(np.float32).copy(); K=known[s].copy(); Hh=hole[s]&~K; H,W=K.shape; ok=ND.minimum_filter((src[s]&K).astype(np.uint8),ps)>0; ok[:r]=ok[-r:]=False; ok[:,:r]=ok[:,-r:]=False
    cy,cx=np.nonzero(ok); oy,ox=[o.ravel() for o in np.mgrid[-r:r+1,-r:r+1]]; n=ps*ps
    C=I[cy[:,None]+oy,cx[:,None]+ox].reshape(len(cy),-1)/255.; C2=(C*C); conf=K.astype(np.float32)
    g=np.exp(-(oy**2+ox**2)/(2*(r*.8)**2)).astype(np.float32); it=0
    while Hh.any():
        front=Hh&ND.binary_dilation(K); 
        if not front.any(): break
        fy,fx=np.nonzero(front); fy=np.clip(fy,r,H-r-1); fx=np.clip(fx,r,W-r-1)
        cf=ND.uniform_filter(conf,ps)[fy,fx]
        lum=G(np.where(K,I.mean(2),0),1)/np.maximum(G(K.astype(np.float32),1),1e-3); gy,gx=np.gradient(lum); ny,nx=np.gradient(G(K.astype(np.float32),2)); d=np.abs(-gy*nx+gx*ny)[fy,fx]
        i=np.argmax(cf*(d+.6)); y,x=fy[i],fx[i]; py,px=y+oy,x+ox; k=K[py,px]; w=np.repeat(k*g,3); p=(I[py,px].reshape(-1)/255.)*np.repeat(k,3)
        dist=np.abs(cy-y)+np.abs(cx-x); e=C2@w-2*(C@(w*p))+dist*2e-4; b=np.argmin(e); t=Hh[py,px]&~k
        I[py[t],px[t]]=C[b].reshape(-1,3)[t]*255; K[py[t],px[t]]=True; Hh[py[t],px[t]]=False; conf[py[t],px[t]]=cf[i]*.95; it+=1
    o=img.astype(np.float32).copy(); o[s]=np.where(K[...,None],I,o[s]); return o
