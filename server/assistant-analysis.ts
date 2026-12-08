import {createHash} from 'node:crypto';
import type {OperatingTask} from '../src/assistant-contract';
import {analysisInput,analysisSubjects,companySubject,controlText,hasPublicBusiness,normalizeText,planningInput,sensitiveText} from './assistant-outbound';
import type {Outbound,OutboundFact,PlanningPacket} from './assistant-outbound';
import type {BusinessScope,MatchInput,BankContract} from './simbank';
import {businessPractice,taskQueries} from './assistant-business';

export const purposes={
  channel:'渠道与企业转介', settlement:'收款与对账', treasury:'到资与资金安排', payroll:'薪酬代发',
  delivery:'交付期支出', receivable:'验收后应收', working:'独立经营周转', software_rd:'软件研发与验证',
  manufacturing:'制造采购与批次支出', commercial:'商业化与产业对接', international:'跨境服务', policy:'政策及资格',
} as const;
export const eventKeys=['channel_activity','settlement_need','subscription','platform_split','capital_news','capital_received',
  'staffing','service_order','goods_order','delivering','acceptance','buyer_confirmed','assignable','funds_covered','cash_gap',
  'software_rd','paid_pilot','manufacturing_batch','foundry_order','compute_purchase','overseas','policy_need','entity_setup','tender','equipment','commercial'] as const;
export const eventStates=['occurred','reported','not_occurred','planned','unknown','conflict'] as const;
export const attitudes=['unknown','not_requested','open_to_discuss','requested','declines_debt','services_only','conflict'] as const;
const topics=['business','payer','billing','delivery','acceptance','rights','cash_gap','cash_control','staffing','customer_validation','channel','followup'] as const;
export type Purpose=keyof typeof purposes;
export type EventKey=typeof eventKeys[number];
export type EventState=typeof eventStates[number];
export type Attitude=typeof attitudes[number];
type Support={ref:string;quote:string};
export type Event=Support&{key:EventKey;state:EventState};
export type ScopeDraft={subject:string;project:string;transaction:string;purpose:Purpose;stage:string;summary:string;need:string;
  refs:string[];events:Event[];intent:Support&{state:Attitude;applies:'scope'|'company'}};
export type CaseScope=ScopeDraft&{key:string;context:BusinessScope;preference:string};
export type Analysis={scopes:CaseScope[];omitted:number};
export type Plan={focus:string;rows:{anchor:string;approach:string;questions:{who:string;question:string;topic:typeof topics[number]}[];
  next:string;follow:string}[]};

type Schema={type:'object';properties:Record<string,Schema>;required:string[];additionalProperties:false} |
  {type:'array';items:Schema;minItems:number;maxItems:number} | {type:'string';enum?:readonly string[];minLength?:number;maxLength?:number};
const obj=(properties:Record<string,Schema>):Schema=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const list=(items:Schema,minItems:number,maxItems:number):Schema=>({type:'array',items,minItems,maxItems});
const text=(maxLength:number,minLength=1):Schema=>({type:'string',minLength,maxLength});
const oneOf=(values:readonly string[]):Schema=>({type:'string',enum:values});
export type ModelTurn<T>={schema:Schema;wire:unknown;parse:(raw:string)=>T;guidance?:string};
type Issue={path:string;criterion:string};
export class ModelOutputError<T=unknown> extends Error {
  constructor(criterion:string,readonly issues:Issue[]=[],readonly repair?:ModelTurn<T>,readonly retained=0){super(criterion);}
}
export const rejectOutput=(criterion:string,field?:string):never=>{
  throw new ModelOutputError(criterion,field?[{path:field,criterion}]:[]);
};

const validate=(schema:Schema,value:unknown,path='output'):void=>{
  if(schema.type==='object'){
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==schema.required.length||!schema.required.every(k=>Object.hasOwn(value,k)))
      return rejectOutput('字段不合规 '+path);
    for(const key of schema.required)validate(schema.properties[key],(value as Record<string,unknown>)[key],key);
  }else if(schema.type==='array'){
    if(!Array.isArray(value)||value.length<schema.minItems||value.length>schema.maxItems)return rejectOutput('条目数量不合规 '+path);
    value.forEach(item=>validate(schema.items,item,path));
  }else if(typeof value!=='string'||value.length<(schema.minLength??0)||value.length>(schema.maxLength??500)||
    (schema.enum&&!schema.enum.includes(value)))return rejectOutput('文本或枚举不合规 '+path);
};
function scopeFields(facts:OutboundFact[],role?:Outbound['subjects'][number]['kind']){
  const refs=facts.map(f=>f.key);
  const eventRefs=facts.filter(f=>f.use!=='relation'&&f.use!=='task').map(f=>f.key);
  const statements=facts.filter(f=>f.use==='statement').map(f=>f.key);
  const support={ref:oneOf(['',...(role?eventRefs:refs)]),quote:text(90,0)};
  return {project:text(22,0),transaction:text(22,0),
    purpose:oneOf(Object.keys(purposes)),stage:oneOf(['unknown','validation','seed','startup','growth','mature']),
    summary:text(88,6),need:text(56,5),refs:list(oneOf(refs.length?refs:['']),0,Math.min(refs.length,5)),
    events:list(obj({key:oneOf(eventKeys),state:oneOf(eventStates),...support}),0,5),
    intent:obj({state:oneOf(role&&!statements.length?['unknown']:attitudes),applies:oneOf(['scope','company']),
      ...support,ref:oneOf(['',...(role?statements:refs)])})};
}
const canonicalScope=(packet:Outbound)=>obj({subject:oneOf(packet.subjects.map(s=>s.key)),...scopeFields(packet.facts)});
export function schemaA(packet:Outbound):Schema {
  return obj({scopes:list(canonicalScope(packet),1,7)});
}
const planFields=()=>({approach:text(49,5),questions:list(obj({who:text(15,2),question:text(53,5),topic:oneOf(topics)}),1,2),
  next:text(48,5),follow:text(43,5)});
