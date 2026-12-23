"""Deterministic blind sampling and calibration. No official text is required."""
from collections import Counter, defaultdict
import math
import random
from statistics import mean
from pipeline import fingerprint, require

SEED=202712
BANDS={'Easy':(80,85),'Standard':(65,72),'Hard':(50,60)}
SIZES={'L1':180,'L2':22,'L3':22,'CR':21,'F1':100,'F2':80}
PATHS={'pm','wealth','private'}


def sample(rows,seed=SEED,excluded=()):
    """Use only fresh units. Exhaust a scarce tier and redistribute its deficit."""
    require(len({r['id'] for r in rows})==len(rows),'duplicate unit')
    banned=set(excluded)
    for kind in SIZES:
        rng=random.Random(f'{seed}/{kind}')
        population=[r for r in rows if r['kind']==kind]
        n=max(20,math.ceil(len(population)*.2))
        pool={tier:sorted([r for r in population if r['tier']==tier and r['id'] not in banned],
                          key=lambda r:r['id']) for tier in BANDS}
        sizes={tier:min(len(pool[tier]),round(n*ratio)) for tier,ratio in zip(BANDS,(.2,.6,.2))}
        while sum(sizes.values())<n:
            eligible=[t for t in BANDS if len(pool[t])>sizes[t]]
            require(eligible,'insufficient independent units '+kind)
            sizes[max(eligible,key=lambda t:len(pool[t])-sizes[t])]+=1
        for _ in range(1000):
            subset=[r for t,m in sizes.items() for r in rng.sample(pool[t],m)]
            if kind not in ('L3','CR') or PATHS<={r['topic'] for r in subset}:
                yield from subset
                break
        else:
            raise ValueError('incomplete pathway coverage '+kind)


def summarize(rows,ratings):
    """Separate the overall target from track and tier limits. No model pooling."""
    output={}
    for k in ['all',*SIZES]:
        for tier in ['all',*BANDS]:
            ids=[r['id'] for r in rows if k in ('all',r['kind']) and tier in ('all',r['tier'])]
            values=[ratings[i] for i in ids if ratings.get(i)]
            line={'n':len(ids),'valid':len(values),'status':'unverified'}
            if values:
                rates=[v['expected'] for v in values]
                realism=mean(v['realism'] for v in values)
                expected=mean(rates)
                lo,hi=BANDS.get(tier,(63,74))
                passed=lo<=expected<=hi and realism>=82 and all(v['status']=='OK' for v in values)
                status=('insufficient' if len(values)<len(ids) else 'pass' if passed else 'fail')
                line.update(expected=round(expected,3),realism=round(realism,3),
                            flags=sum(v['status']!='OK' for v in values),status=status)
            output[k+'/'+tier]=line
    return output


def score_rotations(rows,results,model,protocol):
    totals=Counter()
    counts=Counter()
    frequencies=defaultdict(Counter)
    for r in rows:
        k,d=r['kind'],r['data']
        if k=='CR':
            continue
        ans=results.get(r['id'],{})
        valid=ans.get('model')==model and ans.get('protocol')==protocol and ans.get('digest')==fingerprint(d)
        for i,q in enumerate(d.get('questions',[d])):
            letters='ABCD'[:len(q['options'])]
            for j in range(len(letters)):
                totals[k]+=1
                picked=ans.get('rotations',{}).get(f'{i}-{j}') if valid else None
                if picked not in list(letters):
                    continue
                original=letters[(letters.index(picked)+j)%len(letters)]
                frequencies[r['id']+'/'+str(i)][original]+=1
                counts[k,'valid']+=1
                counts[k,'correct']+=original==q['answer']
    return {k:dict(total=v,valid=counts[k,'valid'],correct=counts[k,'correct']) for k,v in totals.items()},dict(frequencies)


