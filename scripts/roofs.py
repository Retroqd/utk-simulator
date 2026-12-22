"""Build proper roofs offline, one set of faces per roof level.

Every sloped roof is made from the building's own outline: each wall gets a roof plane that rises
inward, and planes meet in hips, valleys and ridges (a straight skeleton, found by shrinking the
outline and tracking each wall). Narrow wings close up into a ridge, wide ones stop at a flat top.
Parts covered by a taller part of the same building are cut away, so nothing pokes through.

Writes b['rf'] = [{l: level, k: kind, s: slope, o: overhang, f: [faces], c: [flat tops], z: height of flat top,
                   g: [gable ends], d: [dormers], x: [open edges]}]
face vertices are x,y,z triples (z above the top of that level's wall).
Usage: python3 roofs.py campus.json out.json [plot.png]
"""
import json, math, re, sys, random
import numpy as np
from shapely.geometry import Polygon, LineString, MultiLineString, Point, box
from shapely.ops import unary_union, linemerge
from shapely.strtree import STRtree

C = json.load(open(sys.argv[1]))
T = C['terrain']

GLASSY = {'Min H. Kao Electrical Engineering and Computer Science Building', 'Zeanah Engineering Complex', 'Ken and Blaire Mossman Building', 'Hub Knoxville', 'Hilton Knoxville', 'City County Building', 'Knoxville Convention Center', 'Stokely Management Center'}
GREYC = {'Andy Holt Tower', 'Art and Architecture', 'University Commons', 'HPER (Physical Education)', 'Humanities and Social Sciences', 'Student Aquatic Center', 'Allan Jones Intercollegiate Aquatics Center', 'Neyland-Thompson Sports Center', 'Communication and Information Building'}
REDROOF = {'Ayres Hall', 'Austin Peay Hall', 'Stokely Hall', 'Torchbearer Residence Hall', 'Beacon Hall West', 'Beacon Hall East', 'Geier Hall', 'Robinson Hall', 'Poplar Hall', 'Dogwood Hall', 'Magnolia Hall'}
SLATE = {'South College', 'Perkins Hall', 'Ferris Hall', 'Hoskins Library', 'Dabney-Buehler Hall'}


def H(x, y):
    gx = min(max((x - T['x0']) / T['step'], 0), T['nx'] - 1.001)
    gy = min(max((y - T['y0']) / T['step'], 0), T['ny'] - 1.001)
    i, j = int(gx), int(gy)
    fx, fy = gx - i, gy - j
    h, n = T['h'], T['nx']
    a, b, c, d = h[j * n + i], h[j * n + i + 1], h[(j + 1) * n + i], h[(j + 1) * n + i + 1]
    return (a + (b - a) * fx + (c - a) * fy if fx + fy <= 1 else d + (c - d) * (1 - fx) + (b - d) * (1 - fy)) / 10


def style(b):
    n = b.get('n') or ''
    if b.get('st'): return b['st']
    if n == 'John C. Hodges Library': return 'punched'
    if n.startswith('Thompson-Boling'): return 'plain'
    if n in GLASSY: return 'glass'
    if n in GREYC: return 'modern'
    if b['t'] == 1: return 'house'
    if b['t'] == 5: return 'garage'
    if n and b['t'] != 4 and not (b['p'][0] > 420 and b['p'][1] > 650): return 'brick'
    if b['c'] == 2: return 'glass' if b['h'] >= 28 else 'modern'
    if b['c'] == 3: return 'house' if b['t'] == 3 and b['h'] < 14 else 'modern'
    return 'brick'


def P(f):
    g = Polygon(list(zip(f[0::2], f[1::2])))
    return g if g.is_valid else g.buffer(0)


def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [x for x in getattr(g, 'geoms', []) if x.geom_type == 'Polygon']


def biggest(g):
    ps = polys(g)
    return max(ps, key=lambda q: q.area) if ps else None


