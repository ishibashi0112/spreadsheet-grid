import sys
from PIL import Image
out, *fs = sys.argv[1:]
ims=[Image.open(f).convert('RGB') for f in fs]
h=900
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
w=sum(i.width+10 for i in ims)
o=Image.new('RGB',(w,h),(255,0,255)); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save(out)
