"""Sculpts the hero dragon and writes public/hero/dragon.bin (gzip). Needs numpy only.

    python scripts/dragon_model.py

Everything is modelled in "spine space": z along the spine (towards the snout), y to the back, x to the side, 1 unit =
100 px of the print. Each vertex carries S, its place on the spine (0 the neck, 1 the last hair of the tail); the
vertex shader (lib/dragon3d.ts) puts it on the flying curve. Skull, jaw and legs are distance fields turned into
meshes, so the forms melt into each other; hair, fins, horns and teeth are swept blades and tubes."""
import gzip, os, struct
import numpy as np

L = 37.0            # length of the spine, tail hair included
BODY_END = 0.90     # where the flesh stops and only hair goes on
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'hero', 'dragon.bin')
R = np.random.default_rng(7)

# what the surface is (the fragment shader draws each one its own way)
BODY, SKIN, HAIR, FIN, HORN, MOUTH, TOOTH, EYE, PLAIN = range(9)
# what moves it
STILL, JAW, FL, FR, BL, BR = range(6)

hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
INDIGO, DEEP, STEEL = hexc('#213f5e'), hexc('#172f49'), hexc('#5d7689')
CREAM, SAND, BONE = hexc('#efdcb6'), hexc('#d3b98d'), hexc('#f6ead0')
VERMILION, RED, OCHRE, INK, AMBER = hexc('#c74c2f'), hexc('#a5311f'), hexc('#bf9f6c'), hexc('#17130f'), hexc('#e39a2c')

parts = []


def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def add(pos, nor, tri, col, kind, uv=None, s0=0.0, flow=True, bone=STILL, sway=0.0):
    """flow: the part bends with the body (its z becomes S); otherwise it is stiff, tied to the spine at s0"""
    n = len(pos); pos = np.array(pos, float)
    S = np.full(n, float(s0))
    if flow:
        S = s0 - pos[:, 2] / L; c = np.clip(S, 0, 1); pos[:, 2] = (c - S) * L; S = c
    col = np.broadcast_to(col, (n, 3)); uv = np.zeros((n, 2)) if uv is None else uv
    parts.append(dict(p=pos, n=norm(np.array(nor, float)), t=np.array(tri, int), c=np.array(col), k=np.full(n, kind), uv=np.array(uv, float),
                      s=S, b=np.full(n, bone), w=np.broadcast_to(np.asarray(sway, float), (n,)).copy()))


def mirrored(f):
    """run f for the left side (+1) and the right side (-1)"""
    for m in (1, -1): f(m)


def flip(p, m): q = np.array(p, float); q[..., 0] *= m; return q


# ---------------------------------------------------------------- curves
def curve(pts, n):
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 3
    t = np.linspace(0, m, n); i = np.minimum(t.astype(int), m - 1); f = (t - i)[:, None]
    a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tube(c, r, sides=8, ry=None, up=(0, 1, 0)):
    """round (or oval) tube along c; returns pos, nor, tri, uv"""
    n = len(c); T = norm(np.gradient(c, axis=0)); r = np.broadcast_to(r, (n,)); ry = r if ry is None else np.broadcast_to(ry, (n,))
    X = np.cross(np.broadcast_to(up, (n, 3)), T); bad = np.linalg.norm(X, axis=1) < .15; X[bad] = np.cross((1, 0, 0), T[bad]); X = norm(X); Y = np.cross(T, X)
    a = np.linspace(0, 2 * np.pi, sides + 1); ca, sa = np.cos(a), np.sin(a)
    p = c[:, None] + X[:, None] * (ca[None, :, None] * r[:, None, None]) + Y[:, None] * (sa[None, :, None] * ry[:, None, None])
    N = X[:, None] * (ca[None, :, None] / np.maximum(r, 1e-4)[:, None, None]) + Y[:, None] * (sa[None, :, None] / np.maximum(ry, 1e-4)[:, None, None])
    uv = np.stack(np.meshgrid(a / (2 * np.pi), np.linspace(0, 1, n)), -1)
    return p.reshape(-1, 3), norm(N.reshape(-1, 3)), grid(n, sides + 1), uv.reshape(-1, 2)


