import sys
from PIL import Image
out=sys.argv[1]; ims=[Image.open(p).convert('RGB') for p in sys.argv[2:]]
h=1000
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
W=sum(i.width+12 for i in ims); c=Image.new('RGB',(W,h),(255,0,255)); x=0
for i in ims: c.paste(i,(x,0)); x+=i.width+12
c.save(out)