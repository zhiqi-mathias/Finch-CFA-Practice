from pipeline import ROOT,PARTS,alerts
from collections import Counter
import json
rows=json.loads((ROOT/'runs/approved.json').read_text())
for k in PARTS:
 group=[x for x in rows if x['kind']==k]
 if not group:continue
 print(k,len(group),dict(Counter(x['tier'][0] for x in group)),dict(Counter(q['answer'] for x in group for q in x['data'].get('questions',[x['data']]) if 'answer' in q)))
 for t in sorted({x['topic'] for x in group}):
  ys=[x for x in group if x['topic']==t]
  print(t,str(sum(x['types'][0] for x in ys))+'/' if k in ('L1','F1','F2') else '',len(ys),end='   ')
 print()
