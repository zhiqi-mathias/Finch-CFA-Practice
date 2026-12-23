"""Build bank from original writer records. Only approved records reach clients."""
import hashlib
import json
import re
import random
from pathlib import Path
from collections import Counter
from jsonschema import Draft202012Validator
from common_validators import CONTRACTS, normalize, require

ROOT=Path(__file__).resolve().parent
PARTS={'L1':'CFA Level I','L2':'CFA Level II','L3':'CFA Level III','CR':'CFA Level III','F1':'FRM Part I','F2':'FRM Part II'}
def track(k):
    return 'FRM' if k in ('F1','F2') else k

def fingerprint(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

def obj(**fields):
    return dict(type='object',properties=fields,required=list(fields),additionalProperties=False)

def text(**kwargs):
    return dict(type='string',**kwargs)

def solver_schema(k):
    if k in ('L2','L3'):
        return CONTRACTS['set_solver']
    if k=='CR':
        return obj(part_responses=dict(type='array',items=obj(part_id=text(enum=list('ABC')),response=text(),final_numeric_or_choice=text())))
    return obj(chosen=text(enum=list('ABCD' if k.startswith('F') else 'ABC')),ambiguous=dict(type='boolean'),curriculum_accurate=dict(type='boolean'),brief_work=text())

def blind(k,topic,s):
    def mc(q):
        return {field:q[field] for field in ('stem','options')}
    if k=='CR':
        return dict(vignette=s['vignette'],parts=[dict(part_id=p['part_id'],prompt=p['prompt']) for p in s['parts']])
    if k in ('L2','L3'):
        return dict(vignette=s['vignette'],questions=list(map(mc,s['questions'])))
    return dict(exam=PARTS[k],topic=topic,**mc(s))

def schema_ok(schema,record):
    errors=list(Draft202012Validator(schema).iter_errors(record))
    require(not errors,errors[0].message[:180] if errors else '')

def gate(k,s,sol,grade=None):
    schema_ok(solver_schema(k),sol)
    if k=='CR':
        answers=sol['part_responses']
        require([a['part_id'] for a in answers]==list('ABC') and all(a['response'].strip() for a in answers),'missing part')
        schema_ok(CONTRACTS['align'],grade)
        require(grade['all_parts_unambiguous_and_aligned'] and not grade['has_cross_part_dependency'] and grade['curriculum_accurate'] and 10<=grade['score_earned_out_of_12']<=12,'CR alignment')
        return
    if k in ('L2','L3'):
        require(not sol['has_cross_question_dependency_or_leakage'],'leakage')
        answers=sol['answers']
        require([a['q_num'] for a in answers]==[1,2,3,4],'wrong question numbers')
    else:
        answers=[sol]
    for q,a in zip(s.get('questions',[s]),answers):
        require(not a['ambiguous'] and a['curriculum_accurate'] and a['brief_work'].strip(),'ambiguous or out of scope')
        require(a['chosen']==q['answer'],f"solver mismatch: {a['chosen']} vs {q['answer']}")

def writer_task(plan):
    k=plan['kind']
    contract=CONTRACTS[track(k)]
    types=['calculation' if t else 'conceptual' for t in plan['types']]
    depth={'Easy':'One direct inference is appropriate.',
           'Standard':'Require two linked inferences. For calculations combine two relationships.',
           'Hard':'Require two or three linked decisions with a timing, tax, convention or policy interaction.'}
    params=dict(depth=depth[plan['tier']],topic=plan['topic_name'],desc=plan['focus'],difficulty_tier=CONTRACTS['tiers'][plan['tier']],
                pathway_or_core=plan.get('route','Core'),part=PARTS[k].removeprefix('FRM '),
                opener_style=CONTRACTS['openers'].get(plan.get('opener'),''),item_type=types[0] if types else '',
                stem_word_budget='30-45 words' if types and types[0]=='calculation' else '25-45 words')
    params.update({f'q{i+1}t':t for i,t in enumerate(types)})
    evidence=obj(focus=text(minLength=1),steps=dict(type='array',items=text(),minItems=1),
                 facts=dict(type='array',items=text(),minItems=1),
                 traps=dict(type='object',additionalProperties=text()))
    schema=obj(data=contract['schema'],evidence=dict(type='array',items=evidence))
    note=(" Return data in final option order. In a separate evidence array give the objective, "
          "necessary steps, verbatim facts and one distinct error mechanism keyed by every incorrect "
          "letter per subtask. For written parts use empty traps. Never include these notes in data.")
    return contract['system'],contract['writer'].format(**params)+note,schema


def prepare(plan,raw):
    """One envelope and one acceptance rule for batch and callback writers."""
    from evidence import validate
    params=dict(plan,topic_name=plan.get('topic_name',plan.get('topic')),focus=plan.get('focus',''))
    schema_ok(writer_task(params)[2],raw)
    row=dict(plan,revision=12)
    s=normalize(track(plan['kind']),raw['data'],row)
    require(s==raw['data'],'submit canonical order, values and units before mapping option evidence')
    validate(dict(row,data=s),raw['evidence'])
    return s

def schedule(kind):
    # Per-topic (items, calculations). L2/L3/CR count whole cases.
    if kind=='L1':
        pool=dict(ethics=(18,0),quant=(23,14),econ=(14,5),report=(22,13),corp=(14,3),
                  equity=(22,8),bond=(22,14),deriv=(14,8),alt=(14,3),port=(17,7))
    elif kind=='F1':
        pool=dict(foundations=(20,5),quantitative=(20,16),products=(30,17),valuation=(30,19))
    elif kind=='F2':
        pool=dict(market=(16,10),credit=(16,9),operational=(16,3),liquidity=(12,6),investment=(12,6),current=(8,0))
    elif kind=='L2':
        pool={topic:(n,0 if topic=='ethics' else 1 if topic in ('corp','alt','port') else 2)
              for topic,n in zip('ethics quant econ report corp equity bond deriv alt port'.split(),[3,2,2,3,1,3,3,1,1,3])}
    else:
        pool=dict(alloc=(2,1),build=(2,2),perf=(2,2),risk=(1,2),ethics=(1,1),path=(3,2)) if kind=='L3' else dict(alloc=(2,1),build=(2,1),risk=(2,1),ethics=(1,1),path=(4,1))
    out=[]
    for topic,(n,c) in pool.items():
        for j in range(n):
            if kind=='CR':
                types=[]
            elif kind in ('L2','L3'):
                seq=[[0]*4,[0,1,0,0],[1,0,1,0] if j%2 else [1,1,0,0]][c]
                types=list(map(bool,seq))
            else:
                types=[round((j+1)*c/n)>round(j*c/n)]
            out.append(dict(kind=kind,topic=topic,types=types))
    return out

def blueprint(kind,route=None,seed=871):
    rng=random.Random(seed)
    out=schedule(kind)
    if kind=='L3':
        require(route in ('pm','private','wealth'),'select pathway')
        out+=schedule('CR')
        for slot in out:
            if slot['topic']=='path':
                slot.update(topic=route,route=route)
    rng.shuffle(out)
    count=len(out)
    a=round(count/5)
    tiers=['Easy']*a+['Standard']*(count-2*a)+['Hard']*a
    rng.shuffle(tiers)
    openers=[key for key,n in zip(CONTRACTS['openers'],[6,5,5,4]) for _ in range(n)]*(count//20)
    rng.shuffle(openers)
    for i,slot in enumerate(out):
        slot['tier']=tiers[i]
        if kind.startswith('F'):
            slot['opener']=openers[i]
    return out

def alerts(rows):
    # Report at each 100 MCQs, plus the cumulative distribution.
    warnings=[]
    for kind in PARTS:
        qs=[q for r in rows if r['kind']==kind for q in r['data'].get('questions',[r['data']]) if 'answer' in q]
        frm=kind.startswith('F')
        for end in sorted({*range(100,len(qs)+1,100),len(qs)}):
            if not end:
                continue
            subset=qs[end-100:end] if end%100==0 else qs[:end]
            keys=Counter(q['answer'] for q in subset)
            ratio=sum(q['is_calculation'] for q in subset)/len(subset)
            lo,hi=(.20,.30) if frm else (.28,.38)
            if any(not lo<=keys[k]/len(subset)<=hi for k in ('ABCD' if frm else 'ABC')):
                warnings.append((kind,end,'keys',dict(keys)))
            lo,hi={'L1':(.35,.45),'F1':(.50,.62),'F2':(.38,.48)}.get(kind,(0,1))
            if not lo<=ratio<=hi:
                warnings.append((kind,end,'calculation',ratio))
            prefixes=Counter(' '.join(q['stem'].lower().split()[:4]) for q in subset)
            if frm and max(prefixes.values())>.1*len(subset):
                warnings.append((kind,end,'prefix',prefixes.most_common(1)))
    return warnings

def produce(plan,writer,solver,grader,manual):
    """Optional generation backend. Callbacks must return parsed strict JSON.
    Give the writer an abstract topic/LOS description, never a source question.
    There is no editing or repair model. Rejection generates a fresh record.
    """
    k=plan['kind']
    require(writer is not solver and writer is not grader,'use an independent reviewer')
    task=writer_task(plan)
    failures=[]
    for _ in range(4):
        try:
            raw=writer(*task)
            s=prepare(plan,raw)
            sol=solver(k,blind(k,plan['topic_name'],s),solver_schema(k))
            schema_ok(solver_schema(k),sol)
            grade=grader(s,sol,CONTRACTS['align']) if k=='CR' else None
            gate(k,s,sol,grade)
            return s,sol,grade,raw['evidence']
        except (ArithmeticError,LookupError,ValueError,SyntaxError,TypeError) as exc:
            failures.append(str(exc)[:250])
    manual.append({'id':plan['id'],'failures':failures})
    return None


def samples(records,seed):
    """Seeded stratified audit. Keep cases whole and rotate option positions."""
    rng=random.Random(seed)
    for k in PARTS:
        pool=[r for r in records if r['kind']==k]
        for r in rng.sample(pool,min(len(pool),4 if k in ('L2','L3','CR') else 20)):
            s=r['data']
            for n in range(1 if k=='CR' else 4 if k.startswith('F') else 3):
                task=blind(k,r['topic'],s)
                for q in task.get('questions',[task]):
                    if 'options' in q:
                        opts=q['options']
                        vals=list(opts.values())
                        q['options']=dict(zip(opts,vals[n:]+vals[:n]))
                yield r['id'],n,task


def audit_due(previous_count,new_count,previous_model,current_model,quarter_changed=False):
    return quarter_changed or previous_count//500 < new_count//500 or previous_model!=current_model
