"""Condition F v2.2. Pure build-time checks. No execution of writer code."""
import ast
import copy
import json
import math
import operator
import re
from pathlib import Path
from jsonschema import Draft202012Validator

CONTRACTS = json.loads(Path(__file__).with_name('contracts.json').read_text())
BAD_OPTIONS = re.compile(r'\b(always|never|solely|eliminated|automatically|(?:all|none) of the above)\b', re.I)
CLICHE = re.compile(r'\b(Meridian|Northbridge|Westhaven|Hartwell|Larchmont|Belwick|Mariton|Vesper|Apex|Horizon|Sterling|Vanguard|Pinnacle|Summit|Vance|Elena|Aurelia|Veritas|Solstice)\b',re.I)
SPOON = re.compile(r'percent squared|white noise with positive|finite expected losses|multilateral netting, default waterfalls|15% .{0,18}haircut|haircut.{0,15}15%|75% .{0,10}inflow|inflow.{0,14}75%|^Under the Merton structural|A risk analyst at a regional bank|[\u0370-\u03ff]',re.I)
CMD = set('Determine Justify Recommend Calculate Explain Discuss Identify Contrast Evaluate Formulate'.split())
ISO = r'USD|EUR|GBP|JPY|CHF|CAD|AUD|HKD|CNY|INR|NZD'
NUM = re.compile(rf'(?P<negative>-(?=[A-Z]))?(?P<before>(?:(?:{ISO}) ?|[$€£])?)(?P<number>-?(?:\d{{1,3}}(?:,\d{{3}})+|\d+)(?:\.(?P<dec>\d+))?)(?P<after>%|x| (?:percent|million|billion|thousand|bps|contracts|shares|years|days|months|basis points))?')
OPS = {ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,ast.Div:operator.truediv,ast.Pow:operator.pow}


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def safe_eval_expr(expr):
    require(0 < len(expr.strip()) <= 300 and re.fullmatch(r'[0-9.()+*/ eE\-]+',expr), 'bad arithmetic')
    tree=ast.parse(expr.strip(),mode='eval')
    require(len(list(ast.walk(tree)))<=100,'expression too complex')
    def number(node):
        if isinstance(node,ast.Constant) and type(node.value) in (int,float):
            n=node.value
        elif isinstance(node,ast.UnaryOp) and type(node.op) in (ast.UAdd,ast.USub):
            n=number(node.operand)*(-1 if isinstance(node.op,ast.USub) else 1)
        elif isinstance(node,ast.BinOp) and type(node.op) in OPS:
            a,b=number(node.left),number(node.right)
            require(not isinstance(node.op,ast.Pow) or abs(b)<=365,'exponent too large')
            n=OPS[type(node.op)](a,b)
        else:
            raise ValueError('use only arithmetic operators')
        require(type(n) in (int,float) and abs(n)<=1e30 and math.isfinite(n),'numeric range')
        return n
    return number(tree.body)


def sync(expr,display,strict=False):
    m=NUM.fullmatch(display)
    require(m, 'unrecognized number '+display)
    raw=(m['negative'] or '')+m['number'].replace(',','')
    places=len(m['dec'] or '')
    n=safe_eval_expr(expr)
    if m['after']=='%' and 0<abs(n)<1 and abs(100*n-float(raw))<abs(n-float(raw)):
        expr='('+expr+') * 100'
        n=safe_eval_expr(expr)
    fmt=(',' if ',' in display else '')+'.'+str(places)+'f'
    shown=m['before']+format(n,fmt)+(m['after'] or '')
    shown=re.sub(rf'^({ISO})-',r'-\1',shown)
    require(not strict or shown==display, 'mismatched calculation '+shown+' vs '+display)
    return (n,shown,expr)


def printed(display):
    m=NUM.fullmatch(display)
    return float((m['negative'] or '')+m['number'].replace(',',''))


