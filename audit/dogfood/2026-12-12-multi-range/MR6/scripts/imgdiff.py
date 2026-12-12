import sys, os
from PIL import Image, ImageChops
a, b = sys.argv[1], sys.argv[2]
n=0
for f in sorted(os.listdir(a)):
    if not f.endswith('.png'): continue
    pa, pb = os.path.join(a,f), os.path.join(b,f)
    if not os.path.exists(pb): print('missing', f); continue
    ia, ib = Image.open(pa).convert('RGB'), Image.open(pb).convert('RGB')
    if ia.size != ib.size: print('size', f, ia.size, ib.size); n+=1; continue
    d = ImageChops.difference(ia, ib)
    bbox = d.getbbox()
    if bbox:
        px = sum(1 for p in d.getdata() if p != (0,0,0))
        print('DIFF', f, bbox, px); n+=1
print('diffs', n)
