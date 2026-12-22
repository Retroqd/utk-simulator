"""Tennis + pickleball courts by Andy Holt Ave (the fenced courts next to HPER).
The 6 OSM pitches there are each exactly one doubles tennis court (23.8 x 10.7 m).
Four stay tennis; the two nearest Rocky Top Dining become pairs of pickleball courts.
The grass inside the fence becomes hard-court surface (area class 13).
Usage: python3 courts.py campus.json out.json
"""
import json, math, sys
from shapely.geometry import Polygon, Point

C = json.load(open(sys.argv[1]))
FENCE = (-410, -306, -318, -212)  # x0, y0, x1, y1 of the fenced square

def inside(x, y):
    return FENCE[0] < x < FENCE[2] and FENCE[1] < y < FENCE[3]

courts = []
for a in C['areas']:
    P = Polygon(list(zip(a[1][0::2], a[1][1::2])))
    c = P.centroid
    if not inside(c.x, c.y):
        continue
    if a[0] == 10 and 230 < P.area < 280:
        R = list(P.minimum_rotated_rectangle.exterior.coords)
        e1, e2 = math.dist(R[0], R[1]), math.dist(R[1], R[2])
        if e1 >= e2:
            ang, L, W = math.atan2(R[1][1] - R[0][1], R[1][0] - R[0][0]), e1, e2
        else:
            ang, L, W = math.atan2(R[2][1] - R[1][1], R[2][0] - R[1][0]), e2, e1
        courts.append([round(c.x, 2), round(c.y, 2), round(ang, 4), round(L, 2), round(W, 2), 't'])
    elif a[0] == 1 and P.area > 2000:
        a[0] = 13  # hard-court surround inside the fence

# the two courts closest to Rocky Top Dining Hall (-411, -184) become pickleball
courts.sort(key=lambda k: math.hypot(k[0] + 411, k[1] + 184))
for k in courts[:2]:
    k[5] = 'p'
C['props']['courts'] = courts
print(len(courts), 'courts:', [k[5] for k in courts])
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))