def normalize(contract, data, plan):
    errors=list(Draft202012Validator(CONTRACTS[contract]['schema']).iter_errors(data))
    if errors:
        raise ValueError(errors[0].message[:200])
    s=copy.deepcopy(data)
    frm=contract=='FRM'
    modern=plan.get('revision')==12 or plan.get('id','').startswith('v12-')
    def fix(t):
        t=t.strip().replace('—',', ').replace('–','-').replace('−','-')
        t=re.sub(rf'\b({ISO})\s*(?=-?\d)',r'\1 ' if frm else r'\1',t)
        if not modern:return t
        return (re.sub(rf'-({ISO}) (?=\d)',r'\1 -',t) if frm else
                re.sub(rf'\b({ISO})-(?=\d)',r'-\1',t))
    def text(t):
        require(t.strip() and not CLICHE.search(t) and not re.search(r'\b(NOT|EXCEPT|TRUE/FALSE)\b',t),'forbidden or missing text')
        require(not frm or not SPOON.search(t),'FRM style or disclosed rule')
        return t
    def wc(t,a,b):
        n=len(t.split())
        require(a<=n<=b,f'word count {n} outside [{a},{b}] {t[:50]}')
    def single(q,rc):
        require(q['is_calculation']==rc,'wrong task type')
        require(q['explanation'].strip() and q['distractor_rationale'].strip(),'missing answer work')
        stem=q['stem']=text(fix(q['stem']))
        q['explanation']=fix(q['explanation'])
        q['distractor_rationale']=fix(q['distractor_rationale'])
        if frm:
            if modern:
                wc(stem,40 if rc else 18,90 if rc else 65)
            else:
                wc(stem,18,65 if rc else 35)
            name=plan['opener']
            direct=bool(re.match(r'^(?:Which|How|What|When|Why|Where|In which)\b',stem))
            require({'second_person_you': bool(re.match('^You[r]? ',stem)),
                     'direct_question': direct,
                     'direct_object': not direct and not re.search(r'\b(You|bank|analyst|desk)\b',stem,re.I),
                     'ordinary_desk_or_person': not direct and not stem.startswith('You')}[name], 'opener')
            require(not rc or stem.endswith(('?', 'closest to:')), 'FRM ending')
        else:
            if contract=='L1':
                wc(stem,30 if rc else 25,45)
            else:
                wc(stem,12,30)
            require(re.search(r'\b(most likely|least likely|most accurate|least accurate|most appropriate|best described|closest to|most correct|best)\b',stem,re.I),'CFA qualifier')
            require(not rc or stem.endswith('closest to:'),'calculation ending')
        if contract=='L1' or frm:
            require(not re.search(r'[$€£]',stem+''.join(q['options'].values())),'ISO required')
        rows=[]
        for i,k in enumerate('ABCD' if frm else 'ABC'):
            v=text(fix(q['options'][k]).removesuffix('.'))
            e=q['calc_expressions'][k].strip()
            require(not BAD_OPTIONS.search(v),'forbidden option '+v)
            if rc:
                n,v,e=sync(e,v)
                if not modern and not frm:
                    v=re.sub(rf'^-({ISO})(?=\d)',r'\1-',v)
                require(not frm or not re.search(r'\.\d{4}',v),'overprecise FRM number')
            else:
                require(not e, 'unexpected formula')
                if frm:
                    wc(v,8,24)
                n=i if frm else len(v)
            rows.append((n,k,v,e))
        rows.sort(key=lambda r:r[0])
        require(len(set(r[2].casefold() for r in rows))==len(rows),'duplicate display')
        if rc:
            require(len({(NUM.fullmatch(r[2])['before'],NUM.fullmatch(r[2])['after'],len(NUM.fullmatch(r[2])['dec'] or '')) for r in rows})==1,'mixed units')
            for a,b in zip(rows,rows[1:]):
                for x,y in [(a[0],b[0]),(printed(a[2]),printed(b[2]))]:
                    require((y-x)/max(abs(x),abs(y),1e-9)>=(.01 if frm else .005 if contract=='L1' else .002)-1e-12,'close options')
        ans=q['answer']
        for key,(_,old,v,e) in zip('ABCD',rows):
            q['options'][key]=v
            q['calc_expressions'][key]=e
            if old==ans:
                q['answer']=key
        if frm and not rc:
            a=len(q['options'][q['answer']])
            mean=(sum(map(len,q['options'].values()))-a)/3
            require(a<=1.7*mean or a-mean<=40,'answer length giveaway')
    if contract in ('FRM','L1'):
        single(s,plan['types'][0])
        return s
    case=s['vignette']=text(fix(s['vignette']))
    prose=[p for p in case.split('\n\n') if not p.startswith(('Exhibit ','|'))]
    wc(' '.join(prose),*{'L2':(350,550),'L3':(320,520),'CR':(300,480)}[contract])
    require(3<=len(prose)<=4,'case sections')
    exhibits=re.findall(r'^Exhibit (\d+)\b[^\n]*\n+((?:\|[^\n]+\|(?:\n|$))+)',case,re.M)
    require([n for n,_ in exhibits] in (['1'],['1','2']) or (not exhibits and contract=='L2' and plan['topic']=='ethics'),'exhibits')
    for _,table in exhibits:
        lines=table.splitlines()
        require(len(lines)>=3 and len({l.count('|') for l in lines})==1 and re.fullmatch(r'[| :\-]+',lines[1]),'table layout')
    if contract=='CR':
        parts=s['parts']
        require([p['part_id'] for p in parts]==list('ABC') and sum(p['points'] for p in parts)==12 and any(p['is_calculation'] for p in parts),'CR structure')
        for p in parts:
            rub=p['rubric_items']
            require(p['points']>0 and sum(r['points'] for r in rub)==p['points'] and all(r['points']>0 and r['criterion'].strip() for r in rub),'rubric')
            prompt=p['prompt']=text(fix(p['prompt']))
            cmds=re.findall(r'\*\*(.*?)\*\*',prompt)
            require(cmds and set(cmds)<=CMD and prompt.startswith('**'),'command')
            if re.search(r'\b(two|three|each|2 reasons|3 reasons)\b',prompt,re.I):
                require(re.search(r'Note: Each (explanation|justification|discussion) should be in a separate paragraph\.$',prompt),'CBT note')
            if ('Determine' in cmds or 'Recommend' in cmds) and ('Exhibit' in prompt or 'Justify' in cmds):
                require(re.match(r'^\*\*(Determine|Recommend)\*\*[^\n]+\n\([^\n]+, [^\n]+\)',prompt),'selection list')
            guide=p['guideline_answer']=fix(p['guideline_answer'])
            wc(guide,40,90)
            require(all(l.startswith(('- ','* ')) for l in guide.splitlines()),'guideline bullets')
            if p['is_calculation']:
                require('Calculate' in cmds,'calculation command')
                sync(p['calc_expression'],p['expected_numeric_answer'],True)
                require(p['expected_numeric_answer'] in guide,'missing final value')
            else:
                require(not (p['calc_expression'] or p['expected_numeric_answer']),'extraneous CR result')
    else:
        require(len(s['questions'])==len(plan['types'])==4,'four questions')
        for q,t in zip(s['questions'],plan['types']):
            single(q,t)
    alltext=json.dumps(s)
    require(not ('$' in alltext and re.search(rf'\b({ISO})-?\d',alltext)),'currency mix')
    return s
