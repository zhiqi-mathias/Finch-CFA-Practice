"""Closed-book cyclic permutations, reusing only common prompt prefixes."""
import argparse
from pathlib import Path
import json
import os
from panel import prompts, model_digest, ROTATE
from pipeline import fingerprint, require


def run(rows, path, dest):
    import mlx.core as mx
    from mlx_lm import load, batch_generate
    from mlx_lm.models.cache import make_prompt_cache

    model, tokenizer=load(path)
    stamp=model_digest(path)
    dest.mkdir(exist_ok=True,parents=True)
    result=dest/'rotations.json'
    cache=json.loads(result.read_text()) if result.exists() else {}
    for index,r in enumerate(rows):
        if r['kind']=='CR':
            continue
        digest=fingerprint(r['data'])
        if r['id'] in cache:
            saved=cache[r['id']]
            require((saved['digest'],saved['model'],saved['protocol'])==(digest,stamp,fingerprint(ROTATE)),
                    'use a separate output for a different bank/model/protocol')
            continue
        requests={}
        for label,instruction,packet,_ in prompts(r,True):
            if label=='judge':
                continue
            messages=[dict(role='system',content=instruction),dict(role='user',content=json.dumps(packet,ensure_ascii=False))]
            requests[label]=tokenizer.encode(tokenizer.apply_chat_template(messages,tokenize=False,add_generation_prompt=True),add_special_tokens=False)
        # No generated text is part of the shared context.
        prefix=os.path.commonprefix(list(requests.values()))
        state=make_prompt_cache(model)
        model(mx.array([prefix]),cache=state)
        mx.eval([c.state for c in state])
        tails=[ids[len(prefix):] for ids in requests.values()]
        answers=batch_generate(model,tokenizer,tails,prompt_caches=[state]*len(tails),max_tokens=5).texts
        picks={k:a.strip('*. ()\n') for k,a in zip(requests,answers)}
        cache[r['id']]=dict(model=stamp,protocol=fingerprint(ROTATE),digest=digest,rotations=picks)
        tmp=result.with_suffix('.tmp')
        tmp.write_text(json.dumps(cache))
        tmp.replace(result)
        print(index+1,len(rows),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('bank',type=Path)
    parser.add_argument('sample',type=Path)
    parser.add_argument('model')
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    ids=json.loads(args.sample.read_text())
    bank={r['id']:r for r in json.loads(args.bank.read_text())}
    run([bank[k] for k in ids],args.model,args.output)
