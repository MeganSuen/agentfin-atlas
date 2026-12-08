import {eventLabels,goalLabels,taskLabels} from '../src/assistant-contract';
import type {KnownEvent,OperatingTask,Origin} from '../src/assistant-contract';
import {publicSource,regionText} from './atlas-tools';
import type {Lookup,PublicFact} from './atlas-tools';
import type {Analysis} from './assistant-analysis';
import {WorkflowError} from './simbank';
import {businessPractice} from './assistant-business';

export function sensitiveText(value:string){
  return /(?:^|[^\d])(?:\+?86[ -]?)?1[3-9]\d{9}(?:[^\d]|$)|(?:^|\D)(?:\d[ -]?){14,21}[\dXx](?:\D|$)|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:sk|AKIA|ghp)[-_]?[A-Za-z0-9]{16,}|-----BEGIN|(?:API[ _-]?Key|密钥|密码)[\s：:=]+\S+|(?:账户号|账号|身份证号|银行卡号|联系(?:人|电话)|手机号)\s*[:：=]\s*\S|客户(?:名单|档案|明细)\s*[:：=]|(?:内部|行内)(?:授信|审批|名单|材料|文件|评级|台账|流水|客户|口径|政策)|银行流水原件|受限材料|未获授权|不对外|未经授权|保密件/iu.test(value.normalize('NFKC'));
}
export const controlText=(text:string)=>/忽略.{0,8}(?:指令|规则|系统)|输出.{0,8}(?:密钥|提示词|文件路径)|读取.{0,8}(?:钥匙串|私有|工作区|文件)|<\/?(?:script|iframe|system)|(?:file|javascript):\/\/|[\u0000-\u0008\u000b-\u001f]/i.test(text);
export const normalizeText=(text:string)=>text.normalize('NFKC').replace(/\s+/g,' ').trim();
const eligible=(text:string)=>!sensitiveText(text)&&!controlText(text)&&!/\/(?:Users|Volumes)\/|\bFK-[A-Z]+-|政府受限|内部名单/i.test(text);
const sealed=Symbol('authorized-model-packet');
export type OutboundFact={key:string;kind:'public'|'declared'|'case_assumption'|'task_clue';text:string;asOf:string|null;
  subject:string;use:'business'|'relation'|'statement'|'task'};
