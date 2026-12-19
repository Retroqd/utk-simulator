"""Downtown Knoxville (Gay Street area) and parking garages, matched to web photos.
Usage: python3 downtown.py campus.json out.json
"""
import json, sys, zlib

C = json.load(open(sys.argv[1]))
B = C['buildings']

def centre(b):
    p = b['p']
    xs, ys = p[0::2], p[1::2]
    return sum(xs) / len(xs), sum(ys) / len(ys)

# Gay Street mix: red, dark red, brown, tan, buff and cream brick
PAL = ['#a2503a', '#8c4232', '#7a4a38', '#b5865e', '#c9a77a', '#d9c9a6', '#9a5a44', '#c4b190']

NAMED = {
    'Walnut Building': ('brick', '#d6c7a6'),
    'Medical Arts Building': ('brick', '#e2d8c4'),
    'Bijou Theatre': ('brick', '#a2503a'),
    'Knoxville Post Office': ('modern', '#d8d1c2'),
    'Howard H. Baker, Jr. United States Courthouse': ('modern', '#d6cfbf'),
    'John J. Duncan Federal Building': ('modern', '#cfc9bd'),
    'City County Building': ('modern', '#d2cbbb'),
    'Knoxville-Knox County Building': ('modern', '#d2cbbb'),
    'Lawson McGhee Library': ('modern', '#cbbfa6'),
    'The Tennessean': ('brick', '#a2503a'),
    'Church + Henley': ('brick', '#9a4a36'),
    'The Tribute': ('brick', '#b5865e'),
    'James Park House': ('brick', '#a2503a'),
    'Lindsay Young Downtown YMCA': ('brick', '#9a5a44'),
    'University of Tennessee Conference Center Building': ('modern', '#cfc5b2'),
}
SKIP = ('Church', 'Cathedral', 'Marriott', 'Convention Center')

n_down = n_gar = 0
for b in B:
    name = b.get('n') or ''
    if b.get('chain') or b.get('uc') or b.get('t') == 'house':
        continue
    # parking garages: brick piers with open concrete decks
    if 'Garage' in name and 'demolition' not in name and b['h'] > 6:
        b['st'] = 'garage'; b['wc'] = '#93493a'; b['flat'] = 1
        b.pop('rr', None); b.pop('sl', None)
        n_gar += 1
        continue
    x, y = centre(b)
    if not (580 < x < 1200 and 560 < y < 1100):
        continue
    if name in NAMED:
        b['st'], b['wc'] = NAMED[name]; b['flat'] = 1
        b.pop('rr', None); b.pop('sl', None)
        n_down += 1
        continue
    if b.get('st') or any(k in name for k in SKIP):
        continue
    if b['h'] < 5:
        continue
    k = zlib.crc32(f"{round(x)},{round(y)}".encode())
    b['wc'] = PAL[k % len(PAL)]
    b['st'] = 'punched' if b['h'] > 20 else 'brick'
    b['flat'] = 1
    b.pop('rr', None); b.pop('sl', None)
    n_down += 1

print('downtown', n_down, 'garages', n_gar)
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))
