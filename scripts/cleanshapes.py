"""Clean up "chopped" buildings.

The roof levels in campus.json come from the 2016 LiDAR scan, so their outlines cut across
corners and wander along walls. Here every level is squared up:
  * thin slivers between a level and the wall below it are filled, so level edges sit on the walls
  * what is left is snapped to the building's own wall directions
  * small roof-top levels become clean penthouses set back from the edge
Libraries keep their original stepped look, and hand-made buildings are skipped.

Usage: python3 cleanshapes.py campus.json out.json [plot.png]
"""
import json, math, sys
from shapely.geometry import Polygon, MultiPolygon, box, LineString
from shapely.affinity import rotate
from shapely.ops import unary_union, polygonize

C = json.load(open(sys.argv[1]))
SKIP = ('Library', 'Thompson-Boling', 'Ayres', 'Neyland Stadium', 'Strong Hall', 'Sunsphere')


def P(f):
    g = Polygon(list(zip(f[0::2], f[1::2])))
    return g if g.is_valid else g.buffer(0)


def biggest(g):
    if g.is_empty:
        return None
    if g.geom_type == 'Polygon':
        return g
    ps = [x for x in getattr(g, 'geoms', []) if x.geom_type == 'Polygon' and x.area > 0]
    return max(ps, key=lambda q: q.area) if ps else None


def polys(g):
    if g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [x for x in g.geoms if x.geom_type == 'Polygon']


def flat(g):
    return [round(v, 2) for xy in list(g.exterior.coords)[:-1] for v in xy]


def main_angle(fp):
    """dominant wall direction (radians, mod 90 deg) weighted by wall length, and how much of the outline follows it"""
    c = list(fp.exterior.coords)
    segs = [(math.hypot(b[0] - a[0], b[1] - a[1]), math.atan2(b[1] - a[1], b[0] - a[0])) for a, b in zip(c, c[1:])]
    segs = [s for s in segs if s[0] > 0.3]
    best = (0, 0)
    for L, a in segs:
        a0 = a % (math.pi / 2)
        w = sum(l for l, q in segs if min((q - a0) % (math.pi / 2), (a0 - q) % (math.pi / 2)) < math.radians(4))
        if w > best[0]:
            best = (w, a0)
    # refine
    num = den = 0
    for l, q in segs:
        d = (q - best[1] + math.pi / 4) % (math.pi / 2) - math.pi / 4
        if abs(d) < math.radians(4):
            num += d * l
            den += l
    a = best[1] + (num / den if den else 0)
    return a, best[0] / sum(l for l, _ in segs)


def rectilinear(g, anchors_x, anchors_y, cell=1.0, tol=2.6):
    """g is axis aligned-ish (already rotated). Rasterise, trace, then snap edges to wall lines."""
    x0, y0, x1, y1 = g.bounds
    xs = sorted(set([x0, x1] + [x0 + i * cell for i in range(int((x1 - x0) / cell) + 1)]))
    ys = sorted(set([y0, y1] + [y0 + i * cell for i in range(int((y1 - y0) / cell) + 1)]))
    cells = []
    for a, b in zip(xs, xs[1:]):
        col = g.intersection(box(a, y0, b, y1))
        if col.is_empty or b - a < 1e-6:
            continue
        for c, d in zip(ys, ys[1:]):
            if d - c < 1e-6:
                continue
            q = box(a, c, b, d)
            if col.intersection(q).area > 0.5 * q.area:
                cells.append(q)
    if not cells:
        return None
    r = unary_union(cells).buffer(0)
    r = r.buffer(1.6, join_style=2).buffer(-3.2, join_style=2).buffer(1.6, join_style=2)
    out = []
    for poly in polys(r):
        poly = Polygon(poly.exterior).simplify(0.01)
        s = snap(poly, anchors_x, anchors_y, tol)
        if s is not None:
            out.append(s)
    return unary_union(out) if out else None


def cluster(vals, anchors, tol):
    """vals: [(coord, weight)] -> dict coord -> snapped coord"""
    res = {}
    rest = []
    for v, w in vals:
        near = [a for a in anchors if abs(a - v) <= tol]
        if near:
            res[v] = min(near, key=lambda a: abs(a - v))
        else:
            rest.append((v, w))
    rest.sort()
    grp = []
    for v, w in rest:
        if grp and v - grp[-1][0][0] <= tol:
            grp[-1].append((v, w))
        else:
            grp.append([(v, w)])
    for g in grp:
        m = sum(v * w for v, w in g) / sum(w for _, w in g)
        for v, _ in g:
            res[v] = m
    return res


