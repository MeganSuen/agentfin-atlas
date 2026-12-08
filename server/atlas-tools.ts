import {data,queries} from '../src/engine';
import {atlasTarget,findTargetChoices,inRegion,isPublic,locations,normalizeName,regionKey,regionText,resolveRegion} from '../src/assistant-directory';
import {memberRelation} from '../src/search';
import {InputError,inputFingerprint,normalizeOperatingInput,caseIds,caseVersion,requestSchema} from '../src/assistant-contract';
import type {AtlasTarget,CaseId,OperatingInput,OperatingRequest,Origin} from '../src/assistant-contract';
import {WorkflowError} from './simbank';

export const atlasIdentity={packageId:data.package_id,dataVersion:data.data_version};
type Ref={id:string;kind:'subject'|'community'};
export type PublicFact={id:string; subject:string; text:string; asOf:string|null; sources:string[]; kind:'public'; facet?:string};
type Target={ref:Ref; label:string; status:string; facts:PublicFact[]; synthetic?:boolean};
export type Lookup={targets:Target[]; facts:PublicFact[]; total:number; limitations:string[]; input:OperatingInput};
export const localDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function record(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new WorkflowError('INVALID_REQUEST',400,'请输入符合要求的经营任务。');
  return value as Record<string,unknown>;
}
export function parseRequest(value:unknown):OperatingRequest {
  const raw=record(value);
  if(raw.schema!==requestSchema)throw new WorkflowError('REQUEST_VERSION',400,'请刷新页面，使用当前版本的经营助手。');
  if(Object.keys(raw).length!==6||typeof raw.requestId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw.requestId)||
    typeof raw.draftRevision!=='number'||!Number.isSafeInteger(raw.draftRevision)||raw.draftRevision<0)throw new InputError('task','本次请求的状态已变化，请重新生成。');
  const input=normalizeOperatingInput(raw.input);
  if(raw.inputFingerprint!==inputFingerprint(input))throw new InputError('task','经营输入已经变化，请重新提交。');
  const region=resolveRegion(input.region);
  if(!region)throw new InputError('region','请选择有效的经营区域。');
  const supplied=record(raw.origin);
  let origin:Origin;
  if(supplied.type==='self'&&Object.keys(supplied).length===1)origin={type:'self'};
  else if(supplied.type==='edited_case'&&Object.keys(supplied).length===3&&supplied.caseVersion===caseVersion&&
    caseIds.includes(supplied.caseId as CaseId))
    origin={type:'edited_case',caseId:supplied.caseId as CaseId,caseVersion};
  else throw new InputError('task','案例已更新，请重新装入或填写。');
  return {schema:requestSchema,requestId:raw.requestId,draftRevision:raw.draftRevision,inputFingerprint:raw.inputFingerprint,
    input:{...input,region},origin};
}

export function publicSource(id:string){
  const row=data.sources[id];
  if(!row||!isPublic(row)||row.synthetic===true||
      (data.build_scope==='local_authorized'&&row.assistant_outbound!==true))return null;
  try{
    const url=new URL(row.url);
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return null;
    return {id,title:row.title,url:url.href,date:row.published_at||null,checkedAt:row.checked_at||null};
  }catch{return null;}
}
const publicIds=(ids:string[]=[])=>[...new Set(ids)].filter(id=>publicSource(id));
function fact(subject:string,id:string,text:string|undefined,sources:string[]=[],date?:string|null):PublicFact[]{
  const refs=publicIds(sources);
  return text&&refs.length?[{id,subject,text,asOf:date??publicSource(refs[0])!.date,sources:refs,kind:'public'}]:[];
}

