"""Select a balanced subset of independently accepted tasks, then recheck it."""
import json
import sys
import re
from collections import Counter
from pipeline import ROOT, PARTS, normalize, track, fingerprint, blind, gate, alerts, require, schedule, CONTRACTS

ROUTES={'private','pm','wealth'}
FRACS={'ethics':(0,0),'quant':(.55,.7),'report':(.55,.7),'bond':(.55,.7),'deriv':(.55,.7),
       'port':(.30,.45),'equity':(.30,.45),'econ':(.30,.45),'corp':(.15,.25),'alt':(.2,.25)}
def choose(rows,k):
    from scipy.optimize import milp, Bounds, LinearConstraint
    from numpy import ones
    n=len(rows)
    if not n:
        return []
    constraints=[]
    def constraint(fn,lo,hi):
        constraints.append(LinearConstraint([float(fn(r)) for r in rows],lo,hi))
    def share(fn,lo,hi,within=lambda r:True):
        constraint(lambda r: (fn(r)-lo) if within(r) else 0,0,n*4)
        constraint(lambda r: (fn(r)-hi) if within(r) else 0,-n*4,0)
    frm=k.startswith('F')
    if k in ('L1','L2','F1','F2'):
        constraint(lambda r:1,0,dict(L1=180,L2=22,F1=100,F2=80)[k])
    if k in ('L1','F1','F2'):
        share(lambda r:int(r['types'][0]),*{'L1':(.35,.45),'F1':(.55,.60),'F2':(.40,.45)}[k])
        if k=='L1':
            for topic,(lo,hi) in FRACS.items():
                share(lambda r:int(r['types'][0]),lo,hi,lambda r:r['topic']==topic)
                bounds=dict(ethics=(.10,.15),quant=(.11,.14),econ=(.06,.09),report=(.11,.14),
                            corp=(.06,.09),equity=(.11,.14),bond=(.11,.14),deriv=(.06,.09),
                            alt=(.06,.09),port=(.08,.12))
                share(lambda r:r['topic']==topic,*bounds[topic])
        else:
            topics=Counter(x['topic'] for x in schedule(k))
            for topic,num in topics.items():
                share(lambda r:r['topic']==topic,num/sum(topics.values()),num/sum(topics.values()))
            for code,p in zip(CONTRACTS['openers'],(.3,.25,.25,.2)):
                share(lambda r:r['opener']==code,p,p)
    if k=='L2':
        constraint(lambda r:r['tier']=='Hard',4,4)
        constraint(lambda r:r['tier']=='Easy',4,4)
        for topic in {r['topic'] for r in rows}:
            constraint(lambda r:r['topic']==topic,1,3)
    if k!='CR':
        for letter in 'ABCD' if frm else 'ABC':
            def freq(r):
                qs=r['data'].get('questions',[r['data']])
                return sum(q['answer']==letter for q in qs)/len(qs)
            share(freq,*( (.20,.30) if frm else (.28,.38) ))
    if k in ('L1','F1','F2'):
        for tier,p in [('Easy',.2),('Standard',.6),('Hard',.2)]:
            share(lambda r:r['tier']==tier,p,p)
    answer=milp(-ones(n),integrality=ones(n),bounds=Bounds(0,1),constraints=constraints)
    if not answer.success:
        return []
    selected=[r for r,x in zip(rows,answer.x) if x>.5]
    # A 100-item production checkpoint must be balanced as well as the whole pool.
    if alerts(selected) and len(selected)>100:
        import random
        rng=random.Random(27)
        for _ in range(250):
            rng.shuffle(selected)
            if not alerts(selected):
                break
    return selected

