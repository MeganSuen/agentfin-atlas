import {purposes} from './assistant-analysis';
import type {Analysis,CaseScope,Purpose} from './assistant-analysis';
import type {Outbound} from './assistant-outbound';
import type {BankResult,Candidate,Profile} from './simbank';
import type {Goal} from '../src/assistant-contract';
import {businessPractice} from './assistant-business';

type Question={who:string;topic:string;text:string;aim:string};
const q=(who:string,topic:string,text:string,aim:string):Question=>({who,topic,text,aim});
type Strategy={milestone:string;mechanism:string;next:string;follow:string;questions:Question[];goals:Goal[]};
const strategies:Record<Purpose,Strategy>={
  channel:{milestone:'获准引荐',mechanism:'先请运营方确认可接洽的企业，按收费与交付方式分户，不以入驻替代经营证据。',
    next:'与运营方约一场自愿参加的小范围经营交流。',follow:'以首批同意接洽及实际服务意向安排分户回访。',
    questions:[q('社区运营方','channel','近期哪些团队有公开业务并愿意参加收付或交付交流？','形成自愿约访名单')],
    goals:['new_customer','ecosystem']},
  settlement:{milestone:'到账与对账',mechanism:'沿付款方、收款主体、手续费及退款追到净入账，区分平台分账、订阅或项目款。',
    next:'抽一笔交易，与财务走通入账、扣费和异常对账。',follow:'在下次结算日核一次实际对账与异常处理。',
    questions:[q('财务负责人','billing','一笔典型收入经什么渠道入账？扣费、退款及对账分别由谁处理？','明确净收款及对账入口')],
    goals:['settlement','treasury']},
  treasury:{milestone:'可动用资金',mechanism:'先分已到账资金、用途受限部分及近期硬支出，再安排支付权限和短期头寸。',
    next:'与财务列到账账户、受限用途及下个付款节点。',follow:'在工具采购或下一批付款前确认可调度余额。',
    questions:[q('财务负责人','cash_control','哪笔资金已入账且可动用？投资协议对用途、账户和支付有什么约定？','区分受限资金与支付安排')],
    goals:['treasury','settlement']},
  payroll:{milestone:'用工与发薪',mechanism:'从实际用工主体和发薪批次切入，代发与融资独立，先商定权限与退回处理。',
    next:'请财务与人事确认发薪主体、批次和复核分工。',follow:'下一次工资日前确认首批支付测试时间。',
    questions:[q('财务及人事','staffing','新增人员由谁聘用、何时发薪？现有复核和异常退回流程有哪些不便？','确定代发是否适配')],
    goals:['payroll']},
  delivery:{milestone:'预收与实施',mechanism:'分开合同生效、人工外包等支出及预收，按时点比较可落实资金与累计必要支出。',
    next:'用一笔生效合同排出预收、实施和验收前支出。',follow:'在下一次交付前确认净缺口与验收安排；不重复计算同笔回款。',
    questions:[q('项目及财务负责人','cash_gap','本笔合同在哪个实施节点先支出？届时有哪些可动用预收或自有资金？','测定是否确有净缺口')],
    goals:['financing','settlement']},
  receivable:{milestone:'确认尾款与权利',mechanism:'验收后单独确认买方付款责任、可转让净额及在先权利，按付款路径决定能否比较应收方案。',
    next:'请项目和财务先对齐验收范围、尾款到期及既有权利。',follow:'在取得买方确认后再约同笔回款或应收权利沟通。',
    questions:[q('项目及财务负责人','rights','买方确认哪笔尾款？金额是否已有抵销、质保、在先转让或质押？','确认净额及权利负担')],
    goals:['financing','settlement']},
  working:{milestone:'独立现金周期',mechanism:'按该用途单列支出、预收及可用资金，判断净缺口和偿付来源，避免复用其他合同凭据。',
    next:'以可落实资金和下个支付节点做一次净缺口比较。',follow:'在主要支出前确认可用资金是否变化。',
    questions:[q('财务负责人','cash_gap','本用途下一笔支出何时发生？同期实际可用资金和回款来源是什么？','了解独立现金缺口')],
    goals:['financing','treasury']},
  software_rd:{milestone:'软件验证及支出',mechanism:'区分工具许可、云费、人员支出和客户承担的费用，优先了解付费验证及预算。',
    next:'按许可、云费与人员三类梳理付款承担方及预算。',follow:'在下一次用户测试或工具续费前回看投入与收款安排。',
    questions:[q('研发及产品负责人','customer_validation','哪些工具和算力由公司承担？客户按什么结果转入付费或续约？','分清软件成本与商业化')],
    goals:['settlement','ecosystem']},
  manufacturing:{milestone:'实际排产与采购',mechanism:'按批次和制造角色核采购或代工责任、预付与返工成本，不将软件许可当量产支出。',
    next:'确认代工主体、批次付款、失败退出及备选现金来源。',follow:'在承诺下一批产能前重估交付与返工支出。',
    questions:[q('采购及财务负责人','cash_gap','哪一批必须预付，交付失败或返工时费用和退款责任如何约定？','明确真实批次与费用责任')],
    goals:['financing','settlement']},
  commercial:{milestone:'客户验证转付费',mechanism:'先确认买方需求、可验证交付及付款条件，再安排精准产业对接，不以意向当订单。',
    next:'与业务负责人列出一项可在客户侧验证的需求。',follow:'下个验证或试用转合同节点复访，记录对方是否愿意付费。',
    questions:[q('业务负责人','customer_validation','哪类客户愿意试用？由谁验收，试用转收费需要达到什么结果？','明确付费验证和对接对象')],
    goals:['new_customer','ecosystem']},
  international:{milestone:'实际跨境收付',mechanism:'先分拟出海与实际交易，从合同方向、币种和付款单据确定结算切口。',
    next:'选一笔拟发生交易，梳理签约、履约、开票和结算主体。',follow:'在付款节点前复核拟采用的收付路径。',
    questions:[q('进出口及财务','payer','目前有哪一笔实际境外收付，合同方、币种和履约地点分别是什么？','区分真实结算与意向')],
    goals:['settlement']},
  policy:{milestone:'办事窗口与资格',mechanism:'按本期公开受理范围确认主体、地点和阶段，保持受理与拨付分开。',
    next:'确认企业希望解决的事项，再对接正式受理窗口。',follow:'按窗口答复约复访，不承诺资格、金额或拨付时点。',
    questions:[q('企业或运营方','business','本次最需解决哪项资格或资源问题？实际实施主体和地点在哪里？','明确对应咨询窗口')],
    goals:['ecosystem']},
};

