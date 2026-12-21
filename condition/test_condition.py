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
        self.assertEqual(Counter(r['kind'] for r in rows),dict(L1=20,L2=4,L3=4,CR=4,F1=20,F2=20))
        probes=list(requests(rows))
        self.assertEqual(len(probes),388)
        self.assertEqual(len({label for label,_ in probes}),388)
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

if __name__=='__main__':
    unittest.main()
