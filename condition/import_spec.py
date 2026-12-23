"""Extract only the writer contracts and schemas. Never execute Markdown code."""
import json, re, sys
from pathlib import Path

doc = Path(sys.argv[1]).read_text()
texts = re.findall(r'^```text\n(.*?)\n```', doc, re.M | re.S)
schemas = re.findall(r'^```json\n(.*?)\n```', doc, re.M | re.S)
tracks = ('L1','L2','L3','CR','FRM')
assert len(texts)==10 and len(schemas)==6
result = {t:dict(system=texts[2*i],writer=texts[2*i+1],schema=json.loads(schemas[j]))
          for i,(t,j) in enumerate(zip(tracks,[0,1,1,3,5]))}
result['set_solver'] = json.loads(schemas[2])
result['align'] = json.loads(schemas[4])
result['openers'] = dict(re.findall(r'^\| \*\*\d+%\*\* \| `(\w+)` \| `([^`]+)`',doc,re.M))
result['tiers'] = dict(re.findall(r'^- \*\*`(\w+)`.*?：`([^\n`]+)`',doc,re.M))
result['tiers'] = {k:v for k,v in result['tiers'].items() if k in ('Easy','Standard','Hard')}
assert len(result['openers'])==4 and all(t in result['tiers'] for t in ('Easy','Standard','Hard'))
# Preserve local policy upgrades. Imports update schemas, never replace the
# audited writer constraints with a prior revision of the external templates.
path=Path(__file__).with_name('contracts.json')
current=json.loads(path.read_text())
for t in tracks:
    result[t]['writer']=current[t]['writer']
result['tiers']=current['tiers']
path.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
