import {ref,type ObjectRef,type Scope,keyOf} from './schema';
import type {Queries} from './store';
import {locationIn,validLocation,selectedRegions} from './geography';
export type SearchTab='industry'|'community'|'mode';
export type SearchFilter={tab:SearchTab;filter:string;industries?:string[];query:string;region?:string;regions?:string[];page:number;pageSize?:number};
export const ALL='ALL';
export const memberRelation=(l:any)=>!!l.source_ids?.length&&(['reported_resident','reported_project_landed','reported_landed','historical_resident','incubated'].includes(l.relation_type)||(!l.relation_type&&l.status==='reported'&&/入驻|落地|孵化/.test(l.relation||l.original_status||'')));
const lower=(s:unknown)=>String(s??'').toLocaleLowerCase(),hit=(text:string,query:string)=>lower(text).includes(lower(query.trim()));
export function locationMatches(p:any,id:string):boolean{
 if(!p)return false;if(id==='OVERSEAS')return !!p.overseas||!!p.country&&p.country!=='中国';if(id==='OVERSEAS-UNKNOWN')return p.overseas===true&&!p.country_id;
 return [p.city_id,p.province_id,p.region_id,p.country_id,p.district_id,...(p.special_ids||[])].includes(id);
}
export function classificationCatalogue(q:Queries){
 const rows:{id:string;name:string;depth:number}[]=[];
 const walk=(parent:string,depth:number)=>{for(const c of Object.values(q.store.classifications).filter(c=>c.parent_id===parent).sort((a,b)=>a.sort-b.sort||a.id.localeCompare(b.id))){rows.push({id:c.id,name:c.name,depth});walk(c.id,depth+1)}};
 walk(q.store.root.id,0);return rows;
}
export type DirectoryRow={ref:ObjectRef;subject_id:string;business_id?:string;business_ids:string[];product_ids:string[];candidate?:boolean;rowKind:'entity'|'reference';matchFields:string[]};
export function selectedIndustries(f:Pick<SearchFilter,'filter'|'industries'>):string[]{return [...new Set(f.industries??(f.filter!==ALL?[f.filter]:[]))].filter(id=>id!==ALL)}
export function industryFamily(q:Queries,ids:string[]):Set<string>{
 const result=new Set<string>();const visit=(id:string)=>{if(result.has(id)||!q.store.classifications[id])return;result.add(id);for(const c of Object.values(q.store.classifications))if(c.parent_id===id)visit(c.id)};ids.forEach(visit);return result;
}
/** One filtered collection supplies subject rows, exact matches, evidence and counts. */
export function queryDirectory(q:Queries,f:SearchFilter,scope:Scope={fixtures:false}){
 const s=q.store,g=(s as any).geography||{records:[],community_records:[]},pageSize=f.pageSize||25,regions=selectedRegions(s,f),geographic=regions.length>0;
 const publicRecord=(n:any)=>!!n&&n.public!==false&&!n.is_test&&!['internal','research_note','test_fixture'].includes(n.data_scope);
 const scoped=(id:string)=>publicRecord(s.subjects[id])&&(scope.audience!=='opc'||s.relations.opcSelection.subject_ids.includes(id));
 const sourceText=(ids:string[]=[])=>ids.map(id=>s.sources[id]).filter(publicRecord).flatMap(x=>[x.title,x.publisher]).join(' ');
 const names=(n:any)=>[n?.id,n?.subject_id,n?.name,n?.label,n?.display_name,n?.title,n?.aliases].filter(Boolean).join(' ');
 const record=(r:ObjectRef):any=>r.kind==='business'?s.businesses[r.id]:r.kind==='product'?s.products[r.id]:r.kind==='subject'?s.subjects[r.id]:r.kind==='source'?s.sources[r.id]:r.kind==='community'?s.communities[r.id]:r.kind==='workflow'?s.workflows[r.id]:s.archive.catalogue[r.id];
 const ownerOf=(r:ObjectRef)=>r.kind==='product'?(record(r)?.owner_id||record(r)?.subject_id):r.kind==='business'?record(r)?.owner_id:r.kind==='workflow'?s.businesses[record(r)?.business_id]?.owner_id:r.kind==='subject'?r.id:null;
 const communityLinks=s.relations.communityLinks.filter(memberRelation),industryIds=selectedIndustries(f),family=industryFamily(q,industryIds),specificIndustry=f.tab==='industry'&&industryIds.length>0;
 const mounts=((s.relations as any).resourceMounts||[]).filter((m:any)=>!specificIndustry||family.has(m.classification_id));
 const owned=Object.values(s.businesses).filter(b=>b.owner_id&&scoped(b.owner_id)&&s.businessCards[b.id]&&publicRecord(b));
 let candidates=owned,subjectCandidates=new Set<string>(),productCandidates=new Set<string>();
 if(f.tab==='community'){
  subjectCandidates=new Set(communityLinks.filter(l=>(f.filter===ALL||l.community_id===f.filter)&&scoped(l.subject_id)).map(l=>l.subject_id));candidates=owned.filter(b=>subjectCandidates.has(b.owner_id!));
 }else if(f.tab==='mode'){
  if(f.filter!==ALL){const ids=new Set(s.relations.modeLinks.filter(l=>l.mode_id===f.filter&&((s.modePolicy?.formal_statuses||[]).includes(l.status)&&l.source_ids?.length||(s.modePolicy?.candidate_statuses||[]).includes(l.status))).map(l=>l.business_id));candidates=owned.filter(b=>ids.has(b.id))}
  subjectCandidates=new Set(candidates.map(b=>b.owner_id!));
 }else if(specificIndustry){
  const ids=new Set(s.relations.mounts.filter(m=>family.has(m.classification_id)).map(m=>m.business_id));candidates=owned.filter(b=>ids.has(b.id));subjectCandidates=new Set(candidates.map(b=>b.owner_id!));
  for(const m of mounts){if(m.ref.kind==='subject'&&scoped(m.ref.id))subjectCandidates.add(m.ref.id);if(m.ref.kind==='product'&&scoped(ownerOf(m.ref))){subjectCandidates.add(ownerOf(m.ref));productCandidates.add(m.ref.id)}}
 }else subjectCandidates=new Set(Object.keys(s.subjects).filter(scoped));
 for(const b of candidates)for(const id of b.product_ids)productCandidates.add(id);
 if(f.tab==='community'||f.tab==='industry'&&!specificIndustry){
  for(const [id,p] of Object.entries(s.products)){
   if(publicRecord(p)&&subjectCandidates.has(p.owner_id||p.subject_id))productCandidates.add(id);
  }
 }
 const geoEvidence:Record<string,any[]>={},matchesGeography=(locations:any[])=>!regions.length?locations:locations.filter(r=>locationIn(s,r,regions));
 let unknown=0;
 for(const id of [...subjectCandidates]){const locations=g.records.filter((r:any)=>r.subject_id===id&&validLocation(r));if(!locations.length)unknown++;const matches=matchesGeography(locations),unknownMatches=regions.includes('UNKNOWN')&&!locations.length;if(geographic&&!matches.length&&!unknownMatches)subjectCandidates.delete(id);else geoEvidence[id]=unknownMatches?[{kind:'地域待核',place:null}]:matches}
 candidates=candidates.filter(b=>subjectCandidates.has(b.owner_id!));productCandidates=new Set([...productCandidates].filter(id=>subjectCandidates.has(ownerOf(ref('product',id)))));
 const matches:Record<string,{business_ids:string[];product_ids:string[];fields:string[];source_ids:string[]}>={};
 const ensure=(id:string)=>matches[id]??={business_ids:[],product_ids:[],fields:[],source_ids:[]};
 const directSubject=new Set([...subjectCandidates].filter(id=>hit(names(s.subjects[id]),f.query)));
 const matchedProducts=new Set([...productCandidates].filter(id=>hit(names(s.products[id]),f.query)));
 // Public sources explain an object's evidence. Their titles and the
 // contextual product mentions in summaries do not name the business.
 const businesses=candidates.filter(b=>directSubject.has(b.owner_id!)||
  b.product_ids.some(id=>matchedProducts.has(id))||hit([names(b),b.task].join(' '),f.query));
 for(const id of directSubject){const x=ensure(id);x.fields.push('subject.name/alias');x.source_ids.push(...(s.subjects[id].source_ids||[]))}
 for(const id of matchedProducts){const x=ensure(ownerOf(ref('product',id)));x.product_ids.push(id);x.fields.push('product:'+id);x.source_ids.push(...(s.products[id].source_ids||[]))}
 for(const b of businesses){const x=ensure(b.owner_id!);x.business_ids.push(b.id);x.product_ids.push(...b.product_ids.filter(id=>!f.query.trim()||directSubject.has(b.owner_id!)||matchedProducts.has(id)));x.fields.push('business:'+b.id);x.source_ids.push(...b.source_ids)}
 const subjectIds=Object.keys(matches).sort((a,b)=>lower(s.subjects[a]?.display_name||s.subjects[a]?.name).localeCompare(lower(s.subjects[b]?.display_name||s.subjects[b]?.name),'zh-CN')||a.localeCompare(b));
 const relationEvidence=mounts.filter((m:any)=>m.ref.kind==='product'?matchedProducts.has(m.ref.id):m.ref.kind==='subject'?subjectIds.includes(m.ref.id):false).map((m:any)=>({...m,objectKey:keyOf(m.ref)}));
 const references:ObjectRef[]=[];
 const addReference=(r:ObjectRef)=>{const n=record(r);if(!publicRecord(n)||ownerOf(r))return;if(!hit([names(n),n.summary,sourceText(n.source_ids)].join(' '),f.query))return;references.push(r)};
 if(f.tab==='community')for(const c of Object.values(s.communities))if(f.filter===ALL||c.id===f.filter)addReference(ref('community',c.id));
 if(f.tab==='mode')for(const b of Object.values(s.businesses))if(!b.owner_id&&(f.filter===ALL||b.mode_id===f.filter))addReference(ref('business',b.id));
 if(f.tab==='industry'){
  if(specificIndustry){for(const m of mounts)if(!ownerOf(m.ref)){addReference(m.ref);relationEvidence.push({...m,objectKey:keyOf(m.ref)})}}
  else for(const [id,n]of Object.entries(s.archive.catalogue)as[string,any][]){if(n.kind==='subject'||s.subjects[id]||s.communities[id])continue;addReference(n.canonical_ref||(s.products[id]?ref('product',id):ref('archive',id)))}
 }
 const allowed=references.filter(r=>{
  if(r.kind==='community'){if(scope.audience==='opc'&&!communityLinks.some(l=>l.community_id===r.id&&scoped(l.subject_id)))return false;const locations=g.community_records.filter((x:any)=>x.community_id===r.id&&validLocation(x));return !geographic||matchesGeography(locations).length>0||regions.includes('UNKNOWN')&&!locations.length}
  return !geographic&&(scope.audience!=='opc'||r.kind==='business'&&!s.businesses[r.id]?.owner_id);
 });
 const uniqueRefs=q.unique(allowed),referenceRows:DirectoryRow[]=uniqueRefs.map(r=>({ref:r,subject_id:'',business_ids:[],product_ids:[],matchFields:['reference.title/source'],rowKind:'reference'}));
 const entityRows:DirectoryRow[]=subjectIds.map(id=>{const x=matches[id];for(const k of ['business_ids','product_ids','fields','source_ids']as const)x[k]=[...new Set(x[k])];return {ref:ref('subject',id),subject_id:id,business_ids:x.business_ids,product_ids:x.product_ids,matchFields:x.fields,candidate:f.tab==='mode'&&f.filter!==ALL&&x.business_ids.some(bid=>!q.resolveDisplaySet(ref('entry',f.filter)).members.some(r=>r.id===bid)),rowKind:'entity'}});
 const rows=[...entityRows,...referenceRows],pageCount=Math.max(1,Math.ceil(entityRows.length/pageSize)),page=Math.max(0,Math.min(f.page,pageCount-1));
 const emptyCommunity=f.tab==='community'&&f.filter!==ALL&&!communityLinks.some(l=>l.community_id===f.filter),emptyMessage=subjectIds.length?'':uniqueRefs.length?(emptyCommunity?'本库暂未录入具名成员，社区资料仍可查阅':'无匹配经营主体，另有参考资料'):emptyCommunity?'本库暂未录入具名成员':'当前条件无匹配';
 return {subjectIds,businessIds:businesses.map(b=>b.id),productIds:[...new Set(entityRows.flatMap(r=>r.product_ids))],subjectMatches:matches,subjectCount:subjectIds.length,businessCount:businesses.length,referenceCount:uniqueRefs.length,unknownCount:unknown,geoEvidence,relationEvidence,communityEvidence:communityLinks.filter(l=>subjectIds.includes(l.subject_id)),rows,entityRows,referenceRows,pageRows:entityRows.slice(page*pageSize,(page+1)*pageSize),page,pageSize,pageCount,emptyCommunity,emptyMessage};
}