def evaluate(rows,config,panels,baselines):
    from panel import ROTATE,INSTR
    from pipeline import CONTRACTS
    bank=fingerprint(rows)
    held=[]
    if Counter(r['kind'] for r in rows)!=SIZES:
        held.append('insufficient population')
    selected=list(sample(rows,config['seed'],config['excluded']))
    ids=[r['id'] for r in selected]
    protocol=fingerprint(ROTATE)
    report=dict(bank=bank,config=fingerprint(config),writer=fingerprint(CONTRACTS),judge=fingerprint(INSTR),
                protocol=protocol,ids=ids,models={},holds=held)
    if (config['writer']!=report['writer'] or config['judge']!=report['judge']
        or config['solver']!=protocol or config['bank']!=bank or config['ids']!=ids):
        held.append('changed bank or sample')
    if len(panels)!=2 or len({p['family'].casefold() for p in panels})!=2 or len({p['model'] for p in panels})!=2:
        held.append('two independent families required')
    for panel in panels:
        model=panel['model']
        ratings={}
        issues={}
        if config['models'].get(panel['family'])!=model:
            held.append('unregistered model')
        for r in rows:
            i=r['id']
            entry=panel['entries'].get(i,{})
            v=entry.get('judge')
            if (entry.get('model')!=model or entry.get('digest')!=fingerprint(r['data'])
                or entry.get('protocol')!=fingerprint(INSTR) or not isinstance(v,dict)
                or not all(type(v.get(k)) is int and 0<=v[k]<=100 for k in ['realism','expected'])
                or type(v.get('steps')) is not int or v.get('steps') not in (1,2,3) or v.get('status') not in ('OK','FLAG')):
                issues[i]='unverified'
                continue
            ratings[i]=v
            lo,hi=BANDS[r['tier']]
            if v['status']!='OK' or r['tier']!='Easy' and v['steps']==1 or not lo<=v['expected']<=hi:
                issues[i]='review'
        full=summarize(rows,ratings)
        spot=summarize(selected,ratings)
        if any(cell['status']!='pass' for cell in [*full.values(),*spot.values()]):
            held.append(panel['family']+' calibration')
        if any(reason=='unverified' for reason in issues.values()):
            held.append(panel['family']+' missing judgments')
        attempts,choices=score_rotations(selected,panel.get('rotations',{}),model,protocol)
        for k,a in attempts.items():
            ref=baselines.get(model,{}).get(k,{})
            a['status']='unverified'
            if a['total']!=a['valid']:
                a['status']='insufficient'
            elif (ref.get('protocol')==protocol and ref.get('n',0)>0 and ref.get('independent') is True
                  and type(ref.get('pct')) in (int,float) and 0<=ref['pct']<=100):
                gap=abs(100*a['correct']/a['valid']-ref['pct'])
                a.update(gap=round(gap,3),status='pass' if gap<12 else 'fail')
            if a['status']!='pass':
                held.append(panel['family']+' '+k+' closed book '+a['status'])
        report['models'][model]=dict(family=panel['family'],full=full,spot=spot,rotations=attempts,
                                     issues=issues,choices=choices,receipts=fingerprint(panel))
    return report


def require_release(rows,folder,notes):
    import json
    from evidence import editorial
    def read(name):
        p=folder/(name+'.json')
        require(p.is_file(),'unverified '+name)
        return json.loads(p.read_text())
    config=read('protocol')
    panels=read('panels')
    recomputed=evaluate(rows,config,panels,read('comparators'))
    require(read('calibration')==recomputed,'stale calibration')
    require(not recomputed['holds'],'calibration pending '+str(recomputed['holds']))
    pilot=read('pilot')
    require(pilot.get('writer')==config['writer'] and pilot.get('models')==config['models'],'stale pilot')
    for kind,count in [('F1',(11,12)),('F2',(8,9))]:
        group=[r for r in pilot['rows'] if r['kind']==kind]
        require(len({r['id'] for r in group})==20 and
                Counter(r['tier'] for r in group)==dict(Easy=4,Standard=12,Hard=4)
                and sum(r['types'][0] for r in group) in count,'pilot coverage')
        require(all(r['id'] in config['excluded'] for r in group),'pilot/sample overlap')
        for model in config['models'].values():
            for r in group:
                receipt=pilot['reviews'][model][r['id']]
                require(receipt['digest']==fingerprint(r['data']) and receipt['status']=='OK'
                        and receipt['protocol']==config['judge'],'stale or invalid pilot')
        require(pilot['resolution'].get(kind,'').strip(),'unresolved pilot findings')
    decisions=read('editorial')
    for r in rows:
        key=r['id']
        receipt=decisions[key]
        editorial(r,notes[key],receipt)
        if any(key in m['issues'] for m in recomputed['models'].values()):
            require(receipt.get('panel_digest')==fingerprint([p['entries'][key] for p in panels])
                    and receipt.get('resolution','').strip(),'unresolved panel concern')
    return recomputed