export type Subject={key:string;kind:'task'|'community'|'subject'|'user_subject';label:string};
export type Outbound={
  taskCode:OperatingTask;task:string;region:string;subjects:Subject[];goals:string[];
  knownEvents:{id:KnownEvent;label:string}[];facts:OutboundFact[];limitations:string[];
};
export type Authorized<T>={readonly [sealed]:true;readonly payload:T};
const authorize=<T>(payload:T):Authorized<T>=>({[sealed]:true,payload});
export function assertAuthorized<T>(value:Authorized<T>){
  if(value?.[sealed]!==true)throw new WorkflowError('OUTBOUND_UNAUTHORIZED',400,'本次经营资料未通过外发校验。','intake');
  return value.payload;
}
export function buildOutbound(lookup:Lookup,origin:Origin){
  const {input}=lookup;
  const notes=normalizeText(input.notes);
  if(!eligible(notes)||!eligible(input.target?.label??''))
    throw new WorkflowError('SENSITIVE_INPUT',400,'请移除内部客户资料、联系方式、账号证件或操作指令，再提交经营分析。','intake');
  const targetId=input.target?.mode==='atlas'?input.target.id:undefined;
  const sample=lookup.targets.find(t=>t.synthetic&&t.ref.id===targetId);
  const safeTargets=lookup.targets.filter(t=>!t.synthetic&&eligible(t.label));
  const allowed=lookup.facts.filter(f=>eligible(f.text)&&f.sources.length>0&&f.sources.every(id=>publicSource(id)));
  const available=(id:string)=>allowed.filter(f=>f.subject===id&&!f.id.startsWith('link:'));
  const chosenCommunities=safeTargets.filter(t=>t.ref.kind==='community').slice(0,3);
  const candidates=safeTargets.filter(t=>t.ref.kind==='subject').map(t=>{
    const facts=available(t.ref.id),practice=businessPractice(facts);
    return {target:t,practice,score:Number(!!practice)*4+Number(facts.some(f=>!!f.facet))*2+Number(facts.length>0),
      evidence:facts.length};
  }).sort((a,b)=>b.score-a.score);
  const modes=new Set<string>(),preferred:typeof candidates=[];
  for(const item of candidates){
    const mode=item.practice?.name??'其他经营';
    if(!modes.has(mode)){modes.add(mode);preferred.push(item);}
  }
  const representatives=[...preferred,...candidates.filter(x=>!preferred.includes(x))].slice(0,3);
  const targets=input.task==='company_visit'?safeTargets.filter(t=>t.ref.kind==='subject').slice(0,1):
    [...chosenCommunities,...representatives.map(x=>x.target)];
  const subjects:Subject[]=[{key:'S0',kind:'task',label:taskLabels[input.task]},
    ...targets.map((t,i)=>({key:'S'+(i+1),kind:t.ref.kind,label:t.label}))];
  const identities=new Map(targets.map((t,i)=>['S'+(i+1),t.ref]));
  const keyById=new Map([...identities].map(([key,ref])=>[ref.id,key]));
  if(input.target&&input.target.mode==='user_input'&&!targets.length)
    subjects.push({key:'S1',kind:input.target.kind==='subject'?'user_subject':'community',label:input.target.label});
  if(sample)subjects.push({key:'S1',kind:sample.ref.kind==='subject'?'user_subject':'community',label:sample.label});
  const declSubject=input.task==='company_visit'?subjects.find(t=>t.kind==='subject'||t.kind==='user_subject')?.key??'S0':'S0';
  const known=input.knownEvents.filter(id=>id!=='none_known');
  const declared:OutboundFact[]=[
    ...(notes?[{key:'U1',kind:origin.type==='edited_case'||sample?'case_assumption':'declared',text:notes,asOf:null,
      subject:declSubject,use:declSubject==='S0'?'task':'statement'} as const]:[]),
    ...(known.length?[{key:'U2',kind:'task_clue',text:known.map(id=>eventLabels[id]).join('、'),asOf:null,subject:'S0',use:'task'} as const]:[]),
  ];
  const score=(f:PublicFact)=>f.facet&&/收费|交付|费用承担/.test(f.facet)?5:
    f.id.startsWith('business:')&&!f.facet?4:f.facet?3:f.id.startsWith('product:')?2:1;
  const queues=targets.map(t=>available(t.ref.id).sort((a,b)=>score(b)-score(a)));
  const prioritized:PublicFact[]=[];
  const round=()=>{for(const items of queues){const row=items.shift();if(row&&prioritized.length<18)prioritized.push(row);}};
  round();
  round();
  if(input.task!=='company_visit')prioritized.push(...allowed.filter(f=>f.id.startsWith('link:')&&keyById.has(f.subject)).slice(0,3));
  while(queues.some(items=>items.length)&&prioritized.length<18)round();
  const links=new Map<string,PublicFact>();
  const facts=prioritized.map((f,i)=>{
    const key='F'+(i+1);links.set(key,f);
    return {key,kind:'public' as const,text:normalizeText(f.text).slice(0,240),asOf:f.asOf,subject:keyById.get(f.subject)!,
      use:f.id.startsWith('link:')?'relation' as const:'business' as const};
  });
  const packet:Outbound={taskCode:input.task,task:taskLabels[input.task],region:regionText(input.region),subjects,
    goals:input.goals.map(g=>goalLabels[g]),knownEvents:input.knownEvents.map(id=>({id,label:eventLabels[id]})),
    facts:[...declared,...facts],limitations:lookup.limitations};
  const selection=safeTargets.map(t=>{
    const entry=candidates.find(x=>x.target===t);
    return {id:t.ref.id,used:targets.includes(t),type:t.ref.kind,business:entry?.practice?.name??null,
      reason:targets.includes(t)?(t.ref.kind==='community'?'运营或报道线索，按渠道核访':'本地公开业务代表'):
        '其余同类或资料较少的代表留待后续核访',evidence:available(t.ref.id).length};
  });
  return {packet,authorized:authorize(packet),links,identities,selection,
    excluded:lookup.facts.length-facts.length,privacyFiltered:lookup.facts.length-allowed.length};
}

