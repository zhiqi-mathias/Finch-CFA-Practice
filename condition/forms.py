"""Compile balanced 22-case route plans at build time, without replacement."""
import json
from collections import Counter
from itertools import combinations
import random
from pipeline import ROOT, require

ROUTES=('pm','private','wealth')

def full_sets(rows,route):
    def pool(k,path):
        return [r for r in rows if r['kind']==k and (r['topic']==route if path else r['topic'] not in ROUTES)]
    def groups(k,n):
        for core in combinations(pool(k,False),11-n):
            for pathway in combinations(pool(k,True),n):
                yield core+pathway
    essays=list(groups('CR',4))
    for mc in groups('L3',3):
        keys=Counter(q['answer'] for r in mc for q in r['data']['questions'])
        if not all(13<=keys[k]<=16 for k in 'ABC'):
            continue
        for cr in essays:
            group=mc+cr
            tiers=Counter(r['tier'] for r in group)
            if tiers!=dict(Easy=4,Standard=14,Hard=4):
                continue
            topics=Counter(r['topic'] for r in group)
            if not all(topics[x] for x in ['alloc','build','perf','ethics','risk']):
                continue
            yield [r['id'] for r in group]

def compile_forms(rows,write=True):
    result={}
    for route in ROUTES:
        plans=list(full_sets(rows,route))
        require(plans,'no balanced 22-case form for '+route)
        result[route]=random.Random(2027).sample(plans,min(12,len(plans)))
    data='const examForms='+json.dumps(result,separators=(',',':'))+';\n'
    if write:
        (ROOT.parent/'exam-forms.js').write_text(data)
    return data

if __name__=='__main__':
    from test_condition import read_bank
    compile_forms(read_bank())