const recognized:Record<string,{label:string;topic:string}>={
  receivable:{label:'买方付款确认',topic:'acceptance'},assignable:{label:'可转让净额及在先权利',topic:'rights'},
  repayment:{label:'独立回款和偿付安排',topic:'payer'},net_receipts:{label:'实际净入账',topic:'billing'},
  buyer_contract:{label:'合同生效及买方义务',topic:'acceptance'},verified_budget:{label:'本笔实施预算',topic:'cash_gap'},
  no_funding_gap:{label:'同步可用资金',topic:'cash_gap'},payment_roles:{label:'实际收付主体',topic:'payer'},
  account_roles:{label:'账户与操作权限',topic:'cash_control'},fund_controls:{label:'资金用途与支付权限',topic:'cash_control'},
  equity_paid:{label:'实际入账和用途限制',topic:'cash_control'},employment_verified:{label:'实际用工主体',topic:'staffing'},
  payroll_verified:{label:'发薪批次及退回处理',topic:'staffing'},foundry_slot:{label:'代工批次及交期',topic:'delivery'},
  borrower:{label:'业务承担主体',topic:'payer'},entity_verified:{label:'经营主体与开户用途',topic:'payer'},
  service_order:{label:'实际生效的服务合同',topic:'delivery'},pre_delivery:{label:'验收前的必要支出',topic:'cash_gap'},
  project_verified:{label:'项目和验收凭证',topic:'acceptance'},data_consent:{label:'发薪所需的最小授权',topic:'staffing'},
  trade_verified:{label:'实际交易和履约',topic:'payer'},export_route:{label:'出口收结汇路径',topic:'payer'},
};
const guidance:Record<string,string>={
  rights:'复访前先分开合同验收和权利核对，再谈付款与转让安排。',
  cash_control:'先对齐资金用途和支付权限，再比较账户安排。',
  billing:'将入账、退款与扣费逐笔对上，再约首次结算。',
  cash_gap:'把资金按节点列清，再讨论真正未覆盖的支出。',
  staffing:'与人事、财务一起确认领薪主体和发薪节奏。',
  channel:'从运营方获取自愿接洽入口，再安排企业分户沟通。',
  customer_validation:'用客户可验收的结果约定下一次付费验证。',
};
const isCurrent=(s:CaseScope,key:string)=>s.events.some(e=>e.key===key&&e.state==='occurred')&&
  !s.events.some(e=>e.key===key&&['not_occurred','conflict'].includes(e.state));
