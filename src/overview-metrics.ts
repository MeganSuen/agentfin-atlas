import type {Store} from './schema';
import {validLocation,locationPath} from './geography';

export function overviewMetrics(store:Store){
 const publicRecord=(n:any)=>n&&n.public!==false&&!n.is_test;
 const subjectIds=new Set(Object.keys(store.subjects).filter(id=>publicRecord(store.subjects[id])));
 const counts=new Map<string,Set<string>>();
 for(const b of Object.values(store.businesses)){
  if(!publicRecord(b)||!b.can_render||!store.businessCards[b.id])continue;
  let id=b.primary_container_id;const seen=new Set<string>();
  while(id&&!seen.has(id)){seen.add(id);const c=store.classifications[id];if(!c)break;
   if(c.classification_kind==='policy_scene'){if(!counts.has(id))counts.set(id,new Set());counts.get(id)!.add(b.id);break;}id=c.parent_id;
  }
 }
 const scenes=[...counts].map(([id,ids])=>({id,name:store.classifications[id].name,count:ids.size})).sort((a,b)=>b.count-a.count||store.classifications[a.id].sort-store.classifications[b.id].sort||a.id.localeCompare(b.id));
 const provinceSubjects=new Map<string,Set<string>>(),knownChina=new Set<string>(),knownLocation=new Set<string>(),aliases:Record<string,string>={TW:'CN-P-71',HK:'CN-P-81',MO:'CN-P-82'};
 for(const record of (store as any).geography?.records||[]){
  if(!validLocation(record)||!subjectIds.has(record.subject_id))continue;knownLocation.add(record.subject_id);
  const provinces=[...new Set(locationPath(store,record).map(id=>aliases[id]||id).filter(id=>/^CN-P-\d{2}$/.test(id)))];
  for(const id of provinces){if(!provinceSubjects.has(id))provinceSubjects.set(id,new Set());provinceSubjects.get(id)!.add(record.subject_id);knownChina.add(record.subject_id)}
 }
 const communitySubjects=new Set(store.relations.communityLinks.filter(link=>link.status==='reported'&&link.public!==false&&link.source_ids?.some((id:string)=>!!store.sources[id])&&store.communities[link.community_id]&&subjectIds.has(link.subject_id)).map(link=>link.subject_id));
 return {subjects:subjectIds.size,products:Object.values(store.products).filter(publicRecord).length,communities:Object.values(store.communities).filter(publicRecord).length,
  communitySubjects:communitySubjects.size,opc:new Set((store.relations.opcSelection.subject_ids as string[]).filter(id=>subjectIds.has(id))).size,scenes,
  provinceCounts:Object.fromEntries([...provinceSubjects].map(([id,ids])=>[id,ids.size])),knownChina:knownChina.size,knownLocation:knownLocation.size,unknown:subjectIds.size-knownLocation.size,withoutProvince:subjectIds.size-knownChina.size};
}

export function provinceHighlights(store:Store,counts:Record<string,number>){
 const definitions:Record<string,{name:string}>=(store as Store & {geography?:{node_definitions?:Record<string,{name:string}>}}).geography?.node_definitions??{};
 return Object.entries(counts).flatMap(([id,count])=>definitions[id]&&count>0?
  [{id,name:definitions[id].name,count}]:[])
  .sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)).slice(0,5);
}
