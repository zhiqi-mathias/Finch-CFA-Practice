"""Quarterly position-rotation and independent realism sample. Local models only."""
import argparse
import json
import random
from collections import defaultdict
from pipeline import ROOT,blind,fingerprint,PARTS,require


def pilot(rows,seed=202712):
    rng=random.Random(seed)
    for kind,count in dict(L1=8,F1=6,F2=6,L2=2,L3=1,CR=1).items():
        group=sorted((r for r in rows if r['kind']==kind),key=lambda r:r['id'])
        for i in rng.sample(group,count):
            yield i

def sample(rows,seed=202712):
    # Use the actual target mix in each independent single-item track.
    # Integer rounding gives 1 easy, 2 standard and 1 hard for a four-case sample.
    rng=random.Random(seed)
    for kind in ('L1','F1','F2','L2','L3','CR'):
        quotas=(4,12,4) if kind in ('L1','F1','F2') else (1,2,1)
        for tier,n in zip(('Easy','Standard','Hard'),quotas):
            group=sorted((r for r in rows if r['kind']==kind and r['tier']==tier),key=lambda r:r['id'])
            yield from rng.sample(group,n)


def requests(rows):
    # Only the visible question, exhibit and choices enter each context.
    for r in rows:
        k=r['kind']
        data=r['data']
        task=blind(k,r['topic'],data)
        text=json.dumps(task,ensure_ascii=False)
        yield r['id']+'-judge', ('As an independent exam evaluator for '+PARTS[k]+', assess this original item. Estimate the probability an ordinarily prepared candidate will answer correctly. Give a realism score 0 to 100 and flag out-of-syllabus material. Output JSON only: {"realism":integer,"expected_pass_pct":integer,"out_of_scope":boolean,"reason":"brief specific reason"}.',text,180)
        if k=='CR':
            continue
        for i,q in enumerate(data.get('questions',[data])):
            opts=list(q['options'].values())
            for j in range(len(opts)):
                visible={'case':data.get('vignette',''),'question':q['stem'],'options':dict(zip('ABCD',opts[j:]+opts[:j]))}
                yield f"{r['id']}-{i}-{j}",('Answer this '+PARTS[k]+' question without help. Return only the letter of the best answer, no explanation.',json.dumps(visible,ensure_ascii=False),6)

def run(rows,model_path,run_dir=ROOT/"runs"):
    from mlx_lm import load,batch_generate
    model,tokenizer=load(model_path)
    run_dir.mkdir(exist_ok=True,parents=True)
    path=run_dir/'audit.json'
    cache=json.loads(path.read_text()) if path.exists() else {}
    pending=[]
    for label,(instruction,payload,limit) in requests(rows):
        key=fingerprint([model_path,label,instruction,payload])
        if key in cache:
            continue
        messages=[dict(role='system',content=instruction),dict(role='user',content=payload)]
        ids=tokenizer.encode(tokenizer.apply_chat_template(messages,tokenize=False,add_generation_prompt=True),add_special_tokens=False)
        pending.append((key,ids,limit))
    pending.sort(key=lambda x:x[2])
    for i in range(0,len(pending),6):
        batch=pending[i:i+6]
        result=batch_generate(model,tokenizer,[b[1] for b in batch],max_tokens=[b[2] for b in batch]).texts
        cache.update({entry[0]:res.strip() for entry,res in zip(batch,result)})
        path.write_text(json.dumps(cache))
        print(min(i+6,len(pending)),len(pending),flush=True)
    outputs={label:cache[fingerprint([model_path,label,*p[:2]])] for label,p in requests(rows)}
    checks=[]
    for r in rows:
        name=r['id']
        review=outputs[name+'-judge']
        judge=json.loads(review[review.index('{'):review.rindex('}')+1])
        require(all(type(judge[t])==int and 0<=judge[t]<=100 for t in ('realism','expected_pass_pct')),'bad rating')
        require(type(judge['out_of_scope'])==bool,'scope')
        measures=[]
        if r['kind']!='CR':
            for i,q in enumerate(r['data'].get('questions',[r['data']])):
                letters='ABCD'[:len(q['options'])]
                picks=[outputs[f'{name}-{i}-{j}'].strip('*. ()\n') for j in range(len(letters))]
                correct=sum(v==letters[(letters.index(q['answer'])-j)%len(letters)] for j,v in enumerate(picks))
                measures.append(dict(choices=picks,correct=correct,total=len(picks)))
        checks.append(dict(id=name,judge=judge,rotations=measures))
    (run_dir/'spot.json').write_text(json.dumps(checks,indent=2)+'\n')
    print('Mean realism',sum(r['judge']['realism'] for r in checks)/len(checks))
    print('Estimated pass %',sum(r['judge']['expected_pass_pct'] for r in checks)/len(checks))
    print('Flagged', [r['id'] for r in checks if r['judge']['out_of_scope']])
    results=[m for r in checks for m in r['rotations']]
    print('Rotations',sum(m['correct'] for m in results),'/',sum(m['total'] for m in results))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('model_path')
    bank=json.loads((ROOT.parent/'exam-bank.js').read_text().split('=',1)[1].strip().removesuffix(';'))
    from pathlib import Path
    parser.add_argument('--output',type=Path,default=ROOT/'runs')
    args=parser.parse_args()
    run(list(sample(bank)),args.model_path,args.output)
