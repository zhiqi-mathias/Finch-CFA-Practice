"""Stage blind requests, then build exclusively from approved records."""
import json
from collections import Counter
from pipeline import prepare, ROOT, CONTRACTS, blind, gate, fingerprint, require, alerts, solver_schema, schema_ok

def source():
    # Candidate inputs are deliberately excluded from published bank files.
    rows=[]
    for file in sorted((ROOT/'drafts').glob('*.json')):
        rows.extend(json.loads(file.read_text()))
    require(rows,'place original writer batches in condition/drafts/ before staging')
    require(len({r['id'] for r in rows})==len(rows),'duplicate id')
    return rows

def request(folder,task,attempt=1):
    if attempt>1:
        task={**task,'attempt':attempt}
    key=fingerprint(task)
    p=folder/(key+'.request')
    if not p.exists():
        tmp=p.with_suffix('.new')
        tmp.write_text(json.dumps(task,ensure_ascii=False))
        tmp.replace(p)
    f=p.with_suffix('.review')
    if not f.exists():
        return None
    rec=json.loads(f.read_text())
    require(rec['request']==key,'review mismatch')
    # Invalid model serialization can be retried. Never ask again for a
    # different answer when a valid independent solve disagrees with the key.
    if 'error' in rec:
        if attempt>=4:
            raise ValueError('manual review after four attempts: '+rec['error'])
        return request(folder,task,attempt+1)
    return rec

def run():
    folder=ROOT/'runs'
    folder.mkdir(exist_ok=True)
    queue={}
    passed=[]
    evidence={}
    pending=[]
    reports={}
    holds=json.loads((ROOT/'holds.json').read_text())
    for r in source():
        kind=r['kind']
        key=r['id']
        try:
            r=dict(r,revision=12)
            notes=r.pop('evidence',None)
            s=prepare(r,dict(data=r['data'],evidence=notes))
            evidence[key]=notes
            # A material ambiguity found during a separate content check vetoes
            # the item regardless of the language model's numeric score.
            require(key not in holds,holds.get(key,'manual hold'))
            packet=dict(kind=kind,blind=blind(kind,r['topic'],s),binding=fingerprint([r,fingerprint(notes)]))
            rec=request(folder,packet)
            if not rec:
                pending.append(key)
                continue
            grade=None
            if kind=='CR':
                schema_ok(solver_schema(kind),rec['solver'])
                align=request(folder,dict(kind=kind,align={'case':s,'response':rec['solver']}))
                if not align:
                    pending.append(key)
                    continue
                grade=align['grade']
            gate(kind,s,rec['solver'],grade)
            reports[key]={**rec,'grade':grade,'digest':fingerprint(s),'evidence':fingerprint(notes)}
            passed.append({**r,'data':s})
        except (ValueError,ArithmeticError,SyntaxError) as e:
            queue[key]=str(e)
    (folder/'evidence.json').write_text(json.dumps(evidence,indent=1))
    (folder/'excluded.json').write_text(json.dumps(queue,indent=2))
    (folder/'approved.json').write_text(json.dumps(passed,indent=1))
    (folder/'reports.json').write_text(json.dumps(reports,indent=1))
    print('Passed',Counter(r['kind'] for r in passed),'pending',len(pending),'held',len(queue))
    if queue: print(json.dumps(queue,indent=1)[:1550])
    print(alerts(passed))

if __name__=='__main__':
    run()
