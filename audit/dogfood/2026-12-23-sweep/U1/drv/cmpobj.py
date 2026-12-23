import sys
def rd(f):
    d={}
    for l in open(f):
        p=[x.strip() for x in l.rstrip('\n').split(' | ')]
        if len(p)>1: d[p[0]]=p[1:]
    return d
base=(rd('ob202.txt'),rd('ob270.txt'))
q=sys.argv[1]; a=rd(f'ob-{q}-5641.txt'); b=rd(f'ob-{q}-5642.txt')
k=[x for x in a if x in b]; same=[x for x in k if a[x][0]==b[x][0]]
print(q,'共通',len(k),'値が同じ',len(same))
for x in k:
    bd = x in base[0] and x in base[1] and base[0][x][0]!=base[1][x][0]
    if a[x][0]!=b[x][0] and not bd: print('NEW',x,a[x][:1],'→',b[x][:1])
    if a[x][0]==b[x][0] and bd: print('SAME-NOW',x)