export function schemaB(packet:PlanningPacket):Schema {
  const anchors=oneOf(packet.anchors.map(a=>a.key));
  return obj({focus:anchors,rows:list(obj({anchor:anchors,...planFields()}),1,Math.min(packet.anchors.length,7))});
}

function readJSON(raw:string):unknown {
  try{return JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,''));}
  catch{return rejectOutput('JSON格式错误');}
}
function decoded(raw:string,schema:Schema){
  const value=readJSON(raw);
  validate(schema,value);
  return value;
}
function record(value:unknown,field:string):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))return rejectOutput('字段不合规 '+field);
  return value as Record<string,unknown>;
}
function modelObject(raw:string,keys:string[]){
  const result=record(readJSON(raw),'output');
  if(Object.keys(result).some(key=>!keys.includes(key)))rejectOutput('响应含未授权字段');
  return result;
}
function checked<T>(path:string,issues:Issue[],run:()=>T):T|undefined{
  try{return run();}
  catch(error){
    if(!(error instanceof ModelOutputError))throw error;
    if(error.issues.length)issues.push(...error.issues.map(issue=>({...issue,path:path+'.'+issue.path})));
    else issues.push({path,criterion:error.message});
  }
}
function atField<T>(field:string,run:()=>T):T{
  try{return run();}
  catch(error){
    if(error instanceof ModelOutputError)return rejectOutput(error.message,field);
    throw error;
  }
}
function rowOutput(value:unknown,key:string,label:string){
  const fields=record(value,key);
  if(Object.hasOwn(fields,label))rejectOutput('经营对象或锚点必须由外层键绑定');
  return {...fields,[label]:key};
}
const financialOverreach=/授信(?:审批|额度|通过)|保证获批|已获批|确认可贷|承诺放款|(?:承诺|保证).{0,8}(?:额度|利率|贷款|成交)|(?:利率|融资比例)\s*(?:为|是|为人民币|[:：=]|\d)|(?:年化|日息)\s*\d/i;
const formalOffers=/保理|股债联动|专项贷款|流贷|授信|贴息|票据贴现|保函|贷款(?:批准|办理|产品)|担保方案/;
const digits=(s:string)=>normalizeText(s).match(/\d+(?:\.\d+)?/g)??[];
function safeText(text:string,facts:OutboundFact[],stage:'A'|'B') {
  if(sensitiveText(text)||controlText(text)||financialOverreach.test(text)||/[<>]|https?:|\bFK-[A-Z]+-|\/Users\//i.test(text)||
    stage==='B'&&formalOffers.test(text))return rejectOutput('出现越界业务表述');
  const known=new Set(facts.flatMap(f=>[...digits(f.text),...digits(f.asOf??'')]));
  if(digits(text).some(d=>!known.has(d)))return rejectOutput('出现无来源数字');
}
const quoteIncluded=(text:string,quote:string)=>normalizeText(text).includes(normalizeText(quote));
const getFact=(packet:Outbound,key:string)=>packet.facts.find(f=>f.key===key);
function checkSupport(packet:Outbound,scope:ScopeDraft,support:Support,required:boolean,intent=false){
  if(!support.ref&&!support.quote){if(required)rejectOutput('该观察需要提供原话摘录');return undefined;}
  const fact=getFact(packet,support.ref);
  if(!fact||!support.quote.trim()||!quoteIncluded(fact.text,support.quote)||fact.subject!==scope.subject||
    fact.use==='task'||fact.use==='relation'||intent&&fact.use!=='statement')
    return rejectOutput('原话引用不属于该经营对象');
  return fact;
}
const statements=(text:string)=>normalizeText(text).split(/[。！？!?；;]/u).map(value=>value.trim()).filter(Boolean);
function statementFor(fact:OutboundFact,quote:string){
  const excerpt=normalizeText(quote).replace(/^[。！？!?；;]+|[。！？!?；;]+$/gu,'').trim();
  const segments=statements(fact.text).filter(segment=>segment.includes(excerpt));
  if(!excerpt||segments.length!==1||segments[0].indexOf(excerpt)!==segments[0].lastIndexOf(excerpt))
    return rejectOutput('原话摘录须唯一定位于一条陈述，请补足项目、交易或主体原词');
  return {text:segments[0],excerpt};
}
function statementOwners(scope:ScopeDraft,current:ScopeDraft[],fact:OutboundFact,support:Support){
  const {text,excerpt}=statementFor(fact,support.quote);
  const preceding=text.slice(0,text.indexOf(excerpt)+excerpt.length);
  const sameSubject=current.filter(row=>row.subject===scope.subject);
  const own=(field:'project'|'transaction',pattern:RegExp)=>{
    const full=normalizeText(fact.text);
    const names=[...new Set([...sameSubject.map(row=>normalizeText(row[field])).filter(name=>name&&full.includes(name)),
      ...Array.from(full.matchAll(pattern),match=>match[0])])];
    if(names.filter(name=>excerpt.includes(name)).length>1)return rejectOutput('原话摘录同时包含多个项目或交易');
    const precedingOwner=names.map(name=>({name,at:preceding.lastIndexOf(name)}))
      .filter(value=>value.at>=0).sort((a,b)=>b.at-a.at||b.name.length-a.name.length)[0]?.name;
    return {name:precedingOwner,otherMentioned:names.some(name=>text.includes(name)),boundExists:names.length>0};
  };
  return {text,project:own('project',/[甲乙丙丁戊己庚辛壬癸A-Za-z0-9]+项目|项目[甲乙丙丁戊己庚辛壬癸A-Za-z0-9]+/gu),
    transaction:own('transaction',/(?:合同|订单)[甲乙丙丁戊己庚辛壬癸A-Za-z0-9]+/gu)};
}
function sameNoteTopic(scope:ScopeDraft,current:ScopeDraft[],support:Support,fact:OutboundFact|undefined){
  if(!fact||fact.use!=='statement'||scope.purpose==='channel')return;
  const {project,transaction}=statementOwners(scope,current,fact,support);
  for(const [owner,label,error] of [
    [project,scope.project,'观察所引语句属于另一项目或缺少本项目原话'],
    [transaction,scope.transaction,'观察所引语句属于另一合同或交易，或缺少本交易原话'],
  ] as const){
    if(owner.name?owner.name!==label:owner.otherMentioned||!!label&&owner.boundExists)return rejectOutput(error);
  }
}