type Disposition='priority'|'conditional'|'partner'|'research'|'excluded'|'hold'|'alternative'|'component';
export type Choice={row:Candidate;profile:Profile;disposition:Disposition;checks:string[];reason:string};
export type ScopeDecision={scope:CaseScope;label:string;subjectLabel:string;choices:Choice[];selected:Choice|null;
  practice:ReturnType<typeof businessPractice>;steps:string[];professionalAction:string|null;appliedCard:boolean;
  strategy:Strategy;conditionTopics:string[];knowledge:{modules:string[];methods:string[];cases:string[];chosenTopic:string|null};
  cashUnits:number;covered:boolean;nonAcceptance:boolean;priority:number};
export type Decision={items:ScopeDecision[];selected:ScopeDecision[];
  channel:{label:string;scope:ScopeDecision|null;grounded:boolean;trackOnly:boolean}|null;method:string|null};

function knowledgeTopic(bank:BankResult|undefined,choice:Choice|null,base:Strategy){
  const related=bank?.professional;
  const card=choice?.profile;
  const productPractice=[card?.mechanism,...(card?.uses??[]),...(card?.operating_design?.sequence??[]),
    card?.operating_design?.negative_controls,card?.operating_design?.cash_and_capacity,...(card?.actions??[])].filter(Boolean).join(' ');
  const text=productPractice+' '+(related?.modules.flatMap(m=>m.sections.map(s=>s.text)).join(' ')??'')+' '+
    (related?.methods.map(m=>m.verify.join(' ')+' '+m.actions.join(' ')).join(' ')??'')+' '+
    (related?.cases.filter(c=>choice&&[...c.product_ids,...c.service_ids].includes(choice.row.candidate)).map(c=>c.need+' '+c.limits).join(' ')??'');
  const criteria=[...new Set([...(choice?.checks??[]),...base.questions.map(item=>item.aim)])];
  // The retrieved material helps pick the relevant coaching step; never copy another customer's story or verbatim handbook text.
  const keys=Object.entries(recognized).filter(([key,value])=>choice?.row.pending_evidence.includes(key)||criteria.includes(value.label));
  const aliases:Record<string,RegExp>={rights:/权利|转让|抵押|质押/,cash_control:/资金.{0,3}用途|授权|受限/,
    billing:/对账|回单|扣费|净入账/,cash_gap:/缺口|垫资|预收|净负峰/,staffing:/代发|薪资|用工/,
    channel:/引荐|入驻|走访|社区/,customer_validation:/验证|付费试用|中试/};
  return keys.map(([,value])=>value.topic).concat(base.questions.map(q=>q.topic))
    .find(topic=>aliases[topic]?.test(text)&&guidance[topic])??null;
}
function selectChoices(scope:CaseScope,bank:BankResult|undefined){
  const covered=isCurrent(scope,'funds_covered');
  const differentReceipt=scope.purpose==='receivable'&&scope.events.some(e=>e.key==='acceptance'&&['not_occurred','conflict'].includes(e.state));
  const eventSupportsCash=scope.events.some(e=>
    (e.key==='cash_gap'&&['occurred','reported'].includes(e.state)||
     scope.purpose==='receivable'&&['acceptance','buyer_confirmed'].includes(e.key)&&['occurred','reported'].includes(e.state)));
  const choices=(bank?.rows??[]).flatMap((row):Choice[]=>{
    const profile=bank!.profiles[row.candidate];if(!profile)return [];
    const debt=bank!.units.some(unit=>unit.net_gap_count===1&&unit.offers.some(offer=>offer.candidate===row.candidate));
    const declines=['debt_declined','services_only'].includes(scope.preference);
    const disposition:Disposition=row.status==='excluded'?'excluded':row.status==='research_only'?'research':
      (debt&&(covered||declines||differentReceipt||(!eventSupportsCash&&scope.preference!=='confirmed'&&row.status!=='priority')))?'hold':
      row.channel==='partner_consultation'||profile.status==='partner_reference'?'partner':row.status==='priority'?'priority':'conditional';
    const checks=[...new Set([...row.common_evidence.pending_evidence,...row.pending_evidence])]
      .filter(key=>bank!.conditionLabels[key]).map(key=>recognized[key]?.label)
      .filter((label):label is string=>!!label).slice(0,3);
    const reason=disposition==='excluded'?'正式路径排除':disposition==='research'?'仅研究储备':disposition==='hold'?(covered?'本笔已有覆盖线索，暂缓融资沟通':declines?'客户拒绝本笔债务':differentReceipt?'本笔尚未验收，暂缓应收融资':'先确认本笔资金需要及交易节点'):
      disposition==='partner'?'合作机构需独立确认':row.status==='verify'?'共同门槛或路径条件待核':'正式规则支持优先沟通';
    return [{row,profile,disposition,checks,reason}];
  });
  const active=choices.filter(c=>['priority','conditional','partner'].includes(c.disposition));
  const ranking:Partial<Record<Disposition,number>>={priority:3,conditional:2,partner:1};
  const relevance=(c:Choice)=>Number(/cash_debt_candidates/.test(c.row.recommendation_position.lane)&&['delivery','working','receivable'].includes(scope.purpose))+
    Number(c.profile.class==='independent_product')+
    Number((c.profile.offer_relations??[]).some(r=>r.kind==='specializes_same_gap'))*2;
  active.sort((a,b)=>(ranking[b.disposition]??0)-(ranking[a.disposition]??0)||relevance(b)-relevance(a));
  const selected=active[0]??null;
  if(selected)for(const other of active.slice(1)){
    const types=[...(selected.profile.offer_relations??[]),...selected.row.recommendation_position.relations]
      .filter(r=>r.target===other.row.candidate).map(r=>r.kind);
    const reverse=(other.profile.offer_relations??[]).filter(r=>r.target===selected.row.candidate).map(r=>r.kind);
    const relations=[...types,...reverse];
    const sameCash=bank!.units.some(u=>u.net_gap_count===1&&[selected,other].every(c=>u.offers.some(o=>o.candidate===c.row.candidate)));
    if(sameCash||relations.some(k=>['alternative_same_gap','specializes_same_gap','aggregate_entry','component_same_gap'].includes(k))){
      other.disposition='alternative';other.reason='同笔缺口或同类入口的备选，不另计资金量';
    }else if(relations.some(k=>k==='coordination'||k==='different_purpose')){
      other.disposition='component';other.reason='独立用途或可组合配套，单独核条件';
    }
  }
  return {choices,selected,covered,nonAcceptance:differentReceipt};
}

