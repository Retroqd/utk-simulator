"""Small corrections to how single buildings look, before doors and roofs are worked out.
Usage: python3 lookfix.py campus.json out.json"""
import json, re, sys
C = json.load(open(sys.argv[1]))
ST = {'Howard H. Baker Jr. Center for Public Policy': 'stucco', 'Dougherty Enginnering Building': 'punched', 'Plant Biotechnology Building': 'punched',
      'Biosystems Engineering & Soil Science Lab': 'punched', 'Racheff Research Building': 'punched', 'Business Incubator': 'punched', 'CRC/BEST Laboratory': 'punched',
      'CRC/MAST Laboratory': 'punched', 'Environmental & Landscape Lab': 'punched', 'Textiles Processing Laboratory': 'punched'}
n = 0
for b in C['buildings']:
    nm = b.get('n') or ''
    if nm in ST: b['st'] = ST[nm]; n += 1
    if 'Greenhouse' in nm: b['st'] = 'glass'; b['wc'] = '#c9d0cd'; b['flat'] = 1; n += 1
    if nm == 'Zeanah Engineering Complex':  # finished in 2021, after the height scan: five floors, not two
        for k in ('lh', 'lv', 'flat'): b.pop(k, None)
        b['h'] = 21.5; b['sl'] = 1; b['gb'] = 1; n += 1
print('looks changed', n)
json.dump(C, open(sys.argv[2], 'w'), separators=(',', ':'))
