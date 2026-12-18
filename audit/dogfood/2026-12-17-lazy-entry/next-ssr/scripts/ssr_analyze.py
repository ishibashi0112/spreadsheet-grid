import re,sys
for p in sys.argv[1:]:
    h=open(p,encoding='utf-8').read()
    # strip scripts
    body=re.sub(r'<script[\s\S]*?</script>','',h)
    roots=re.findall(r'class="([^"]*ssg-root[^"]*)"',body)
    print('==',p)
    print(' roots:',len(roots), roots[:3])
    print(' role=grid:',body.count('role="grid"'),' aria-busy="true":',body.count('aria-busy="true"'))
    print(' body-row:',len(re.findall(r'class="[^"]*ssg-body-row[ "]',body)),' skeleton-ish:',len(re.findall(r'skeleton',body)))
    print(' rowheader:',body.count('role="rowheader"'),' gridcell:',body.count('role="gridcell"'),' columnheader:',body.count('role="columnheader"'))
    for w in ['品目 1<','部門 1','ページ','合計','品目','数値','読み込み中','ssg-total','ssg-pager','ssg-col-group','ssg-loading']:
        print('  ',w, body.count(w))
    classes=set(re.findall(r'class="([^"]+)"',body))
    ssg=sorted({c for cl in classes for c in cl.split() if c.startswith('ssg-')})
    print(' ssg classes:',ssg[:80])
