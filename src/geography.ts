import type {Store} from './schema';
export type GeoDefinition={id:string;name:string;level:string;parent_id:string|null;sort:number};
export type GeoTreeNode=GeoDefinition&{children:GeoTreeNode[];directCount:number;totalCount:number};
export function canonicalRegion(store:Store,id:string):string{const aliases=(store as any).geography?.aliases||{},seen=new Set<string>();let current=id;while(aliases[current]&&!seen.has(current)){seen.add(current);current=aliases[current]}return current}
export function locationPath(store:Store,record:any):string[]{
 if(record.geo_path)return [...new Set((record.geo_path as string[]).map(id=>canonicalRegion(store,id)))];
 const p=record.place||record;if(!p)return [];const abroad=p.overseas||p.country&&p.country!=='中国';
 return [...new Set([...(abroad?['OVERSEAS',p.country_id||'OVERSEAS-UNKNOWN']:[]),p.province_id,p.city_id,p.region_id,p.district_id,...(p.special_ids||[])].filter(Boolean).map(id=>canonicalRegion(store,id)))];
}
export const validLocation=(r:any)=>r.query_eligible===true&&!!r.place&&!r.conflict&&r.public!==false;
export const locationIn=(store:Store,r:any,ids:string[])=>ids.some(id=>locationPath(store,r).includes(canonicalRegion(store,id)));
export function selectedRegions(store:Store,f:{regions?:string[];region?:string}):string[]{return [...new Set((f.regions??(f.region&&f.region!=='ALL'?[f.region]:[])).filter(id=>id!=='ALL').map(id=>canonicalRegion(store,id)))]}
/** Stable menu from the whole public dataset; combined conditions may yield zero. */
export function buildGeographyTree(store:Store){
 const g=(store as any).geography||{},defs:Record<string,GeoDefinition>=g.node_definitions||{},paths:{key:string;path:string[]}[]=[],known=new Set<string>();
 for(const r of g.records||[])if(validLocation(r)&&store.subjects[r.subject_id]){known.add(r.subject_id);paths.push({key:'subject:'+r.subject_id,path:locationPath(store,r)})}
 for(const id of Object.keys(store.subjects))if(!known.has(id))paths.push({key:'subject:'+id,path:['UNKNOWN']});
 for(const r of g.community_records||[])if(validLocation(r)&&store.communities[r.community_id])paths.push({key:'community:'+r.community_id,path:locationPath(store,r)});
 const used=new Set(paths.flatMap(p=>p.path)),nodes:Record<string,GeoTreeNode>={};
 for(const id of used){const d=defs[id];if(d)nodes[id]={...d,children:[],directCount:new Set(paths.filter(p=>p.path[p.path.length-1]===id).map(p=>p.key)).size,totalCount:new Set(paths.filter(p=>p.path.includes(id)).map(p=>p.key)).size}}
 for(const n of Object.values(nodes))if(n.parent_id&&nodes[n.parent_id])nodes[n.parent_id].children.push(n);
 const order=(a:GeoTreeNode,b:GeoTreeNode)=>a.id==='CN-P-31'?-1:b.id==='CN-P-31'?1:a.sort-b.sort||a.name.localeCompare(b.name,'zh-CN');for(const n of Object.values(nodes))n.children.sort(order);
 return {roots:Object.values(nodes).filter(n=>!n.parent_id||!nodes[n.parent_id]).sort(order),nodes,recordCount:paths.length};
}
export function isWithin(nodes:Record<string,{parent_id:string|null}>,id:string,parent:string):boolean{let current:string|null=id;const seen=new Set<string>();while(current&&!seen.has(current)){if(current===parent)return true;seen.add(current);current=nodes[current]?.parent_id||null}return false}
export function regionCheckState(store:Store,id:string,selected:string[],tree=buildGeographyTree(store)):{checked:boolean;indeterminate:boolean}{
 const tokens=selectedRegions(store,{regions:selected}),node=tree.nodes[id];if(tokens.some(t=>isWithin(tree.nodes,id,t)))return {checked:true,indeterminate:false};if(!node?.children.length)return {checked:false,indeterminate:false};
 const states=node.children.map(n=>regionCheckState(store,n.id,tokens,tree)),all=states.every(s=>s.checked),some=states.some(s=>s.checked||s.indeterminate);return {checked:all&&node.directCount===0,indeterminate:some&&(!all||node.directCount>0)};
}
export function toggleRegion(store:Store,selected:string[],id:string,checked:boolean):string[]{
 const tree=buildGeographyTree(store),tokens=selectedRegions(store,{regions:selected}),target=canonicalRegion(store,id);
 if(checked){if(tokens.some(t=>isWithin(tree.nodes,target,t)))return tokens;return [...tokens.filter(t=>!isWithin(tree.nodes,t,target)),target]}
 const next=tokens.filter(t=>!isWithin(tree.nodes,t,target)&&!isWithin(tree.nodes,target,t));
 for(const ancestor of tokens.filter(t=>t!==target&&isWithin(tree.nodes,target,t))){let current=ancestor;while(current!==target){const children=tree.nodes[current]?.children||[],branch=children.find(n=>isWithin(tree.nodes,target,n.id));if(!branch)break;next.push(...children.filter(n=>n.id!==branch.id).map(n=>n.id));current=branch.id}}
 return [...new Set(next)];
}
