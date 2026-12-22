"""Work out where each building's entrances are.

OpenStreetMap footpaths usually end at a building's door, so every path that runs up to a wall
becomes an entrance. Buildings with no path get one door on the side facing the nearest
walkway or street. The biggest, clearest one is the main entrance.

Writes b['dr'] = [[x, y, nx, ny, kind, width, main], ...]   (n = outward wall normal)
kinds: P  gabled brick bay with a stone arch (the look of UT's newer halls)
       T  the same bay with a battlement top (the old Hill buildings)
       A  stone pointed arch set on the wall
       M  modern glass entrance with a canopy
       B  plain double door with a small canopy
       H  house front door        C  church doors
       G  garage vehicle opening  S  steel service door
Usage: python3 doors.py campus.json out.json [plot.png]
"""
import json, math, sys
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree

C = json.load(open(sys.argv[1]))
RN = C['rn']
FOOT = {'footway', 'path', 'steps', 'pedestrian', 'cycleway'}
B = C['buildings']

polys = []
for b in B:
    g = Polygon(list(zip(b['p'][0::2], b['p'][1::2])))
    polys.append(g if g.is_valid else g.buffer(0))
tree = STRtree(polys)

ends, lines, lkind = [], [], []
seen = {}
for r in C['roads']:
    f = r[1]
    cls = RN[r[0]]
    if len(f) < 4:
        continue
    pts = list(zip(f[0::2], f[1::2]))
    lines.append(LineString(pts)); lkind.append((cls, r[3] if len(r) > 3 else None, bool(r[2]) if len(r) > 2 else False))
    for p in pts:
        k = (round(p[0], 1), round(p[1], 1)); seen[k] = seen.get(k, 0) + 1
    if cls in FOOT and not (len(r) > 2 and r[2]):
        ends.append((pts[0], pts[1], cls)); ends.append((pts[-1], pts[-2], cls))
ltree = STRtree(lines)

SKIPN = ('Neyland Stadium', 'Thompson-Boling', 'Sunsphere')
# main doors whose look is known
KIND = {'Hoskins Library': 'A', 'Haslam Business Building': 'P'}
CAMPUS_X = 520  # downtown lies east of this

BRICKP = ('Hall', 'Building', 'Center', 'Complex', 'Union', 'Library', 'College', 'Laboratory')


def edges(p):
    n = len(p) // 2
    a = 0
    for i in range(n):
        j = (i + 1) % n
        a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]
    s = 1 if a > 0 else -1
    out = []
    for i in range(n):
        j = (i + 1) % n
        ax, ay, bx, by = p[2 * i], p[2 * i + 1], p[2 * j], p[2 * j + 1]
        L = math.hypot(bx - ax, by - ay)
        if L < 0.05:
            continue
        tx, ty = (bx - ax) / L, (by - ay) / L
        out.append((ax, ay, bx, by, L, ty * s, -tx * s, i))  # outward normal
    return out


def clear(x, y, nx, ny, own, far=30):
    """free distance in front of a wall point"""
    ray = LineString([(x + nx * 0.4, y + ny * 0.4), (x + nx * far, y + ny * far)])
    d = far
    for k in tree.query(ray):
        k = int(k)
        if k == own or B[k].get('base') or polys[k].is_empty or (B[own].get('base') and B[k].get('n') == B[own].get('n')):
            continue
        if polys[k].equals_exact(polys[own], 0.5):
            continue
        q = polys[k].intersection(ray)
        if not q.is_empty:
            d = min(d, Point(x, y).distance(q))
    q = polys[own].intersection(ray)
    if not q.is_empty:
        d = min(d, Point(x, y).distance(q))
    return d


