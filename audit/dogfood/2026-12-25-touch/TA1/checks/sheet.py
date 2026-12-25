import sys
from PIL import Image
out=sys.argv[1]; names=sys.argv[2:]
ims=[Image.open(f'/tmp/dog210/TA1/shots/{n}.png').convert('RGB') for n in names]
H=1000
ims=[i.resize((int(i.width*H/i.height),H)) for i in ims]
W=sum(i.width for i in ims)+10*(len(ims)-1)
o=Image.new('RGB',(W,H),(255,0,255)); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save(f'/tmp/dog210/TA1/shots/{out}.png')
