import sys
from PIL import Image
out=sys.argv[1]; h=int(sys.argv[2]); fs=sys.argv[3:]
ims=[Image.open('/tmp/dog2100/CA1/shots/'+f+'.png').convert('RGB') for f in fs]
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
o=Image.new('RGB',(sum(i.width+10 for i in ims),h),'red'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save('/tmp/dog2100/CA1/shots/'+out+'.png')