def tidy(poly, tol):
    """drop jogs smaller than tol, keep corners square"""
    a = poly.buffer(tol, join_style=2, mitre_limit=8).buffer(-2 * tol, join_style=2, mitre_limit=8).buffer(tol, join_style=2, mitre_limit=8)
    a = biggest(a)
    if a is None or abs(a.area - poly.area) > 0.12 * poly.area:
        a = poly
    return Polygon(a.exterior).simplify(0.25)


def ring_edges(poly):
    c = list(poly.exterior.coords)[:-1]
    if Polygon(c).exterior.is_ccw is False:
        c = c[::-1]
    E = []
    for i in range(len(c)):
        a, b = c[i], c[(i + 1) % len(c)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-6: continue
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        E.append((a, b, L, t, (-t[1], t[0])))  # inward normal for ccw
    return E


def intervals(poly, E, d):
    """boundary of the outline shrunk by d, sorted per wall: {edge: [(s0, s1), ...]}"""
    O = poly if d <= 0 else poly.buffer(-d, join_style=2, mitre_limit=12)
    out = {}
    for q in polys(O):
        c = list(q.exterior.coords)
        if not q.exterior.is_ccw: c = c[::-1]
        for a, b in zip(c, c[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 2e-3: continue
            t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
            best = None
            for i, (p, r, l, tt, n) in enumerate(E):
                if t[0] * tt[0] + t[1] * tt[1] < 0.9995: continue
                mx, my = (a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]
                off = abs(mx * n[0] + my * n[1] - d)
                if off > 0.03: continue
                s = mx * tt[0] + my * tt[1]
                gap = max(0, -s, s - l)
                if best is None or gap + off < best[0]: best = (gap + off, i)
            if best is None: continue
            i = best[1]
            p, tt = E[i][0], E[i][3]
            s0 = (a[0] - p[0]) * tt[0] + (a[1] - p[1]) * tt[1]
            s1 = (b[0] - p[0]) * tt[0] + (b[1] - p[1]) * tt[1]
            out.setdefault(i, []).append((s0, s1))
    for v in out.values(): v.sort()
    return out, O.is_empty


def sig(iv):
    return tuple(sorted((k, len(v)) for k, v in iv.items()))


def skeleton(poly, dmax):
    """[(edge index, [(s, d), ...])] roof faces in (along wall, distance from wall) coordinates, and the depth reached"""
    E = ring_edges(poly)
    faces = {}
    d0, eps = 0.0, 1e-3
    iv0, _ = intervals(poly, E, 0.0)
    step = 0.45
    guard = 0
    while d0 < dmax - 1e-6 and guard < 400:
        guard += 1
        d1 = min(dmax, d0 + step)
        iv1, empty = intervals(poly, E, d1)
        if sig(iv1) == sig(iv0) and not empty:
            for i in iv0:
                for (a0, a1), (b0, b1) in zip(iv0[i], iv1[i]):
                    faces.setdefault(i, []).append(((a0, a1, d0), (b0, b1, d1)))
            d0, iv0 = d1, iv1
            continue
        lo, hi = d0, d1
        ivl = iv0
        for _ in range(11):
            m = (lo + hi) / 2
            ivm, em = intervals(poly, E, m)
            if sig(ivm) == sig(iv0) and not em: lo, ivl = m, ivm
            else: hi = m
        if lo > d0:
            for i in iv0:
                for (a0, a1), (b0, b1) in zip(iv0[i], ivl[i]):
                    faces.setdefault(i, []).append(((a0, a1, d0), (b0, b1, lo)))
        ivh, eh = intervals(poly, E, hi)
        d0, iv0 = hi, ivh
        if eh or not ivh: break
    out = []
    for i, tr in faces.items():
        g = unary_union([Polygon([(a0, d) for a0, d in ((A[0], A[2]), (A[1], A[2]), (B[1], B[2]), (B[0], B[2]))]).buffer(0.004, join_style=2) for A, B in tr])
        for q in polys(g):
            q = Polygon(q.exterior).simplify(0.03)
            if q.area > 0.05: out.append((i, [(s, max(0.0, d)) for s, d in list(q.exterior.coords)[:-1]]))
    return E, out, d0


def r2(v): return round(v, 2) + 0.0


rnd = random.Random(5)


def jsrand(seed):
    s = seed * 16807 % 2147483647
    return (s - 1) / 2147483646


from PIL import Image as _I
_ph = _I.open('build/roofs.jpg').convert('RGB')
_KX = math.cos(35.9535 * math.pi / 180) * 111320
_X0, _X1 = (-83.942 + 83.92955) * _KX, (-83.917 + 83.92955) * _KX
_Y0, _Y1 = (35.94184433 - 35.9535) * 110574, (35.96515567 - 35.9535) * 110574


def photo(x, y):
    u = (80 + (x - _X0) / (_X1 - _X0) * 2576) / (2576 + 160)
    v = (80 + (y - _Y0) / (_Y1 - _Y0) * 2402) / (2402 + 160)
    if not (0 <= u < 1 and 0 < v <= 1): return None
    return _ph.getpixel((int(u * _ph.width), min(_ph.height - 1, int((1 - v) * _ph.height))))


def flatcol(poly):
    '''usual colour of a flat roof in the aerial photo, kept within what roofing looks like'''
    q = poly.buffer(-2.0)
    if q.is_empty: q = poly
    x0, y0, x1, y1 = q.bounds
    px = []
    n = 14
    for i in range(n):
        for j in range(n):
            pt = Point(x0 + (x1 - x0) * (i + .5) / n, y0 + (y1 - y0) * (j + .5) / n)
            if q.contains(pt):
                c = photo(pt.x, pt.y)
                if c: px.append(c)
    if len(px) < 4: return None
    m = [sorted(c[k] for c in px)[len(px) // 2] for k in range(3)]
    l = sum(m) / 3
    m = [l + (v - l) * 0.55 for v in m]
    t = min(196, max(84, l))
    return '#%02x%02x%02x' % tuple(int(min(235, max(40, v * t / max(1, l)))) for v in m)
stat = {}
total = 0
plots = []
for bi, b in enumerate(C['buildings']):
    b.pop('rf', None)
    n = b.get('n') or ''
    if b.get('scan') or b.get('uc') or b.get('hide') or (b.get('tier') and not b.get('lv')) or 'Sunsphere' in n:
        continue
    st = style(b)
    fp = biggest(P(b['p']))
    if fp is None or fp.area < 12: continue
    gs = [H(b['p'][i], b['p'][i + 1]) for i in range(0, len(b['p']), 2)]
    gmax, gmin = max(gs), min(gs)
    lv = b.get('lv')
    if b.get('lh') and b['lh'] > gmax + 2.5:
        h = (lv[0][0] if lv else b['lh']) - gmax
    else:
        h = b['h']
        if lv and lv[0][0] <= gmax + 2.5: lv = None
    levels = [(gmax + h, Polygon(fp.exterior))]
    for l in (lv or [])[1:]:
        g = biggest(P(l[1]))
        if g is not None and g.area > 4: levels.append((max(l[0], gmax + 2.5), Polygon(g.exterior)))
    lib = 'Library' in n
    church = b['t'] == 6 or bool(re.search(r'Church|Cathedral|Chapel', n))
    red = n in REDROOF or b.get('rr')
    sl = n in SLATE or b.get('sl')
    kind0 = None
    if b.get('base'): kind0 = 'flat'
    elif b.get('cren'): kind0 = 'cren'
    elif b.get('roof'): kind0 = 'pitch'
    elif church: kind0 = 'pitch'
    elif red: kind0 = 'red'
    elif sl: kind0 = 'slate'
    elif b.get('flat') or b.get('chain') or lib or b.get('base') or b['t'] == 5 or st == 'garage' or b.get('holes') or b.get('sutower'): kind0 = 'flat'
    else:
        rk = jsrand(bi * 13 + 5)
        if st in ('glass', 'modern'): kind0 = 'pent'
        elif st in ('brick', 'house'): kind0 = 'mslate' if rk < 0.55 else 'mcopper'
        else: kind0 = 'mslate' if rk < 0.5 else 'pent'
    out = []
    holes = [P(q) for q in b.get('holes') or []]
    for li, (yt, L) in enumerate(levels):
        hi = [q for (y, q) in levels if y > yt + 0.05 and q.intersects(L)]
        U = unary_union(hi).buffer(0) if hi else None
        expo = L.difference(U) if U is not None else L
        if holes and li == 0: expo = expo.difference(unary_union(holes))
        if expo.area < 3: continue
        ent = {'l': li}
        kind = kind0
        if li and L.area < 90: kind = 'flat'  # little roof-top rooms
        if (yt - gmin) < 4.2 and kind in ('mslate', 'mcopper', 'pent'): kind = 'flat'
        # outline that is open to the air (gets the eave, cornice or parapet)
        ex = L.exterior
        if U is not None:
            ex = ex.difference(U.buffer(0.12, join_style=2))
        segs = []
        if not ex.is_empty:
            if ex.geom_type == 'MultiLineString': ex = linemerge(ex)
            for s in (ex.geoms if hasattr(ex, 'geoms') else [ex]):
                if s.length > 0.8:
                    c = list(s.coords)
                    segs.append((c, abs(c[0][0] - c[-1][0]) + abs(c[0][1] - c[-1][1]) < 0.02))
        ent['x'] = [([1] if cl else [0]) + [r2(v) for q in (c[:-1] if cl else c) for v in q] for c, cl in segs]
        inr = 0
        lo_, hi_ = 0.0, 60.0
        for _ in range(12):
            m = (lo_ + hi_) / 2
            if L.buffer(-m, join_style=2).is_empty: hi_ = m
            else: lo_ = m
        inr = lo_
        # flat top units need the free area
        faces, caps, gab, dorm = [], [], [], []
        slope = depth = 0
        ov = 0.0
        if kind == 'pitch':
            cx, cy, ang, RL, RW = b.get('roof') or (0, 0, 0, 2 * inr, 2 * inr)
            rh = b.get('rh') or min(RW * .42, 6) * (1.6 if b['t'] == 6 else 1)
            slope = max(0.22, min(1.9, rh / max(1.0, RW / 2)))
            if st == 'house' and not b.get('rh'): slope = max(slope, 0.62)
            if church: slope = max(slope, 0.9)
            big = L.area > 900 and not church
            ov = 0.45 if not big else 0.6
            depth = 99 if inr * slope < 11 else 11 / slope
            if big and inr > 11: slope = min(slope, 0.45)
        elif kind in ('red', 'slate'):
            slope = 0.72 if kind == 'red' else 0.85
            ov = 0.6
            depth = 99 if inr <= 8.5 else 5.0
        elif kind in ('mslate', 'mcopper'):
            slope = 0.85 if kind == 'mslate' else 0.75
            ov = 0.55
            depth = 99 if inr <= 6.8 else 3.6
        if slope and ov:
            base = tidy(L, 0.9 if L.area > 250 else 0.55)
            Eo = base.buffer(ov, join_style=2, mitre_limit=5)
            Eo = biggest(Eo)
            Eo = Polygon(Eo.exterior)
            try:
                E, fc, got = skeleton(Eo, min(depth + ov, 60))
            except Exception as e:
                fc = None
            if fc:
                full = depth > 90
                cut = None
                if U is not None:
                    cut = unary_union([U, U.buffer(ov + 0.06, join_style=2).difference(L)]).buffer(0)
                # gable ends
                gable = kind == 'pitch' and (b.get('gr') or (st == 'house' and rnd.random() < 0.65) or church)
                for attempt in (0, 1):
                    moved, keep, gab = {}, [], []
                    for (i, ring) in fc:
                        a, bb, LL, t, nn = E[i]
                        tri = None
                        if gable and full and len(ring) in (3, 4):
                            top = max(ring, key=lambda q: q[1])
                            lows = [q for q in ring if q[1] < 0.05]
                            tops = [q for q in ring if q[1] > top[1] - 0.12]
                            if len(lows) == 2 and abs(tops[0][0] - tops[-1][0]) < 0.15 and top[1] > 1.4 and LL > 3.2:
                                tri = top
                        if tri:
                            wx, wy = a[0] + t[0] * tri[0] + nn[0] * tri[1], a[1] + t[1] * tri[0] + nn[1] * tri[1]
                            moved[(wx, wy)] = (a[0] + t[0] * tri[0], a[1] + t[1] * tri[0], tri[1])
                            A = (a[0] + t[0] * ov + nn[0] * ov, a[1] + t[1] * ov + nn[1] * ov)
                            Bq = (bb[0] - t[0] * ov + nn[0] * ov, bb[1] - t[1] * ov + nn[1] * ov)
                            gab.append([r2(A[0]), r2(A[1]), r2(Bq[0]), r2(Bq[1]), r2((tri[1] - ov) * slope), r2(tri[0] - ov)])
                        else:
                            keep.append((i, ring))
                    bad = False
                    if moved:
                        for (i, ring) in keep:
                            a, bb, LL, t, nn = E[i]
                            pts, hit = [], 0
                            for s_, d in ring:
                                x, y = a[0] + t[0] * s_ + nn[0] * d, a[1] + t[1] * s_ + nn[1] * d
                                for (mx, my), (tx, ty, td) in moved.items():
                                    if abs(mx - x) + abs(my - y) < 0.12:
                                        # the ridge must run square to the gable, or the face would twist
                                        dd = (tx - a[0]) * nn[0] + (ty - a[1]) * nn[1]
                                        if abs(dd - d) > 0.12: bad = True
                                        x, y = tx, ty; hit += 1
                                pts.append((x, y))
                            if hit and not Polygon(pts).is_valid: bad = True
                    if not bad: break
                    gable = False
                for (i, ring) in keep:
                    a, bb, LL, t, nn = E[i]
                    pts = []
                    for s, d in ring:
                        x, y = a[0] + t[0] * s + nn[0] * d, a[1] + t[1] * s + nn[1] * d
                        for (mx, my), (tx, ty, td) in moved.items():
                            if abs(mx - x) + abs(my - y) < 0.12: x, y = tx, ty
                        pts.append((x, y))
                    pg = Polygon(pts)
                    if not pg.is_valid: pg = pg.buffer(0)
                    if cut is not None: pg = pg.difference(cut)
                    for q in polys(pg):
                        if q.interiors:  # split so every face is a simple ring
                            x0, y0, x1, y1 = q.bounds
                            m = q.interiors[0].centroid
                            parts = polys(q.intersection(box(x0 - 1, y0 - 1, m.x, y1 + 1))) + polys(q.intersection(box(m.x, y0 - 1, x1 + 1, y1 + 1)))
                        else: parts = [q]
                        for z in parts:
                            z = Polygon(z.exterior).simplify(0.02)
                            if z.area < 0.08: continue
                            fl = []
                            for x, y in list(z.exterior.coords)[:-1]:
                                dd = (x - a[0]) * nn[0] + (y - a[1]) * nn[1]
                                fl += [r2(x), r2(y), r2((dd - ov) * slope)]
                            faces.append(fl)
                    # dormers sit over the wall line, clear of the hips
                    want = b.get('dm') or (kind in ('mslate', 'slate', 'red') and 260 < L.area < 5200 and re.search(r'Hall|Library|College|House|Apartments|Center for|Building', n) and b['t'] != 4 and fp.centroid.x < 560 and st in ('brick', 'stucco'))
                    span = LL - 2 * ov
                    top = max(d for s, d in ring)
                    if want and span > 9 and top > 2.6:
                        gapd = 7.5 if b.get('dm') else 6.6
                        m = min(top, 4.2) + 1.0
                        cnt = int((span - 2 * m) // gapd) + 1 if span > 2 * m else 0
                        for q in range(cnt):
                            u = ov + span / 2 + (q - (cnt - 1) / 2) * gapd
                            x, y = a[0] + t[0] * u + nn[0] * ov, a[1] + t[1] * u + nn[1] * ov
                            if cut is not None and cut.buffer(1.4).contains(Point(x + nn[0] * 2, y + nn[1] * 2)): continue
                            dorm.append([r2(x), r2(y), round(-nn[0], 3), round(-nn[1], 3)])
                if not full:
                    top = Eo.buffer(-(depth + ov), join_style=2, mitre_limit=12)
                    if cut is not None: top = top.difference(cut)
                    for q in polys(top):
                        if q.area > 1:
                            q = q.simplify(0.02)
                            caps.append([[r2(v) for p in list(q.exterior.coords)[:-1] for v in p]] + [[r2(v) for p in list(h.coords)[:-1] for v in p] for h in q.interiors if Polygon(h).area > 0.5])
        if faces:
            ent.pop('x', None)
            ent.update(k=kind, s=round(slope, 3), o=ov, f=faces)
            if caps: ent.update(c=caps, z=r2(depth * slope))
            if gab: ent['g'] = gab
            if dorm: ent['d'] = dorm
        else:
            ent['k'] = 'cren' if kind == 'cren' else 'flat'
            flat = []
            for q in polys(expo.buffer(0)):
                if q.area > 1.5:
                    flat.append([[r2(v) for p in list(q.exterior.coords)[:-1] for v in p]] + [[r2(v) for p in list(h.coords)[:-1] for v in p] for h in q.interiors if Polygon(h).area > 0.5])
            ent['c'] = flat
            ent['z'] = 0
        # penthouse and machinery spots on what is left flat
        if ent.get('c'):
            fc_ = flatcol(max((Polygon(list(zip(r[0][0::2], r[0][1::2]))) for r in ent['c']), key=lambda q: q.area))
            if fc_: ent['q'] = fc_
            free = []
            for ring in ent['c']:
                q = Polygon(list(zip(ring[0][0::2], ring[0][1::2])), [list(zip(h[0::2], h[1::2])) for h in ring[1:]])
                free.append(q)
            F = max(free, key=lambda q: q.area)
            A = F.area
            if kind == 'pent' and A > 220 and li == max(range(len(levels)), key=lambda q: levels[q][0]):
                m = max(3.0, min(7.0, 0.2 * math.sqrt(A)))
                q = biggest(F.buffer(-m, join_style=2))
                if q is not None and q.area > 40:
                    q = Polygon(q.exterior)
                    if q.area > 520:  # keep it to a sensible size
                        mr = q.minimum_rotated_rectangle
                        c = list(mr.exterior.coords)
                        e1, e2 = math.dist(c[0], c[1]), math.dist(c[1], c[2])
                        from shapely.affinity import scale, rotate
                        an = math.degrees(math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]))
                        o = mr.centroid
                        w = rotate(q, -an, origin=o)
                        w = scale(w, min(1, 30 / e1), min(1, 16 / e2), origin=o)
                        q = biggest(rotate(w, an, origin=o).intersection(q))
                    q = q.simplify(0.8)
                    ent['p'] = [r2(v) for pt in list(q.exterior.coords)[:-1] for v in pt]
                    F = F.difference(q.buffer(1.5, join_style=2))
                    F = biggest(F)
            if F is not None and A > 160 and b['t'] != 5 and st != 'garage':
                mr = F.minimum_rotated_rectangle
                c = list(mr.exterior.coords)
                k = 0 if math.dist(c[0], c[1]) > math.dist(c[1], c[2]) else 1
                an = math.atan2(c[k + 1][1] - c[k][1], c[k + 1][0] - c[k][0])
                units, tries = [], 0
                want = min(9, 1 + int(A / 420))
                IN = F.buffer(-2.6)
                while len(units) < want and tries < 60 and not IN.is_empty:
                    tries += 1
                    x0, y0, x1, y1 = IN.bounds
                    pt = Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
                    if not IN.contains(pt) or any(math.hypot(pt.x - q[0], pt.y - q[1]) < 5.5 for q in units): continue
                    units.append([r2(pt.x), r2(pt.y), round(an, 2), rnd.choice([0, 0, 1, 1, 2, 3])])
                if units: ent['u'] = units
        ox, oy = b['p'][0], b['p'][1]
        X = lambda v: int(round((v - ox) * 100))
        Y = lambda v: int(round((v - oy) * 100))
        pr = lambda f: [X(v) if i % 2 == 0 else Y(v) for i, v in enumerate(f)]
        if 'x' in ent: ent['x'] = [[q[0]] + pr(q[1:]) for q in ent['x']]
        if 'f' in ent: ent['f'] = [[X(v) if i % 3 == 0 else Y(v) if i % 3 == 1 else int(round(v * 100)) for i, v in enumerate(f)] for f in ent['f']]
        if 'c' in ent: ent['c'] = [[pr(r) for r in c] for c in ent['c']]
        if 'p' in ent: ent['p'] = pr(ent['p'])
        if 'g' in ent: ent['g'] = [pr(g[:4]) + [int(round(v * 100)) for v in g[4:]] for g in ent['g']]
        if 'd' in ent: ent['d'] = [pr(q[:2]) + [int(round(q[2] * 1000)), int(round(q[3] * 1000))] for q in ent['d']]
        if 'u' in ent: ent['u'] = [pr(q[:2]) + [int(round(q[2] * 100)), q[3]] for q in ent['u']]
        stat[ent['k']] = stat.get(ent['k'], 0) + 1
        total += len(ent.get('f', []))
        out.append(ent)
    b['rf'] = out
    if out: plots.append(b)

print(stat, 'faces', total, 'gables', sum(len(e.get('g', [])) for b in C['buildings'] for e in b.get('rf', [])), 'dormers', sum(len(e.get('d', [])) for b in C['buildings'] for e in b.get('rf', [])))
s = json.dumps(C, separators=(',', ':'))
open(sys.argv[2], 'w').write(s)
print('bytes', len(s))

if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    sel = [b for b in plots if any(e.get('f') for e in b['rf'])]
    sel.sort(key=lambda b: -P(b['p']).area)
    sel = sel[:60] + sel[-60::3]
    W, cols = 200, 12
    rows = -(-len(sel) // cols)
    im = Image.new('RGB', (W * cols, W * rows), 'white')
    d = ImageDraw.Draw(im)
    for k, b in enumerate(sel):
        ox, oy = (k % cols) * W, (k // cols) * W
        p = b['p']; xs = p[0::2]; ys = p[1::2]
        dq = lambda f, k: [p[i % k] + v / 100 if i % k < 2 else v / 100 for i, v in enumerate(f)]
        S = (W - 26) / max(max(xs) - min(xs), max(ys) - min(ys))
        TT = lambda pts: [(ox + 13 + (x - min(xs)) * S, oy + 18 + (max(ys) - y) * S) for x, y in pts]
        d.polygon(TT(list(zip(xs, ys))), fill='#eee', outline='#999')
        for e in b['rf']:
            for c in [[dq(r, 2) for r in c] for c in e.get('c', [])]:
                d.polygon(TT(list(zip(c[0][0::2], c[0][1::2]))), fill='#cfd6dd', outline='#889')
            for f in [dq(f, 3) for f in e.get('f', [])]:
                pts = [(f[i], f[i + 1], f[i + 2]) for i in range(0, len(f), 3)]
                # shade by facing
                import itertools
                nx = ny = nz = 0
                for (x0, y0, z0), (x1, y1, z1) in zip(pts, pts[1:] + pts[:1]):
                    nx += (y0 - y1) * (z0 + z1); ny += (z0 - z1) * (x0 + x1); nz += (x0 - x1) * (y0 + y1)
                l = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
                v = max(0.15, (nx * -0.5 + ny * 0.5 + abs(nz) * 0.7) / l)
                g = int(70 + 170 * min(1, v))
                d.polygon(TT([(x, y) for x, y, z in pts]), fill=(g, int(g * .72), int(g * .6)), outline='#402010')
            for g in [dq(g[:4], 2) for g in e.get('g', [])]: d.line(TT([(g[0], g[1]), (g[2], g[3])]), fill='#0040ff', width=2)
            for q in [dq(q[:2], 2) for q in e.get('d', [])]:
                (x, y), = TT([(q[0], q[1])]); d.ellipse((x - 2, y - 2, x + 2, y + 2), fill='#00a030')
        d.text((ox + 3, oy + 2), (b.get('n') or 'unnamed')[:30], fill='black')
    im.save(sys.argv[3])
