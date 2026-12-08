import {ref,type ObjectRef} from './schema';import type {Queries} from './store';
export type TourStep={action:'ENTER'|'OPEN_CARD'|'ARCHIVE';ref?:ObjectRef;id?:string};
export function tourSteps(q:Queries,id:string):TourStep[]{
 const config=(q.store as any).tourConfig;
 if(id==='community'){
  const c=config.community;
  if(!q.store.relations.communityLinks.some(l=>l.relation_id===c.relation_id&&l.subject_id===c.subject_id&&l.community_id===c.path[c.path.length-1]?.id)||q.store.businesses[c.business_id]?.owner_id!==c.subject_id)throw Error('社区导览证据链缺失');
  return [...c.path.map((r:ObjectRef)=>({action:'ENTER',ref:r})),{action:'OPEN_CARD',id:c.business_id}];
 }
 if(id==='fees'){
  const c=config.fees,steps:TourStep[]=[];
  for(const [index,mode] of c.modes.entries()){
   const r=ref('entry',mode),members=q.resolveDisplaySet(r).members;steps.push({action:'ENTER',ref:r});
   for(const bid of c.examples[index]){
    if(!members.some(m=>m.id===bid))throw Error('收费导览业务缺少模式依据 '+bid);
    steps.push({action:'OPEN_CARD',id:bid});
   }
  }
  const mechanism=q.store.businesses[c.mechanism_id];if(!mechanism||mechanism.owner_id!==null)throw Error('平台规则身份错误');
  steps.push({action:'ARCHIVE',id:c.mechanism_id});return steps;
 }
 return [];
}
