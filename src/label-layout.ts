import {displayLabels,displayLabelColumns} from './display-labels';import type {ObjectRef} from './schema';import {keyOf} from './schema';import type {Queries} from './store';
export function shortLines(name:string,r:number){
 const capacity=r<70?4:5,tokens=name.replace(/（.*?）|\(.*?\)/g,'').match(/[A-Za-z0-9][A-Za-z0-9.+-]*|[^\s]/g)||[],lines:string[]=[];let line='',weight=0;
 for(const token of tokens){if(token==='|'){if(line)lines.push(line);line='';weight=0;continue}const w=/^[A-Za-z0-9]/.test(token)?token.length*.52:1;if(line&&weight+w>capacity){lines.push(line);line='';weight=0}line+=token;weight+=w}if(line)lines.push(line);return lines.length<=3?lines:[...lines.slice(0,2),lines[2]+'…'];
}
function computeLabelLayout(q:Queries,r:ObjectRef,radius:number){
 const name=q.object(r)!.name,b=r.kind==='business'?q.store.businesses[r.id]:null,owner=b?.owner_id&&q.store.subjects[b.owner_id];
 const text=displayLabels[keyOf(r)]||(owner?.display_name&&owner.display_name.length<=10?owner.display_name+'|'+name:name),lines=shortLines(text,radius),fontSize=/[A-Za-z]{8}/.test(name)?34:radius<45?43:radius<70?32:27;
 const ys=lines.map((_,i)=>15+(i-(lines.length-1)/2)*(radius<45?45:radius<70?36:31));
 // Conservative text rectangle in the same 100-unit sphere coordinates as rendering.
 const columns=displayLabelColumns[keyOf(r)]||0;
 const width=(line:string)=>Math.max(columns*1.02*fontSize,Array.from(line).reduce((n,c)=>n+(/[\x00-\x7f]/.test(c)?.68:1.02)*fontSize,0));
 const boxes=lines.map((line,i)=>({
  left:-width(line)*radius/200,right:width(line)*radius/200,
  top:(ys[i]-fontSize)*radius/100,bottom:(ys[i]+fontSize*.25)*radius/100
 }));
 const extent=Math.max(radius,...boxes.map(b=>Math.hypot(b.right,Math.max(Math.abs(b.top),Math.abs(b.bottom)))));
 return {lines,fontSize,ys,extent,boxes};
}
// A Queries instance owns one immutable data snapshot. Radius is part of the key.
const labelCache=new WeakMap<Queries,Map<string,ReturnType<typeof computeLabelLayout>>>();
export function labelLayout(q:Queries,r:ObjectRef,radius:number){
 let cache=labelCache.get(q);if(!cache){cache=new Map();labelCache.set(q,cache)}
 const key=keyOf(r)+'|'+radius,cached=cache.get(key);if(cached)return cached;
 const result=computeLabelLayout(q,r,radius);
 if(cache.size>=4096)cache.delete(cache.keys().next().value!);
 cache.set(key,result);return result;
}
