"""Last pass: every remaining named building gets a look from web photos or a type rule.
Usage: python3 finish.py campus.json out.json
"""
import json, sys, zlib

C = json.load(open(sys.argv[1]))

# name -> (style, wall colour, flat roof, crenellated parapet)   from web photos
PHOTO = {
    'UT Veterinary Medical Center': ('brick', '#b88d68', 1, 0),
    'Neyland-Thompson Sports Center': ('brick', '#a2503a', 1, 0),
    'Knoxville Convention Center': ('glass', '#c8c3b8', 1, 0),
    "Dolly Parton Children's Hospital": ('modern', '#d9d2c2', 1, 0),
    "Dolly Parton Children's Hospital South": ('modern', '#d9d2c2', 1, 0),
    'Hub Knoxville': ('punched', '#6e6964', 1, 0),
    'The Standard Knoxville': ('punched', '#a2503a', 1, 0),
    'Union Knoxville': ('punched', '#d8d6d0', 1, 0),
    'Nova Knoxville': ('punched', '#8f8a84', 1, 0),
    'Tenn': ('punched', '#9a4a36', 1, 0),
    'HPER (Physical Education)': ('brick', '#a2503a', 1, 0),
    'Laurel Residence Hall': ('punched', '#a0503c', 1, 0),
    'McClung Museum': ('brick', '#9e4a36', 1, 0),
    'Knoxville Museum of Art': ('plain', '#c9c2b4', 1, 0),
    'World’s Fair Exhibition Hall': ('brick', '#a2503a', 1, 0),
    'Nielsen Physics Building': ('brick', '#9a4a36', 1, 0),
    'Alumni Memorial Building': ('brick', '#8f4a35', 1, 1),
    'Senter Hall': ('brick', '#984836', 1, 1),
    'South College': ('brick', '#a2503a', 0, 0),
    'Hesler Hall': ('punched', '#9a4a36', 1, 0),
    'Walters Academic Building': ('punched', '#9a4a36', 1, 0),
    'Geier Hall': ('punched', '#a2503a', 1, 0),
    'Robinson Hall': ('punched', '#a2503a', 1, 0),
    'Presidential Court Building': ('brick', '#a2503a', 1, 0),
    'Student Health Center': ('brick', '#a2503a', 1, 0),
    'Nursing Building': ('brick', '#9e4a36', 1, 0),
    'Jane and David Bailey Education Complex': ('brick', '#a2503a', 1, 0),
    'Stokely Management Center': ('punched', '#9a4a36', 1, 0),
    'Student Aquatic Center': ('brick', '#a2503a', 1, 0),
    'Allan Jones Intercollegiate Aquatics Center': ('brick', '#a2503a', 1, 0),
    'Burchfiel Geography Building': ('brick', '#9a4a36', 1, 0),
    'Blount Hall': ('brick', '#9a4a36', 0, 0),
    'Temple Hall': ('brick', '#9a4a36', 1, 0),
    'Cumberland House Knoxville, Tapestry Collection by Hilton': ('punched', '#b5865e', 1, 0),
    'Graduate by Hilton Knoxville': ('punched', '#c9bfae', 1, 0),
    'Home2Suites by Hilton': ('punched', '#c4b190', 1, 0),
    'Candy Factory': ('brick', '#a2503a', 1, 0),
    'Morgan Hall': ('brick', '#9a4a36', 0, 0),
    'Agricultural Sciences and Natural Resources': ('brick', '#a2503a', 1, 0),
}
LEAVE = ('Thompson-Boling', 'Hodges', 'Hoskins', 'Library', 'Church', 'Cathedral', 'Chapel', 'Marriott',
         'Haslam', 'Catholic', 'Lake Avenue Parking')
APT = ('Apartment', 'Condo', 'Flats', 'Lofts', 'Place', 'Court', 'Terrace', 'Towers', 'Station', 'Hive',
       'City View', 'Building 2', 'Building 3', 'Rennisance', 'House Apartments', 'Barclay')
WORK = ('Warehouse', 'Services', 'Fleet', 'Printing', 'Laboratory', 'Lab', 'Greenhouse', 'Supply',
        'Apparel', 'Energy', 'Incubator', 'Facility', 'Center for', 'Racheff', 'Biotechnology')
APT_PAL = ['#a2503a', '#c9bfae', '#8f8a84', '#b5865e', '#d8d6d0', '#9a5a44']

def fix(b, st, wc, fl, cr=0):
    b['st'] = st; b['wc'] = wc
    b.pop('rr', None)
    if fl:
        b['flat'] = 1; b.pop('sl', None)
    if cr:
        b['cren'] = 1

n = {'photo': 0, 'apt': 0, 'work': 0, 'campus': 0}
for b in C['buildings']:
    name = b.get('n')
    if not name or b.get('chain') or b.get('uc') or b.get('hide'):
        continue
    if name in PHOTO:
        fix(b, *PHOTO[name]); n['photo'] += 1; continue
    if b.get('st') or any(k in name for k in LEAVE):
        continue
    k = zlib.crc32(name.encode()) + int(b['p'][0] * 10)
    if b.get('t') == 3 or any(a in name for a in APT):
        fix(b, 'punched', APT_PAL[k % len(APT_PAL)], b['h'] > 12); n['apt'] += 1
    elif any(w in name for w in WORK):
        fix(b, 'plain', ['#c9c3b6', '#b9b2a4', '#a89f90'][k % 3], 1); n['work'] += 1
    else:
        fix(b, 'brick', ['#a2503a', '#9a4a36', '#8f4a35'][k % 3], b['h'] > 14); n['campus'] += 1

for b in C['buildings']:
    name = b.get('n') or ''
    if not b.get('st') and any(k in name for k in ('Church', 'Cathedral', 'Chapel', 'Religion')):
        b['st'] = 'brick'; b['wc'] = '#b8ab93' if ('Cathedral' in name or 'Methodist' in name) else '#a2503a'
        n['church'] = n.get('church', 0) + 1
print(n)
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))
