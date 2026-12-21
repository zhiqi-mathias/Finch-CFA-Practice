"""Run offline independent inference. Every call starts with a new context."""
from pipeline import PARTS, CONTRACTS, solver_schema, schema_ok, fingerprint
import json
from pathlib import Path
import argparse
import time

def instructions(kind):
    base="Answer the following original "+PARTS[kind]+" case independently. Use only the facts supplied and curriculum principles. "
    if kind=='CR':
        return base+'Solve all three parts independently. Use one line per part with vertical bar separators. Only output these three lines replacing bracketed fields with your work:\nA|[chosen name]|[two concise case-specific justifications]\nB|[exact numeric result]|[calculation steps]\nC|[main conclusion]|[brief supporting facts].'
    if kind in ('L2','L3'):
        return base+'Solve all four questions from the exhibits and case. Check for answer disclosure or dependency across questions. Output exactly five pipe-separated rows. First four rows format: question number|chosen letter|ambiguous true or false|curriculum_accurate true or false|brief formula or reasoning. Last row format: leak|true or false|reason. Replace fields by values only, no headers or markdown.'
    return base+'Solve carefully. Verify a single unambiguous answer consistent with the curriculum. Return JSON only: {"brief_work":"compute or reason before choosing, at most 35 words","chosen":"one letter","ambiguous":boolean,"curriculum_accurate":boolean}.'

def parse(task,response):
    if 'align' in task or task['kind'] in ('F1','F2','L1'):
        return json.loads(response[response.index('{'):response.rindex('}')+1])
    lines=[[f.strip() for f in line.strip().strip('|').split('|')]
           for line in response.splitlines() if '|' in line]
    def flag(v):
        return {'true':True,'false':False}[v.lower()]
    if task['kind']=='CR':
        if len(lines)!=3:
            raise ValueError('expected three responses')
        return dict(part_responses=[dict(part_id=i,response=work,final_numeric_or_choice=v) for i,v,work in lines])
    if len(lines)!=5 or lines[-1][0].lower()!='leak':
        raise ValueError('missing leakage check or answer row')
    _,leak,reason=lines[-1]
    return dict(answers=[dict(q_num=int(i),chosen=k,ambiguous=flag(a),curriculum_accurate=flag(c),brief_work=w)
                         for i,k,a,c,w in lines[:4]],
                has_cross_question_dependency_or_leakage=flag(leak),leakage_note=reason)

def prompt(task):
    if 'align' in task:
        system='Independently grade the blind responses against the rubric. Check arithmetic, ambiguity, cross-part dependency and curriculum accuracy. Zero justification credit for a wrong selection. Return only a JSON object with fields '+json.dumps(CONTRACTS['align']['properties'])+'. Include reasons for deductions in issues.'
        return system,task['align'],500
    k=task['kind']
    return instructions(k)+' Be concise. Use at most 25 words of work per MCQ and 60 per essay part.',task['blind'],900 if k=='CR' else 630 if k in ('L2','L3') else 230

def review(model_path,folder,watch,after=0,skip_cases=False):
    from mlx_lm import load,batch_generate
    model,tokenizer=load(model_path)
    while True:
        paths=[p for p in folder.glob('*.request') if not p.with_suffix('.review').exists() and p.stat().st_mtime>after]
        tasks={p:json.loads(p.read_text()) for p in paths}
        if skip_cases:
            paths=[p for p in paths if 'align' in tasks[p] or tasks[p]['kind'] in ('F1','F2','L1')]
        def key(p):
            t=tasks[p]
            return ('0' if 'align' in t else '1' if t['kind']=='L1' else '1'+t['kind'] if t['kind'] in ('L2','L3','CR') else t['kind'], p.stem)
        paths.sort(key=key)
        while paths:
            start=time.monotonic()
            selected=[p for p in paths if key(p)[0]==key(paths[0])[0]][:6]
            paths=paths[len(selected):]
            prompts,budgets=[],[]
            for p in selected:
                system,content,budget=prompt(tasks[p])
                messages=[dict(role='system',content=system),dict(role='user',content=json.dumps(content,ensure_ascii=False))]
                prompts.append(tokenizer.encode(tokenizer.apply_chat_template(messages,tokenize=False,add_generation_prompt=True),add_special_tokens=False))
                budgets.append(budget)
            answers=batch_generate(model,tokenizer,prompts,max_tokens=budgets).texts
            for p,response in zip(selected,answers):
                task=tasks[p]
                result=dict(model=Path(model_path).name,request=fingerprint(task))
                try:
                    value=parse(task,response)
                    align='align' in task
                    schema_ok(CONTRACTS['align'] if align else solver_schema(task['kind']),value)
                    result['grade' if align else 'solver']=value
                except (ValueError,KeyError,IndexError) as e:
                    result['error']=str(e)[:130]
                if not p.with_suffix('.review').exists():
                    tmp=p.with_suffix('.out')
                    tmp.write_text(json.dumps(result,ensure_ascii=False))
                    tmp.rename(p.with_suffix('.review'))
            print(key(selected[0])[0],len(selected),round(time.monotonic()-start,1),flush=True)
            if (folder/'HALT').exists():
                return
        if not watch or (folder/'HALT').exists():
            break
        time.sleep(2)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('model_path')
    cli.add_argument('folder',type=Path)
    cli.add_argument('--skip-cases',action='store_true')
    cli.add_argument('--watch',action='store_true')
    cli.add_argument('--after',type=float,default=0)
    review(**vars(cli.parse_args()))