def place(x, y, E, want):
    """nearest spot on a wall long enough for a door of width `want`"""
    best = None
    for (ax, ay, bx, by, L, nx, ny, i) in E:
        if L < want + 0.5:
            continue
        t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (L * L)
        m = (want / 2 + 0.25) / L
        t = max(m, min(1 - m, t))
        qx, qy = ax + (bx - ax) * t, ay + (by - ay) * t
        d = math.hypot(qx - x, qy - y)
        if best is None or d < best[0]:
            best = (d, qx, qy, nx, ny, L, t, i)
    return best


def nearest_way(x, y, rad=60, foot=True):
    best = (rad, None)
    pt = Point(x, y)
    for k in ltree.query(pt.buffer(rad)):
        k = int(k)
        cls, name, br = lkind[k]
        if br:
            continue
        d = lines[k].distance(pt)
        d2 = d if cls in FOOT else d + 2 if name else d + 6
        if d2 < best[0]:
            best = (d2, k)
    return best


stat = {}
allpts = []
for bi, b in enumerate(B):
    b.pop('dr', None)
    n = b.get('n') or ''
    fp = polys[bi]
    if b.get('scan') or b.get('uc') or b.get('hide') or b.get('zb') or b.get('zbr') or b.get('sutower') or fp.is_empty or any(s in n for s in SKIPN):
        continue
    A = fp.area
    st = b.get('st'); t = b.get('t')
    house = st == 'house' or t == 1
    E = edges(b['p'])
    x0, y0, x1, y1 = fp.bounds
    c0 = fp.centroid
    want = 1.2 if house else 2.4 if A < 220 else 3.2
    cand = []
    # 1. paths that end at this building
    if not house:
        for (p, q, cls) in ends:
            if p[0] < x0 - 8 or p[0] > x1 + 8 or p[1] < y0 - 8 or p[1] > y1 + 8:
                continue
            P0 = Point(p)
            d = fp.exterior.distance(P0) if fp.geom_type == 'Polygon' else fp.distance(P0)
            inside = fp.contains(P0)
            if (not inside and d > 6.5) or (inside and d > 14):
                continue
            pl = place(p[0], p[1], E, want)
            if not pl or pl[0] > (15 if inside else 7.5):
                continue
            _, qx, qy, nx, ny, L, tt, i = pl
            dx, dy = p[0] - q[0], p[1] - q[1]
            l = math.hypot(dx, dy) or 1
            toward = -(dx * nx + dy * ny) / l
            dangling = seen.get((round(p[0], 1), round(p[1], 1)), 0) <= 1
            if not inside and d > 2.0 and (toward < 0.25 or not dangling):
                continue
            if clear(qx, qy, nx, ny, bi) < 4:
                continue
            cand.append([6 - min(d, 6) + (2 if dangling else 0) + toward * 2 + (1.5 if cls == 'steps' else 0), qx, qy, nx, ny, L, i])
    cand.sort(key=lambda c: -c[0])
    keep = []
    gap = 9 if A > 600 else 5
    for c in cand:
        if all(math.hypot(c[1] - k[1], c[2] - k[2]) > gap for k in keep):
            keep.append(c)
        if len(keep) >= (6 if A > 4000 else 4 if A > 1500 else 3 if A > 500 else 2):
            break
    # 2. nothing found: the wall facing the nearest walkway or street
    if not keep:
        best = None
        if b.get('porch') is not None:
            for e in E:
                if e[7] == b['porch']:
                    best = (99, (e[0] + e[2]) / 2, (e[1] + e[3]) / 2, e[5], e[6], e[4], e[7])
        if best is None:
            for (ax, ay, bx, by, L, nx, ny, i) in E:
                if L < want + 0.5:
                    continue
                mx, my = (ax + bx) / 2, (ay + by) / 2
                fr = clear(mx, my, nx, ny, bi)
                if fr < 2.5:
                    continue
                d, k = nearest_way(mx + nx * 2, my + ny * 2)
                back = nearest_way(mx - nx * 6, my - ny * 6)[0]
                s = min(L, 16) * 0.35 - d * 0.45 + min(fr, 20) * 0.12 + (2 if back > d else -2)
                if best is None or s > best[0]:
                    best = (s, mx, my, nx, ny, L, i)
        if best is None:
            continue
        keep = [list(best)]
    # main entrance: long wall, open space in front, close to the middle of the building
    def prom(k):
        _, x, y, nx, ny, L, i = k
        fr = clear(x, y, nx, ny, bi)
        cen = abs((x - c0.x) * -ny + (y - c0.y) * nx)
        hgt = k[0]
        return min(L, 32) * 0.35 + min(fr, 30) * 0.18 - cen * 0.06 + hgt * 0.35
    keep.sort(key=lambda k: -prom(k))
    wh = b['h'] if not b.get('lh') else max(b['h'], 0)
    campus = bool(n) and c0.x < CAMPUS_X + 60 and t != 4 and (any(w in n for w in BRICKP)) and 'Parking' not in n and 'Garage' not in n
    wc = b.get('wc') or ''
    red = False
    if wc.startswith('#') and len(wc) == 7:
        rr, gg, bb = int(wc[1:3], 16), int(wc[3:5], 16), int(wc[5:7], 16)
        red = rr > gg * 1.35 and rr > bb * 1.5
    out = []
    for q, k in enumerate(keep):
        _, x, y, nx, ny, L, i = k
        main = q == 0
        if house:
            kind, w = 'H', 1.0
        elif t == 5 or st == 'garage':
            kind, w = 'S', 1.8
        elif t == 6 or 'Church' in n or 'Cathedral' in n or 'Chapel' in n:
            kind, w = ('C', 2.6 if main else 1.8)
        elif st == 'shop':
            if b.get('aw') or b.get('chain'):
                continue
            kind, w = 'B', 1.9
        elif st in ('glass', 'modern') or (st is None and b.get('c') == 2):
            kind, w = ('M', 4.6 if A > 700 else 3.0)
        elif st == 'plain':
            kind, w = ('M', 3.4) if main and n else ('S', 1.8)
        elif st == 'punched':
            kind, w = ('M', 4.2 if A > 700 else 3.0) if main else ('B', 1.9)
        elif campus or (st == 'stucco'):
            if 'Library' in n:
                kind, w = 'A' if 'Hoskins' in n else 'M', 3.0
            elif main and L >= 9.0 and A > 420:
                kind, w = ('T' if b.get('cren') else 'P'), min(10.4, max(7.4, L - 1.2))
            else:
                kind, w = 'A', 3.0
        else:
            kind, w = 'B', 1.9
        if main and n in KIND and L > 4: kind = KIND[n]; w = 3.0 if kind == 'A' else min(10.4, max(7.4, L - 1.2))
        if w > L - 0.4:
            w = max(1.0, L - 0.5)
            if kind in 'PT' and w < 7:
                kind = 'A'; w = min(3.0, L - 0.4)
        # keep the whole bay on its wall
        for (ax, ay, bx, by, EL, enx, eny, ei) in E:
            if ei == i:
                s = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / EL
                h = w / 2 + (0.45 if kind in 'PT' else 0.2)
                s = EL / 2 if EL < 2 * h else max(h, min(EL - h, s))
                # a bay that would sit almost in the middle goes exactly in the middle
                if kind in 'PT' and abs(s - EL / 2) < EL * 0.16:
                    s = EL / 2
                x, y = ax + (bx - ax) * s / EL, ay + (by - ay) * s / EL
        if kind in 'PT':
            # a projecting bay must not stand on a street or across a sidewalk that runs along the wall
            tx, ty = -ny, nx
            pad = Polygon([(x + tx * s1 + nx * o1, y + ty * s1 + ny * o1) for s1, o1 in ((-w / 2, 0.3), (w / 2, 0.3), (w / 2, 2.6), (-w / 2, 2.6))])
            for k in ltree.query(pad.buffer(8)):
                k = int(k)
                cls, nm, br = lkind[k]
                if br: continue
                if cls not in FOOT:
                    if lines[k].distance(pad) < C['rw'][RN.index(cls)] / 2 + 0.3: kind = 'A'
                else:
                    seg = lines[k].intersection(pad)
                    if not seg.is_empty and seg.length > 0.55 * w and lines[k].length > 60: kind = 'A'
            if kind == 'A': w = 3.0
        if any(math.hypot(x - o[0], y - o[1]) < (w + o[5]) / 2 + 1.2 for o in out):
            continue
        out.append([round(x, 2), round(y, 2), round(nx, 4), round(ny, 4), kind, round(w, 2), 1 if main else 0])
        stat[kind] = stat.get(kind, 0) + 1
        allpts.append((x, y, nx, ny, kind))
    # garages: a wide opening where a driveway reaches the building
    if (t == 5 or st == 'garage') and A > 500:
        best = None
        for k in ltree.query(fp.buffer(9)):
            k = int(k)
            cls, nm, br = lkind[k]
            if cls != 'service' and cls not in ('residential', 'unclassified', 'tertiary'):
                continue
            for p in (lines[k].coords[0], lines[k].coords[-1]):
                d = fp.distance(Point(p))
                if d < 9 and (best is None or d + (4 if cls != 'service' else 0) < best[0]):
                    pl = place(p[0], p[1], E, 7.0)
                    if pl and clear(pl[1], pl[2], pl[3], pl[4], bi) > 6:
                        best = (d + (4 if cls != 'service' else 0), pl)
        if best is None:
            for (ax, ay, bx, by, L, nx, ny, i) in E:
                if L < 9:
                    continue
                mx, my = (ax + bx) / 2, (ay + by) / 2
                d, k = nearest_way(mx, my, 40)
                if clear(mx, my, nx, ny, bi) > 7 and (best is None or d < best[0]):
                    best = (d, (0, mx, my, nx, ny, L, .5, i))
        if best:
            _, x, y, nx, ny, L, tt, i = best[1]
            out = [o for o in out if math.hypot(o[0] - x, o[1] - y) > 6.5]
            out.insert(0, [round(x, 2), round(y, 2), round(nx, 4), round(ny, 4), 'G', 7.0, 1])
            stat['G'] = stat.get('G', 0) + 1
            allpts.append((x, y, nx, ny, 'G'))
    if out:
        b['dr'] = out

