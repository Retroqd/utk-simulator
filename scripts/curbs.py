"""Curb lines along the streets: the outline of all street surfaces joined together, with gaps where
driveways, crosswalks and paths meet the street. Stored as D.props.curbs (centimetre steps).
Usage: python3 curbs.py campus.json out.json"""
import json, sys
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union, linemerge
C = json.load(open(sys.argv[1]))
RN, RW = C['rn'], C['rw']
FOOT = {'footway', 'path', 'steps', 'pedestrian', 'cycleway'}
main, svc, foot, bridge = [], [], [], []
for r in C['roads']:
    f = r[1]; pts = list(zip(f[0::2], f[1::2])); cls = RN[r[0]]
    w = (r[5] if len(r) > 5 and r[5] else RW[r[0]]) / 2
    if len(pts) < 2: continue
    L = LineString(pts)
    if L.length < .5: continue
    if len(r) > 2 and r[2]:
        bridge.append(L.buffer(w + 2.5)); continue
    if cls in FOOT: foot.append(L.buffer(w + .35, cap_style=2))
    elif cls == 'service': svc.append(L.buffer(w + .5, cap_style=1))
    else: main.append(L.buffer(w + .02, cap_style=1, join_style=1))
U = unary_union(main).buffer(1.2).buffer(-1.2)   # rounds the inside corners a little
cut = unary_union(svc + foot + bridge)
b = C['bounds']
bl = [Polygon(list(zip(x['p'][0::2], x['p'][1::2]))).buffer(.1) for x in C['buildings'] if len(x['p']) > 5]
lines = U.boundary.difference(cut.buffer(0)).difference(unary_union(bl))
if lines.geom_type == 'MultiLineString': lines = linemerge(lines)
out = []
tot = 0
for l in (lines.geoms if hasattr(lines, 'geoms') else [lines]):
    l = l.simplify(.12)
    if l.length < 2.2: continue
    c = list(l.coords)
    # keep the street on the left hand so the curb's face points at the street
    m = l.interpolate(l.length / 2); q = l.interpolate(min(l.length, l.length / 2 + .2))
    dx, dy = q.x - m.x, q.y - m.y; k = (dx * dx + dy * dy) ** .5 or 1
    from shapely.geometry import Point
    if not U.contains(Point(m.x - dy / k * .4, m.y + dx / k * .4)): c = c[::-1]
    x0, y0 = c[0]; row = [int(round(x0 * 100)), int(round(y0 * 100))]
    px, py = row
    for x, y in c[1:]:
        X, Y = int(round(x * 100)), int(round(y * 100)); row += [X - px, Y - py]; px, py = X, Y
    out.append(row); tot += l.length
C['props']['curbs'] = out
s = json.dumps(C, separators=(',', ':')); open(sys.argv[2], 'w').write(s)
print('curbs', len(out), 'length', round(tot), 'points', sum(len(r) // 2 for r in out), 'bytes', len(s))