def snap(poly, ax, ay, tol):
    c = list(poly.exterior.coords)[:-1]
    n = len(c)
    if n < 4:
        return None
    vx, vy = {}, {}
    for i in range(n):
        a, b = c[i], c[(i + 1) % n]
        if abs(a[0] - b[0]) < 1e-6:
            vx[round(a[0], 4)] = vx.get(round(a[0], 4), 0) + abs(a[1] - b[1])
        else:
            vy[round(a[1], 4)] = vy.get(round(a[1], 4), 0) + abs(a[0] - b[0])
    mx = cluster(list(vx.items()), ax, tol)
    my = cluster(list(vy.items()), ay, tol)
    pts = []
    for x, y in c:
        q = (mx.get(round(x, 4), x), my.get(round(y, 4), y))
        if not pts or math.hypot(q[0] - pts[-1][0], q[1] - pts[-1][1]) > 1e-3:
            pts.append(q)
    if len(pts) < 4:
        return None
    g = Polygon(pts).buffer(0)
    g = biggest(g)
    return g.simplify(0.05) if g is not None and g.area > 1 else None


def lines(fp):
    """wall lines of an axis-aligned footprint, merged when close together"""
    c = list(fp.exterior.coords)
    vx, vy = {}, {}
    for a, b in zip(c, c[1:]):
        dx, dy = abs(a[0] - b[0]), abs(a[1] - b[1])
        if dy > 3 and dx < 0.12 * dy:
            vx[(a[0] + b[0]) / 2] = dy
        elif dx > 3 and dy < 0.12 * dx:
            vy[(a[1] + b[1]) / 2] = dx
    return sorted(vx), sorted(vy)