function professionalPractice(choice:Choice|null,scope:CaseScope){
  if(!choice)return null;
  const {row,profile}=choice;
  const card=[profile.mechanism,...(profile.operating_design?.sequence??[]),row.first_question,row.next_action].join(' ');
  // Short customer-manager translations of the selected card's mechanism and next action.
  if(scope.purpose==='receivable'&&/让与|确权/.test(card)&&/追索/.test(card))return {
    mechanism:'以可转让的净应收提前回款。核买方义务、争议及权利负担后，比较有追索与无追索路径。',
    next:'先与财务梳理到期收款及对账，再核净额、登记和追索责任。',
    steps:['验收与买方确认分开核','还原净额及在先权利','核收款路径与追索责任'],
    question:q('项目或财务负责人','rights','除验收外，买方确认的到期尾款扣除质保或抵销后有多少？是否已转让、质押？','明确可转让净额及顺位，决定能否比较保理'),
  };
  if(scope.purpose==='delivery'&&/垫资|分阶段预算/.test(card))return {
    mechanism:'按验收前工资、外包等实施支出扣除预收及可用资金，只讨论本项目净缺口。',
    next:'用新合同的预收、支出和可回收节点，形成单独的缺口测算。',
    steps:['核合同与预收','扣除可用资金估净缺口','按实施与独立偿付节奏比较资金'],
    question:q('项目或财务负责人','cash_gap','从部署到验收前哪些人工与外包款要先支出？预收和可用资金能覆盖到何时？','测算独立交付缺口，核清后再比较融资备选'),
  };
  if(scope.purpose==='treasury'&&/融资款|限用资金/.test(card))return {
    mechanism:'把已到账款按投资约定分为可用与限用，再按采购和用工节点安排账户权限与支付。',
    next:'与财务对一笔到资和下一笔工具付款，明确账户、支付权限和复核分工。',
    steps:['核到账账户与限用约定','按工具及人员开支排支付','在下一付款日前核可调度余额'],
    question:q('财务负责人','cash_control','到资进了哪个主体的账户？资金用途与付款复核怎么约定，下一笔工具费何时付？','列出可动用资金与权限，拟定近期支付安排'),
  };
  if(scope.purpose==='payroll'&&/发放|退回/.test(card))return {
    mechanism:'以真实用工和发薪授权安排代发，区分业务主体、发薪批次及差错退回责任。',
    next:'请人事、财务确认主体和批次，下一发薪日前讨论授权、复核与退回。',
    steps:['确认用工主体','确认发薪授权与批次','核支付成功与异常退回'],
    question:strategies.payroll.questions[0],
  };
  return null;
}
const workflowSteps:Record<Purpose,string[]>={
  channel:['运营方确认活动分工','经企业同意参加交流','按收费路径分户承接'],
  settlement:['辨认付款人和签约主体','查入账、扣费和退款','以一笔实际交易验证对账'],
  treasury:['核实到账与限用约定','按近期开支排支付','付款前复核余额与权限'],
  payroll:['核用工与发薪主体','确认批次和签发权限','首笔支付后核异常退回'],
  delivery:['确认合同及预收','核实施支出和验收节点','看同期资金能否覆盖'],
  receivable:['区分验收与买方确认','核尾款净额和权利负担','按到期日安排回款'],
  working:['列本用途支出','核预收与可调度资金','按覆盖情况安排支付'],
  software_rd:['区别研发工具、云及人员费用','确认付费验证节点','在采购前安排支付'],
  manufacturing:['先核采购或代工责任','核批次与预付','看验收及可退费用'],
  commercial:['先核实际买方与使用场景','明确验证和转付费条件','待双方同意再安排对接'],
  international:['核真实境外付款人与合同','分清币种、交付和开票','付款前核对结算路径'],
  policy:['核企业身份与诉求','查当期受理窗口','按正式答复安排复访'],
};

