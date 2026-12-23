"""Offline audit package reader. No extraction, model calls or reference-text export."""
import argparse
import csv
import hashlib
import io
import json
import re
import zipfile
from collections import defaultdict
from pathlib import Path
from statistics import mean
from pipeline import fingerprint,require


def visible(d):
    yield d.get('vignette','')
    for q in d.get('questions',d.get('parts',[d])):
        yield q.get('stem',q.get('prompt',''))
        opts=q.get('options',{})
        yield from (opts.values() if isinstance(opts,dict) else opts)


def grams(d):
    for field in visible(d):
        tokens=re.findall(r'\w+',field.casefold())
        for i in range(len(tokens)-7):
            yield tuple(tokens[i:i+8])


def audit(path,rows):
    with zipfile.ZipFile(path) as package:
        def read(name):
            info=package.getinfo('audit_package/'+name)
            require(info.file_size<=16*1024**2,'unexpected member size')
            return package.read(info).decode('utf-8-sig')
        def table(name):
            return list(csv.DictReader(io.StringIO(read('results/'+name+'.csv'))))
        old=json.loads(read('data/examBank.json'))
        tracks={r['id']:r['kind'] for r in old}
        official=set()
        sets={}
        repeated=[]
        for source,kind in [('l1_samples','L1'),('frm',None),('l2_itemsets','L2'),('l3_itemsets','L3'),('l3_cr','CR')]:
            for d in json.loads(read('data/official_'+source+'.json')):
                tracks[d.get('id',d.get('set_id'))]=kind or {'Part I':'F1','Part II':'F2'}[d['part']]
                if 'vignette' in d:
                    key=fingerprint(d['vignette'])
                    if key in sets:
                        repeated.append([sets[key],kind])
                    sets[key]=kind
                official.update(grams(d))
        lookup=table('label_key')
        labels={r['blind_label']:r for r in lookup}
        require(len(lookup)==len(labels),'duplicate label')
        scores=defaultdict(list)
        seen=set()
        for s in table('blind_scores_items')+table('blind_scores_sets'):
            label,judge=s['blind_label'],s['judge']
            require((label,judge) not in seen,'duplicate rating')
            seen.add((label,judge))
            meta=labels[label]
            kind=label.split('-')[0] if '-SET-' in label else tracks[meta['source_item_id']]
            scores[kind,meta['arm'],judge].append((float(s['official_likelihood_0to100']),
                                                  float(s['est_pass_rate_pct'] or s['est_set_pass_rate_pct'])))
        require(len(seen)==len(labels)*2 and len({j for _,j in seen})==2,'missing rating')
        trials=defaultdict(dict)
        for t in table('student_trials'):
            key=t['item_id']
            group=tracks[key],t['source'],t['student'],key
            pos=t['rotation']
            abc='ABCD' if group[0].startswith('F') else 'ABC'
            require(len(pos)==len(abc) and pos in abc*2 and pos not in trials[group],'invalid rotation')
            best=t['key_after_rotation']
            require(t['chosen'] in list(abc) and best in list(abc),'invalid letter')
            require((best==t['chosen'])==bool(int(t['correct'])),'incorrect score')
            trials[group][pos]=(abc[pos.index(best)],int(t['correct']))
        students=defaultdict(list)
        for (k,source,student,_),rotations in trials.items():
            require(len(rotations)==(4 if k.startswith('F') else 3),'missing rotation')
            require(len({v[0] for v in rotations.values()})==1,'inconsistent key')
            students[k,source,student].append([v[1] for v in rotations.values()])
    matched={r['id']:len(set(grams(r['data']))&official) for r in rows}
    return dict(snapshot=fingerprint(old),candidate=fingerprint(rows),
                package=hashlib.sha256(path.read_bytes()).hexdigest(),
                repeated_reference_sets=repeated,
                overlapping_units={k:n for k,n in matched.items() if n},
                scores=[dict(track=k,arm=arm,judge=j,n=len(v),realism=mean(x for x,y in v),
                             expected=mean(y for x,y in v)) for (k,arm,j),v in sorted(scores.items())],
                trials=[dict(track=k,arm=arm,model=j,n=len(v),total=sum(map(len,v)),
                             correct=sum(map(sum,v))) for (k,arm,j),v in sorted(students.items())])


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('package',type=Path)
    p.add_argument('bank',type=Path)
    args=p.parse_args()
    print(json.dumps(audit(args.package,json.loads(args.bank.read_text())),indent=2))