const currentCompanyRefusal=/^(?:(?:本公司|本企业|公司|企业)(?:当前|目前|现阶段)暂不考虑新增(?:借款|贷款)|(?:(?:本公司|本企业|公司|企业)的?)?(?:股权资金|股权融资款|股权融资|投资款)已(?:经)?(?:到账|入账)[,，](?:当前|目前|现阶段)暂不考虑新增(?:借款|贷款))$/u;
const explicitCompanyIntent=/^(?:本公司|本企业|公司|企业)?(?:全部业务|所有业务|全部项目|所有项目|任何业务|任何项目)|^(?:本公司|本企业|公司|企业)(?:当前|目前|现阶段|明确|拒绝|暂不|不考虑|不借|未提出|没有提出|希望|只|仅)/u;
const unknownIntent={state:'unknown',applies:'scope',ref:'',quote:''} as const;

function verifiedIntent(scope:ScopeDraft,all:ScopeDraft[],fact:OutboundFact|undefined,scopeFacts:OutboundFact[]){
  const intent=scope.intent;
  if(!fact){
    if(intent.state==='unknown'&&!scope.project&&!scope.transaction&&scope.purpose==='treasury'){
      const matches=scopeFacts.filter(item=>item.use==='statement').flatMap(item=>statements(item.text)
        .filter(text=>currentCompanyRefusal.test(text)).map(quote=>({ref:item.key,quote})));
      if(matches.length===1)return {...matches[0],state:'declines_debt',applies:'company'} as const;
    }
    return intent;
  }
  const {text,project,transaction}=statementOwners(scope,all,fact,intent);
  if(project.otherMentioned||transaction.otherMentioned){
    sameNoteTopic(scope,all,intent,fact);
    return {...intent,applies:'scope'} as const;
  }
  const companyApplies=currentCompanyRefusal.test(text)||explicitCompanyIntent.test(clauseFor(fact,intent.quote));
  if(companyApplies)return {...intent,applies:'company'} as const;
  if(intent.applies==='company')return unknownIntent;
  if(scope.project||scope.transaction){
    // With no project/transaction marker in this statement, its intent cannot be applied to this specific record.
    return unknownIntent;
  }
  return intent;
}

