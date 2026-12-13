import sys
from PIL import Image, ImageChops
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
if a.size != b.size:
    print('size differs', a.size, b.size); sys.exit()
d = ImageChops.difference(a, b)
bbox = d.getbbox()
print('bbox', bbox)
if bbox and len(sys.argv) > 3:
    x0,y0,x1,y1 = bbox
    pad=40
    box=(max(0,x0-pad),max(0,y0-pad),min(a.size[0],x1+pad),min(a.size[1],y1+pad))
    w=box[2]-box[0]; h=box[3]-box[1]
    out=Image.new('RGB',(w*2+10,h),'white')
    out.paste(a.crop(box),(0,0)); out.paste(b.crop(box),(w+10,0))
    out.save(sys.argv[3])
