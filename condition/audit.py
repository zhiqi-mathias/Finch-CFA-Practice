"""Freeze a bank, select complete cases and recompute the release decision."""
import argparse
import json
from pathlib import Path
from calibration import sample, evaluate, SEED
from pipeline import ROOT, fingerprint, require, CONTRACTS
from panel import prompts, ROTATE, INSTR


def requests(rows):
    for r in rows:
        for label,instruction,packet,limit in prompts(r,True):
            yield r['id']+'-'+label,(instruction,json.dumps(packet,ensure_ascii=False),limit)


def freeze(rows,excluded,models,seed=SEED):
    ids=[r['id'] for r in sample(rows,seed,excluded)]
    return dict(bank=fingerprint(rows),writer=fingerprint(CONTRACTS),judge=fingerprint(INSTR),
                solver=fingerprint(ROTATE),models=models,seed=seed,excluded=excluded,ids=ids)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['freeze','report'])
    parser.add_argument('bank',type=Path)
    parser.add_argument('--output',type=Path,default=ROOT/'runs')
    args=parser.parse_args()
    dest=args.output
    def read(name):
        return json.loads((dest/(name+'.json')).read_text())
    def save(name,content):
        (dest/(name+'.json')).write_text(json.dumps(content,indent=2)+'\n')
    rows=json.loads(args.bank.read_text())
    if args.action=='freeze':
        require(not (dest/'protocol.json').exists(),'use a fresh run folder')
        config=freeze(rows,read('excluded-ids'),read('models'))
        save('protocol',config)
        save('sample',config['ids'])
        print('Evaluation units',len(config['ids']))
        return
    report=evaluate(rows,read('protocol'),read('panels'),read('comparators'))
    save('calibration',report)
    for model,panel in report['models'].items():
        for group,stats in panel['full'].items():
            print(model[:12],group,stats)
    print('Holds',report['holds'])


if __name__=='__main__':
    main()
