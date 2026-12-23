import unittest
import json
import copy
from collections import Counter
from pipeline import *
from common_validators import safe_eval_expr,sync
from release import verify,FRACS


def read_bank():
    raw=(ROOT.parent/'exam-bank.js').read_text()
    return json.loads(raw.removeprefix('const examBank=').strip().removesuffix(';'))


class Checks(unittest.TestCase):
    def test_form_blueprints(self):
        for k,n in dict(L1=180,L2=22,L3=22,F1=100,F2=80).items():
            rows=blueprint(k,'pm')
            self.assertEqual(len(rows),n)
            if k=='L3':
                self.assertEqual(sum(r['kind']=='CR' for r in rows),11)
                self.assertEqual(sum(r['topic']=='pm' for r in rows),7)
            if k=='L1':
                self.assertTrue(.35<=sum(r['types'][0] for r in rows)/n<=.45)
                for key,(lo,hi) in FRACS.items():
                    group=[r for r in rows if r['topic']==key]
                    self.assertTrue(lo<=sum(r['types'][0] for r in group)/len(group)<=hi)
            if k.startswith('F'):
                self.assertEqual([sum(r['opener']==s for r in rows)/n for s in CONTRACTS['openers']],[.30,.25,.25,.20])
    def test_arithmetic(self):
        for invalid in ['pow(1,2)','1e999','1/0','0**-1','5//2','-1**(3000**9)','5%2','open("x")','True','(-3)**0.5']:
            with self.assertRaises((ArithmeticError,ValueError)):
                safe_eval_expr(invalid)
        self.assertEqual(sync('0.0614','6.15%')[1],'6.14%')
        self.assertEqual(sync('5000/2','USD 2,300.00')[1],'USD 2,500.00')
    def test_bank(self):
        verify(read_bank(),json.loads((ROOT/'reviews.json').read_text()))
    def test_blindness_and_rejection(self):
        for row in read_bank():
            data=row['data']
            k=row['kind']
            for field in ['answer','explanation','calc_expression','rubric_items','guideline_answer','distractor_rationale','expected_numeric_answer']:
                self.assertNotIn('"'+field+'"',json.dumps(blind(k,row['topic'],data)))
            reports=json.loads((ROOT/'reviews.json').read_text())[row['id']]
            sol=reports['solver']
            if k=='CR':
                for err in [dict(score_earned_out_of_12=9),dict(has_cross_part_dependency=True),dict(curriculum_accurate=False)]:
                    with self.assertRaises(ValueError):
                        gate(k,data,sol,{**reports['grade'],**err})
                broken=copy.deepcopy(data)
                broken['parts'][0]['rubric_items'][1]['points']+=1
                with self.assertRaises(ValueError):
                    normalize(k,broken,row)
            elif k in ('L2','L3'):
                with self.assertRaises(ValueError):
                    gate(k,data,{**sol,'has_cross_question_dependency_or_leakage':True})
                with self.assertRaises(ValueError):
                    gate(k,data,{**sol,'answers':sol['answers'][:3]})
            else:
                for err in [dict(ambiguous=True),dict(chosen='B' if data['answer']=='A' else 'A')]:
                    with self.assertRaises(ValueError):
                        gate(k,data,{**sol,**err})
    def test_all_compiled_cases(self):
        records=read_bank()
        data={r['id']:r for r in records}
        raw=(ROOT.parent/'exam-forms.js').read_text()
        plans=json.loads(raw.removeprefix('const examForms=').strip().removesuffix(';'))
        self.assertEqual(set(plans),{'pm','private','wealth'})
        for path,forms in plans.items():
            self.assertTrue(forms)
            for form in forms:
                self.assertEqual(len(set(form)),22)
                cases=[data[i] for i in form]
                self.assertEqual([r['kind'] for r in cases],['L3']*11+['CR']*11)
                self.assertEqual(Counter(r['tier'] for r in cases),dict(Easy=4,Standard=14,Hard=4))
                topics=Counter(r['topic'] for r in cases)
                self.assertEqual(set(topics),{path,'alloc','build','perf','risk','ethics'})
                self.assertEqual(topics[path],7)
                keys=Counter(q['answer'] for r in cases[:11] for q in r['data']['questions'])
                self.assertTrue(all(.28<=keys[k]/44<=.38 for k in 'ABC'))

    def test_audit_inputs(self):
        from audit import sample, requests
        rows=list(sample(read_bank()))
        self.assertEqual(Counter(r['kind'] for r in rows),dict(L1=36,L2=20,L3=20,CR=20,F1=20,F2=20))
        probes=list(requests(rows))
        self.assertEqual(len(probes),136+748)
        self.assertEqual(len({label for label,_ in probes}),len(probes))
        for _,(_,payload,_) in probes:
            for key in ['answer','explanation','rubric_items','guideline_answer','tier','expected_numeric_answer']:
                self.assertNotIn('"'+key+'"',payload)

    def test_receipt_binding(self):
        item=read_bank()[0]
        reports=json.loads((ROOT/'reviews.json').read_text())
        row=copy.deepcopy(item)
        row['data']['explanation']+=' Changed.'
        with self.assertRaises(ValueError):
            verify([row]+read_bank()[1:],reports,False)
        for report in reports.values():
            self.assertTrue(report['model'])
            solver=report['solver']
            for a in solver.get('answers',solver.get('part_responses',[solver])):
                self.assertRegex(a.get('brief_work',a.get('response','')),r'^sha256:[0-9a-f]{64}$')

    def test_retry_cap(self):
        manual=[]
        calls=[]
        def bad(*a):
            calls.append(a)
            return {}
        plan=dict(id='example',kind='L1',topic_name='Financial Statement Analysis',focus='Inventory accounting',tier='Easy',types=[False])
        self.assertIsNone(produce(plan,bad,lambda *_:None,None,manual))
        self.assertEqual(len(calls),4)
        self.assertEqual(len(manual[0]['failures']),4)
    def test_alerts(self):
        q=dict(answer='A',stem='You consider a purchase of securities',is_calculation=True)
        issues=alerts([dict(kind='F2',data=q)]*100)
        self.assertEqual({x[2] for x in issues},{'prefix','keys','calculation'})
        self.assertTrue(audit_due(499,501,'x','x'))
        self.assertTrue(audit_due(1,2,'x','y'))
        self.assertFalse(audit_due(1,2,'x','x'))

    def test_sign_and_rounding(self):
        from common_validators import printed
        for expr,fmt,expected in [('-10','USD-10.00','-USD10.00'),('-10','USD -10.00','USD -10.00'),
                                  ('-1/3','-USD0.33','-USD0.33'),('-1300','-USD1,300','-USD1,300')]:
            self.assertEqual(sync(expr,fmt)[1],expected)
            self.assertLess(printed(expected),0)
        r=next(r for r in read_bank() if r['id']=='l1-shortput')
        q=normalize('L1',r['data'],dict(r,revision=12))
        self.assertEqual(list(q['options'].values()),['-USD10.00','-USD4.00','USD4.00'])
        self.assertEqual(q['answer'],r['data']['answer'])

    def test_deep_not_long(self):
        from evidence import validate, editorial, inputs
        row=next(r for r in read_bank() if r['id']=='f1-quantitative-geometric')
        row['data']['stem']+=' More context without any additional information.'*4
        notes=[dict(focus='compound return',facts=[row['data']['stem']],steps=['Apply one formula'],
                    traps={c:'wrong rate '+c for c in 'ABCD' if c!=row['data']['answer']})]
        with self.assertRaisesRegex(ValueError,'steps'):
            validate(dict(row,tier='Hard'),notes)
        validate(dict(row,tier='Easy'),notes)
        notes[0]['steps'].append('Write out the product')
        row['tier']='Standard'
        with self.assertRaisesRegex(ValueError,'shorter solution'):
            editorial(row,notes,dict(reviewer='audit',digest=fingerprint([row,notes]),checks=[dict(shortest_steps=1)]))
        notes[0]['traps']={}
        with self.assertRaisesRegex(ValueError,'distractor'):
            validate(row,notes)
        self.assertEqual(inputs('Exhibit 2 in 2027. 15%, 15% or 0.15.'),{.15})

    def test_case_only(self):
        from evidence import validate
        row=next(r for r in read_bank() if r['kind']=='L2')
        notes=[dict(focus='valuation',steps=['estimate','discount'],facts=[row['data']['vignette'][:20]] )]*4
        with self.assertRaisesRegex(ValueError,'case evidence'):
            validate(row,notes)

    def test_tier_veto_and_missing_scores(self):
        from calibration import summarize
        rows=[dict(kind='F1',id=str(i),tier=t) for i,t in enumerate(['Easy']+['Standard']*3+['Hard'])]
        ratings={r['id']:dict(expected=p,realism=90,status='OK') for r,p in zip(rows,[82,66,66,66,77])}
        report=summarize(rows,ratings)
        self.assertEqual(report['all/all']['status'],'pass')
        self.assertEqual(report['F1/Hard']['status'],'fail')
        del ratings['4']
        report=summarize(rows,ratings)
        self.assertEqual(report['F1/Hard']['status'],'unverified')
        self.assertEqual(report['F1/all']['status'],'insufficient')

    def test_reuse_and_retirement(self):
        from release import retire
        from calibration import sample
        from audit import freeze
        rows=read_bank()
        changed=copy.deepcopy(rows[0])
        changed['data']['stem']+=' Revised.'
        with self.assertRaisesRegex(ValueError,'fresh ID'):
            retire(rows,[changed])
        changed['id']='v12-'+changed['id']
        self.assertEqual(retire([rows[0]],[changed]),rows[:1])
        skip=[r['id'] for r in rows if r['kind']=='F1'][:10]
        plan=freeze(rows,skip,{})
        self.assertFalse(set(skip)&set(plan['ids']))
        self.assertEqual(plan['ids'],[r['id'] for r in sample(rows[::-1],excluded=skip)])
        with self.assertRaisesRegex(ValueError,'insufficient'):
            list(sample(rows,excluded=[r['id'] for r in rows if r['kind']=='CR']))

    def test_calibration_cannot_be_bypassed(self):
        from calibration import evaluate, require_release
        from audit import freeze
        from tempfile import TemporaryDirectory
        rows=read_bank()
        plan=freeze(rows,[],{})
        self.assertIn('two independent families required',evaluate(rows,plan,[],{})['holds'])
        plan['bank']='stale'
        self.assertIn('changed bank or sample',evaluate(rows,plan,[],{})['holds'])
        with TemporaryDirectory() as d, self.assertRaisesRegex(ValueError,'unverified'):
            require_release(rows,Path(d),{})

    def test_rotation_mapping(self):
        from calibration import score_rotations
        from panel import parse
        for kind in ('L1','F1'):
            r=next(x for x in read_bank() if x['kind']==kind)
            q=r['data']
            letters='ABCD'[:len(q['options'])]
            picks={'0-'+str(n):letters[letters.index(q['answer'])-n] for n in range(len(letters))}
            answer=dict(model='a',protocol='p',digest=fingerprint(q),rotations=picks)
            summary,freq=score_rotations([r],{r['id']:answer},'a','p')
            self.assertEqual(summary[kind]['correct'],len(letters))
            self.assertEqual(freq[r['id']+'/0'][q['answer']],len(letters))
            self.assertEqual(score_rotations([r],{r['id']:answer},'b','p')[0][kind]['valid'],0)
        for bad in ('[82,66,1]', '[200,60,2,0]', '[88,65,2,true]', '[]', '[80,60,1,0] [90,60,1,0]'):
            self.assertIsNone(parse(bad))


if __name__=='__main__':
    unittest.main()