def grid(n, m):
    i = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)[None]).ravel()
    return np.concatenate([np.stack([i, i + 1, i + m], 1), np.stack([i + 1, i + m + 1, i + m], 1)])


def blade(c, w, face, thick=.22):
    """a flat lock: sharp edges, a soft ridge. `face` is the way its broad side looks; uv.x runs edge to edge"""
    n = len(c); T = norm(np.gradient(c, axis=0)); F = np.broadcast_to(np.asarray(face, float), (n, 3)); F = norm(F - T * (F * T).sum(1, keepdims=True)); X = np.cross(F, T)
    w = np.broadcast_to(w, (n,))[:, None]; h = w * thick
    ring = np.stack([c - X * w, c + F * h, c + X * w, c + X * w, c - F * h, c - X * w], 1)
    N = np.stack([F - X * .8, F, F + X * .8, X * .8 - F, -F, -X * .8 - F], 1)
    u = np.array([0, .5, 1, 1, .5, 0]); uv = np.stack(np.meshgrid(u, np.linspace(0, 1, n)), -1)
    i = (np.arange(n - 1)[:, None] * 6 + np.array([0, 1, 3, 4])[None]).ravel()
    tri = np.concatenate([np.stack([i, i + 1, i + 6], 1), np.stack([i + 1, i + 7, i + 6], 1)])
    return ring.reshape(-1, 3), norm(N.reshape(-1, 3)), tri, uv.reshape(-1, 2)


def lock(root, to, length, w, col, tip=None, wave=.16, turns=1.2, n=10, sway=1.0, face=(0, 1, 0), bend=(0, 0, 0), **kw):
    """one lock of hair: leaves the root along `to`, bends by `bend`, waves, thins to a point"""
    t = np.linspace(0, 1, n)[:, None]; to = norm(np.array(to, float)); root = np.array(root, float)
    side = norm(np.cross(to, np.array(face, float) + 1e-3)); ph = R.uniform(0, 6.28)
    c = root + to * t * length + np.array(bend, float) * t ** 2 * length + side * (np.sin(t * turns * 6.283 + ph) - np.sin(ph)) * wave * length * .35 * t ** .7
    ww = w * np.minimum(1, .55 + t[:, 0] * 2.2) * (1 - t[:, 0] ** 2.2) + .002
    p, N, tri, uv = blade(c, ww, face); tt = uv[:, 1:2]
    cc = col * (1 - tt ** 1.5) + (col if tip is None else tip) * tt ** 1.5
    add(p, N, tri, cc, kw.pop('kind', HAIR), uv, sway=sway * uv[:, 1] ** 1.4 * min(1.5, length * .4), **kw)


# ---------------------------------------------------------------- distance fields
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)


def ell(p, c, r):
    q = (p - np.array(c)) / np.array(r); k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / np.array(r), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cap(p, a, b, r1, r2=None):
    a, b = np.array(a, float), np.array(b, float); r2 = r1 if r2 is None else r2
    h = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); return np.linalg.norm(p - a - h[:, None] * (b - a), axis=1) - (r1 + (r2 - r1) * h)