print(stat, 'buildings with doors', sum(1 for b in B if b.get('dr')), 'without', sum(1 for b in B if not b.get('dr')))
print('campus portals:', sorted(set(b['n'] for b in B if b.get('n') and any(d[4] in 'PT' for d in b.get('dr', [])))))
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))

if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    X0, Y0, X1, Y1 = -720, -420, 720, 760
    S = 2.0
    im = Image.new('RGB', (int((X1 - X0) * S), int((Y1 - Y0) * S)), '#eef1e6')
    d = ImageDraw.Draw(im)
    T = lambda a: [((a[i] - X0) * S, (Y1 - a[i + 1]) * S) for i in range(0, len(a), 2)]
    for r in C['roads']:
        cls = RN[r[0]]
        d.line(T(r[1]), fill='#b9b2a0' if cls in FOOT else '#9aa3ad', width=2 if cls in FOOT else max(2, int(C['rw'][r[0]] * S)))
    for b in B:
        d.polygon(T(b['p']), fill='#d9a889' if b.get('n') else '#cfcac2', outline='#5a4a40')
    col = {'P': '#d40000', 'T': '#8b00c8', 'A': '#ff7a00', 'M': '#0060ff', 'B': '#008060', 'H': '#444444', 'C': '#c800a0', 'G': '#ffd000', 'S': '#777777'}
    for x, y, nx, ny, k in allpts:
        px, py = (x - X0) * S, (Y1 - y) * S
        d.line((px, py, px + nx * 12, py - ny * 12), fill=col[k], width=3)
        d.ellipse((px - 4, py - 4, px + 4, py + 4), fill=col[k])
    im.save(sys.argv[3])
