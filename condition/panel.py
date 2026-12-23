"""Blind calibration diagnostics. Decisions need independent content review."""
from pathlib import Path
import argparse
import hashlib
import json
import re
from pipeline import fingerprint, blind, PARTS

INSTR = """You are evaluating an independent {track} practice exercise. Consider the shortest solution, implausible distractors, and whether a prepared candidate can answer without the case. For a case rate the whole set. Return ONLY one JSON array of four integers in this order:
1. Realism on a scale of 0 to 100.
2. Estimated percent correct among ordinarily prepared candidates, from 0 to 100.
3. Number of linked reasoning steps, from 1 (direct) to 3 (multiple constraints).
4. Defect flag. Use 1 for ambiguity, out-of-scope material, disclosure or dependence on earlier answers, otherwise use 0.
No commentary, only the array of four integers in square brackets."""
ROTATE = "Act as a closed-book candidate. Solve independently. Respond with just the single letter of the best option."


def prompts(r, rotate):
    k,d=r['kind'],r['data']
    if rotate and k!='CR':
        for i,q in enumerate(d.get('questions',[d])):
            vals=[q['options'][c] for c in sorted(q['options'])]
            for j in range(len(vals)):
                choices=dict(zip('ABCD',vals[j:]+vals[:j]))
                yield f'{i}-{j}',ROTATE,dict(case=d.get('vignette',''),stem=q['stem'],options=choices),5
    yield 'judge',INSTR.format(track=PARTS[k]),blind(k,r['topic'],d),24


def parse(s):
    try:
        values,end=json.JSONDecoder().raw_decode(s.strip())
        if '[' in s.strip()[end:]:
            return None
    except ValueError:
        return None
    if isinstance(values,list) and len(values)==4 and all(type(v) is int for v in values):
        x,y,z,flag=values
        if 0<=x<=100 and 0<=y<=100 and 1<=z<=3 and flag in (0,1):
            return dict(realism=x,expected=y,steps=z,status='FLAG' if flag else 'OK')


def model_digest(path):
    digest=hashlib.sha256()
    for file in sorted(Path(path).iterdir()):
        if file.suffix in ('.safetensors','.json','.jinja'):
            digest.update(file.name.encode())
            with file.open('rb') as f:
                for block in iter(lambda:f.read(1024**2),b''):
                    digest.update(block)
    return digest.hexdigest()


def run(rows,model_path,folder,rotations):
    from mlx_lm import load,batch_generate
    folder.mkdir(exist_ok=True,parents=True)
    model,tokenizer=load(model_path)
    path=folder/'results.json'
    cache=json.loads(path.read_text()) if path.exists() else {}
    stamp=model_digest(model_path)
    pending=[]
    for r in rows:
        for label,instruction,packet,limit in prompts(r,r['id'] in rotations):
            key=fingerprint([stamp,label,instruction,packet])
            if key in cache:
                continue
            msg=[dict(role='system',content=instruction),dict(role='user',content=json.dumps(packet,ensure_ascii=False))]
            ids=tokenizer.encode(tokenizer.apply_chat_template(msg,tokenize=False,add_generation_prompt=True),add_special_tokens=False)
            pending.append((key,ids,limit))
    pending.sort(key=lambda p:(-p[2],len(p[1])))
    for i in range(0,len(pending),8):
        batch=pending[i:i+8]
        out=batch_generate(model,tokenizer,[p[1] for p in batch],max_tokens=[p[2] for p in batch]).texts
        cache.update({p[0]:answer.strip() for p,answer in zip(batch,out)})
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(cache))
        tmp.replace(path)
        print(i+len(batch),len(pending),flush=True)
    summary={}
    for r in rows:
        answers={}
        for label,instruction,packet,limit in prompts(r,r['id'] in rotations):
            key=fingerprint([stamp,label,instruction,packet])
            raw=cache[key]
            if label=='judge':
                judge=parse(raw)
            else:
                m=re.fullmatch(r'([A-D])',raw.strip('*. ()\n'))
                answers[label]=m[1] if m else None
        summary[r['id']]=dict(judge=judge,protocol=fingerprint(INSTR),rotations=answers,digest=fingerprint(r['data']),model=stamp)
    (folder/'summary.json').write_text(json.dumps(summary,indent=1))
    ok=[v['judge'] for v in summary.values() if v['judge']]
    print(len(ok),'valid',len(rows),'total',sum(v['expected'] for v in ok)/max(1,len(ok)))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('bank',type=Path)
    p.add_argument('model')
    p.add_argument('output',type=Path)
    p.add_argument('--sample',type=Path)
    args=p.parse_args()
    run(json.loads(args.bank.read_text()),args.model,args.output,set(json.loads(args.sample.read_text())) if args.sample else set())