function clauseFor(fact:OutboundFact,quote:string){
  const content=normalizeText(fact.text), cited=normalizeText(quote);
  const index=content.indexOf(cited);
  if(index<0)return cited;
  const before=content.slice(0,index).split(/[。！？；;，,]/).at(-1)??'';
  const after=content.slice(index+cited.length).split(/[。！？；;，,]/)[0];
  return before+cited+after;
}
const milestones:Partial<Record<EventKey,{yes:RegExp;no:RegExp}>>={
  capital_received:{yes:/已.{0,10}(?:到账|入账|实缴)|收到了.{0,8}(?:投资|资金)/,no:/未.{0,6}(?:到账|入账|实缴)|等.{0,6}到账|拟.{0,6}到账/},
  acceptance:{yes:/已.{0,5}验收|通过验收|验收.{0,4}(?:完成|通过|合格)/,no:/未.{0,5}验收|待验收|验收.{0,5}(?:未|尚)/},
  buyer_confirmed:{yes:/买方.{0,5}确认|确认.{0,5}(?:尾款|应收|付款)/,no:/未.{0,4}确认|待.{0,4}确认|仅计划/},
  funds_covered:{yes:/覆盖|无需垫资|没有资金缺口|无净缺口/,no:/未.{0,6}覆盖|不.{0,5}覆盖|尚未|无法|难以|不足以|无法证明/},
  manufacturing_batch:{yes:/流片|晶圆|封测|代工|生产批次/,no:/不涉及|仅.{0,8}软件|不是|并非/},
};
// Exact statements are the guardrail for high-consequence polarity. Event discovery itself comes from Stage A.
function resolveIntent(scope:ScopeDraft,intent:ScopeDraft['intent'],fact:OutboundFact|undefined){
  if(!fact||!['declared','case_assumption'].includes(fact.kind))return 'unconfirmed';
  const quote=intent.quote?clauseFor(fact,intent.quote):'';
  const negate=/没有拒绝|没拒绝|未拒绝|并非|不是不|没有不|还没有谈|尚未讨论/;
  const refuses=/(?:拒绝|不考虑|不借|不愿|不打算|不需要|暂不).{0,6}(?:借款|贷款|融资)|不借款/;
  const projectStatements=intent.applies==='scope'&&scope.project?normalizeText(fact.text).split(/[。！？；;，,]/)
    .filter(clause=>clause.includes(scope.project)&&(!scope.transaction||!clause.includes('合同')||clause.includes(scope.transaction))):[];
  const hasRefusal=[quote,...projectStatements].some(clause=>!negate.test(clause)&&refuses.test(clause));
  const neutralized=negate.test(quote);
  if(intent.state==='services_only'&&!neutralized&&/只(?:考虑|需要|做|谈)|仅(?:考虑|需要|做|谈)/.test(quote))return 'services_only';
  if(projectStatements.some(clause=>!negate.test(clause)&&refuses.test(clause))||
    ['declines_debt','services_only','not_requested'].includes(intent.state)&&hasRefusal)return 'debt_declined';
  if(intent.state==='requested'&&!neutralized&&/(?:希望|要|拟|申请|明确).{0,7}(?:申请贷款|申请融资|融资需求|贷款|借款)/.test(quote)&&!/了解|比较|讨论|是否|暂不|不考虑|拒绝/.test(quote))return 'confirmed';
  if(intent.state==='not_requested'&&/未提出|没提出|没有提出/.test(quote))return 'not_requested';
  // A model label without a conclusive customer statement cannot become an effective preference.
  return 'unconfirmed';
}