def mesh(sdf, lo, hi, step):
    """surface nets: one vertex per cell the surface crosses, pulled onto the surface afterwards"""
    ax = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1); sh = G.shape[:3]
    F = sdf(G.reshape(-1, 3)).reshape(sh); I = F < 0
    c = [slice(None, -1), slice(1, None)]; cnt = sum(I[c[i], c[j], c[k]].astype(int) for i in (0, 1) for j in (0, 1) for k in (0, 1)); live = (cnt > 0) & (cnt < 8)
    idx = -np.ones(live.shape, int); idx[live] = np.arange(live.sum())
    acc, num = np.zeros(live.shape + (3,)), np.zeros(live.shape)
    for d in range(3):
        o = [e for e in range(3) if e != d]
        for a in (0, 1):
            for b in (0, 1):
                s0, s1 = [None] * 3, [None] * 3; s0[d], s1[d] = c[0], c[1]; s0[o[0]] = s1[o[0]] = c[a]; s0[o[1]] = s1[o[1]] = c[b]; s0, s1 = tuple(s0), tuple(s1)
                f0, f1 = F[s0], F[s1]; x = (f0 < 0) != (f1 < 0); t = np.where(x, f0 / np.where(x, f0 - f1, 1), 0)
                acc += np.where(x[..., None], G[s0] + (G[s1] - G[s0]) * t[..., None], 0); num += x
    V = acc[live] / num[live][:, None]
    tris = []
    for d in range(3):
        o = [(d + 1) % 3, (d + 2) % 3]; s0, s1 = [c[1]] * 3, [c[1]] * 3; s0 = [slice(1, -1)] * 3; s1 = [slice(1, -1)] * 3; s0[d] = slice(0, -1); s1[d] = slice(1, None)
        a, b = I[tuple(s0)], I[tuple(s1)]; w = np.argwhere(a != b); fw = a[a != b]; w = w + 1; w[:, d] -= 1
        def at(i, j): q = w.copy(); q[:, o[0]] -= i; q[:, o[1]] -= j; return idx[q[:, 0], q[:, 1], q[:, 2]]
        A, B, C, D = at(1, 1), at(0, 1), at(0, 0), at(1, 0); A2, C2 = np.where(fw, B, D), np.where(fw, D, B)
        tris += [np.stack([A, A2, C], 1), np.stack([A, C, C2], 1)]
    e = step * .4
    def grad(p): return norm(np.stack([sdf(p + np.eye(3)[i] * e) - sdf(p - np.eye(3)[i] * e) for i in range(3)], 1))
    for _ in range(3): V = V - grad(V) * np.clip(sdf(V), -step, step)[:, None] * .8
    return V, grad(V), np.concatenate(tris)


# ---------------------------------------------------------------- the body
def girth(s):
    """radius of the body at S"""
    return np.interp(s, [0, .02, .07, .17, .34, .52, .68, .82, BODY_END], [.60, .62, .74, .90, .94, .84, .62, .36, .12])


def body():
    n, m = 300, 28; s = np.linspace(0, BODY_END, n); a = np.linspace(-np.pi, np.pi, m + 1); r = girth(s)[:, None]
    # a little taller than wide, the belly flatter than the back; a = 0 is the back, +-pi the belly
    x, y = np.sin(a)[None] * r * .93, np.cos(a)[None] * r; y = np.where(y < 0, y * .88, y * 1.04)
    p = np.stack([x, y, np.broadcast_to(-s[:, None] * L, x.shape)], -1).reshape(-1, 3)
    N = np.stack([np.broadcast_to(np.sin(a), x.shape), np.broadcast_to(np.cos(a), x.shape), np.zeros_like(x)], -1).reshape(-1, 3)
    uv = np.stack(np.meshgrid((a + np.pi) / (2 * np.pi), s), -1).reshape(-1, 2)
    add(p, N, grid(n, m + 1)[:, ::-1], INDIGO, BODY, uv)


def fins():
    z, i = .5, 0
    while z < BODY_END * L - .4:
        s = z / L; r = girth(s); big = (1.0, .66, .84, .58)[i % 4] * R.uniform(.9, 1.12); h = r * 1.18 * big * np.interp(s, [0, .06, .8, .9], [.55, 1, 1, .8]); o = R.uniform(-.05, .05)
        # a flame: up from the back, whipped towards the tail, the tip flicked up again
        c = curve([(o * .3, r * .84, -z + .10), (o * .5, r * .92 + h * .40, -z - .10), (o, r * .92 + h * .70, -z - .48 * h), (o, r * .92 + h * .82, -z - 1.0 * h), (o * 1.5, r * .92 + h * 1.08, -z - 1.45 * h)], 11)
        t = np.linspace(0, 1, 11); w = (.46 * (1 - t) ** .75 * (1 - .25 * np.sin(t * 3.1)) + .008) * (.55 + .45 * big) * (.45 + .6 * r)
        p, N, tri, uv = blade(c, w, (1, 0, 0), .13); add(p, N, tri, VERMILION, FIN, uv, sway=uv[:, 1] ** 2 * .25)
        z += .50 * (.45 + .6 * r) * (.7 + .4 * big); i += 1


