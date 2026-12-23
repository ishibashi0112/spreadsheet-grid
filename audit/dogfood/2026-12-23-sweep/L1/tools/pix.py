import sys,os
from PIL import Image,ImageChops
R='/tmp/sweep/apps/L1/runs/'
for a in sys.argv[1:]:
  A=R+a+'-full-log/shots/';B=R+a+'-lazy-log/shots/'
  for f in sorted(os.listdir(A)):
    if not os.path.exists(B+f): print(a,f,'MISSING');continue
    x=Image.open(A+f).convert('RGB');y=Image.open(B+f).convert('RGB')
    if x.size!=y.size: print(a,f,'size',x.size,y.size);continue
    d=ImageChops.difference(x,y).convert('L').point(lambda v:255 if v>12 else 0)
    n=d.histogram()[255]
    print(a,f,n,d.getbbox() if n else '')