function evaluateScope(draft:ScopeDraft,i:number,all:ScopeDraft[],packet:Outbound,ids:Map<string,{id:string}>):CaseScope{
  const subject=packet.subjects.find(s=>s.key===draft.subject)!;
  if(subject.key!==companySubject(packet)&&packet.taskCode==='company_visit')rejectOutput('企业任务须绑定该企业对象');
  if(subject.kind!=='task'&&subject.kind!=='community'&&draft.purpose==='channel')rejectOutput('渠道观察应归属任务或运营方');
  const facts=draft.refs.map(key=>getFact(packet,key)!).filter(Boolean);
  if(facts.some(f=>f.subject!==draft.subject))rejectOutput('经营情境引用了另一主体或群体动态','refs');
  const scopeFacts=packet.facts.filter(f=>f.subject===draft.subject);
  for(const value of [draft.project,draft.transaction,draft.summary,draft.need])safeText(value,scopeFacts,'A');
  const grounded=(label:string)=>label.trim()&&scopeFacts.some(f=>['statement','business'].includes(f.use)&&quoteIncluded(f.text,label))?
    normalizeText(label):'';
  const project=grounded(draft.project),transaction=grounded(draft.transaction);
  const specificIntent=!['unknown','conflict'].includes(draft.intent.state);
  if((draft.project.trim()&&!project||draft.transaction.trim()&&!transaction)&&
    (draft.events.some(e=>!['unknown','conflict'].includes(e.state))||specificIntent))
    rejectOutput('项目或交易名称没有同主体原话依据','project/transaction');
  const binding={...draft,project,transaction,summary:draft.summary.trim(),need:draft.need.trim()};
  const events=draft.events.map((event,index)=>atField('events.'+index,()=>{
    const required=event.state!=='unknown'&&event.state!=='conflict';
    const source=checkSupport(packet,binding,event,required);
    sameNoteTopic(binding,all,event,source);
    const rule=milestones[event.key];
    if(source&&rule&&['occurred','reported'].includes(event.state)){
      const sentence=clauseFor(source,event.quote);
      if(!rule.yes.test(sentence)||rule.no.test(sentence))return {...event,state:'unknown' as const};
    }
    if(event.state==='occurred'&&source?.kind==='public')return {...event,state:'reported' as const};
    return event;
  }));
  const {intent,preference}=atField('intent',()=>{
    const hasStatement=scopeFacts.some(f=>f.use==='statement');
    if(!hasStatement&&specificIntent)rejectOutput('没有客户原话时融资态度须保持未知');
    const specific=checkSupport(packet,binding,draft.intent,specificIntent,true);
    const intent=verifiedIntent(binding,all,specific,scopeFacts);
    const source=getFact(packet,intent.ref);
    const context=source??(!specific&&binding.project?scopeFacts.find(f=>f.use==='statement'):undefined);
    return {intent,preference:resolveIntent(binding,intent,context)};
  });
  const token=(value:string,prefix:string)=>prefix+createHash('sha256').update(value).digest('hex').slice(0,10);
  const context={subject:ids.get(draft.subject)?.id??draft.subject,project:token(project||'unknown:'+i,'P-'),
    transaction:token((project||'unknown:'+i)+'/'+(transaction||'unknown:'+i),'T-'),purpose:purposes[draft.purpose]};
  const refs=[...new Set([...binding.refs,...events.map(e=>e.ref),intent.ref].filter(Boolean))];
  const hasBusiness=scopeFacts.some(f=>refs.includes(f.key)&&['business','statement'].includes(f.use));
  if(subject.kind==='subject'&&!refs.length&&scopeFacts.some(f=>f.use==='business'))
    rejectOutput('具名企业机会缺少已获准资料');
  return {...binding,refs,stage:hasBusiness?binding.stage:'unknown',events,intent,key:'O'+(i+1),context,preference};
}
function uniqueScope(scope:CaseScope,seen:Set<string>){
  const {subject,project,transaction,purpose}=scope;
  if(project&&transaction){
    const key=JSON.stringify([subject,project,transaction,purpose]);
    if(seen.has(key))rejectOutput('同一项目、交易及用途重复');
    seen.add(key);
  }
  return scope;
}
function finishAnalysis(scopes:CaseScope[],packet:Outbound):Analysis{
  const representative=(key:string)=>packet.subjects.some(s=>s.key===key&&s.kind==='subject')&&
    hasPublicBusiness(packet,key);
  if(packet.taskCode!=='company_visit'&&packet.subjects.some(s=>representative(s.key))&&
    !scopes.some(s=>representative(s.subject)&&s.refs.some(ref=>getFact(packet,ref)?.use==='business')))
    rejectOutput('群体任务缺少有据的代表企业情境');
  const refusesDebt=(preference:string)=>['debt_declined','services_only'].includes(preference);
  const opposed=(left:string,right:string)=>left==='confirmed'&&refusesDebt(right)||right==='confirmed'&&refusesDebt(left);
  for(const subject of packet.subjects){
    const local=scopes.filter(s=>s.subject===subject.key);
    const company=[...new Set(local.filter(s=>s.intent.applies==='company'&&s.preference!=='unconfirmed').map(s=>s.preference))];
    const conflict=local.some(s=>company.some(preference=>opposed(s.preference,preference)));
    for(const scope of local){
      if(conflict&&(scope.intent.applies==='company'||company.some(preference=>opposed(scope.preference,preference)))){
        scope.preference='unconfirmed';
      }else if(!conflict&&scope.intent.state==='unknown'&&scope.preference==='unconfirmed'&&company.length===1){
        scope.preference=company[0];
      }
    }
  }
  return {scopes,omitted:packet.subjects.filter(s=>s.kind==='subject'&&!scopes.some(x=>x.subject===s.key)).length};
}
export function parseA(raw:string,packet:Outbound,ids:Map<string,{id:string}>):Analysis {
  const {scopes}=decoded(raw,schemaA(packet)) as {scopes:ScopeDraft[]};
  const unique=new Set<string>();
  return finishAnalysis(scopes.map((row,i)=>uniqueScope(evaluateScope(row,i,scopes,packet,ids),unique)),packet);
}

function evaluatePlanRow(row:Plan['rows'][number],packet:PlanningPacket){
  const a=packet.anchors.find(item=>item.key===row.anchor)!;
  const facts=packet.intake.facts.filter(f=>f.subject===a.subject&&a.refs.includes(f.key));
  for(const value of [row.approach,row.next,row.follow,...row.questions.flatMap(q=>[q.who,q.question])]){
    safeText(value,facts,'B');
    if(packet.intake.subjects.some(s=>s.key!==a.subject&&s.kind!=='task'&&s.label.length>3&&value.includes(s.label)))
      rejectOutput('阶段B建议串用了另一经营对象');
    const other=packet.anchors.find(x=>x.key!==a.key&&x.subject===a.subject&&
      (x.project&&x.project!==a.project&&!a.project.includes(x.project)&&value.includes(x.project)||
        x.transaction&&x.transaction!==a.transaction&&!a.transaction.includes(x.transaction)&&value.includes(x.transaction)));
    if(other)rejectOutput('阶段B建议串用了另一项目或合同');
  }
  return row;
}
export function parseB(raw:string,packet:PlanningPacket):Plan {
  const result=decoded(raw,schemaB(packet)) as Plan;
  const anchors=new Set<string>();
  if(result.rows.length!==packet.anchors.length)rejectOutput('阶段B须覆盖所有经营锚点');
  for(const row of result.rows){
    const a=packet.anchors.find(item=>item.key===row.anchor)!;
    if(anchors.has(a.key))rejectOutput('阶段B锚点重复');
    anchors.add(a.key);
    evaluatePlanRow(row,packet);
  }
  return result;
}