def tail():
    for i in range(64):
        s = R.uniform(.80, .895); a = R.uniform(-2.9, 2.9); r = girth(s) * .8; out = np.array([np.sin(a), np.cos(a), 0]); ln = R.uniform(1.8, 4.2)
        col, tip = (STEEL, INDIGO) if i % 5 == 0 else (CREAM, CREAM)
        lock(out * r + (0, 0, -s * L), out * R.uniform(.10, .42) + (0, 0, -1), ln, R.uniform(.07, .14), col, tip, wave=.20, turns=R.uniform(.7, 1.3), n=12, sway=.7, face=out + (0, 0, .2), bend=-out * .12)


# ---------------------------------------------------------------- the head
def A(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q


def skull(p):
    q = A(p)
    d = ell(q, (0, .28, .72), (.74, .74, 1.0))
    d = smin(d, cap(q, (0, .38, 1.3), (0, .22, 2.2), .53, .33), .3); d = smin(d, cap(q, (0, .22, 2.2), (0, .16, 2.95), .33, .33), .2)
    d = smin(d, ell(q, (.50, -.02, 1.02), (.40, .46, .60)), .2)
    d = smin(d, ell(q, (.25, .04, 2.84), (.27, .24, .46)), .12)                          # the pads the whiskers grow from
    d = smin(d, cap(q, (0, .72, 1.85), (0, .47, 2.75), .13, .09), .14)                    # bridge of the nose
    for i, z in enumerate((2.02, 2.24, 2.45, 2.64)): d = smin(d, cap(q, (0, .74 - i * .07, z), (.34 - i * .02, .48 - i * .05, z + .20), .062), .045)  # wrinkles of the snarl
    d = smin(d, ell(q, (.205, .43, 3.10), (.19, .20, .27)), .07)                          # nostrils
    d = smin(d, ell(q, (0, .45, 3.16), (.13, .17, .22)), .06)
    d = smin(d, cap(q, (.13, .70, 2.22), (.72, 1.04, 1.34), .13, .20), .09)              # brow
    d = smin(d, cap(q, (.40, .37, 2.08), (.74, .40, 1.46), .09, .13), .08)               # under the eye
    d = smin(d, cap(q, (.30, -.11, 3.05), (.44, -.03, 2.35), .11, .10), .07)             # upper lip
    d = smin(d, cap(q, (.44, -.03, 2.35), (.62, -.24, 1.34), .10, .14), .07)
    d = smax(d, -ell(q, (.60, .60, 1.80), (.22, .125, .25)), .05); d = smin(d, cap(q, (.33, .615, 2.10), (.74, .80, 1.60), .075, .095), .05)                       # eye socket
    d = smax(d, -ell(q, (0, -.44, 2.25), (.35, .44, 1.30)), .06)                         # roof of the mouth
    d = smax(d, -ell(q, (.255, .44, 3.33), (.085, .075, .14)), .04)
    return d


def jaw(p):
    q = A(p)
    d = cap(q, (.50, -.36, 1.15), (.35, -.44, 2.3), .17, .125); d = smin(d, cap(q, (.35, -.44, 2.3), (.11, -.42, 2.92), .125, .13), .08)
    d = smin(d, ell(q, (0, -.50, 2.86), (.22, .16, .22)), .1); d = smin(d, ell(q, (0, -.56, 2.0), (.36, .11, .95)), .1)
    return smin(d, ell(q, (0, -.42, .95), (.52, .36, .62)), .2)


def shade(p, f, base):
    """paint a mesh: f(p) -> list of (weight, colour)"""
    c = np.broadcast_to(base, p.shape).copy()
    for w, k in f(p): w = np.clip(w, 0, 1)[:, None]; c = c * (1 - w) + k * w
    return c


ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def head():
    p, N, t = mesh(skull, (-1.15, -.75, -.45), (1.15, 1.35, 3.65), .042); q = A(p)
    # hard-edged paint goes to the shader as distances (uv.x: nostrils, eye rims, mouth; uv.y: cream), so it stays sharp up close
    lip = -np.minimum(cap(q, (.32, -.14, 3.1), (.44, -.05, 2.35), .14), cap(q, (.44, -.05, 2.35), (.62, -.26, 1.34), .155))
    eye = -ell(q, (.60, .575, 1.80), (.34, .20, .40)); red = -ell(q, (.60, .59, 1.80), (.27, .155, .315)); pal = -ell(q, (0, -.44, 2.25), (.36, .46, 1.33))
    nos = -ell(q, (.255, .44, 3.34), (.095, .085, .155)); tip = -ell(q, (0, .42, 3.2), (.5, .30, .36)); under = -q[:, 1] - .27 + .085 * q[:, 2]
    pack = lambda a, b: .5 + np.stack([a, b], 1).clip(-.5, .5)
    add(p, N, t, shade(p, lambda _: [(ss(-.2, .5, q[:, 1]) * .35, DEEP), (ss(-.06, .08, tip) * .55, STEEL)], INDIGO), SKIN, pack(np.maximum(np.maximum(nos, red), pal), np.maximum(np.maximum(lip, eye), under)), flow=False)
    p, N, t = mesh(jaw, (-.85, -1.0, .2), (.85, .05, 3.25), .052); q = A(p)
    inner = -ell(q, (0, -.30, 2.05), (.33, .20, 1.02))
    add(p, N, t, INDIGO, SKIN, pack(np.where(N[:, 1] > .1, inner, -.2), np.maximum(-q[:, 1] - .60, np.minimum(q[:, 1] + .40, q[:, 2] - 1.35))), flow=False, bone=JAW)

    # tongue
    c = curve([(0, -.42, 1.2), (0, -.30, 1.8), (0, -.20, 2.4), (.02, -.17, 2.9), (.05, -.02, 3.22), (.06, .13, 3.38)], 16); k = np.linspace(0, 1, 16)
    p, N, t, uv = tube(c, .20 * (1 - k ** 3) + .01, 10, .075 * (1 - k ** 3) + .01); add(p, N, t, VERMILION * .92, MOUTH, uv, flow=False, bone=JAW, sway=ss(.4, 1, uv[:, 1]) * .10)

    def tooth(root, to, ln, r, bone):
        root = np.array(root, float); to = np.array(to, float); c = curve([root, root + to * ln * .5 + (0, 0, .04 * ln), root + to * ln + (0, 0, -.22 * ln)], 6)
        p, N, t, uv = tube(c, r * (1 - np.linspace(0, 1, 6) ** 1.6) + .003, 7, up=(0, 0, 1)); add(p, N, t, BONE, TOOTH, uv, flow=False, bone=bone)

    def sides(m):
        up = curve([(.60, -.30, 1.45), (.50, -.12, 2.0), (.42, -.10, 2.5), (.33, -.17, 2.95), (.12, -.17, 3.14)], 13)
        for i, r in enumerate(up): big = {9: .44, 5: .27}.get(i, .13 + .03 * (i % 2)); tooth(flip(r, m), (m * .10, -1, .05), big, .085 if big > .4 else .062 if big > .2 else .045, STILL)
        dn = curve([(.44, -.30, 1.6), (.36, -.35, 2.2), (.25, -.33, 2.65), (.09, -.32, 2.96)], 11)
        for i, r in enumerate(dn): big = {8: .40, 4: .22}.get(i, .12 + .03 * (i % 2)); tooth(flip(r, m), (m * .08, 1, .08), big, .078 if big > .3 else .042, JAW)

        # eye: the ball, the iris looking forward and out, the pupil
        E = flip((.515, .590, 1.80), m); g = norm(np.array([m * .74, -.04, .67]))
        for rad, col, off, kind in ((.165, BONE, 0, EYE), (.112, AMBER, .078, EYE), (.052, INK, .146, EYE)):
            u, v = np.meshgrid(np.linspace(0, np.pi, 11), np.linspace(0, 2 * np.pi, 19), indexing='ij'); n = np.stack([np.sin(u) * np.cos(v), np.cos(u), np.sin(u) * np.sin(v)], -1).reshape(-1, 3)
            add(E + g * off + n * rad, n, grid(11, 19)[:, ::-1], col, kind, flow=False)

        # horns: back over the neck, one branch each
        def horn(pts, r0, r1, n):
            c = curve([flip(q, m) for q in pts], n); k = np.linspace(0, 1, n); r = (r0 + (r1 - r0) * k) * (1 + .06 * np.sin(k * 40)) * np.sqrt(np.clip((1 - k) * 14, 0, 1)) + .002
            p, N, t, uv = tube(c, r, 9); add(p, N, t, OCHRE * (1 - uv[:, 1:2]) + SAND * uv[:, 1:2], HORN, uv, flow=False)
        horn([(.33, .82, 1.02), (.45, 1.22, .72), (.58, 1.52, .15), (.66, 1.80, -.55), (.66, 2.22, -1.15), (.62, 2.50, -1.45)], .165, .075, 22)
        horn([(.52, 1.42, .38), (.66, 1.78, .42), (.74, 2.12, .22), (.74, 2.34, -.02)], .105, .06, 12)

        # ear
        c = curve([flip(q, m) for q in ((.66, .52, .92), (.92, .72, .66), (1.14, .86, .24), (1.26, .92, -.22))], 9); t = np.linspace(0, 1, 9)
        p, N, tri, uv = blade(c, .21 * np.sin(np.pi * np.clip(t * .8 + .2, 0, 1)) + .005, (m * .5, .5, .7), .25); add(p, N, tri, INDIGO, HAIR, uv, flow=False, sway=uv[:, 1] ** 2 * .15)

        # eyebrows: flames swept up and back
        for i in range(9):
            f = i / 8; root = np.array([m * (.20 + .46 * f), .86 + .15 * f, 2.10 - .74 * f]); lock(root, (m * (.25 + .5 * f), 1.0 - .35 * f, -.45 - .7 * f), .42 + .34 * np.sin(f * 3.0) + .12 * R.random(), .085, BONE, CREAM, wave=.12, n=7, sway=.35, face=(m * .8, .1, .5), flow=False)
        for i in range(7):  # the ruff that hides where the snout ends
            f = i / 6; lock((m * (.60 + .05 * f), .30 - .62 * f, 1.36 - .1 * f), (m * .55, .15 - .75 * f, -.8), .75 + .45 * R.random(), .12, BONE, CREAM, wave=.12, n=8, sway=.35, face=(m, .1, .35), flow=False)
        for i in range(12):
            f = i / 11; lock((m * (.72 - .10 * f), .55 - 1.05 * f, .82 - .18 * R.random()), (m * (.62 - .2 * f), .28 - .8 * f, -1), 1.1 + .8 * R.random(), .15, *((BONE, CREAM) if i % 3 else (STEEL, INDIGO)), wave=.18, n=10, sway=.7, face=(m, .15, .3))
        # hair under the jaw and the beard
        for i in range(8):
            f = i / 7; lock((m * (.46 - .22 * f), -.50 - .03 * f, 1.35 + 1.25 * f), (m * .35, -.85, -.75), .45 + .25 * R.random(), .085, BONE, CREAM, wave=.15, n=7, sway=.5, face=(m, 0, .3), flow=False, bone=JAW)
        for i in range(9):
            lock((m * R.uniform(.0, .17), -.58, R.uniform(2.70, 2.98)), (m * R.uniform(-.1, .35), -1, R.uniform(-.65, -.15)), R.uniform(.65, 1.25), .085, BONE, CREAM, wave=.24, turns=1.1, n=9, sway=.9, face=(m * .8, 0, .5), flow=False, bone=JAW)

        for i in range(13):
            f = i / 12; lock((m * (.10 + .30 * min(1, f * 2.2)), .02 - .06 * f, 3.27 - 1.35 * f ** 1.3), (m * (.30 + .45 * f), -.55 + .2 * f, .35 - 1.25 * f), .24 + .24 * R.random(), .055, BONE, CREAM, wave=.14, n=6, sway=.2, face=(m * .7, .3, .5), flow=False)
        for i in range(6):  # a crest between the horns
            lock((m * R.uniform(.02, .30), .98, .95 + .35 * R.random()), (m * R.uniform(.0, .4), .9, -1), R.uniform(.8, 1.5), .12, *((INDIGO, DEEP) if i % 2 else (BONE, CREAM)), wave=.2, n=9, sway=.6, face=(m * .5, 1, .2), flow=False)

        # whiskers: long, banded
        for pts, r0 in (([(.40, .20, 3.10), (.82, .34, 3.42), (1.42, .72, 3.20), (1.92, .96, 2.30), (2.10, .74, 1.10), (2.42, .92, -.3), (2.80, 1.30, -1.7), (2.95, 1.10, -3.0)], .044),
                        ([(.50, -.16, 1.95), (.95, -.42, 2.05), (1.42, -.72, 1.35), (1.62, -.70, .2), (1.90, -.98, -.9), (2.02, -.86, -2.0)], .034)):
            c = curve([flip(q, m) for q in pts], 44); k = np.linspace(0, 1, 44); p, N, t, uv = tube(c, r0 * (1 - k * .75), 6)
            add(p, N, t, BONE, PLAIN, uv, flow=False, sway=uv[:, 1] ** 1.2 * 1.6)
    mirrored(sides)

    # the mane: three rings of locks from behind the horns, streaming down the neck
    for ring, (z, rr, n, l0, l1, w) in enumerate(((.62, .66, 22, 1.7, 2.9, .17), (.25, .66, 26, 2.2, 3.7, .20), (-.35, .60, 22, 2.0, 3.6, .19))):
        for i in range(n):
            a = (i / (n - 1) * 2 - 1) * (2.0 + .35 * ring) + R.uniform(-.08, .08); out = np.array([np.sin(a), np.cos(a), 0])
            col, tip = ((INDIGO, DEEP), (CREAM, BONE), (STEEL, CREAM))[(i + ring) % 3]
            lift = .75 - .18 * ring + R.uniform(-.12, .25)
            lock(out * rr + (0, .20 - .06 * ring, z), out * lift + (0, 0, -1), R.uniform(l0, l1), w * R.uniform(.75, 1.15), col, tip, wave=.24, turns=R.uniform(.8, 1.4), n=12, sway=1.1, face=out + (0, 0, .3), bend=out * -.10)


# ---------------------------------------------------------------- the legs
def legs():
    def field(j):
        S, E, W, toes = j
        def f(p):
            d = ell(p, S, (.42, .52, .55)); d = smin(d, cap(p, S, E, .40, .25), .18); d = smin(d, ell(p, E, (.25, .25, .25)), .1); d = smin(d, cap(p, E, W, .27, .175), .12); d = smin(d, ell(p, W + np.array([0, -.02, .10]), (.27, .19, .28)), .12)
            for a, b, c in toes: d = smin(d, cap(p, a, b, .115, .105), .06); d = smin(d, ell(p, b, (.125, .125, .125)), .05); d = smin(d, cap(p, b, c, .10, .08), .05)
            return d
        return f
    def leg(s0, S, E, W, k, bones):
        S, E, W = (np.array(v, float) for v in (S, E, W)); fw = norm(np.array([.12, -.12, 1])); toes = []
        for a, ln in ((-.75, .50), (-.22, .60), (.32, .60)): d = np.array([np.sin(a), 0, np.cos(a)]); r = W + d * .22 + (0, -.02, .1); toes.append((r, r + d * ln * .6 + (0, .17, 0), r + d * ln + (0, -.04, 0)))
        d = np.array([.35, -.55, -.62]); r = W + (0, -.1, .0); toes.append((r, r + d * .32, r + d * .55 + (0, -.05, .08)))
        p, N, t = mesh(field((S, E, W, toes)), (-.1, -1.75, -1.6), (2.6, .75, 2.1), .062)
        for side, m in enumerate((1, -1)):
            tri = t if m > 0 else t[:, ::-1]
            c = shade(p, lambda q: [(ss(.0, .35, q[:, 0] - 5), DEEP)], INDIGO)
            add(flip(p, m) * k, flip(N, m), tri, c, SKIN, s0=s0, flow=False, bone=bones[side])
            for a, b, c0 in toes:
                d = norm(c0 - b); q = curve([c0 - d * .03, c0 + d * .22 + (0, .05, 0), c0 + d * .42 + (0, -.06, 0), c0 + d * .50 + (0, -.24, 0)], 9)
                P, n, T, uv = tube(flip(q, m), .085 * (1 - np.linspace(0, 1, 9) ** 1.7) + .003, 7); add(P * k, n, T, SAND * (1 - uv[:, 1:2]) + INK * uv[:, 1:2], HORN, uv, s0=s0, flow=False, bone=bones[side])
            for i in range(7):  # flames at the elbow
                lock(flip(E, m) * k + (m * R.uniform(-.05, .12), R.uniform(-.12, .16), -.12), (m * R.uniform(.0, .5), R.uniform(-.4, .5), -1), R.uniform(.7, 1.35), .11, CREAM, BONE, wave=.22, n=9, sway=.8, face=(m, .2, 0), s0=s0, flow=False, bone=bones[side])
    leg(.150, (.62, -.22, 0), (1.20, -.88, -.62), (1.42, -.80, .70), 1.0, (FL, FR))
    leg(.500, (.56, -.18, 0), (1.12, -.80, .48), (1.22, -1.05, -.72), .92, (BL, BR))


body(); fins(); tail(); head(); legs()

# ---------------------------------------------------------------- pack
n0 = 0; T = []
for q in parts: T.append(q['t'] + n0); n0 += len(q['p'])
T = np.concatenate(T); cat = lambda k: np.concatenate([q[k] for q in parts]); P = cat('p')
Q = 32767 / 8.0; assert np.abs(P).max() < 8, np.abs(P).max(); assert n0 < 2 ** 32
# every triangle looks the way its normals do
f = np.cross(P[T[:, 1]] - P[T[:, 0]] - np.stack([0 * T[:, 0], 0 * T[:, 0], (cat('s')[T[:, 1]] - cat('s')[T[:, 0]]) * L], 1), P[T[:, 2]] - P[T[:, 0]] - np.stack([0 * T[:, 0], 0 * T[:, 0], (cat('s')[T[:, 2]] - cat('s')[T[:, 0]]) * L], 1))
bad = (f * cat('n')[T].sum(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]
def enc(a, ty):
    """column by column, each value as the step from the one before, low bytes first then high bytes: gzips to half"""
    a = np.asarray(a).reshape(len(a), -1).astype(ty).astype(np.int64); d = np.diff(a, axis=0, prepend=0).T.ravel().astype(ty.replace('i', 'u'))
    return d.view('u1').reshape(len(d), -1).T.tobytes()


blob = struct.pack('<4sIIf', b'DRG2', n0, T.size, L)
blob += enc(np.round(P * Q), '<i2') + enc(np.round(cat('uv') * 65535).clip(0, 65535), '<u2') + enc(np.round(cat('s') * 65535), '<u2')
blob += enc(np.round(cat('n') * 127), 'i1') + enc(np.round(cat('c').clip(0, 1) * 255), 'u1') + enc(np.stack([cat('k'), cat('b'), (cat('w') * 100).clip(0, 255)], 1), 'u1')
blob += enc(T, '<u4')
open(OUT, 'wb').write(gzip.compress(blob, 9, mtime=0))
print(f'{n0} vertices, {len(T)} triangles, {bad.sum()} turned, {len(blob) / 1e3:.0f} KB -> {os.path.getsize(OUT) / 1e3:.0f} KB')