function entity(ref:Ref, scopedBusiness?:string[],scopedProducts?:string[]):Target|null {
  const row=ref.kind==='community'?data.communities[ref.id]:data.subjects[ref.id];
  const choice=atlasTarget(ref.kind,ref.id);
  if(!row||!choice)return null;
  if(row.synthetic===true)return {ref,label:choice.label,status:'合成示例',facts:[],synthetic:true};
  const facts=fact(ref.id,'object:'+ref.id,choice.label+(row.summary?'。'+row.summary:''),row.source_ids);
  if(ref.kind==='community'){
    const community=data.communities[ref.id];
    facts.push(...fact(ref.id,'status:'+ref.id,community.status,community.source_ids));
    return {ref,label:choice.label,facts,status:community.status??''};
  }
  const subject=data.subjects[ref.id];
  const businesses=scopedBusiness??queries.searchRelatedBusinesses(ref).map(row=>row.id);
  for(const id of businesses.slice(0,3)){
    const business=data.businesses[id];
    if(!business||business.owner_id!==ref.id||!isPublic(business))continue;
    facts.push(...fact(ref.id,'business:'+id,[choice.label,business.name,business.summary].filter(Boolean).join('。'),business.source_ids));
    const evidenceFacts=(data.businessCards[id]?.facts??[]).filter(e=>!(/待核|未核|模拟|推断|原表/.test(e.status)));
    const weight=(label:string)=>/收费|费用承担|交付|运行支出/.test(label)?3:/谁在用|提供什么|产品/.test(label)?2:0;
    for(const evidence of evidenceFacts.sort((a,b)=>weight(b.label)-weight(a.label)).slice(0,4)){
      // Trade form is useful for outreach. Omit interview amounts from the model's evidence budget.
      const text=evidence.label==='怎么收费'?evidence.text.split('；')[0]:
        evidence.label==='运行支出'&&/算力/.test(evidence.text)&&/元/.test(evidence.text)?
          '受访者提及算力支出；整体运营成本及当前账期仍需核实。':evidence.text;
      facts.push(...fact(ref.id,'business:'+id+':'+evidence.id,text,evidence.source_ids,evidence.as_of)
        .map(entry=>({...entry,facet:evidence.label})));
    }
  }
  const productIds=scopedProducts??Object.values(data.products).filter(p=>(p.owner_id||p.subject_id)===ref.id).map(p=>p.id);
  for(const id of productIds.slice(0,3)){
    const product=data.products[id];
    if(product&&isPublic(product)&&(product.owner_id||product.subject_id)===ref.id)
      facts.push(...fact(ref.id,'product:'+id,choice.label+'的公开产品：'+product.name,product.source_ids));
  }
  return {ref,label:choice.label,facts,status:subject.identity_status??''};
}
type Related={targets:Target[];facts:PublicFact[]};
function relatedCommunity(input:OperatingInput,by:'community'|'subject',ids:string[],exclude:string[]=[],limit=3):Related {
  const hits=new Map<string,Target>();
  const facts:PublicFact[]=[];
  for(const row of data.relations.communityLinks){
    if(!(by==='community'?ids.includes(row.community_id):ids.includes(row.subject_id))||!memberRelation(row)||!publicIds(row.source_ids).length)continue;
    const subjectIsLocal=inRegion('subject',row.subject_id,input.region);
    const reportedOnly=['region_outreach','community_visit'].includes(input.task)&&by==='community'&&!locations('subject',row.subject_id).length;
    if((!subjectIsLocal&&!reportedOnly)||!inRegion('community',row.community_id,input.region))continue;
    const kind=by==='community'?'subject':'community';
    const id=kind==='subject'?row.subject_id:row.community_id;
    if(exclude.includes(id)||hits.size>=limit&&!hits.has(id))continue;
    const target=hits.get(id)??entity({id,kind});
    if(!target)continue;
    if(target.synthetic||data.subjects[row.subject_id]?.synthetic===true||data.communities[row.community_id]?.synthetic===true)continue;
    const subject=atlasTarget('subject',row.subject_id), community=atlasTarget('community',row.community_id);
    if(!subject||!community)continue;
    const relation=String(row.relation||row.original_status||'公开入驻或项目关联线索');
    facts.push(...fact(row.subject_id,'link:'+row.subject_id+':'+row.community_id,
      subject.label+'与'+community.label+'的报道关系：'+relation+(reportedOnly?'；主体地点未独立证实。':'；当前关系需再确认。'),row.source_ids,row.as_of));
    hits.set(id,target);
  }
  return {targets:[...hits.values()],facts};
}
function representative(rows:Target[],limit:number):Target[]{
  const modes=[['project',/项目|部署|实施|交付/],['license',/授权|订阅|付费|软件/],['content',/内容|漫剧|分账/],['research',/研发|验证|测试/]] as const;
  const rank=rows.map(row=>{
    const business=row.facts.filter(f=>f.id.startsWith('business:'));
    const text=business.map(f=>f.text).join('');
    return {row,mode:modes.find(([,test])=>test.test(text))?.[0]??'other',
      score:business.length*3+new Set(row.facts.flatMap(f=>f.sources)).size};
  }).sort((a,b)=>b.score-a.score||a.row.ref.id.localeCompare(b.row.ref.id));
  const variety=new Set<string>(),first:Target[]=[];
  for(const entry of rank)if(!variety.has(entry.mode)&&first.length<limit){variety.add(entry.mode);first.push(entry.row);}
  return [...first,...rank.map(x=>x.row).filter(row=>!first.includes(row))].slice(0,limit);
}
export function lookup(input:OperatingInput):Lookup|{choices:AtlasTarget[];message:string} {
  const {region,task}=input;
  const regionId=regionKey(region);
  const full=(targets:Target[],links:PublicFact[],total:number,limitations:string[],normalized=input)=>
    ({targets,facts:[...new Map([...links,...targets.flatMap(target=>target.facts)].map(f=>[f.id,f])).values()],total,limitations,input:normalized});
  if(task==='community_visit'||task==='company_visit'){
    const kind=task==='community_visit'?'community':'subject';
    const target=input.target!;
    let selected:AtlasTarget|null;
    if(target.mode==='atlas'){
      selected=atlasTarget(kind,target.id);
      if(!selected||normalizeName(selected.label)!==normalizeName(target.label))throw new InputError('target','标的名称或编号已变化，请重新选择。');
    }else{
      const anywhere=findTargetChoices(kind,target.label,undefined,true);
      const matches=findTargetChoices(kind,target.label,region,true);
      if(anywhere.length&&!matches.length){
        const mapped=anywhere.some(row=>locations(kind,row.id).length>0);
        if(mapped)throw new InputError('target','当前资料中的地区与所选区域不一致，请调整区域或名称。');
        return full([],[],0,['存在同名公开对象，但地点未获证实；仅按用户提供对象准备访谈。']);
      }
      if(matches.length>1)return {choices:matches.slice(0,12),message:'找到多个同名标的，请选择后再生成。'};
      selected=matches[0]??null;
    }
    if(!selected)return full([],[],0,['图谱未按该名称核实标的身份、地点及交易。']);
    if(!inRegion(kind,selected.id,region))throw new InputError('target','当前资料中的地区与所选区域不一致，请调整区域或名称。');
    const primary=entity({kind,id:selected.id});
    if(!primary)throw new InputError('target','无法在当前目录确认标的，请重新选择。');
    if(primary.synthetic)return full([primary],[],1,['当前标的是合成示例，仅用于演练，不能作为真实经营证据。'],{...input,target:selected});
    const related=relatedCommunity(input,kind,[selected.id]);
    return full([primary,...related.targets],related.facts,1,related.facts.length?[]:['图谱未确认可用于本次接洽的社区与企业关系。'],{...input,target:selected});
  }
  if(task==='industry_visit'){
    const selected=input.target!;
    const classification=selected.mode==='atlas'?atlasTarget('classification',selected.id):null;
    if(!classification||normalizeName(classification.label)!==normalizeName(selected.label))throw new InputError('target','请从现有行业目录选择分类。');
    const matches=queries.directory({tab:'industry',filter:classification.id,query:'',region:regionId,page:0,pageSize:12},{fixtures:false});
    const entities=matches.entityRows.filter(row=>row.business_ids.length).flatMap(row=>{
      const target=entity({kind:'subject',id:row.subject_id},row.business_ids,row.product_ids);
      return target&&!target.synthetic?[target]:[];
    });
    const related=relatedCommunity(input,'subject',entities.map(row=>row.ref.id));
    const subjects=representative(entities,4);
    const linkSubjects=new Set(related.facts.map(f=>f.subject));
    for(const item of entities.filter(row=>linkSubjects.has(row.ref.id)).slice(0,2))
      if(!subjects.some(row=>row.ref.id===item.ref.id))subjects.push(item);
    return full([...subjects,...related.targets],related.facts,entities.length,
      [...(!entities.length?['本区域内没有符合该行业子树和业务归属的具名主体。']:[]),
        ...(!related.targets.length?['没有同时符合经营区域且有直接证据的行业社区联系。']:[])],{...input,target:classification});
  }
  const rows=queries.directory({tab:'community',filter:'ALL',query:'',region:regionId,page:0,pageSize:12},{fixtures:false});
  const communities=rows.referenceRows.flatMap(row=>{
    const target=entity({kind:'community',id:row.ref.id});
    return target&&!target.synthetic?[target]:[];
  }).sort((a,b)=>Number(/拟创建/.test(a.status))-Number(/拟创建/.test(b.status))||
    Number(/运营机构|运营服务/.test(b.status))-Number(/运营机构|运营服务/.test(a.status))||a.label.localeCompare(b.label,'zh-CN'));
  const selected=communities.slice(0,4);
  if(communities.some(row=>/拟创建/.test(row.status))&&!selected.some(row=>/拟创建/.test(row.status)))
    selected.push(communities.find(row=>/拟创建/.test(row.status))!);
  const related=relatedCommunity(input,'community',selected.map(row=>row.ref.id),[],3);
  const directory=queries.directory({tab:'industry',filter:'ALL',query:'',region:regionId,page:0,pageSize:12},{fixtures:false});
  const other=representative(directory.entityRows.filter(row=>row.business_ids.length&&!related.targets.some(t=>t.ref.id===row.subject_id)).flatMap(row=>{
    const target=entity({kind:'subject',id:row.subject_id},row.business_ids,row.product_ids);return target&&!target.synthetic?[target]:[];
  }),3);
  return full([...selected,...related.targets,...other],related.facts,communities.length+directory.subjectCount,
    !communities.length?['当前没有可核的社区运营线索。']:['社区活动不代表企业在驻或已取得营销授权。']);
}
export {regionText};
