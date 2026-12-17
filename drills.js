// Reproducible problem sets. Each family is sampled before repeating its variants.
const twoPlaces=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const wholeContracts=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const money=n=>(n<0?'−':'')+'$'+twoPlaces.format(Math.abs(n));
function formatValue(n,unit){
  if(unit[0]==='$')return money(n)+unit.slice(1);
  return (unit===' contracts'?wholeContracts:twoPlaces).format(n)+unit;
}
const stems=new Set(bank.map(z=>z.q));
const displayedNumber=text=>parseFloat(text.replaceAll(',','').replace('−','-').replace('$',''));

// The first set of choices also determines which input tuples have stable
// saved IDs. Additional error formulas use exactly the same scenario.
const variantsPerFamily=48;
const answerGap=0.02;
const choiceSources=new Map();
function withMistake(text,amount,reason){
  if(!Number.isFinite(amount)||!reason.includes('@'))throw Error('A mistake needs a result and an @ reference');
  return {text,amount,reason};
}

function calculationSet(family,width,unit,seed,create,used=new Set(),serialIds=false){
  const format=n=>formatValue(n,unit);
  const plans=[],prompts=new Set();
  let randomSeed=seed;
  const random=()=>((randomSeed=Math.imul(randomSeed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<729&&plans.length<variantsPerFamily;i++){
    const j=(i*139+seed)%729;
    const [prompt,...row]=create(j%9+1,Math.floor(j/9)%9+1,Math.floor(j/81)+1);
    if(used.has(prompt)||prompts.has(prompt))continue;
    const [full,simple]=row.splice(-2);
    if(row.length<width||!row.every(Number.isFinite))throw Error('Invalid calculation in '+family);
    const base=row.slice(0,width).map(format);
    if(new Set(base.map(displayedNumber)).size!==width)continue;
    const variant=serialIds?plans.length:j;
    const correct=displayedNumber(base[0]),alternatives=new Map();
    // Compare printed values, including negative amounts and rounded contracts.
    // For a zero answer, distinct displayed numbers supply the absolute floor.
    for(const text of [...base.slice(1),...row.slice(width).map(format)]){
      const value=displayedNumber(text);
      if(value===correct||Math.abs(value-correct)+1e-10<answerGap*Math.abs(correct))continue;
      if(!alternatives.has(value))alternatives.set(value,text);
    }
    const lower=[],higher=[];
    for(const [n,text] of alternatives)(n<correct?lower:higher).push(text);
    const ranks=Array.from({length:width},(_,k)=>k).filter(k=>k<=lower.length&&width-1-k<=higher.length);
    if(!ranks.length)throw Error(`${family}-${variant} needs more distinct same-scenario errors`);
    prompts.add(prompt);
    plans.push({prompt,variant,base,lower,higher,ranks,full,simple,tie:random()});
  }
  if(plans.length!==variantsPerFamily){
    throw Error(`${family} produced ${plans.length} distinct variants, expected ${variantsPerFamily}`);
  }
  // Allocate the least flexible cases first. Keep the original ID and bank
  // order independent of which numerical rank is used.
  const counts=Array(width).fill(0);
  for(const plan of [...plans].sort((a,b)=>a.ranks.length-b.ranks.length||a.tie-b.tie)){
    const {ranks,base,lower,higher}=plan;
    const min=Math.min(...ranks.map(k=>counts[k]));
    const tied=ranks.filter(k=>counts[k]===min);
    const rank=tied[Math.floor(random()*tied.length)];
    counts[rank]++;
    const choices=[base[0],...lower.slice(0,rank),...higher.slice(0,width-1-rank)];
    const explain=text=>text.replaceAll('#',()=>choices[0]);
    plan.choices=choices;
    const worked=plan.full;
    if(typeof worked!=='string'){
      const value=format(worked.amount);
      if(choices.slice(1).includes(value)){
        plan.mistake={value,reason:worked.reason.replaceAll('@',()=>value)};
      }
    }
    plan.full=explain(worked.text??worked);
    plan.simple=explain(plan.simple);
  }
  return plans;
}

function addCalculations(level,topic,family,plans){
  for(const {prompt,variant,choices,full,simple,base,lower,higher,mistake} of plans){
    const card=addQuestion(level,topic,family,variant,prompt,choices,full,simple,true);
    if(mistake)card.mistake=mistake;
    choiceSources.set(card.id,{base,alternatives:[...lower,...higher]});
    stems.add(prompt);
  }
}
let serial=0;
function drill(l,t,unit,create){
  const family='math'+(serial+1);
  addCalculations(l,t,family,calculationSet(family,3,unit,(serial+1)*53,create,stems,true));
  serial++;
}
drill(1,'quant','$',(a,b,c)=>{
 let p=500*(a+1),r=b+2,n=c+1;
 return [`You invest $${p} for ${n} years at ${r}% interest compounded annually. What is the ending balance?`,
    p*(1+r/100)**n,p*(1+r*n/100),p*(1+r/100)**(n-1),
    p*(1+r/100)**(n+1),p*(1+r/100)**(2*n),p,
    withMistake(`Future value = principal × (1 + annual rate) raised to the number of years. Here, $${p} × (1.${String(r).padStart(2,'0')})^${n} = #.`,p*(1+r*n/100),
    `Applying simple interest to the initial deposit gives @. Annual compounding also earns interest on earlier interest.`),
    `Grow the full balance by ${r}% each year, including past interest. It reaches #.`];
});
drill(1,'quant','$',(a,b,c)=>{
 let p=1000*(a+1),r=b+2,n=c+1;
 return [`You need $${p} in ${n} years. At a ${r}% annual compound return, how much must you invest today?`,
    p/(1+r/100)**n,p/(1+r*n/100),p*(1+r/100)**n,
    p/(1+r/100)**(n+1),p/(1+r/100)**(2*n),p,
    `Present value = future cash flow ÷ (1 + rate) raised to the number of years. Discount $${p} for ${n} periods at ${r}% to get #.`,
    `Work backward. Divide $${p} by ${1+r/100} once for each year. You need # today.`];
});
drill(1,'quant','%',(a,b,c)=>{
 let x=10+a,y=b+1;
 return [`A fund gains ${x}% in year one and loses ${y}% in year two. What is its cumulative two-year return?`,
    x-y-x*y/100,x-y,(x-y)/2,
    x-y+x*y/100,-y,
    `Multiply the growth factors, then subtract one. (1 + ${x}%) × (1 − ${y}%) − 1 = #. The second return applies to the larger balance.`,
    `Start with $100. After the gain you have $${100+x}. Take ${y}% off that new balance for a two-year return of #.`];
});
drill(1,'quant','%',(a,b,c)=>{
 let p=10*a,x=b+9,y=c;
 return [`An asset gains ${x}% with ${p}% probability and loses ${y}% otherwise. What is its expected return?`,
    (p*x-(100-p)*y)/100,(p*x+(100-p)*y)/100,(x-y)/2,
    p*x/100,-(100-p)*y/100,x,-y,
    `Weight each outcome by its probability. ${p}% × ${x}% + ${100-p}% × (−${y}%) = #. The loss enters with a negative sign.`,
    `Give the gain a ${p}% weight and the loss a ${100-p}% weight. Subtract the weighted loss to get #.`];
});
drill(1,'econ','%',(a,b)=>{
 let n=a+9,i=b;
 return [`An investment earns ${n}% nominally while inflation is ${i}%. What is the exact real return to two decimal places?`,
    100*((100+n)/(100+i)-1),n-i,n+i,
    100*(n-i)/(100+n),n-i-n*i/100,n,
    withMistake(`Use the exact Fisher relationship. (1 + ${n}%) ÷ (1 + ${i}%) − 1 = #.`,n-i,
    `Subtracting inflation gives @, an approximation that skips the adjustment for the new price level.`),
    `Your money grew to ${100+n} while prices grew to ${100+i}. Divide the two, then take off one to get #.`];
});
drill(1,'econ','',(a,b)=>{
 let p=a+2,q=b+6;
 return [`A price increase of ${p}% reduces quantity demanded by ${q}%. Using these percentage changes, what is the absolute price elasticity of demand?`,
    q/p,p/q,q/p+1,
    q/(p+q),100*q/p,
    `The magnitude of elasticity is the absolute percentage change in quantity divided by the percentage change in price. ${q} ÷ ${p} = #.`,
    `Divide the quantity change by the price change, ignoring the minus sign. ${q} ÷ ${p} gives #.`];
});
drill(1,'report','×',(a,b,c)=>{
 let ca=200+10*a,cl=50+b*5,i=c*10;
 return [`A firm has $${ca} million in current assets, including $${i} million in inventory, and $${cl} million in current liabilities. What is its current ratio?`,
    ca/cl,(ca-i)/cl,cl/ca,
    (ca+i)/cl,(ca+cl)/cl,
    withMistake(`The current ratio includes all current assets. Divide $${ca} million by $${cl} million to obtain #.`,(ca-i)/cl,
    `Excluding inventory gives @. The current ratio includes inventory.`),
    `Inventory counts here. Divide all ${ca} by ${cl} to get #.`];
});
drill(1,'report','%',(a,b,c)=>{
 let s=400+50*a,cost=b*30,op=c*10;
 return [`Revenue is $${s} million, cost of goods sold is $${cost} million and other operating expenses are $${op} million. What is the gross profit margin?`,
    100*(s-cost)/s,100*(s-cost-op)/s,100*cost/s,
    100*(s-cost)/cost,100*(s-cost+op)/s,100*(s-op)/s,
    withMistake(`Gross profit is revenue minus cost of goods sold. Divide ${s-cost} by ${s} to get #.`,100*(s-cost-op)/s,
    `Deducting other operating expenses too gives the operating margin of @.`),
    `Take only the cost of goods out of sales, then divide by sales. You keep # before other expenses.`];
});
drill(1,'report','$',(a,b,c)=>{
 let cost=10000+a*1000,v=500*b,n=c+2;
 return [`Equipment costs $${cost}, has a $${v} residual value and lasts ${n} years. What is a full year of straight-line depreciation?`,
    (cost-v)/n,cost/n,(cost+v)/n,
    (cost-v)/(n+1),(cost-v)/n-v/n,
    `Annual depreciation allocates the depreciable cost evenly over useful life. ($${cost} − $${v}) ÷ ${n} = #.`,
    `Set aside the $${v} you expect back. Split the rest over ${n} years to get # per year.`];
});
drill(1,'corp','%',(a,b)=>{
 let r=a+4,t=15+b*2;
 return [`A company borrows at ${r}%. Interest is fully deductible and the marginal tax rate is ${t}%. What is the after-tax cost of debt?`,
    r*(1-t/100),r*t/100,r*(1+t/100),
    r,r*t/(100-t),
    `The tax deduction reduces borrowing cost by the interest tax shield. Multiply ${r}% by (1 − ${t}%) to obtain #.`,
    `Tax savings cover ${t}% of the interest. The remaining cost is #.`];
});
drill(1,'corp',' days',(a,b,c)=>{
 let inv=a*5+30,rec=15+b*4,pay=c*3+10;
 return [`A company holds inventory for ${inv} days, collects receivables in ${rec} days and pays suppliers after ${pay} days. What is its cash conversion cycle?`,
    inv+rec-pay,inv+rec+pay,inv+rec,
    inv-pay,rec-pay,
    `Cash conversion cycle = inventory days + receivable days − payable days. ${inv} + ${rec} − ${pay} = #. Supplier credit delays cash outflow.`,
    `Add the time to sell and collect. Take off the ${pay} days suppliers let you wait. That leaves #.`];
});
drill(1,'equity','×',(a,b)=>{
 let p=a*5+15,e=b+1;
 return [`A stock trades at $${p} per share. Trailing earnings per share are $${e}. What is the trailing P/E ratio?`,
    p/e,e/p,p/(e+1),
    p/(e-1),(p+e)/e,
    `Trailing P/E uses the current price and the last twelve months of earnings per share. $${p} ÷ $${e} = #.`,
    `Divide what you pay by what each share earned. ${p} ÷ ${e} gives #.`];
});
drill(1,'equity','%',(a,b,c)=>{
 let p=a*5+25,g=b+2,d=c*.5;
 return [`A share bought for $${p} is sold for $${p+g} after paying a ${money(d)} dividend. What is the holding period return?`,
    100*(g+d)/p,100*g/p,100*(g+d)/(p+g),
    100*(g+2*d)/p,100*(g+d)/(p-d),
    `Holding period return includes both capital gain and dividends. ($${g} + ${money(d)}) ÷ $${p} = #. Use the starting price as the denominator.`,
    `You earned $${g} on the price plus ${money(d)} in cash. Divide that total by $${p} to get #.`];
});
drill(1,'bond','%',(a,b)=>{
 let p=900+20*a,c=20+10*b;
 return [`A bond with $1,000 face value pays $${c} in coupons per year and trades at $${p}. What is its current yield?`,
    100*c/p,c/10,50*c/p,
    200*c/p,100*c/(p-c),100*c/(p+c),
    withMistake(`Current yield uses annual coupon income divided by the current price. $${c} ÷ $${p} = #.`,c/10,
    `Dividing by face value gives the coupon rate of @.`),
    `You receive $${c} for every $${p} you pay today. That is #.`];
});
drill(1,'bond','$',(a,b)=>{
 let n=a+1,r=b+1;
 return [`A zero-coupon bond pays $1,000 in ${n} years. What is its price at a ${r}% yield with annual compounding?`,
    1000/(1+r/100)**n,1000/(1+r*n/100),1000/(1+r/100)**(n-1),
    1000/(1+r/100)**(n+1),1000/(1+r/100)**(2*n),1000,1000/(1+r/100)**(n+2),
    `There is one cash flow, so price = $1,000 ÷ (1 + ${r}%)^${n} = #. There are no periodic coupons to add.`,
    `Work backward from $1,000 for ${n} years at ${r}%. Today’s value is #.`];
});
drill(1,'deriv','$',(a,b,c)=>{
 let k=40+a*5,g=b+10,p=c;
 return [`A call has a $${k} strike and costs $${p} per share. At expiry the stock is $${k+g}. Ignoring financing costs, what is the buyer’s net profit per share?`,
    g-p,g,g+p,
    g-2*p,-p,
    `Call payoff is the greater of zero and spot less strike. Here the payoff is $${g}. Deduct the $${p} premium to obtain a net profit of #.`,
    `You gain $${g} by buying below market. Subtract the $${p} fee and keep #.`];
});
drill(1,'deriv','$',(a,b,c)=>{
 let k=50+a*5,g=b+10,p=c;
 return [`A put option costs $${p} per share and has a strike of $${k}. At expiration the stock trades at $${k-g}. What is the put’s payoff per share before the premium?`,
    g,g-p,g+p,
    0,k-g,
    withMistake(`A put pays max(strike − spot, 0). The strike exceeds spot by $${g}, so payoff is #.`,g-p,
    `Deducting the premium gives a profit of @. The question asks for payoff before costs.`),
    `You can sell for $${k} instead of $${k-g}. The difference is # before costs.`];
});
drill(1,'alt','$ million',(a,b)=>{
 let x=20+5*a,r=b+3;
 return [`A building earns stabilized annual net operating income of $${x} million. At a ${r}% capitalization rate, what is its estimated value?`,
    x*100/r,x*100/(r+1),x*100/(r-1),
    x*100/(r*2),x*200/r,
    `Direct capitalization values the building as net operating income divided by the capitalization rate. $${x} million ÷ ${r}% = #.`,
    `The annual income is ${r}% of the building’s value. Divide by ${r/100} to get #.`];
});
drill(1,'port','%',(a,b,c)=>{
 let beta=(a+6)/10,r=b,p=c+1;
 return [`A stock has a beta of ${beta}. The risk-free rate is ${r}% and the market risk premium is ${p}%. What return does CAPM imply?`,
    r+beta*p,beta*p,r+p,
    beta*(r+p),r+beta*(p-r),r+p/beta,r+beta*p+p,
    `CAPM adds the risk-free rate to beta times the market risk premium. ${r}% + ${beta} × ${p}% = #. The premium is already net of the risk-free rate.`,
    `Start at ${r}%. Add ${beta} times the extra ${p}% for market risk. That gives #.`];
});
drill(1,'port','',(a,b,c)=>{
 let p=a+10,r=b,s=c+10;
 return [`A portfolio earns ${p}% with ${s}% volatility. The risk-free rate is ${r}%. What is its Sharpe ratio?`,
    (p-r)/s,p/s,(p+r)/s,
    (p-r)/(s+r),r/s,
    `Sharpe ratio = (portfolio return − risk-free rate) ÷ portfolio standard deviation. (${p}% − ${r}%) ÷ ${s}% = #.`,
    `Take the extra ${p-r}% above cash and divide by ${s}% risk. That gives #.`];
});
drill(2,'equity','$',(a,b,c)=>{
 let d=(a+2)*.5,g=b,r=g+3+c;
 return [`Next year’s dividend is ${money(d)}. An analyst forecasts perpetual growth of ${g}% with a ${r}% required return. What is the Gordon model value per share?`,
    d*100/(r-g),d*(100+g)/(r-g),d*100/r,
    d*100/(r+g),d*100/(r-g)+d,d*100/(r-g)*(1+r/100),
    `Gordon value = next dividend ÷ (required return − growth). ${money(d)} ÷ ${r-g}% = #. The dividend is already next year’s, so no extra growth applies.`,
    `The gap between return and growth is ${r-g}%. Divide next year’s dividend by that gap to get #.`];
});
drill(2,'equity','$',(a,b,c)=>{
 let book=20+a*5,r=b+5,e=c+8;
 return [`Opening book value is $${book} per share. Forecast EPS is $${e} and the cost of equity is ${r}%. What is forecast residual income per share?`,
    e-book*r/100,e,e+book*r/100,
    e-2*book*r/100,e-book*e/100,book*r/100,-(e-book*r/100),
    `Residual income deducts a charge on opening equity from earnings. The charge is ${r}% × $${book} = ${money(book*r/100)}. Subtract that from $${e} for #.`,
    `Owners require ${money(book*r/100)} on their capital. After paying for that, earnings leave #.`];
});
drill(2,'equity','$ million',(a,b,c)=>{
 let e=150+10*a,w=b*2,cap=c*5+30,v=e*.75+25-cap;
 return [`A firm reports EBIT of $${e}m, depreciation of $25m, capex of $${cap}m and a $${w}m increase in operating working capital. At a 25% tax rate, what is FCFF?`,
    v-w,v+w,v-w-25,
    v,v-w+cap,v-w-e*.25,
    `FCFF starts with after-tax EBIT, adds depreciation and subtracts capital spending and working capital investment. In millions, ${e} × 0.75 + 25 − ${cap} − ${w} gives #.`,
    `Take 75% of EBIT, add back the $25m noncash cost and take out both cash investments. That leaves #.`];
});
drill(2,'report','$ million',(a,b,c)=>{
 let p=20+3*a,net=40+b*5,d=c*3;
 return [`An investor applies the equity method to a ${p}% interest initially worth $100m. The associate earns $${net}m and pays $${d}m in dividends. With no other adjustments, what is the ending balance?`,
    100+p*(net-d)/100,100+p*net/100,100+p*d/100,
    100+p*(net+d)/100,100-p*d/100,100+net-d,p*(net-d)/100,
    `Add the investor’s share of earnings and subtract its share of dividends. In millions, 100 + ${p}% × (${net} − ${d}) = #.`,
    `Only retained profit adds to the stake. Add ${p}% of $${net-d}m to the original $100m to get #.`];
});
drill(2,'report','$ million',(a,b,c)=>{
 let a1=400+a*10,p=500+b*5,fee=c*2;
 return [`A buyer pays $${p}m for 100% of a business with identifiable net assets worth $${a1}m at fair value. Separate acquisition advisory fees are $${fee}m. What goodwill is recognized under IFRS?`,
    p-a1,p-a1+fee,p-a1-fee,
    p-a1+2*fee,p-a1-2*fee,
    `In this full purchase, goodwill is consideration less identifiable net assets at fair value. Advisory costs are expensed separately. $${p}m − $${a1}m = #.`,
    `Ignore the advisory bill. The premium above net asset value is #.`];
});
drill(2,'quant','',(a,b,c)=>{
 let coef=(a+8),se=b+1,k=c;
 return [`An analyst estimates a regression slope of ${coef} with a standard error of ${se}. What is the t-statistic for testing whether the slope equals ${k}?`,
    (coef-k)/se,coef/se,(coef+k)/se,
    (coef-k)/(se*se),-(coef-k)/se,
    withMistake(`Compute (estimated coefficient − hypothesized coefficient) ÷ standard error. (${coef} − ${k}) ÷ ${se} = #.`,coef/se,
    `Using zero as the null value gives @. This test uses ${k}.`),
    `The estimate is ${coef-k} above the target. Divide that gap by ${se} to get # standard errors.`];
});
drill(2,'quant','%',(a,b,c)=>{
 let tot=150+10*a,err=10*b+5;
 return [`In an OLS model with an intercept, total sum of squares is ${tot} and residual sum of squares is ${err}. What percentage of variation does the model explain?`,
    100*(1-err/tot),100*err/tot,100*(1-err/(tot+err)),
    100*(1-err/tot)**2,100*Math.sqrt(1-err/tot),100*(1-(err/tot)**2),
    `R² equals one minus unexplained variation divided by total variation. 1 − ${err} ÷ ${tot} = #.`,
    `Of ${tot} total units, ${tot-err} are explained. That is #.`];
});
drill(2,'econ','',(a,b,c)=>{
 let spot=100+a*5,d=b+1,f=c;
 return [`Spot is ${spot} home currency units per foreign unit. One-year rates are ${d}% at home and ${f}% abroad. What is the one-year covered parity forward rate in the same units?`,
    spot*(100+d)/(100+f),spot*(100+f)/(100+d),spot*(1+d/100),
    spot/(1+f/100),spot*(1-d/100)/(1+f/100),spot*(1+d/100)*(1+f/100),spot/(1-d/100),
    `For a home-per-foreign quote, multiply spot by the home growth factor and divide by the foreign factor. ${spot} × ${100+d} ÷ ${100+f} = #.`,
    `Use the home rate on top and the foreign rate below. Adjusting ${spot} this way gives #.`];
});
drill(2,'corp','$ million',(a,b,c)=>{
 let val=100+10*a,s=b*5+25,p=c*3;
 return [`A target is independently worth $${val}m. A bidder pays $${val+p}m and expects net synergies worth $${s}m today. How much value does the buyer gain?`,
    s-p,s,s+p,
    s-2*p,-p,
    `The premium is offer value minus standalone value, or $${p}m. Buyer gain equals present value of net synergies less that premium, giving #.`,
    `The seller takes $${p}m extra. Subtract it from the $${s}m gain to leave # for the buyer.`];
});
drill(2,'corp','%',(a,b,c)=>{
 let e=10*a,d=100-e,r=b+9,i=c+2;
 return [`A firm targets ${e}% equity and ${d}% debt by market value. Equity costs ${r}% and pretax debt costs ${i}%. At a 25% tax rate with fully deductible interest, what is WACC?`,
    (e*r+d*i*.75)/100,(e*r+d*i)/100,(e*r+d*i)*.75/100,
    (e*r*.75+d*i)/100,(e*r+d*i*1.25)/100,e*r/100,r+i*.75,
    `Weight equity cost and after-tax borrowing cost. ${e}% × ${r}% + ${d}% × ${i}% × 0.75 = #. The tax shield applies only to interest.`,
    `Cut the debt rate by a quarter for tax savings, then blend both rates using their weights. WACC is #.`];
});
drill(2,'bond',' years',(a,b,c)=>{
 const mv=100+a/10,gain=0.2+0.08*b,s=.005;
 const lo=+(mv+gain).toFixed(2),hi=+(mv-gain-0.45-0.08*c).toFixed(2);
 return [`A callable bond priced at ${mv} is near its call price of 102. Its price rises to ${lo} if the curve falls 50 bp and drops to ${hi} if the curve rises 50 bp. What is effective duration?`,
    (lo-hi)/(2*mv*s),(lo-hi)/(mv*s),(lo-mv)/(mv*s),
    (mv-hi)/(mv*s),(lo-hi)/(4*mv*s),
    `Effective duration = (price when rates fall − price when rates rise) ÷ (2 × initial price × yield shift). (${lo} − ${hi}) ÷ (2 × ${mv} × 0.005) gives #. Near the call price, refinancing limits the upside, so the gain is smaller than the loss for equal shifts.`,
    `The issuer can repay early, limiting the gain. Divide the price gap of ${(lo-hi).toFixed(2)} by ${mv} and by the full rate span of 0.01 to get #.`];
});
drill(2,'bond','$ million',(a,b,c)=>{
 let mv=100+a*20,p=b,rec=c*10;
 return [`A credit desk has $${mv}m exposure at default, a one-year default probability of ${p}% and a recovery rate of ${rec}%. What is the undiscounted expected loss over one year?`,
    mv*p*(100-rec)/10000,mv*p/100,mv*p*rec/10000,
    mv*p*p*(100-rec)/1e6,mv*(100-rec)/100,mv*p*(100-rec)**2/1e6,
    `Expected loss is exposure × probability of default × loss given default. The loss rate is ${100-rec}%, so $${mv}m × ${p}% × ${100-rec}% = #.`,
    `If default happens, ${100-rec}% is lost. Multiply that loss by the ${p}% chance of default for #.`];
});
drill(2,'bond','%',(a,b,c)=>{
 let one=a+1,two=b+4;
 return [`A curve has annually compounded spot rates of ${one}% for one year and ${two}% for two years. What one-year forward rate begins in one year?`,
    100*((1+two/100)**2/(1+one/100)-1),two,100*((1+one/100)**2/(1+two/100)-1),
    100*((1+two/100)**2-1),two-one,100*((1+two/100)/(1+one/100)-1),one+two,
    `Match a two-year investment to two consecutive one-year investments. The forward rate is (1 + ${two}%)² ÷ (1 + ${one}%) − 1 = #.`,
    `Remove the first year’s growth from the two-year growth factor. The second year implies #.`];
});
drill(2,'deriv','$',(a,b,c)=>{
 let k=a*5+30,forward=k+b+4,r=c+1;
 return [`An investor is long a forward at $${k}. A new forward on the same asset for the same date costs $${forward} at delivery in one year. At a ${r}% annual risk-free rate, what is the old contract worth today per unit?`,
    (forward-k)/(1+r/100),forward-k,(forward-k)*(1+r/100),
    (forward-k)/(1+r/100)**2,(k-forward)/(1+r/100),forward/(1+r/100)-k,forward-k/(1+r/100),
    `A short offsetting forward would lock in a $${forward-k} gain in one year. Discount the gain at ${r}% for a present value of #.`,
    `You locked in a price $${forward-k} cheaper. That future saving is worth # today.`];
});
drill(2,'deriv','$',(a,b,c)=>{
 let s=50+a,k=s+b,call=10+c;
 return [`A non-dividend stock trades at $${s}. Its one-year European call with a $${k} strike costs $${call}. With a 5% annual risk-free rate, what is the matching put price?`,
    call+k/1.05-s,call+k-s,call+s-k/1.05,
    call+k*1.05-s,Math.max(0,k-s),call/1.05+k/1.05-s,
    `European put–call parity gives put = call + present value of strike − spot. $${call} + $${k} ÷ 1.05 − $${s} = #.`,
    `Add today’s value of the strike to the call price, then subtract the stock price. The put costs #.`];
});
drill(2,'alt','$ million',(a,b,c)=>{
 let p=150+a*10,debt=b*10,other=15;
 return [`A REIT owns property worth $${p}m and $15m in other assets. Total liabilities are $${debt}m. What is the REIT’s aggregate net asset value?`,
    p+other-debt,p-debt,p+other+debt,
    p-other-debt,p+other,
    `Net asset value includes property and other assets at fair value less liabilities. In millions, ${p} + 15 − ${debt} = #.`,
    `Add everything owned and subtract everything owed. That leaves #.`];
});
drill(2,'port','',(a,b,c)=>{
 let ic=(a+1)/100,n=(b+5)**2,tc=(c+10)/20;
 return [`An active manager has an information coefficient of ${ic}, a transfer coefficient of ${tc} and ${n} independent bets per year. What annual information ratio does the generalized fundamental law imply?`,
    ic*tc*Math.sqrt(n),ic*Math.sqrt(n),ic*n*tc,
    ic*tc,ic*tc*tc*Math.sqrt(n),
    `Expected IR = IC × transfer coefficient × square root of breadth. ${ic} × ${tc} × ${b+5} gives #. Constraints reduce how much skill reaches the portfolio.`,
    `Multiply skill by how much you can use, then by ${b+5}, the square root of the bet count. You get #.`];
});
drill(3,'alloc','%',(a,b,c)=>{
 let p=a*5+20,s=b+7,r=c+1;
 return [`A strategic allocation puts ${p}% in equities returning ${s}% and the rest in bonds returning ${r}%. With no interim trades, what is the end-of-period equity weight?`,
    100*p*(100+s)/(p*(100+s)+(100-p)*(100+r)),p,p*(1+s/100),
    100*p*(100+r)/(p*(100+r)+(100-p)*(100+s)),p*(1-r/100),p/(1+s/100),100*p*(100+s)/(10000+p*s-(100-p)*r),p*(1+(s+r)/100),
    `Start with $100. Equity grows to ${money(p*(1+s/100))} and bonds to ${money((100-p)*(1+r/100))}. Divide ending equity by ending total wealth to obtain #.`,
    `Grow the two holdings separately. Divide the new stock balance by the whole new portfolio to get #.`];
});
drill(3,'alloc','%',(a,b,c)=>{
 let r=a+3,g=b+1,inf=c+1;
 return [`An endowment spends ${r}% of opening assets at year-end. It wants the remaining assets to gain ${g}% in real terms with ${inf}% inflation. Ignoring fees, what nominal return is required?`,
    r+g+inf+g*inf/100,r+g+inf,(1+r/100)*(1+g/100)*(1+inf/100)*100-100,
    r+g,r+inf,(r+g+inf+g*inf/100)/(1-r/100),
    `The required ending balance before spending must cover the inflation-adjusted target plus the fixed payout. (1 + ${g}%) × (1 + ${inf}%) − 1 + ${r}% = #.`,
    `Combine real growth with inflation first. Then add the ${r}% payout based on the starting balance. You need #.`];
});
drill(3,'alloc','$ million',(a,b,c)=>{
 let assets=500+a*10,liab=410+b*10,ret=c+4;
 return [`A pension fund starts with $${assets}m in assets and $${liab}m in liabilities. Assets earn ${ret}% and liabilities rise 5%, with no cash flows. What is the ending surplus?`,
    assets*(1+ret/100)-liab*1.05,assets*(1+ret/100)-liab,(assets-liab)*(1+ret/100),
    assets-liab*1.05,assets*(1+ret/100)-liab*.95,
    `Surplus is the difference between market value of assets and present value of liabilities. In millions, ${assets} × ${1+ret/100} − ${liab} × 1.05 = #.`,
    `Grow the assets by ${ret}% and the promises by 5%, then subtract the promises. That leaves #.`];
});
drill(3,'build','$ million',(a,b,c)=>{
 let nav=400+50*a,w=b+10,r=c;
 return [`A foundation holds $${nav}m. Next year’s spending and calls equal ${w}% of current assets. Cash already covers ${r}% of current assets. With no inflows, how much additional liquidity is needed?`,
    nav*(w-r)/100,nav*w/100,nav*(w+r)/100,
    nav*r/100,nav*(w-r)/(100+w),Math.max(0,nav*(w-2*r)/100),
    `The liquidity gap is expected outflows minus existing cash. ${w}% of assets is needed and ${r}% is available. Multiply the remaining ${w-r}% by $${nav}m to get #.`,
    `The uncovered share is ${w-r}% of $${nav}m. Set aside # more.`];
});
drill(3,'build',' bp',(a,b,c)=>{
 let arrival=50+a*5,cost=b+1,fee=c;
 return [`A desk buys its full order at ${money(arrival+cost/100)} per share. The decision price was $${arrival} and commission is ${fee} cents per share. What is implementation shortfall as a positive cost in basis points?`,
    100*(cost+fee)/arrival,100*cost/arrival,100*fee/arrival,
    100*(2*cost+fee)/arrival,100*(cost+2*fee)/arrival,
    `The price moved against the buyer by ${cost} cents. Add ${fee} cents of explicit fees, divide the dollar cost by $${arrival}, then multiply by 10,000. The cost is #.`,
    `Paying extra plus commission costs ${cost+fee} cents per share. Compared with $${arrival}, that is #.`];
});
drill(3,'perf','',(a,b,c)=>{
 let p=a+10,m=b+1,e=c+2;
 return [`A mandate earns an annualized mean return of ${p}% against ${m}% for its benchmark. Annualized tracking error is ${e}%. What is the information ratio?`,
    (p-m)/e,p/e,(p+m)/e,
    (p-m)/(e+m),m/e,(p-m)/p,
    `Information ratio = mean active return ÷ tracking error. (${p}% − ${m}%) ÷ ${e}% = #. The denominator is active risk.`,
    `The manager beat the benchmark by ${p-m} points. Divide that lead by ${e} points of tracking error to get #.`];
});
drill(3,'perf',' bp',(a,b,c)=>{
 let wp=25+a,wb=10+b,rs=10+c,rb=7;
 return [`A manager has ${wp}% in energy versus ${wb}% for the benchmark. Benchmark energy earns ${rs}% and the overall benchmark earns 7%. What is the Brinson–Fachler allocation effect for energy?`,
    (wp-wb)*(rs-rb),(wp-wb)*rs,wp*(rs-rb),
    (wp-wb)*(rs-rb)/100,wb*(rs-rb),(wp-wb)*(rb-rs),
    `Multiply the overweight by the sector benchmark’s excess over the total benchmark. (${wp}% − ${wb}%) × (${rs}% − 7%) = # after converting to basis points.`,
    `Energy beat the index by ${rs-rb} points. The ${wp-wb}-point overweight adds #.`];
});
drill(3,'perf','%',(a,b,c)=>{
 let p=100+a*10,t=80+b*2,end=p+c;
 return [`A portfolio starts at its peak NAV of ${p}, falls to ${t}, then recovers to ${end}. With no other moves or distributions, what is maximum drawdown as a positive magnitude?`,
    100*(p-t)/p,100*(p-t)/t,100*(end-t)/end,
    100*(p-t)/end,100*(p-t)/(p+t),100*(end-p)/p,100*(end-t)/t,
    `Drawdown is measured relative to the previous peak. (${p} − ${t}) ÷ ${p} = #. The later high cannot be used for an earlier decline.`,
    `It lost ${p-t} from a starting high of ${p}. Divide the loss by that high to get #.`];
});
drill(3,'risk',' contracts',(a,b,c)=>{
 let v=(a+3)*10,beta=(b+10)/10,target=c/10;
 return [`A $${v}m equity fund needs to lower beta from ${beta} to ${target}. Each index future has beta 1 and a $200,000 contract value. How many futures should the manager sell?`,
    (beta-target)*v*5,beta*v*5,(beta+target)*v*5,
    target*v*5,(beta-target)*v,(beta-target)*v*5/beta,
    `Futures to sell = (current beta − target beta) × portfolio value ÷ contract value. (${beta} − ${target}) × ${v} ÷ 0.2 = #.`,
    `Remove only the unwanted beta. Multiply the gap by $${v}m and divide by $0.2m per future to get #.`];
});
drill(3,'risk','%',(a,b,c)=>{
 let r=a+5,fx=b;
 return [`A foreign portfolio gains ${r}% locally. The foreign currency depreciates ${fx}% against the home currency. What is the unhedged home-currency return?`,
    r-fx-r*fx/100,r-fx,r+fx+r*fx/100,
    -fx,r-fx-2*r*fx/100,r,r-2*fx,
    `Multiply the local and currency growth factors. (1 + ${r}%) × (1 − ${fx}%) − 1 = #. The currency loss applies to the ending local portfolio.`,
    `First grow the investment by ${r}%. Then take ${fx}% off the entire result for the weaker currency. Your home-currency return is #.`];
});
drill(3,'risk',' contracts',(a,b,c)=>{
 let pv=10000+a*1000,targ=b*1000,dur=50+c*5;
 return [`A bond desk needs to cut portfolio BPV from $${pv} to $${targ}. Each rate futures contract has an effective BPV of $${dur}. To the nearest whole contract, how many should it sell?`,
    (pv-targ)/dur,pv/dur,(pv+targ)/dur,
    targ/dur,(pv-targ)/(2*dur),Math.max(0,pv-2*targ)/dur,
    `The hedge must remove $${pv-targ} per basis point. Divide this amount by $${dur} per contract and round to the nearest integer to sell #.`,
    `Take the BPV you want to remove and divide by how much each future offsets. That gives #.`];
});
drill(3,'pm','%',(a,b,c)=>{
 let d=a+4,conv=60+b*10,dy=c*10/10000;
 return [`An option-free mandate has modified duration ${d} and convexity ${conv}. If yields rise ${c*10} bp in parallel, what percentage price change does a duration-plus-convexity estimate give?`,
    100*(-d*dy+.5*conv*dy**2),-100*d*dy,100*(-d*dy-.5*conv*dy**2),
    100*(-d*dy+conv*dy**2),100*(d*dy+.5*conv*dy**2),-200*d*dy,100*(-d*dy+.5*conv*dy),100*(-d*dy-2*conv*dy**2),
    `Approximate return = −duration × yield change + ½ × convexity × yield change squared. Using ${dy} as the change gives −${d} × ${dy} + 0.5 × ${conv} × ${dy}², or #.`,
    `Rising yields hurt the price. Positive convexity softens the loss from ${(d*dy*100).toFixed(2)}% to a net change of #.`];
});
drill(3,'pm',' bp',(a,b,c)=>{
 let dur=a+2,bp=b*5+10;
 return [`Corporate spreads widen by ${bp} bp while the government curve is unchanged. A portfolio’s spread duration is ${dur}. Ignoring convexity, what is the estimated price loss in basis points?`,
    dur*bp,(dur+1)*bp,(dur-1)*bp,
    bp,2*dur*bp,
    `The spread component of return is approximately negative spread duration times the change in spread. The magnitude of the loss is ${dur} × ${bp} = #.`,
    `Each extra basis point of spread costs about ${dur} basis points in price. Multiply by ${bp} to get #.`];
});
drill(3,'private','×',(a,b,c)=>{
 let paid=50+5*a,dist=b*10,nav=c*10+25;
 return [`A private fund has called and received $${paid}m, distributed $${dist}m and retained a net asset value of $${nav}m. What is total value to paid-in capital (TVPI)?`,
    (dist+nav)/paid,dist/paid,nav/paid,
    (2*dist+nav)/paid,(dist+2*nav)/paid,
    `TVPI equals distributions plus remaining NAV divided by paid-in capital. (${dist} + ${nav}) ÷ ${paid} = #. It combines realized and unrealized value.`,
    `Add what investors got back and what remains. Divide by the $${paid}m they put in for #.`];
});
drill(3,'private','$ million',(a,b,c)=>{
 let e=10+a,m=6+b,d=15+5*c;
 return [`At exit, a buyout company earns EBITDA of $${e}m and sells for ${m}× EBITDA. Net debt is $${d}m. Ignoring fees and other claims, how much is available to equity holders?`,
    e*m-d,e*m,e*m+d,
    Math.max(0,e*m-2*d),Math.max(0,(e-d)*m),
    `The exit multiple values the whole enterprise at $${e*m}m. Subtract net debt of $${d}m to obtain equity proceeds of #.`,
    `Multiply earnings by ${m} to value the business, then pay off net debt. Owners receive #.`];
});
drill(3,'wealth','$',(a,b,c)=>{
 let cost=10000+1000*a,proceeds=cost+b*1500,t=15+c;
 return [`A family sells shares for $${proceeds}. The cost basis is $${cost} and the gain is taxed at ${t}%. Assuming no other tax effects, what are net sale proceeds?`,
    proceeds-(proceeds-cost)*t/100,proceeds*(1-t/100),(proceeds-cost)*(1-t/100),
    proceeds,proceeds+(proceeds-cost)*t/100,
    `Only the realized gain is taxed. Deduct ${t}% × $${proceeds-cost} from gross proceeds of $${proceeds} to leave #.`,
    `Pay tax only on the $${proceeds-cost} profit. The family keeps # including the original investment.`];
});
drill(3,'wealth','%',(a,b,c)=>{
 let cost=50000+5000*a,inc=b*5000,p=(c+5)*100000;
 return [`A household needs $${cost} this year. A pension covers $${inc}. Ignoring tax and fees, what initial withdrawal rate is required from a $${p} portfolio to cover the rest?`,
    100*(cost-inc)/p,100*cost/p,100*(cost+inc)/p,
    inc*100/p,100*(cost-inc)/(p+inc),100*(cost-inc)/(p+cost),
    `Required portfolio spending is annual needs less guaranteed pension income. Divide $${cost-inc} by opening wealth of $${p} for an initial withdrawal rate of #.`,
    `The portfolio only needs to pay the missing $${cost-inc}. That is # of the starting balance.`];
});
