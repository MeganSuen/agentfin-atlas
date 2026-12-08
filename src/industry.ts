import type {Store} from './schema';
import {isWithin} from './geography';
export type IndustryNode={id:string;name:string;parent_id:string|null;sort:number;children:IndustryNode[]};
export function industryTree(s:Store){
 const nodes:Record<string,IndustryNode>=Object.fromEntries(Object.values(s.classifications).map(c=>[c.id,{id:c.id,name:c.name,parent_id:c.parent_id===s.root.id?null:c.parent_id,sort:c.sort,children:[]}]));
 for(const n of Object.values(nodes))if(n.parent_id)nodes[n.parent_id].children.push(n);
 const order=(a:IndustryNode,b:IndustryNode)=>a.sort-b.sort||a.id.localeCompare(b.id);Object.values(nodes).forEach(n=>n.children.sort(order));
 return {nodes,roots:Object.values(nodes).filter(n=>!n.parent_id).sort(order)};
}
export function industryCheck(s:Store,id:string,selection:string[]){
 const {nodes}=industryTree(s),checked=selection.some(t=>isWithin(nodes,id,t));
 // Selecting every known child is still not explicit selection of the parent's own records.
 return {checked,indeterminate:!checked&&selection.some(t=>isWithin(nodes,t,id))};
}
export function toggleIndustry(s:Store,selection:string[],id:string,checked:boolean){
 const {nodes}=industryTree(s);if(checked){if(selection.some(t=>isWithin(nodes,id,t)))return selection;return [...selection.filter(t=>!isWithin(nodes,t,id)),id]}
 const next=selection.filter(t=>!isWithin(nodes,t,id)&&!isWithin(nodes,id,t));
 for(const ancestor of selection.filter(t=>t!==id&&isWithin(nodes,id,t))){let current=ancestor;while(current!==id){const children=nodes[current].children,branch=children.find(n=>isWithin(nodes,id,n.id));if(!branch)break;next.push(...children.filter(n=>n.id!==branch.id).map(n=>n.id));current=branch.id}}
 return [...new Set(next)];
}
