import {type Store,type ObjectRef,type DisplaySet,type Scope,type PlanetObject,type ProductRelation,keyOf,ref} from './schema';
import {memberRelation,queryDirectory,classificationCatalogue,type SearchFilter} from './search';
export const ROOT=ref('root','V3-MAP'),APP=ref('classification','V3-APPLICATION'),OPC=ref('entry','V3-OPC');
export function createQueries(store:Store,productRelations:ProductRelation[]=[]){
 const parentByProduct=new Map(productRelations.map(edge=>[edge.from_ref.id,edge]));
 const childrenByProduct=new Map<string,ProductRelation[]>();
 for(const edge of productRelations){
  const id=edge.to_ref.id;
  childrenByProduct.set(id,[...(childrenByProduct.get(id)||[]),edge]);
 }
 const productFamily=(id:string)=>({parent:parentByProduct.get(id),children:childrenByProduct.get(id)||[]});
 const productRoots=(ids:string[])=>{
  const included=new Set(ids);
  return [...included].filter(id=>{
   let edge=parentByProduct.get(id);
   while(edge){
    if(included.has(edge.to_ref.id))return false;
    edge=parentByProduct.get(edge.to_ref.id);
   }
   return true;
  });
 };
 const supported=new Set(store.modePolicy?.formal_statuses||['reported','self_reported','official_terms','procurement_award']);
 const object=(r:ObjectRef):PlanetObject|undefined=>{let n:any;
  switch(r.kind){case 'root':n=store.root;break;case 'classification':n=store.classifications[r.id];break;case 'business':n=store.businesses[r.id];break;case 'community':n=store.communities[r.id];break;case 'entry':n=store.entries[r.id];break;case 'subject':n=store.subjects[r.id];break;case 'product':n=store.products[r.id];break;case 'workflow':n=store.workflows[r.id];break;case 'test_fixture':n=store.testOverlay.find(f=>f.id===r.id);break;case 'archive':n=store.archive.catalogue[r.id];break;case 'source':n=store.sources[r.id];break}
  if(!n)return;const icons:Record<string,string>={application_root:'layers',policy_direction:'industry',policy_scene:'people',business_category:'document'};
  return {ref:r,key:keyOf(r),name:n.display_name&&n.display_name!=='未知'?n.display_name:n.name||n.label||n.title||n.id,layer:n.primary_layer_id||n.layer_id||(r.kind==='community'?'support':'application'),sort:n.sort||0,icon:n.icon||icons[n.classification_kind]||(r.kind==='community'?'building':r.kind==='business'?'document':'layers'),summary:n.summary||'',isFixture:r.kind==='test_fixture'};
 };
 const unique=(items:ObjectRef[])=>[...new Map(items.map(r=>[keyOf(r),r])).values()].sort((a,b)=>(object(a)?.sort||0)-(object(b)?.sort||0)||keyOf(a).localeCompare(keyOf(b)));
 const classificationChildren=(r:ObjectRef)=>r.kind==='root'||r.kind==='classification'?unique(Object.values(store.classifications).filter(c=>c.parent_id===r.id).map(c=>ref('classification',c.id))):[];
 const subjectBusinesses=(id:string)=>Object.values(store.businesses).filter(b=>b.can_render&&b.owner_id===id).map(b=>ref('business',b.id));
 const formalMode=(id:string,includeCandidates=false)=>store.relations.modeLinks.filter(l=>l.mode_id===id&&store.businesses[l.business_id]?.can_render&&(includeCandidates||supported.has(l.status)&&l.source_ids.length>0)).map(l=>ref('business',l.business_id));
 const hasOPC=(r:ObjectRef):boolean=>r.kind==='business'?store.relations.opcSelection.subject_ids.includes(store.businesses[r.id]?.owner_id):classificationChildren(r).length?classificationChildren(r).some(hasOPC):store.relations.mounts.some(m=>m.classification_id===r.id&&m.display_policy!=='search_only'&&store.businesses[m.business_id]?.can_render&&store.relations.opcSelection.subject_ids.includes(store.businesses[m.business_id]?.owner_id));
 const communityMembers=(id:string,scope:Scope={fixtures:false})=>[...new Set(store.relations.communityLinks.filter(l=>l.community_id===id&&memberRelation(l)&&(scope.audience!=='opc'||store.relations.opcSelection.subject_ids.includes(l.subject_id))).map(l=>l.subject_id))].sort();
 const formalMembers=(r:ObjectRef,scope:Scope={fixtures:false}):ObjectRef[]=>{
  if(r.id===OPC.id)return classificationChildren(APP).filter(hasOPC);
  if(scope.audience==='opc'&&(r.kind==='classification'||r.kind==='root')){const cc=classificationChildren(r);if(cc.length)return cc.filter(hasOPC);return unique(store.relations.mounts.filter(m=>m.classification_id===r.id&&m.display_policy!=='search_only'&&store.businesses[m.business_id]?.can_render&&store.relations.opcSelection.subject_ids.includes(store.businesses[m.business_id]?.owner_id)).map(m=>ref('business',m.business_id)))}
  if(r.kind==='root')return classificationChildren(r);
  if(r.kind==='classification'){const cc=classificationChildren(r);if(cc.length)return cc;const communities=Object.values(store.communities).filter(c=>c.directory_mount_id===r.id).map(c=>ref('community',c.id));if(communities.length)return unique(communities);return unique(store.relations.mounts.filter(m=>m.classification_id===r.id&&m.display_policy!=='search_only'&&store.businesses[m.business_id]?.can_render).map(m=>ref('business',m.business_id)).concat((store.relations as any).resourceMounts?.filter((m:any)=>m.classification_id===r.id).map((m:any)=>m.ref)||[]))}
  if(r.kind==='community')return unique(communityMembers(r.id,scope).flatMap(id=>{const bs=subjectBusinesses(id);return bs.length?bs:[ref('subject',id)]}));
  if(r.kind==='entry'){const entry=store.entries[r.id];if(entry?.entry_kind==='audience')return unique(store.relations.opcSelection.subject_ids.flatMap(subjectBusinesses));if(entry?.entry_kind==='revenue_mode')return unique(formalMode(r.id));if(entry?.entry_kind==='legacy_industry')return unique((entry.business_ids||[]).filter((id:string)=>store.businesses[id]?.can_render).map((id:string)=>ref('business',id)))}return [];
 };
 const evidence=(container:ObjectRef,member:ObjectRef)=>{
  const resource=((store.relations as any).resourceMounts||[]).filter((m:any)=>container.kind==='classification'&&m.classification_id===container.id&&keyOf(m.ref)===keyOf(member));
  if(resource.length)return resource;
  if(member.kind==='classification')return [{relation:'classification_contains',source_ids:store.classifications[member.id]?.source_ids||[]}];
  if(member.kind==='community')return [{relation:'community_directory',source_ids:[]}];
  if(member.kind==='subject')return store.relations.communityLinks.filter(l=>l.community_id===container.id&&l.subject_id===member.id);
  if(member.kind==='business')return [...store.relations.mounts.filter(m=>m.business_id===member.id&&m.classification_id===container.id),...store.relations.modeLinks.filter(l=>l.business_id===member.id&&l.mode_id===container.id),...store.relations.communityLinks.filter(l=>l.community_id===container.id&&l.subject_id===store.businesses[member.id].owner_id)];return [];
 };
 const resolveDisplaySet=(container:ObjectRef,scope:Scope={fixtures:false}):DisplaySet=>{const formal=unique(formalMembers(container,scope)),fixture=scope.fixtures?store.testOverlay.filter(n=>keyOf(n.host_ref)===keyOf(container)).sort((a,b)=>a.sort-b.sort||a.id.localeCompare(b.id)).map(n=>ref('test_fixture',n.id)):[],members=[...formal,...fixture];return {memberKind:formal[0]?.kind||null,members,evidence:Object.fromEntries(members.map(m=>[keyOf(m),evidence(container,m)])),formalCount:formal.length,fixtureCount:fixture.length,canFocus:['root','classification','community','entry'].includes(container.kind),canPreview:members.length>0&&keyOf(container)!==keyOf(OPC)}};
 const maxDensity=(r:ObjectRef,scope:Scope)=>{const children=resolveDisplaySet(r,scope).members;if(!children.length)return 0;return children.some(c=>resolveDisplaySet(c,scope).members.length>0)?2:1};
 const descendants=(id:string)=>{const result=new Set([id]);for(const c of Object.values(store.classifications))if(c.parent_id===id)for(const d of descendants(c.id))result.add(d);return result};
 const searchRelatedBusinesses=(r:ObjectRef,includeCandidates=true,scope:Scope={fixtures:false}):ObjectRef[]=>{
  if(scope.audience==='opc'){const all=searchRelatedBusinesses(r,includeCandidates,{fixtures:false});return all.filter(x=>store.relations.opcSelection.subject_ids.includes(store.businesses[x.id]?.owner_id))}
  if(r.kind==='classification'||r.kind==='root'){const family=r.kind==='root'?new Set(Object.keys(store.classifications)):descendants(r.id);return unique(store.relations.mounts.filter(m=>family.has(m.classification_id)&&store.businessCards[m.business_id]).map(m=>ref('business',m.business_id)))}
  if(r.kind==='subject')return unique(subjectBusinesses(r.id));
  if(r.kind==='entry'&&store.entries[r.id]?.entry_kind==='revenue_mode')return unique(formalMode(r.id,includeCandidates));return unique(formalMembers(r));
 };
 const pathTo=(r:ObjectRef):ObjectRef[]=>{if(r.kind==='root')return [ROOT];if(r.kind==='classification'){const p=store.classifications[r.id]?.parent_id;return [...(p===ROOT.id?[ROOT]:pathTo(ref('classification',p))),r]}if(r.kind==='community'){const p=store.communities[r.id]?.directory_mount_id;return [...pathTo(ref('classification',p)),r]}return [ROOT,r]};
 const registry=():ObjectRef[]=>[ROOT,...Object.keys(store.classifications).map(id=>ref('classification',id)),...Object.keys(store.communities).map(id=>ref('community',id)),...Object.values(store.businesses).filter(b=>store.businessCards[b.id]).map(b=>ref('business',b.id)),...Object.keys(store.entries).map(id=>ref('entry',id)),...new Set(store.relations.communityLinks.filter(memberRelation).map(l=>l.subject_id))].map(r=>typeof r==='string'?ref('subject',r):r);
 const legacyNav=(id:string):ObjectRef[]=>{
  if(store.classifications[id])return [ref('classification',id)];
  const canonical=store.archive.canonical_refs?.[id];if(canonical)return [canonical];
  const split=id.indexOf(':');if(split>0){const typed=ref(id.slice(0,split) as ObjectRef['kind'],id.slice(split+1));if(object(typed))return [typed]}
  if(store.subjects[id]){const bs=unique(subjectBusinesses(id));return bs.length?bs:[ref('subject',id)]}
  if(store.legacyNavAliases[id]&&store.businessCards[store.legacyNavAliases[id]])return [ref('business',store.legacyNavAliases[id])];
  if(store.businessCards[id])return [ref('business',id)];
  for(const [kind,records] of [['classification',store.classifications],['entry',store.entries],['community',store.communities],['product',store.products],['workflow',store.workflows],['archive',store.archive.catalogue],['source',store.sources]] as const)if(records[id])return [ref(kind,id)];return [];
 };
 const counts=()=>{const bs=Object.values(store.businesses).filter(b=>b.can_render);return {classifications:Object.keys(store.classifications).length,subjects:new Set(bs.map(b=>b.owner_id)).size,businesses:bs.length,products:new Set(bs.flatMap(b=>b.product_ids)).size,communities:Object.keys(store.communities).length,fixtures:store.testOverlay.length}};
 const scopePathTo=(r:ObjectRef,scope:Scope):ObjectRef[]=>scope.audience==='opc'&&r.kind==='classification'?[ROOT,OPC,...pathTo(r).filter(x=>x.kind==='classification'&&x.id!==APP.id)]:pathTo(r);
 const search=(text:string,scope:Scope={fixtures:false})=>registry().filter(r=>{if(scope.audience==='opc'&&r.kind==='business'&&!store.relations.opcSelection.subject_ids.includes(store.businesses[r.id]?.owner_id))return false;if(scope.audience==='opc'&&r.kind==='classification'&&!hasOPC(r))return false;const b=r.kind==='business'?store.businesses[r.id]:null;return [object(r)?.name,r.id,b?.summary,b?.owner_id,...(b?.product_ids||[]),b&&store.subjects[b.owner_id!]?.name,b&&store.subjects[b.owner_id!]?.display_name,b&&store.subjects[b.owner_id!]?.aliases,...(b?.product_ids||[]).map(id=>store.products[id]?.name)].join(' ').toLowerCase().includes(text.toLowerCase())});
 const directory=(f:SearchFilter,scope:Scope={fixtures:false})=>queryDirectory({store,object,unique,resolveDisplaySet,searchRelatedBusinesses} as any,f,scope);
 const classificationOptions=()=>classificationCatalogue({store} as any);
 const createQueriesHandle={evidence,classificationOptions,communityMembers,scopePathTo,search,hasOPC,store,object,unique,classificationChildren,resolveDisplaySet,maxDensity,searchRelatedBusinesses,pathTo,registry,legacyNav,counts,directory,productFamily,productRoots};return createQueriesHandle;
}
export type Queries=ReturnType<typeof createQueries>;
export function validateStore(s:Store,productRelations:ProductRelation[]=[]){
 const aliases=new Map<string,string>();
 for(const edge of productRelations){
  const from=s.products[edge.from_ref.id],to=s.products[edge.to_ref.id];
  if(edge.from_ref.kind!=='product'||edge.to_ref.kind!=='product'||!from||!to||
   from.owner_id!==to.owner_id||aliases.has(from.id)||!edge.source_ids.length||
   edge.source_ids.some(id=>!s.sources[id]))throw Error('Invalid product relation '+edge.id);
  aliases.set(from.id,to.id);
 }
 for(const id of aliases.keys()){
  const chain=new Set<string>();
  for(let at:string|undefined=id;at;at=aliases.get(at)){
   if(chain.has(at))throw Error('Product relation cycle '+id);
   chain.add(at);
  }
 }
 const q=createQueries(s,productRelations),seen=new Set<string>();for(const r of q.registry()){const k=keyOf(r);if(seen.has(k)||/^(GROUP|MORE):/.test(r.id))throw Error('Invalid / duplicate semantic identity '+k);seen.add(k)}
 const validTypes:Record<string,string[]>={root:['application_root','industry_category'],application_root:['policy_direction'],policy_direction:['policy_scene'],policy_scene:['business_category'],industry_category:['industry_category'],business_category:[]};
 for(const c of Object.values(s.classifications)){if((c as any).kind!=='classification')throw Error('Invalid classification type '+c.id);const parent=c.parent_id===s.root.id?s.root:s.classifications[c.parent_id];if(!parent)throw Error('Missing classification parent '+c.id);const pk='classification_kind' in parent?parent.classification_kind:'root';if(!validTypes[pk]?.includes(c.classification_kind))throw Error('Invalid containment '+c.id);let p:string|undefined=c.id;const chain=new Set<string>();while(p&&p!==s.root.id){if(chain.has(p))throw Error('Classification cycle '+c.id);chain.add(p);p=s.classifications[p]?.parent_id}}
 for(const b of Object.values(s.businesses).filter(b=>b.can_render)){if(!b.owner_id||!s.subjects[b.owner_id])throw Error('Missing business owner '+b.id);if(!b.product_ids.every(id=>s.products[id]))throw Error('Missing product '+b.id);if(!s.businessCards[b.id]||s.businessCards[b.id].business_id!==b.id)throw Error('Missing / wrong business card '+b.id);if(!s.classifications[b.primary_container_id!])throw Error('Missing primary mount '+b.id)}
 for(const m of s.relations.mounts)if(!s.businesses[m.business_id]||!s.classifications[m.classification_id])throw Error('Bad mount');
 for(const l of s.relations.communityLinks)if(!s.communities[l.community_id]||!s.subjects[l.subject_id])throw Error('Bad community relation');
 for(const l of s.relations.modeLinks)if(!s.businesses[l.business_id]||s.entries[l.mode_id]?.entry_kind!=='revenue_mode')throw Error('Bad mode relation');
 for(const f of s.testOverlay)if(!q.object(f.host_ref)||f.kind!=='test_fixture'||f.id!==f.fixture_id||seen.has(keyOf(f)))throw Error('Invalid fixture');
 const unresolved=new Set(s.unresolved.map(x=>x.source_id));for(const r of [...s.relations.mounts,...s.relations.modeLinks,...s.relations.communityLinks])for(const id of r.source_ids||[])if(!s.sources[id]&&!unresolved.has(id))throw Error('Untracked source '+id);
 return q;
}
