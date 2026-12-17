'use strict';
// Numeric CFA keys preserve the identities in older saves. New keys are
// independent of the order in which exams or topics appear on screen.
const programs={
  CFA:[1,2,3], FRM:['frm1','frm2'], CAIA:['caia1','caia2'], CFP:['cfp']
};
const trackIds=Object.values(programs).flat();
const isCfa=id=>programs.CFA.includes(id);
const programOf=id=>Object.keys(programs).find(name=>programs[name].includes(id));
const partLabel=id=>isCfa(id)?levelNames[id]:tracks[id].part;
const trackName=id=>id==='cfp'?'CFP (U.S.)':programOf(id)+' '+partLabel(id);
const topicName=(id,key)=>isCfa(id)?topics[key]:tracks[id].subjects[key]?.[0];
const guideSources={
  FRM:[
    ['GARP exam overview','https://www.garp.org/frm/program-exams'],
    ['2027 learning objectives','https://www.garp.org/landing/frm-learning-objectives'],
    ['Required readings','https://www.garp.org/frm/readings/required']
  ],
  CAIA:[
    ['CAIA curriculum','https://caia.org/explore-the-curriculum/'],
    ['Exam handbook and study tools','https://caia.org/curriculum-study-tools/']
  ],
  CFP:[
    ['CFP Board domains','https://www.cfp.net/certification-process/exam-requirement/about-the-cfp-exam/what-youll-be-tested-on'],
    ['Exam format','https://www.cfp.net/certification-process/exam-requirement/about-the-cfp-exam/exam-format']
  ]
};
// Subject entries contain the display name and Finch's sampling percentage.
// CAIA includes practice for topics also assessed in written responses.
const tracks={
  frm1:{
    part:'Part I',provider:'GARP',
    intro:'Build the quantitative skills behind financial risk decisions. Practice market instruments, valuation and risk models.',
    format:'The Financial Risk Manager Part I exam has 100 multiple-choice questions in four hours.',
    subjects:{
      foundations:['Foundations of Risk Management',20],
      quantitative:['Quantitative Analysis',20],
      products:['Financial Markets and Products',30],
      valuation:['Valuation and Risk Models',30]
    }
  },
  frm2:{
    part:'Part II',provider:'GARP',
    intro:'Apply risk models to trading books, credit exposures, funding decisions and operational events.',
    format:'The Financial Risk Manager Part II exam has 80 multiple-choice questions in four hours.',
    subjects:{
      market:['Market Risk Measurement and Management',20],
      credit:['Credit Risk Measurement and Management',20],
      operational:['Operational Risk and Resilience',20],
      liquidity:['Liquidity and Treasury Risk Measurement and Management',15],
      investment:['Risk Management and Investment Management',15],
      current:['Current Issues in Financial Markets',10]
    }
  },
  caia1:{
    part:'Level I',provider:'CAIA Association',
    intro:'Compare alternative investments, assess their risks and cash flows, and apply professional ethics.',
    format:'The Chartered Alternative Investment Analyst Level I exam has 200 multiple-choice questions.',
    subjects:{
      ce1:['CAIA Ethical Principles',10],
      cintro:['Introduction to Alternative Investments',22.5],
      creal:['Real Assets',17.5],
      cpriv:['Private Equity',12.5],
      cdebt:['Private Debt',12.5],
      chedge:['Hedge Funds',17.5],
      cdigital:['Digital Assets',7.5]
    }
  },
  caia2:{
    part:'Level II',provider:'CAIA Association',
    intro:'Work through allocation, risk and manager selection decisions from the perspective of an institutional investor.',
    format:'CAIA Level II includes 100 multiple-choice questions and three constructed-response sets. Finch uses multiple-choice practice for all topics and does not grade written responses.',
    subjects:{
      cemerge:['Emerging Topics',10],
      ce2:['CAIA Ethical Principles',10],
      cowners:['Institutional Asset Owners',10],
      calloc:['Asset Allocation',10],
      crisk:['Risk and Risk Management',10],
      cmodels:['Methods and Models',12.5],
      caccess:['Accessing Alternative Investments',10],
      cdiligence:['Due Diligence and Selecting Managers',10],
      cvol:['Volatility and Complex Strategies',10],
      cuniversal:['Universal Investment Considerations',7.5]
    }
  },
  cfp:{
    part:'U.S.',provider:'CFP Board',
    intro:'Use the U.S. CFP Board domains to practice client conversations, household decisions and financial planning calculations.',
    format:'The U.S. CFP exam includes 170 questions across two three-hour sessions. Finch uses standalone questions and short scenarios. Use CFP Board materials for full case studies and current tax rules.',
    subjects:{
      conduct:['Professional Conduct and Regulation',8],
      principles:['General Principles of Financial Planning',15],
      insurance:['Risk Management and Insurance Planning',11],
      investment:['Investment Planning',17],
      tax:['Tax Planning',14],
      retirement:['Retirement Savings and Income Planning',18],
      estate:['Estate Planning',10],
      psychology:['Psychology of Financial Planning',7]
    }
  }
};
for(const [id,track] of Object.entries(tracks))topicKeys[id]=Object.keys(track.subjects);
function samplingTargets(id){
  if(isCfa(id))return Object.entries(blueprint[id]).map(([key,range])=>[key,range[2]]);
  return Object.entries(tracks[id].subjects).map(([key,[,target]])=>[key,target]);
}

// Keep each objective and its independent answer check with its source.
// Account for every input shown in the question, including percentages.
const studyChecks=new Map(),studyObjectives=new Map();
function registerSkill(id,topic,skill){
  const family=id+':'+skill;
  if(!tracks[id]?.subjects[topic]||!/^[-a-zA-Z0-9_]+$/.test(skill)||studyObjectives.has(family)){
    throw Error('Unknown topic or duplicate objective for '+family+' / '+topic);
  }
  studyObjectives.set(family,skill);
  return family;
}
function studyCases(id,topic,rows){
  const parsed=parseRows(rows,8,id+' '+topic);
  for(const [skill,prompt,right,b,c,d,full,simple] of parsed){
    const family=registerSkill(id,topic,skill);
    addQuestion(id,topic,family,0,prompt,[right,b,c,d],full,simple);
  }
}
function studyCalc(id,topic,skill,unit,create,check){
  const family=registerSkill(id,topic,skill);
  studyChecks.set(family,check);
  const seed=Array.from(family).reduce((n,ch)=>(Math.imul(n,31)+ch.charCodeAt(0))>>>0,0);
  const cards=[],prompts=new Set();
  for(let i=0;i<729&&cards.length<48;i++){
    const j=(i*139+seed)%729;
    const [prompt,right,b,c,d,full,simple]=create(j%9+1,Math.floor(j/9)%9+1,Math.floor(j/81)+1);
    if(prompts.has(prompt))continue;
    const numbers=[right,b,c,d];
    if(!numbers.every(Number.isFinite))throw Error('Invalid number for '+family);
    const choices=numbers.map(n=>formatValue(n,unit));
    if(new Set(choices.map(displayedNumber)).size!==choices.length)continue;
    prompts.add(prompt);
    const fill=text=>text.replaceAll('#',()=>choices[0]);
    // Use the input tuple as the variant ID so edits to unrelated templates
    // cannot shift the meaning of an existing saved answer.
    cards.push(addQuestion(id,topic,family,j,prompt,choices,fill(full),fill(simple),true));
  }
  if(!cards.length)throw Error('No distinct inputs for '+family);
  varyRanks(cards,seed);
}