type AnalysisSlot={key:string;subject:string;value:unknown};
export function analysisTurn(packet:Outbound,ids:Map<string,{id:string}>):ModelTurn<Analysis>{
  const subjects=analysisSubjects(packet);
  const capacity=packet.taskCode==='company_visit'?7:1;
  const rowSchema=(subject:string)=>obj(scopeFields(packet.facts.filter(f=>f.subject===subject),
    subjects.find(s=>s.key===subject)?.kind));
  const minimum=subjects.length===1?1:0;
  const schema=obj({groups:obj(Object.fromEntries(subjects.map(s=>[s.key,list(rowSchema(s.key),minimum,capacity)])))});

  function assess(slots:AnalysisSlot[],allowRepair:boolean):Analysis {
    const issues:Issue[]=[];
    const checkedRows=slots.map(slot=>checked(slot.key+'.scope',issues,()=>{
      const row=rowOutput(slot.value,slot.subject,'subject');
      validate(canonicalScope(packet),row,slot.key);
      return row as ScopeDraft;
    }));
    const drafts=checkedRows.filter((row):row is ScopeDraft=>row!==undefined);
    const unique=new Set<string>();
    const results=checkedRows.map((row,i)=>row&&checked(slots[i].key+'.'+slots[i].subject,issues,()=>{
      const {subject,...fields}=row;
      const scope=evaluateScope(row,i,drafts,packet,ids);
      validate(rowSchema(subject),fields,slots[i].key);
      return uniqueScope(scope,unique);
    }));
    const retained=results.filter((scope):scope is CaseScope=>scope!==undefined);
    if(!issues.length)return finishAnalysis(retained,packet);
    const invalid=slots.filter((_,i)=>!results[i]);
    const repair:ModelTurn<Analysis>|undefined=allowRepair?{
      schema:obj({repairs:obj(Object.fromEntries(invalid.map(s=>[s.key,rowSchema(s.subject)])))}),
      wire:{...analysisInput(packet,[...new Set(invalid.map(s=>s.subject))]),
        slots:invalid.map(s=>({slot:s.key,subject:s.subject,
          criteria:issues.filter(issue=>issue.path.startsWith(s.key+'.')).map(issue=>issue.criterion)})),
        retained:retained.map(s=>({subject:s.subject,project:s.project,transaction:s.transaction,purpose:s.purpose}))},
      guidance:'只在 repairs 中更正指定编号。每条编号的经营主体已经绑定，无须复述。已通过的经营情境保留。项目或合同事件须摘录含正确归属的同一陈述；公司层到账独立写，项目、交易留空。融资意愿只有明确适用于主体或特定项目才绑定，无法确定写 unknown，ref 和 quote 留空。',
      parse(raw){
        const replacements=record(modelObject(raw,['repairs']).repairs,'repairs');
        if(Object.keys(replacements).some(key=>!invalid.some(s=>s.key===key)))rejectOutput('纠错编号未授权');
        return assess(slots.map(slot=>invalid.includes(slot)?{...slot,value:replacements[slot.key]}:slot),false);
      },
    }:undefined;
    throw new ModelOutputError(issues[0].criterion,issues,repair,retained.length);
  }

  return {schema,wire:analysisInput(packet),parse(raw){
    const groups=record(modelObject(raw,['groups']).groups,'groups');
    if(Object.keys(groups).some(key=>!subjects.some(s=>s.key===key)))rejectOutput('经营对象未授权');
    const slots:AnalysisSlot[]=[];
    for(const subject of subjects){
      const rows=groups[subject.key];
      if(!Array.isArray(rows))rejectOutput('缺少经营对象分组');
      if((rows as unknown[]).length>capacity)rejectOutput('单组经营情境条数超过本次上限');
      for(const value of rows as unknown[])slots.push({key:'R'+(slots.length+1),subject:subject.key,value});
    }
    if(!slots.length||slots.length>7)rejectOutput('经营情境总数须为一至七条');
    return assess(slots,true);
  }};
}