stats = {'buildings': 0, 'levels in': 0, 'levels out': 0, 'penthouse': 0}
plots = []
for b in C['buildings']:
    lv = b.get('lv')
    if not lv or not any(l[1] for l in lv):
        continue
    name = b.get('n') or ''
    if any(s in name for s in SKIP) or b.get('scan') or b.get('uc') or b.get('hide') or b.get('t') == 5:
        continue
    fp = P(b['p'])
    fp = biggest(fp)
    if fp is None or fp.area < 40:
        continue
    before = [list(l) for l in lv]
    A = fp.area
    ang, ortho = main_angle(fp)
    deg = math.degrees(ang)
    o = fp.centroid
    F = rotate(fp, -deg, origin=o)
    ax, ay = lines(F)
    r = max(1.6, min(3.2, 0.055 * math.sqrt(A)))
    base = lv[0]
    # group levels by height (merge steps under 1.7 m), highest first
    L = [(l[0], P(l[1]).intersection(fp)) for l in lv[1:] if l[1]]
    L = [(h, g) for h, g in L if not g.is_empty and g.area > 6]
    L.sort(key=lambda q: q[0])
    groups = []
    for h, g in L:
        if groups and h - groups[-1][0] < 1.7:
            w0, w1 = groups[-1][1].area, g.area
            groups[-1] = ((groups[-1][0] * w0 + h * w1) / (w0 + w1), groups[-1][1].union(g))
        elif not groups and h - base[0] < 1.7:
            continue  # barely above the main roof: not worth a step
        else:
            groups.append((h, g))
    # a level always contains everything above it
    for i in range(len(groups) - 2, -1, -1):
        groups[i] = (groups[i][0], groups[i][1].union(groups[i + 1][1]))
    out = []
    parent = fp
    prev_h = base[0]
    for h, g in groups:
        g = g.intersection(parent)
        pieces = []
        for q in polys(g.buffer(0)):
            q = Polygon(q.exterior)
            if q.area < max(28, 0.006 * A):
                continue
            host = biggest(parent.intersection(q.buffer(0.5)))
            frac = q.area / parent.area
            Q = rotate(q, -deg, origin=o)
            # round towers stay round
            circ = 4 * math.pi * q.area / q.length ** 2
            if circ > 0.84 and len(q.exterior.coords) > 7 and q.area < 0.4 * A and q.convex_hull.area < 1.06 * q.area:
                w = q.minimum_rotated_rectangle.exterior.coords
                e1, e2 = math.dist(w[0], w[1]), math.dist(w[1], w[2])
                if max(e1, e2) / min(e1, e2) < 1.45:
                    pieces.append(q.centroid.buffer(math.sqrt(q.area / math.pi), 8).intersection(parent))
                    stats['round'] = stats.get('round', 0) + 1
                    continue
            if frac < 0.22 and q.distance(fp.exterior) > 1.2 or (frac < 0.12):
                # penthouse: clean box, set back from the edge
                x0, y0, x1, y1 = Q.bounds
                k = math.sqrt(Q.area / max(1e-6, (x1 - x0) * (y1 - y0)))
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                w, d = max(4.5, (x1 - x0) * k), max(4.0, (y1 - y0) * k)
                R = box(cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2)
                R = R.intersection(rotate(parent, -deg, origin=o).buffer(-1.8, join_style=2))
                R = biggest(R)
                if R is None or R.area < 14:
                    continue
                R = box(*R.bounds) if R.area > 0.8 * box(*R.bounds).area else R
                pieces.append(rotate(R, deg, origin=o))
                stats['penthouse'] += 1
                continue
            # wall-hugging level: remove slivers of the lower roof thinner than 2r
            comp = parent.difference(q)
            comp = comp.buffer(-r, join_style=2).buffer(r * 1.02, join_style=2).intersection(parent)
            keep = [c for c in polys(comp) if c.area > max(35, 0.018 * parent.area)]
            sq = []
            for c in keep:
                if ortho > 0.6:
                    Rr = rectilinear(rotate(c, -deg, origin=o), ax, ay)
                    nv = sum(len(z.exterior.coords) - 1 for z in polys(Rr)) if Rr is not None else 0
                    steppy = Rr is not None and sum(1 for z in polys(Rr) for p0, p1 in zip(z.exterior.coords, z.exterior.coords[1:]) if math.dist(p0, p1) < 4.2) >= 6
                    if Rr is not None and not steppy and not Rr.is_empty and 0.55 < Rr.area / c.area < 1.7:
                        sq.append(rotate(Rr, deg, origin=o))
                        continue
                sq.append(c.simplify(2.2))
            rest = parent
            if sq:
                rest = parent.difference(unary_union(sq).buffer(0.02, join_style=2))
            rest = rest.buffer(-1.7, join_style=2).buffer(1.7, join_style=2).intersection(parent) if sq else rest
            for z in polys(rest.buffer(0)):
                if z.area > 0.25 * q.area and z.intersection(q).area > 0.45 * z.area:
                    z = Polygon(z.exterior).simplify(0.12)
                    pieces.append(z)
        pieces = [q for q in pieces if q.area > 14]
        if not pieces:
            continue
        u = unary_union(pieces)
        for q in polys(u):
            q = Polygon(q.exterior)
            if q.area > 14 and len(q.exterior.coords) >= 4:
                # inner tiers a hair inside the walls below so faces never fight
                out.append([round(h, 1), flat(q), round(prev_h, 1)])
        parent = u if u.geom_type == 'Polygon' else u
        prev_h = h
    stats['buildings'] += 1
    stats['levels in'] += len(L)
    stats['levels out'] += len(out)
    b['lv'] = [base] + out
    plots.append((b, before))

print(stats)
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))

if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    plots.sort(key=lambda q: -P(q[0]['p']).area)
    plots = plots[:72]
    W, cols = 210, 12
    rows = -(-len(plots) // (cols // 2))
    im = Image.new('RGB', (W * cols, (W + 14) * rows), 'white')
    d = ImageDraw.Draw(im)
    cm = ['#e0e0e0', '#ffd27f', '#ff9b50', '#e2553d', '#9c2f63', '#4b1d6b', '#1b1464', '#000']
    for k, (b, before) in enumerate(plots):
        for s, lv in enumerate((before, b['lv'])):
            ox = ((k % (cols // 2)) * 2 + s) * W
            oy = (k // (cols // 2)) * (W + 14)
            p = b['p']; xs = p[0::2]; ys = p[1::2]
            S = (W - 14) / max(max(xs) - min(xs), max(ys) - min(ys))
            T = lambda a: [(ox + 7 + (a[i] - min(xs)) * S, oy + 14 + 7 + (max(ys) - a[i + 1]) * S) for i in range(0, len(a), 2)]
            d.polygon(T(p), fill='#dcdcdc', outline='black')
            hs = sorted(set(l[0] for l in lv))
            for l in lv:
                if l[1]:
                    d.polygon(T(l[1]), fill=cm[min(hs.index(l[0]), 7)], outline='black')
            d.text((ox + 3, oy + 1), ((b.get('n') or 'unnamed')[:22] if s == 0 else 'after ' + '/'.join('%d' % l[0] for l in lv))[:30], fill='black')
            if s: d.line((ox + W - 1, oy, ox + W - 1, oy + W + 14), fill='#888')
    im.save(sys.argv[3])
