"""Builds the layers the hero shader needs from ONE flat print (public/hero/print.png).
A flat image has no layers, so they are made here by hand-traced geometry + colour keys:
  plate.jpg  background with the dragon painted out (inpainted) - shown in the few px the dragon uncovers
  map.png    R = dragon alpha (body, head, mane, arm, whiskers)
             G = 'loose' weight: whiskers / mane strands that flutter, grows toward the tips
             B = water weight (waves) - the indigo of the waves; the light foam stays almost still
  aux-map.png    (half size) R = cloud region (sways on the plate), G = depth for the parallax (waves = near),
             B = position along the dragon's spine (0 head .. 1 tail)
Run:  python3 scripts/hero_masks.py path/to/original.png   (needs numpy + opencv-python)
      writes public/hero/print.jpg, plate.jpg, map.png, aux-map.png. Coordinates were traced on a 1672x941 print."""
import numpy as np, cv2, sys, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = cv2.imread(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else os.path.join(root, 'public/hero/print.jpg'))
H, W = src.shape[:2]
S = W / 1672.0                                   # all coordinates were traced on the 1672 px wide print

def P(pts): return [(x * S, y * S, *r) for x, y, *r in pts]

# spine, head -> tail: x, y, half width
SPINE = P([(1050,318,55),(960,300,105),(860,255,125),(740,190,120),(610,140,105),(480,125,95),(360,150,105),
           (265,225,110),(228,330,110),(245,440,115),(300,535,135),(385,605,150),(490,655,150),(610,690,130),
           (735,725,110),(860,750,95),(990,740,90),(1110,700,95),(1240,672,100),(1370,668,100),(1480,690,95),
           (1555,760,80),(1590,850,70),(1600,945,60)])
# body section inside the big loop (scales + red fin)
INNER = P([(430,420,70),(560,450,90),(700,495,100),(820,560,100),(920,640,90),(990,700,70)])
ARM = P([(880,600,70),(960,545,70),(1050,500,70),(1150,460,85),(1225,450,70)])
WHISK = [P([(1072,318),(1127,293),(1200,253),(1207,220),(1180,193),(1113,175),(1047,160),(1023,133),(1013,107),(973,77),(920,63),(903,80),(910,100)]),
         P([(845,333),(807,347),(780,387),(773,427),(787,467),(820,477),(873,453),(907,427),(935,412)])]
HEAD = np.array([(500,60),(590,10),(700,6),(800,28),(880,90),(950,170),(1010,230),(1075,290),(1095,330),(1075,362),(1040,378),
                 (1000,395),(1012,450),(1012,505),(980,538),(900,545),(840,522),(760,445),(700,402),(640,392),(580,362),(520,300),(480,220)], np.float32) * S
TAIL = np.array([(1440,600),(1520,545),(1600,560),(1672,600),(1672,941),(1520,941),(1470,820)], np.float32) * S

def dense(pts, n=600):
    a = np.array(pts, np.float32); seg = np.linalg.norm(np.diff(a[:, :2], axis=0), axis=1); L = np.r_[0, np.cumsum(seg)]
    s = np.linspace(0, L[-1], n); return np.stack([np.interp(s, L, a[:, k]) for k in range(a.shape[1])], 1), s / L[-1]

def stroke(img, pts, val=255):
    d, _ = dense(pts, 800)
    for x, y, w in d[:, :3]: cv2.circle(img, (int(x * 4), int(y * 4)), int(w * 4), val, -1, cv2.LINE_AA, 2)

body = np.zeros((H, W), np.uint8)
stroke(body, SPINE); stroke(body, INNER); stroke(body, ARM)
cv2.fillPoly(body, [np.round(HEAD * 4).astype(np.int32), np.round(TAIL * 4).astype(np.int32)], 255, cv2.LINE_AA, 2)
wh = np.zeros((H, W), np.uint8); loose = np.zeros((H, W), np.float32)
for wpts in WHISK:
    d, t = dense([(x, y, 9 * S) for x, y in wpts], 500)
    for (x, y, w), tt in zip(d, t):
        cv2.circle(wh, (int(x * 4), int(y * 4)), int(w * 4), 255, -1, cv2.LINE_AA, 2)
        cv2.circle(loose, (int(x), int(y)), int(w + 2), float(min(1, 0.25 + tt)), -1)
# mane strands: around the head top, loose grows away from the skull centre
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
skull = np.array([930, 300]) * S
r = np.hypot(xx - skull[0], yy - skull[1]) / (330 * S)
mane = np.clip((r - 0.35) / 0.6, 0, 1) * (yy < 420 * S) * (xx < 1000 * S) * (body > 0)
loose = np.maximum(loose, mane * 0.7)

alpha = np.maximum(body, wh)
# the dragon layer is the traced shape itself with a short feather: clouds caught inside it move
# rigidly with the body (a few px), so nothing next to the dragon gets stretched
a = cv2.GaussianBlur(alpha.astype(np.float32) / 255.0, (0, 0), 1.0)

