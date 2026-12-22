/* paints text as a sumi brush stroke: dry-brush gaps along the bristles, uneven ink, a soft wet halo */
/* eslint-disable */
// @ts-nocheck
function noiseGrid(seed,n){let s=seed>>>0||1;const g=new Float32Array(n*n);for(let i=0;i<g.length;i++){s=(s*16807)%2147483647;g[i]=s/2147483647}return g}
 const N=256,G1=noiseGrid(7,N),G2=noiseGrid(91,N);
 function vn(g,x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const i0=yi&255,i1=(i0+1)&255,j0=xi&255,j1=(j0+1)&255;
  const a=g[i0*N+j0],b=g[i0*N+j1],c=g[i1*N+j0],d=g[i1*N+j1];return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
 export function paint(text: string, opt: any): { canvas: HTMLCanvasElement; pad: number; dpr: number; w: number; h: number; baseline: number } {
  const fs=opt.size,font=opt.font,dpr=opt.dpr||Math.min(devicePixelRatio||1,2),thick=opt.thick==null?.05:opt.thick,seed=opt.seed||1,ang=opt.angle==null?-.18:opt.angle;
  const m=document.createElement('canvas').getContext('2d');m.font=`${opt.weight||400} ${fs}px ${font}`;const tw=m.measureText(text).width;
  const pad=Math.ceil(fs*.22);const W=Math.ceil((tw+pad*2)*dpr),H=Math.ceil((fs*1.32+pad*2)*dpr);
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});
  x.scale(dpr,dpr);x.font=m.font;x.textBaseline='alphabetic';x.lineJoin='round';x.lineCap='round';
  const bx=pad,by=pad+fs*1.0;
  // body of the letters, thickened so the brush has weight
  x.fillStyle='#000';x.strokeStyle='#000';x.lineWidth=fs*thick;x.fillText(text,bx,by);if(thick>0)x.strokeText(text,bx,by);
  const A=x.getImageData(0,0,W,H).data;
  // a blurred copy: how deep inside the stroke each pixel sits, and the wet halo
  x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.filter=`blur(${fs*(opt.blur||.035)*dpr}px)`;
  const tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;const tx=tmp.getContext('2d',{willReadFrequently:true});tx.scale(dpr,dpr);tx.font=m.font;tx.lineJoin='round';tx.lineWidth=fs*thick;tx.fillText(text,bx,by);if(thick>0)tx.strokeText(text,bx,by);
  x.drawImage(tmp,0,0);x.filter='none';const B=x.getImageData(0,0,W,H).data;
  const out=x.createImageData(W,H),o=out.data;
  const ca=Math.cos(ang),sa=Math.sin(ang),sc=1/(fs*dpr),off=seed*37.1;
  const col=opt.rgb||[20,18,16];
  for(let py=0;py<H;py++)for(let px=0;px<W;px++){const i=(py*W+px)*4;const a=A[i+3]/255,b=B[i+3]/255;if(a<.01&&b<.01)continue;
   // coordinates along and across the brush direction
   const u=(px*ca+py*sa)*sc,v=(-px*sa+py*ca)*sc;
   const rag=vn(G2,px*.11+off,py*.11)-.5;                                       // a ragged, absorbent edge
   const t=.42+rag*.34,shape=Math.min(1,Math.max(0,(b-t)/.1));            // the stroke is cut from the blurred letter, not the crisp one
   let al=0;if(shape>0){                                                      // outside the stroke there is only the halo
   const bristle=vn(G1,u*1.6+off,v*95)*.6+vn(G2,u*4+off,v*210)*.4;        // long streaks, like hairs of a brush
   const depth=Math.min(1,Math.max(0,(b-.42)/.5));                            // 1 deep inside a stroke, 0 at its edge
   const run=vn(G1,u*.9+off*3,v*.9+7)                                          // where the brush is running out of ink
   const dry=Math.min(1,Math.pow(1-depth,.9)*.9+Math.max(0,run-.58)*1.4*(1-depth*.6))*(opt.dry==null?1:opt.dry);
   const gap=Math.min(1,Math.max(0,(dry*.95-bristle+.12)/.08));               // bare paper between the hairs
   const dens=.9+.1*vn(G2,u*1.2+off,v*1.2)-.08*vn(G1,u*7,v*7);                 // ink pools unevenly
   al=shape*(1-gap)*dens;}
   if(al<.12)al=Math.max(al,Math.pow(b,1.6)*.12*(.4+.6*vn(G1,px*.09+off,py*.09)));              // wet bleed into the paper (never above .12)
   o[i]=col[0];o[i+1]=col[1];o[i+2]=col[2];o[i+3]=Math.min(255,al*255)}
  x.putImageData(out,0,0);
  return {canvas:c,pad,dpr,w:W/dpr,h:H/dpr,baseline:by};
 }