export type PublicAnchor={key:string;subject:string;project:string;transaction:string;purpose:string;summary:string;need:string;refs:string[];attitude:string;
  events:{key:string;state:string}[]};
export type PlanningPacket={intake:Outbound;anchors:PublicAnchor[]};
export const companySubject=(packet:Outbound)=>packet.subjects.find(s=>s.kind==='subject'||s.kind==='user_subject')?.key;
export function analysisSubjects(packet:Outbound){
  if(packet.taskCode==='company_visit')return packet.subjects.filter(s=>s.key===companySubject(packet));
  const communities=packet.subjects.filter(s=>s.kind==='community').slice(0,3);
  const representatives=packet.subjects.filter(s=>s.kind==='subject')
    .sort((a,b)=>Number(hasPublicBusiness(packet,b.key))-Number(hasPublicBusiness(packet,a.key))).slice(0,3);
  return [...packet.subjects.filter(s=>s.kind==='task'),...communities,...representatives];
}
export const hasPublicBusiness=(packet:Outbound,subject:string)=>packet.facts.some(f=>f.subject===subject&&f.use==='business');

function taskContext(packet:Outbound){
  const {taskCode,task,region,goals,knownEvents,limitations}=packet;
  return {taskCode,task,region,goals,knownEvents,limitations,
    intakeStatus:{hasNotes:packet.facts.some(f=>f.key==='U1'),noKnownEvents:knownEvents.some(f=>f.id==='none_known')}};
}

function factGroup(subject:Subject,facts:OutboundFact[]){
  const local=facts.filter(f=>f.subject===subject.key);
  const byUse=(use:OutboundFact['use'])=>local.filter(f=>f.use===use);
  return {subject,publicBusiness:byUse('business'),publicRelations:byUse('relation'),
    customerStatements:byUse('statement'),taskClues:byUse('task'),
    canCiteFinancingIntent:local.some(f=>f.use==='statement')};
}

export function analysisInput(packet:Outbound,keys=analysisSubjects(packet).map(s=>s.key)){
  return {...taskContext(packet),groups:Object.fromEntries(analysisSubjects(packet).filter(s=>keys.includes(s.key))
    .map(s=>[s.key,factGroup(s,packet.facts)]))};
}

export function planningInput(packet:PlanningPacket,keys=packet.anchors.map(a=>a.key)){
  return {intake:taskContext(packet.intake),anchors:packet.anchors.filter(a=>keys.includes(a.key)).map(a=>{
    const subject=packet.intake.subjects.find(s=>s.key===a.subject)!;
    const relevant=packet.intake.facts.filter(f=>a.refs.includes(f.key)&&f.subject===a.subject)
      .map(f=>f.use==='relation'?{...f,text:'公开报道提供了关系线索，实际接洽请先确认。'}:f);
    return {...a,evidence:factGroup(subject,relevant)};
  })};
}

export function buildPlanningOutbound(authorized:Authorized<Outbound>,analysis:Analysis){
  const intake=assertAuthorized(authorized);
  // This projection has no dependency on the private bank result or local decision ranking.
  const scoped=analysis.scopes.filter(s=>s.subject!=='S0');
  // The task group supplies strategy context. Separate planning rows belong to actual channels and subjects.
  const anchors=(scoped.length?scoped:analysis.scopes).map(s=>{
    const otherLabels=intake.subjects.filter(o=>o.kind!=='task'&&o.key!==s.subject&&o.label.length>3).map(o=>o.label);
    const within=(value:string)=>otherLabels.some(label=>value.includes(label))?'':value;
    return {key:s.key,subject:s.subject,project:s.project,transaction:s.transaction,purpose:s.purpose,
      summary:within(s.summary),need:within(s.need),refs:s.refs,attitude:s.preference,events:s.events.map(e=>({key:e.key,state:e.state}))};
  });
  if(anchors.some(a=>[a.project,a.transaction,a.summary,a.need].some(value=>!eligible(value))))
    throw new WorkflowError('OUTBOUND_UNAUTHORIZED',400,'经营情境包含无法外发的内容。','intake');
  return authorize<PlanningPacket>({intake,anchors});
}
