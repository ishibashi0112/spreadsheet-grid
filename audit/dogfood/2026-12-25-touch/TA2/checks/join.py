import sys
from PIL import Image
out=sys.argv[1]; ims=[Image.open(f'/tmp/dog210/TA2/shots/{n}.png').convert('RGB') for n in sys.argv[2:]]
H=900; ims=[i.resize((int(i.width*H/i.height),H)) for i in ims]
o=Image.new('RGB',(sum(i.width+10 for i in ims),H),'red'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save(f'/tmp/dog210/TA2/shots/{out}.png')