export function planningTurn(packet:PlanningPacket):ModelTurn<Plan>{
  const allKeys=packet.anchors.map(a=>a.key);
  const fields=(keys:string[])=>obj(Object.fromEntries(keys.map(key=>[key,obj(planFields())])));
  const assess=(focus:unknown,rawRows:Record<string,unknown>,allowRepair:boolean):Plan=>{
    const issues:Issue[]=[];
    const rows=allKeys.flatMap(key=>{
      const row=checked('rows.'+key,issues,()=>{
        const values=rowOutput(rawRows[key],key,'anchor');
        validate(obj({anchor:oneOf([key]),...planFields()}),values,'rows.'+key);
        return evaluatePlanRow(values as Plan['rows'][number],packet);
      });
      return row?[row]:[];
    });
    // Focus orders model notes only. The actual service priority remains a local decision.
    const order=typeof focus==='string'&&allKeys.includes(focus)?focus:allKeys[0];
    if(!issues.length)return {focus:order,rows};
    const keys=allKeys.filter(key=>!rows.some(row=>row.anchor===key));
    const repair:ModelTurn<Plan>|undefined=allowRepair?{
      schema:obj({rows:fields(keys)}),
      wire:{...planningInput(packet,keys),issues},
      guidance:'只在 rows 中修正指定经营锚点。其他锚点保留。逐条按该锚点的对象、项目、交易和用途写，不能借用其他锚点的词句。',
      parse(raw){
        const replacements=record(modelObject(raw,['rows']).rows,'rows');
        if(Object.keys(replacements).some(key=>!keys.includes(key)))rejectOutput('纠错锚点未授权');
        return assess(order,{...rawRows,...Object.fromEntries(keys.map(key=>[key,replacements[key]]))},false);
      }
    }:undefined;
    throw new ModelOutputError(issues[0].criterion,issues,repair,rows.length);
  };
  return {schema:obj({focus:oneOf(allKeys),rows:fields(allKeys)}),wire:planningInput(packet),parse(raw){
    const data=modelObject(raw,['focus','rows']),rows=record(data.rows,'rows');
    if(Object.keys(rows).some(key=>!allKeys.includes(key)))rejectOutput('经营锚点未授权');
    return assess(data.focus,rows,true);
  }};
}

const signalMap:Partial<Record<EventKey,string[]>>={
  channel_activity:['v11_community_event'],settlement_need:['v11_cash_reconciliation_gap'],
  subscription:['subscription_cash'],platform_split:['platform_split','v11_platform_payment'],
  capital_news:['round_closed'],capital_received:['v11_equity_settled','v11_fundraising_credit'],staffing:['hiring','v11_hiring_and_payroll'],
  service_order:['v11_service_mobilization','service_contract'],goods_order:['v11_effective_goods_order','order_signed'],
  delivering:['v11_service_mobilization'],acceptance:['delivery_accepted'],buyer_confirmed:['v11_receivable_confirmed'],
  cash_gap:['v11_ordinary_cash_gap','operating_gap'],software_rd:['research_plan','v11_rd_funding_diagnosis'],
  paid_pilot:['paid_pilot','v11_validation_started'],manufacturing_batch:['tapeout','v11_tapeout_budget'],
  foundry_order:['v11_wafer_slot_deposit'],compute_purchase:['v11_compute_purchase'],overseas:['v11_overseas_market_entry'],
  policy_need:['v11_policy_need'],entity_setup:['v11_entity_and_account'],tender:['v11_tender_guarantee'],
  equipment:['v11_equipment_modernization'],commercial:['pilot_partner','v11_validation_started'],
};
const conditionMap:Partial<Record<EventKey,string>>={funds_covered:'no_funding_gap',buyer_confirmed:'receivable',assignable:'assignable',
  capital_received:'equity_paid',acceptance:'project_verified',goods_order:'goods_order'};
const purposeGuard:Partial<Record<EventKey,Purpose[]>>={
  acceptance:['receivable'],buyer_confirmed:['receivable'],assignable:['receivable'],capital_received:['treasury'],
  manufacturing_batch:['manufacturing'],foundry_order:['manufacturing'],staffing:['payroll'],goods_order:['delivery','manufacturing'],
  delivering:['delivery'],service_order:['delivery'],channel_activity:['channel'],software_rd:['software_rd'],
};
const queryTerms:Record<Purpose,string>={
  channel:'区域拓客 社区走访 批量获客 引荐 客群筛选',settlement:'账户 结算 回款 对账 收费 分账',treasury:'融资到资 募集资金 不借款 财资',
  payroll:'团队扩张 用工 代发',delivery:'工业AI 项目交付 垫资 预付 净缺口',receivable:'验收 应收 保理 买方确权 回款',
  working:'经营周转 资金缺口 还款',software_rd:'技术验证 研发费用 付费 客户评价',manufacturing:'流片 制造 采购 生产批次',
  commercial:'首次拜访 商业化 付费验证 产业对接 非金融',international:'跨境 服务贸易 收付汇',policy:'政策资质 条件 非金融',
};

const shanghaiDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
function publicObservationDay(value:string|null){
  const match=value?.match(/^(\d{4}-\d{2}-\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d{1,9})?)?(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?)?$/);
  if(!match)return undefined;
  const [,day,hours,minutes,seconds='00',fraction='',zone]=match;
  const midnight=new Date(day+'T00:00:00Z');
  if(!Number.isFinite(midnight.getTime())||midnight.toISOString().slice(0,10)!==day||day.startsWith('0000-'))return undefined;
  // Date-only and unzoned source values retain their written day. Explicit offsets use the workflow's business day.
  if(!zone)return day;
  const businessDay=shanghaiDay.format(new Date(`${day}T${hours}:${minutes}:${seconds}${fraction.slice(0,4)}${zone}`));
  return /^\d{4}-\d{2}-\d{2}$/.test(businessDay)?businessDay:undefined;
}