def verify(records,reports,complete=True):
    require(records and len(records)==len({x['id'] for x in records}),'ids')
    require(not alerts(records),'macro drift '+str(alerts(records)))
    seen=set()
    for row in records:
        k=row['kind']
        require(row['id'] not in json.loads((ROOT/'holds.json').read_text()),'manual review')
        report=reports[row['id']]
        require(re.fullmatch('[a-z0-9-]+',row['id']),'id syntax')
        require(row['topic'] in ({r['topic'] for r in schedule(k)} | (ROUTES|{'alloc','build','perf','ethics','risk'} if k in ('L3','CR') else set())),'topic')
        require(row['tier'] in CONTRACTS['tiers'],'tier')
        s=normalize(track(k),row['data'],row)
        if k=='L2':
            expected={'ethics':0,'alt':1,'port':1,'corp':1}.get(row['topic'],2)
            sequences={0:['0000'],1:['0100'],2:['1100','1010']}
            pattern=''.join(str(int(t)) for t in row['types'])
            require(pattern in sequences[expected],'L2 sequence')
        if k=='L3':
            require(1<=sum(row['types'])<=2,'L3 sequence')
        if k=='CR':
            part=s['parts'][0]
            opts=re.search(r'^\(([^\n]+)\)$',part['prompt'],re.M)[1].split(', ')
            require(part['rubric_items'][0]['criterion'] in ['Select '+o for o in opts],'choice key')
        sig=fingerprint(s)
        require(s==row['data'] and report['digest']==sig and sig not in seen,'changed or repeated question')
        seen.add(sig)
        task=dict(kind=k,blind=blind(k,row['topic'],s))
        if row.get('revision')==12:
            task['binding']=fingerprint([row,report['evidence']])
        require(report['request'] in [fingerprint(task)]+[fingerprint(dict(task,attempt=j)) for j in range(2,5)],'blind input')
        gate(k,s,report['solver'],report['grade'])
    if not complete:
        return
    for k in PARTS:
        group=[x for x in records if x['kind']==k]
        require(group,'no approved '+k)
        if k in ('L3','CR'):
            require(ROUTES<={r['topic'] for r in group} and sum(r['topic'] not in ROUTES for r in group)>=2,'insufficient pathway coverage '+k)
        if k in ('L1','F1','F2'):
            require(len(group)=={'L1':180,'F1':100,'F2':80}[k] and len(group)==len(choose(group,k)),'incomplete quotas '+k)
        if k=='L2':
            require(len(group)==22 and len(choose(group,k))==22 and {r['topic'] for r in group}==set(FRACS),'incomplete topic coverage '+k)

def receipt(value):
    """Keep decisions and content hashes. Solver prose stays in the local run."""
    if isinstance(value,list):
        return [receipt(v) for v in value]
    if not isinstance(value,dict):
        return value
    private={'brief_work','leakage_note','response','final_numeric_or_choice','issues'}
    return {k:'sha256:'+fingerprint(v) if k in private and v.strip() else receipt(v)
            for k,v in value.items()}


def retire(previous,records):
    active={r['id']:r for r in records}
    retired=[]
    for old in previous:
        new=active.get(old['id'])
        if not new:
            retired.append(old)
        else:
            require(all(new.get(f)==old.get(f) for f in ('data','kind','topic','types')),
                    'new content requires a fresh ID')
    return retired


def release():
    folder=ROOT/'runs'
    passed=json.loads((folder/'approved.json').read_text())
    reports=json.loads((folder/'reports.json').read_text())
    records=[]
    # Pin a previously selected form during content revisions. Changed items
    # still need their own matching requests, decisions and content hashes.
    pinned=[]
    if '--keep-selection' in sys.argv:
        current=(ROOT.parent/'exam-bank.js').read_text()
        pinned=json.loads(current.removeprefix('const examBank=').strip().removesuffix(';'))
    approved={r['id']:r for r in passed}
    for k in PARTS:
        pool=[r for r in passed if r['kind']==k]
        group=[approved[r['id']] for r in pinned if r['kind']==k] if pinned else choose(pool,k)
        print(k,len(group),'of',len(pool),flush=True)
        records+=group
    verify(records,reports)
    if '--stage' in sys.argv:
        (folder/'selection.json').write_text(json.dumps(records,ensure_ascii=False))
        return
    from calibration import require_release
    notes=json.loads((folder/'evidence.json').read_text())
    for r in records:
        require(r.get('revision')==12 and fingerprint(notes[r['id']])==reports[r['id']]['evidence'],'missing author evidence')
    summary=require_release(records,folder,notes)
    previous=json.loads((ROOT.parent/'exam-bank.js').read_text().split('=',1)[1].strip().removesuffix(';'))
    old=retire(previous,records)
    archive=ROOT.parent/'exam-archive.js'
    retired=json.loads(archive.read_text().split('=',1)[1].strip().removesuffix(';'))
    require(not {r['id'] for r in retired}&{r['id'] for r in records},'retired ID reused')
    from forms import compile_forms
    plans=compile_forms(records,write=False)
    if '--check' in sys.argv:
        return
    (ROOT.parent/'exam-forms.js').write_text(plans)
    (ROOT/'calibration.json').write_text(json.dumps(summary,indent=2)+'\n')
    archive.write_text('const examArchive='+json.dumps(retired+old,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n')
    (ROOT/'reviews.json').write_text(json.dumps({r['id']:receipt(reports[r['id']]) for r in records},indent=2,ensure_ascii=False)+'\n')
    body=json.dumps(records,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    (ROOT.parent/'exam-bank.js').write_text('const examBank='+body+';\n')

if __name__=='__main__':
    release()