# spine parameter for every pixel: nearest point of the (spine + inner + arm) skeleton
sp, st = dense(SPINE, 700)
inn, it = dense(INNER, 200); it = 0.38 + it * 0.12         # inner section sits near the middle of the body
arm, at = dense(ARM, 150); at = 0.42 + at * 0 + 0.0          # the arm moves with the shoulder
pts = np.r_[sp[:, :2], inn[:, :2], arm[:, :2]]; tv = np.r_[st, it, at * 0 + 0.40]
sc = 4; small = np.stack([xx[::sc, ::sc].ravel(), yy[::sc, ::sc].ravel()], 1)
best = np.empty(len(small), np.float32)
for i in range(0, len(small), 20000):
    d2 = ((small[i:i+20000, None, :] - pts[None]) ** 2).sum(2); best[i:i+20000] = tv[d2.argmin(1)]
tmap = cv2.resize(best.reshape(xx[::sc, ::sc].shape), (W, H), interpolation=cv2.INTER_LINEAR)
tmap = cv2.GaussianBlur(tmap, (0, 0), 6)

# water: indigo in the wave zones (bottom left + bottom band), foam (light) stays still
hsv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV)
indigo = ((hsv[..., 0] > 95) & (hsv[..., 0] < 130) & (hsv[..., 1] > 50)).astype(np.float32)
zone = np.zeros((H, W), np.float32)
cv2.fillPoly(zone, [np.round(np.array([(0,380),(190,400),(330,560),(560,600),(640,760),(820,800),(1000,860),(1300,900),(1672,880),(1672,941),(0,941)]) * S).astype(np.int32)], 1.0)
zone = cv2.GaussianBlur(zone, (0, 0), 25)
water = cv2.GaussianBlur(indigo, (0, 0), 5) * zone * (1 - np.clip(a * 1.5, 0, 1))

# clouds: cream areas that are not dragon, sun, mountain or water, as a broad soft region
sun = np.zeros((H, W), np.float32); cv2.circle(sun, (int(1232 * S), int(196 * S)), int(212 * S), 1.0, -1, cv2.LINE_AA)
fuji = np.zeros((H, W), np.float32)
cv2.fillPoly(fuji, [np.round(np.array([(1180,520),(1300,420),(1400,350),(1470,400),(1672,520),(1672,560),(1180,560)]) * S).astype(np.int32)], 1.0)
cream = ((hsv[..., 1] < 70) & (hsv[..., 2] > 150)).astype(np.float32)
cloud = cv2.GaussianBlur(cream, (0, 0), 14) * (1 - cv2.GaussianBlur(sun + fuji, (0, 0), 6).clip(0, 1))
cloud *= (1 - cv2.GaussianBlur(np.clip(a * 3, 0, 1), (0, 0), 10)) * (1 - cv2.GaussianBlur(water, (0, 0), 10) * 1.5).clip(0, 1)
cloud = np.clip((cloud - 0.25) / 0.5, 0, 1)
depth = cv2.GaussianBlur(zone, (0, 0), 60)                 # near (waves) = 1, sky = 0, for the parallax
aux = np.dstack([np.clip(tmap * 255, 0, 255), np.clip(depth * 255, 0, 255), np.clip(cloud * 255, 0, 255)]).astype(np.uint8)  # BGR -> RGB = cloud, depth, spine t
cv2.imwrite(os.path.join(root, 'public/hero/aux-map.png'), cv2.resize(aux, (W // 2, H // 2), interpolation=cv2.INTER_AREA))

# clean plate
hole = (cv2.dilate((a > 0.02).astype(np.uint8) * 255, np.ones((15, 15), np.uint8)))
small_src = cv2.resize(src, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
plate_s = cv2.inpaint(src, hole, 6, cv2.INPAINT_TELEA)
plate = plate_s
plate = np.where(a[..., None] > 0.004, plate, src)   # outside the dragon the plate is the print itself, untouched

out = os.path.join(root, 'public/hero')
if len(sys.argv) > 1 and not sys.argv[1].startswith('--'): cv2.imwrite(os.path.join(out, 'print.jpg'), src, [cv2.IMWRITE_JPEG_QUALITY, 92])
cv2.imwrite(os.path.join(out, 'plate.jpg'), plate, [cv2.IMWRITE_JPEG_QUALITY, 90])
m = np.dstack([np.clip(water * 255, 0, 255), np.clip(loose * 255, 0, 255), np.clip(a * 255, 0, 255)]).astype(np.uint8)  # BGR -> RGB = alpha, loose, water
cv2.imwrite(os.path.join(out, 'map.png'), m)
if '--debug' in sys.argv:
    dbg = src.copy().astype(np.float32)
    dbg[..., 2] = dbg[..., 2] * (1 - a * 0.6) + 255 * a * 0.6
    dbg[..., 0] = dbg[..., 0] * (1 - water * 0.7) + 255 * water * 0.7
    cv2.imwrite('/home/claude/hero/dbg.jpg', dbg.astype(np.uint8))
    cv2.imwrite('/home/claude/hero/dbg_t.jpg', cv2.applyColorMap((tmap * 255).astype(np.uint8), cv2.COLORMAP_JET) // 2 + src // 2)
    cv2.imwrite('/home/claude/hero/dbg_plate.jpg', plate)
    cv2.imwrite('/home/claude/hero/dbg_cloud.jpg', (src * 0.5 + np.dstack([cloud * 0, depth * 120, cloud * 255]) ).clip(0, 255).astype(np.uint8))
print('ok', W, H)