export function decide(analysis:Analysis,packet:Outbound,matched:BankResult[],goals:Goal[]):Decision{
  const items=analysis.scopes.map((scope):ScopeDecision=>{
    const bank=matched.find(b=>b.id===scope.key), base=strategies[scope.purpose];
    const evaluated=selectChoices(scope,bank);
    const subjectLabel=packet.subjects.find(s=>s.key===scope.subject)!.label;
    const selected=evaluated.selected;
    const chosenTopic=knowledgeTopic(bank,selected,base);
    const practice=businessPractice(packet.facts.filter(f=>scope.refs.includes(f.key)&&f.subject===scope.subject));
    const adapted=practice&&packet.taskCode!=='company_visit'?practice:null;
    const applied=professionalPractice(selected,scope);
    const validationEncounter=['software_rd','settlement'].includes(scope.purpose)&&
      packet.facts.some(f=>f.subject===scope.subject&&scope.refs.includes(f.key)&&f.use==='statement'&&/芯片设计.{0,18}验证/.test(f.text));
    const paidHere=scope.events.some(e=>e.key==='paid_pilot'&&e.state==='occurred');
    const softwareValidation=validationEncounter&&paidHere;
    const staffingFollowup=scope.purpose==='software_rd'&&scope.events.some(e=>e.key==='staffing'&&['planned','occurred'].includes(e.state));
    // These are follow-up suggestions only. Neither point supplies another purpose with matching evidence.
    const nonFinancial=softwareValidation?(scope.purpose==='settlement'?'先核授权与实施款的收款节点。':'')+
      '随下次付费验证确认测试要求。经同意，接洽有实际需求的设计团队或适格验证平台。':null;
    const strategy={...base,mechanism:applied?.mechanism??adapted?.approach??base.mechanism,
      next:applied?.next??base.next,questions:[applied?.question??adapted?.question??base.questions[0],
        ...(applied&&scope.purpose==='receivable'?[q('财务负责人','payer','尾款当前由谁支付、原定进哪个账户？转让后买方能否按新路径付款？','比较直接回款与保理项下回款，确认买方配合')]:[]),
        ...(applied&&scope.purpose==='delivery'?[q('财务负责人','payer','新合同约定的付款节点是什么？若验收延期，本笔还有哪项可动用的偿付来源？','核本项目独立回款，避免把旧尾款计入两笔业务')]:[]),
        ...(staffingFollowup?[strategies.payroll.questions[0]]:[])],
      follow:adapted?.follow??(chosenTopic?guidance[chosenTopic]:base.follow)};
    const sibling=scope.project&&scope.transaction&&analysis.scopes.some(x=>x!==scope&&x.subject===scope.subject&&
      x.project===scope.project&&x.transaction&&x.transaction!==scope.transaction);
    const label=sibling?scope.project+'／'+scope.transaction:
      scope.project||scope.transaction||(scope.subject==='S0'?purposes[scope.purpose]:subjectLabel);
    const grounding=scope.events.some(e=>e.state==='occurred')?4:scope.refs.length?2:0;
    const priority=grounding+(selected?.disposition==='priority'?5:selected?2:0)+
      Number(goals.some(g=>base.goals.includes(g)))+Number(!!scope.project)*2+
      Number(scope.purpose==='treasury'&&isCurrent(scope,'capital_received'))*4+
      Number(scope.purpose==='payroll'&&scope.events.some(e=>e.key==='staffing'&&e.state==='planned'))+
      Number(!scope.refs.length&&scope.purpose==='settlement')*3;
    const conditionTopics=[...new Set((selected?.row.pending_evidence??[]).map(key=>recognized[key]?.topic).filter((x):x is string=>!!x))];
    return {scope,label,subjectLabel,...evaluated,practice,strategy,steps:applied?.steps??adapted?.steps??workflowSteps[scope.purpose],
      professionalAction:applied?.next??nonFinancial,appliedCard:!!applied,conditionTopics,priority,
      cashUnits:bank?.units.reduce((a,b)=>a+b.net_gap_count,0)??0,
      knowledge:{modules:bank?.professional.modules.map(x=>x.locator)??[],methods:bank?.professional.methods.map(x=>x.id)??[],
        cases:bank?.professional.cases.map(x=>x.id)??[],chosenTopic}};
  });
  const sorted=[...items].sort((a,b)=>b.priority-a.priority);
  const kind=(s:ScopeDecision)=>packet.subjects.find(v=>v.key===s.scope.subject)?.kind;
  const distinct=(s:ScopeDecision)=>!selected.some(x=>x.scope.subject===s.scope.subject&&x.label===s.label);
  const selected:ScopeDecision[]=[];
  const push=(x:ScopeDecision|undefined)=>{if(x&&!selected.includes(x)&&selected.length<4)selected.push(x);};
  const host=packet.subjects.find(s=>s.kind==='community');
  const channelScope=sorted.find(item=>item.scope.subject===host?.key&&item.scope.purpose==='channel');
  if(packet.taskCode!=='company_visit'){
    const association=(item:ScopeDecision)=>packet.facts.some(f=>f.subject===item.scope.subject&&f.use==='relation');
    const companies=sorted.filter(item=>kind(item)==='subject').sort((a,b)=>
      Number(!!b.practice)-Number(!!a.practice)||(packet.taskCode==='industry_visit'?0:Number(association(b))-Number(association(a))));
    push(companies[0]);
    push(companies.find(item=>item.practice?.name!==companies[0]?.practice?.name)??companies[1]);
    push(channelScope??companies[2]);
  }else{
    for(const item of sorted.filter(x=>x.scope.project))if(distinct(item))push(item);
  }
  // Prefer enough space for distinct representative businesses, while keeping a relevant channel / contact entry.
  for(const item of sorted)if(distinct(item))push(item);
  for(const item of sorted)push(item);
  const channel=packet.taskCode!=='company_visit'&&host?{label:host.label,scope:channelScope??null,
    grounded:packet.facts.some(f=>f.subject===host.key&&f.kind==='public'),
    trackOnly:packet.facts.some(f=>f.subject===host.key&&/拟创建|筹建中|实际运营待/.test(f.text))}:null;
  return {items,selected,channel,method:matched.flatMap(x=>x.professional.methods)[0]?.id??null};
}
