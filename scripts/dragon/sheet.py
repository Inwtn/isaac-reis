"""What is surely paper: flooded from the open sheet, with the ink lines as walls."""
from lib import *
O=np.load('p4.npy'); H,W=O.shape[:2]; a=O.reshape(H//2,2,W//2,2,3).astype(np.float32).mean((1,3)); np.save('p2.npy',a.round().astype(np.uint8))   # 2x
L=a@np.array([.3,.59,.11],np.float32); ink=L<78
st=ND.generate_binary_structure(2,1); wall=ND.binary_dilation(ink,st,iterations=2)      # closes the small gaps of the brush
free=~wall
# seeds: places of the sheet that are surely not dragon (print px)
S0=[(560,20),(690,20),(1000,40),(900,60),(1100,180),(1200,300),(1000,200),(1060,420),(860,420),(700,430),(600,420),(560,330),(500,280),(1300,600),(1120,560),(1000,440),(1250,480),(1180,520),(1060,560),(700,60),(840,60),(650,100),(300,60),(150,250),(1500,500),(1620,640),(1640,700),(1000,620),(560,70),(1380,560),(830,420),(780,30),(960,150)]
seed=np.zeros_like(free)
for x,y in S0: seed[y*2-3:y*2+4,x*2-3:x*2+4]=True
bg=ND.binary_propagation(seed&free,structure=st,mask=free); bg=ND.binary_dilation(bg,st,iterations=3)&~ink
np.save('bg2.npy',bg); v=a.copy(); v[bg]=v[bg]*.35+np.array([255,60,255])*.65; save('bg.jpg',v[:1100:1,800:2600])
save('bg2.jpg',v[::2,::2])
