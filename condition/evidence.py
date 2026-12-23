"""Author evidence and separate editorial receipts. No evidence enters blind()."""
import ast
import re
from common_validators import sync, require

VALUE=re.compile(r'(?<![\d.])[-+]?\d+(?:,\d{3})*(?:\.\d+)?%?')
REFERENCE=re.compile(r'\b(?:answer|result|response|estimate|value calculated) (?:to|in|from|for) (?:the )?(?:previous|preceding|question|part)\b',re.I)


def inputs(text):
    # Counts are a triage signal. Only editorial review can decide necessity.
    text=re.sub(r'\b(?:exhibit|table|figure|item|question|part|year|day)\s*\d+\b|\b(?:19|20)\d\d\b','',text,flags=re.I)
    text=re.sub(r'\b\d{1,2}[/-]\d{1,2}(?:[/-]\d+)?\b','',text)
    return {float(x.rstrip('%').replace(',',''))/(100 if x.endswith('%') else 1) for x in VALUE.findall(text)}


def sections(row):
    d=row['data']
    return d.get('questions',d.get('parts',[d]))


def validate(row,notes):
    k,d,t=row['kind'],row['data'],row['tier']
    require(isinstance(notes,list) and len(notes)==len(sections(row)),'missing subtask evidence')
    reasons=[]
    for i,(q,e) in enumerate(zip(sections(row),notes),1):
        require(isinstance(e,dict) and isinstance(e.get('focus'),str) and e['focus'].strip(),'missing learning objective')
        for name in ('steps','facts'):
            arr=e.get(name)
            require(isinstance(arr,list) and arr and all(isinstance(x,str) and x.strip() for x in arr),name)
        distinct={s.casefold().strip() for s in e['steps']}
        require(len(distinct)==len(e['steps']) and len(distinct)>=(1 if t=='Easy' else 2),'insufficient independent steps')
        require(t!='Hard' or len(distinct)<=3,'split arithmetic or excessive steps')
        stem=q.get('stem',q.get('prompt',''))
        source=d.get('vignette',stem)
        require(all(s in source for s in e['facts']),'unsupported fact')
        require(not REFERENCE.search(stem),'depends on another response')
        if 'vignette' in d:
            facts={s.strip().casefold() for s in e['facts'] if s.casefold() not in stem.casefold()}
            require(len(facts)>=2,'insufficient distinct case evidence')
            if q.get('is_calculation'):
                require(len(inputs(' '.join(facts))-inputs(stem))>=2,'insufficient case-only numeric inputs')
        if k=='CR':
            continue
        wrong=set(q['options'])-{q['answer']}
        traps=e.get('traps')
        require(isinstance(traps,dict) and set(traps)==wrong,'distractor/answer key mismatch')
        require(all(isinstance(x,str) and len(x.strip().split())>=2 for x in traps.values()) and
                len({x.strip().lower() for x in traps.values()})==len(wrong),'missing or repeated distractor mechanism')
        if q['is_calculation']:
            for letter,expr in q['calc_expressions'].items():
                sync(expr,q['options'][letter],strict=True)
                if letter in wrong and not any(isinstance(n,ast.BinOp) for n in ast.walk(ast.parse(expr,mode='eval'))):
                    reasons.append(f'{i}: check constant distractor {letter}')
            if k.startswith('F') and not 3<=len(inputs(' '.join(e['facts'])))<=5:
                reasons.append(f'{i}: verify effective inputs')
            expr=ast.parse(q['calc_expressions'][q['answer']],mode='eval')
            ops=[n.op for n in ast.walk(expr) if isinstance(n,ast.BinOp)]
            if t!='Easy' and len({type(op) for op in ops})<2:
                reasons.append(f'{i}: check for a single relation')
        else:
            lengths=[len(s) for s in q['options'].values()]
            if len(q['options'][q['answer']])>1.5*min(lengths):
                reasons.append(f'{i}: compare option specificity')
    return reasons


def editorial(row,notes,receipt):
    """Assertions are independent reviewer findings, never inferred from length."""
    from pipeline import fingerprint
    signals=validate(row,notes)
    require(receipt.get('digest')==fingerprint([row,notes]) and receipt.get('reviewer'),'missing or stale editorial review')
    checks=receipt.get('checks',[])
    require(len(checks)==len(notes),'incomplete editorial checks')
    for q,c in zip(sections(row),checks):
        steps=c.get('shortest_steps')
        require(type(steps) is int and (1 if row['tier']=='Easy' else 2)<=steps<=3,'shorter solution')
        require(c.get('independent') is True and c.get('in_scope') is True,'dependency or scope')
        if row['tier']=='Hard':
            require(bool(c.get('interaction','').strip()),'missing constraint interaction')
        if q.get('is_calculation') and row['tier']!='Easy':
            require(len(set(c.get('relationships',[])))>=2,'single formula')
        if row['kind']!='CR':
            require(set(c.get('plausible',[]))==set(q['options'])-{q['answer']},'invalid distractor')
        if 'vignette' in row['data']:
            require(c.get('solvable_without_case') is False and c.get('counterfactual','').strip(),'case not necessary')
    require(all(receipt.get('resolutions',{}).get(signal,'').strip() for signal in signals),'unresolved editorial signal')