function supportsFundingRenewal(scope:CaseScope,observation:Event,source:OutboundFact|undefined){
  if(scope.purpose!=='working'||observation.key!=='cash_gap'||observation.state!=='occurred'||
    source?.kind!=='declared'||source.use!=='statement'||source.subject!==scope.subject||!observation.quote||
    !quoteIncluded(source.text,observation.quote))return false;
  // Keep this in the already validated, same-transaction statement. A subscription or a suggested loan cannot establish renewal.
  const quote=normalizeText(observation.quote).replace(/^[，,。；;：:\s]+|[，,。；;：:\s]+$/gu,'');
  const clause=clauseFor(source,observation.quote);
  return /(?:现有|已有|存量|在履行的)[^，,；;。]{0,12}(?:贷款|借款|融资)合同[^，,；;。]{0,18}(?:即将到期|将于[^，,；;。]{1,16}到期|已经到期|已到期|到期日为\d)/u.test(quote)&&
    !/如果|假如|假设|可能|预计|拟签|尚无|没有|并无|无(?:现有|存量)|不存在|并非|不是|未签|不续|另一个项目|另一份合同/u.test(clause);
}

export function scopedEntries(analysis:Analysis,packet:Outbound,contract:BankContract,asOf:string){
  return analysis.scopes.map(scope=>{
    const input:MatchInput={scope:scope.context,as_of:asOf,stage:contract.stageKeys.includes(scope.stage)?scope.stage:null,
      financing_preference:contract.preferenceKeys.includes(scope.preference)?scope.preference:'unconfirmed',signals:{},evidence:{}};
    const opposed=(key:EventKey)=>scope.events.some(e=>e.key===key&&['not_occurred','conflict'].includes(e.state));
    for(const observation of scope.events){
      if(purposeGuard[observation.key]&&!purposeGuard[observation.key]!.includes(scope.purpose))continue;
      const source=getFact(packet,observation.ref);
      const date=source?.kind==='public'?publicObservationDay(source.asOf):asOf;
      const validDate=date&&date<=asOf;
      const actionablePlan=observation.state==='planned'&&source?.use==='statement'&&
        ['settlement_need','commercial','policy_need'].includes(observation.key);
      const value=observation.state==='not_occurred'?false:observation.state==='occurred'||observation.state==='reported'||actionablePlan?true:null;
      const carry={state:observation.state==='conflict'?'conflict' as const:value===null?'unknown' as const:'asserted' as const,value,
        scope:scope.context,...(validDate?{observed_at:date}:{}),ref:observation.ref||'hypothesis:'+scope.key};
      const add=(where:MatchInput['evidence'],key:string)=>{
        const prior=where[key];
        where[key]=prior&&prior.value!==null&&carry.value!==null&&prior.value!==carry.value?
          {...carry,state:'conflict',value:null}:prior&&(prior.state==='conflict'||prior.value!==null&&carry.value===null)?prior:carry;
      };
      if(!opposed(observation.key)&&value!==false&&(value===true||source||observation.key==='settlement_need')){
        const signals=signalMap[observation.key]??[];
        for(const key of signals.filter(k=>contract.signalKeys.includes(k)))
          // Hypotheses support operational discovery only. Negotiable debt requires a current business cue.
          if(value===true||['settlement_need','channel_activity','commercial','policy_need'].includes(observation.key))add(input.signals,key);
        if(contract.signalKeys.includes('v11_renewal_due')&&supportsFundingRenewal(scope,observation,source))
          add(input.signals,'v11_renewal_due');
      }
      const condition=conditionMap[observation.key];
      if(condition&&contract.conditionKeys.includes(condition)&&source)add(input.evidence,condition);
    }
    const local=packet.facts.filter(f=>f.subject===scope.subject&&scope.refs.includes(f.key));
    const practice=businessPractice(local);
    const goal=packet.goals.filter(g=>g!=='综合经营').join(' ');
    return {id:scope.key,input,task:packet.taskCode,query:
      [queryTerms[scope.purpose],practice?.lookup,taskQueries[packet.taskCode],goal,scope.need].filter(Boolean).join(' ')};
  });
}
export const taskGuidance:Record<OperatingTask,string>={
  region_outreach:'以区域经营为单位，安排有运营线索的首访渠道和首批不同经营类型。说明如何取得自愿交流、按户承接开户结算，并把融资储备留在真实资金事件出现后。拟建载体只跟踪。',
  community_visit:'社区方先讨论现有运营主题、可邀的经营者、自愿参加和后续承接。成员只使用各自事实，区分有订阅证据的工具、发行或交付待核的内容业务。报道关系不等于现驻。',
  industry_visit:'分细分业务识别实际交付物、买方、付费和支出节点。对设备或运营区分权属与服务责任，不能从产品名称推定制造或采购角色。没有有据渠道时向经营主体核验采购入口。',
  company_visit:'围绕指定企业，各项目、合同、用途分别组织。应收单列验收、买方确认、转让及提前回款意向。新增交付单列支出、预收和资金缺口。已到资、工具采购、增员、付费验证分用途看。仅用原话绑定。',
};
