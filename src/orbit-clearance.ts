import type {Placement,Point,Track} from './layout';
import type {Rect} from './scene-frame';

type TrackPoint = (track:Track, angle:number, offset?:number)=>Point;
type Shape = {point:Point;radius:number;labels:Rect[]};
type Candidate = {node:Placement; travel:number; shape:Shape};
export type ClearanceFailure = {
 reason:'fixed-star'|'track-interval'|'sweep-stalled';
 objects:string[];
 orbit?:{id:string;start:number;end:number;farthest:number;required:number};
};

function signedRectDistance(p:Point, box:Rect):number {
 const dx=Math.max(box.left-p.x,p.x-box.right),dy=Math.max(box.top-p.y,p.y-box.bottom);
 return dx>0||dy>0?Math.hypot(Math.max(dx,0),Math.max(dy,0)):Math.max(dx,dy);
}

function rectangleGap(a:Rect,b:Rect):number {
 const dx=Math.max(a.left-b.right,b.left-a.right),dy=Math.max(a.top-b.bottom,b.top-a.bottom);
 return dx>0||dy>0?Math.hypot(Math.max(dx,0),Math.max(dy,0)):Math.max(dx,dy);
}

function clearance(a:Shape,b:Shape):number {
 let gap=Math.hypot(a.point.x-b.point.x,a.point.y-b.point.y)-a.radius-b.radius;
 for(const box of a.labels)gap=Math.min(gap,signedRectDistance(b.point,box)-b.radius);
 for(const box of b.labels)gap=Math.min(gap,signedRectDistance(a.point,box)-a.radius);
 for(const x of a.labels)for(const y of b.labels)gap=Math.min(gap,rectangleGap(x,y));
 return gap;
}

export function shapeAt(p:Point,radius:number,boxes:Rect[]):Shape {
 return {point:p,radius,labels:boxes.map(b=>({
  left:b.left+p.x,right:b.right+p.x,top:b.top+p.y,bottom:b.bottom+p.y
 }))};
}

// A small spatial discretization sets the candidate destinations. Path
// verification uses subinterval bounds between the sampled endpoints.
function alongPath(clear:(t:number)=>number, travelBound:number, initial:number, end:number, baseline=initial):boolean {
 const threshold=Math.min(0,baseline)-.08;
 if(end<threshold)return false;
 const check=(lo:number,hi:number,a:number,b:number):boolean=>{
  if(Math.min(a,b)-travelBound*(hi-lo)/2>=threshold)return true;
  const mid=(lo+hi)/2,gap=clear(mid);
  if(gap<threshold)return false;
  if(travelBound*(hi-lo)<=.04)return true;
  return check(lo,mid,a,gap)&&check(mid,hi,gap,b);
 };
 return check(0,1,initial,end);
}

function speedBound(track:Track,offset:number):number {
 if(track.curve){
  const {start,bend,end}=track.curve;
  return 2*Math.max(Math.hypot(bend.x-start.x,bend.y-start.y),Math.hypot(end.x-bend.x,end.y-bend.y))/(track.end-track.start);
 }
 return (Math.max(track.rx,track.ry)+Math.abs(offset)*Math.max(track.rx/track.ry,track.ry/track.rx))*Math.PI/180;
}

export function clearOrbit(options:{
 host:Placement;neighbors:Placement[];tracks:Record<string,Track>;point:TrackPoint;
 controls:Rect[];bounds:Rect;labelsOf:(p:Placement)=>Rect[];
 radius:number; protectedPlacements?:Placement[]; blocks:(p:Placement)=>boolean;
}):{placements:Placement[]}|{failure:ClearanceFailure}{
 const {host,neighbors,tracks,point,controls,bounds,labelsOf,radius,blocks}=options;
 const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
 const required=(p:Placement)=>Math.max(radius,.9*radius+p.r);
 const affected=neighbors.filter(blocks);
 const stationary=neighbors.filter(p=>!p.trackId);
 const mobile=neighbors.filter(p=>p.trackId);
 const fixedColliders=affected.filter(p=>!p.trackId);
 if(fixedColliders.length)return {failure:{reason:'fixed-star',objects:fixedColliders.map(p=>p.key)}};
 if(!affected.length)return {placements:[]};
 const origin=new Map([host,...neighbors].map(p=>[p.key,shapeAt(p,p.r,labelsOf(p))]));
 const fixed=[host,...stationary,...(options.protectedPlacements||[])].map(p=>shapeAt(p,p.r,labelsOf(p)));

 function protectedGaps(p:Placement):number[]{
  const shape=shapeAt(p,p.r,labelsOf(p));
  return [
   p.x-p.r-bounds.left,bounds.right-p.x-p.r,p.y-p.r-bounds.top,bounds.bottom-p.y-p.r,
   ...shape.labels.flatMap(b=>[b.left-bounds.left,bounds.right-b.right,b.top-bounds.top,bounds.bottom-b.bottom]),
   ...fixed.map(other=>clearance(shape,other)),
   ...controls.map(box=>Math.min(signedRectDistance(p,box)-p.r,...shape.labels.map(b=>rectangleGap(b,box)))),
  ];
 }
 const cache=new Map<string,{positions:Candidate[];start:number;end:number;farthest:number}>();
 function domains(p:Placement){
  const previous=cache.get(p.key);if(previous)return previous;
  const track=tracks[p.trackId!],speed=speedBound(track,p.normalOffset);
  const step=Math.min(1,4/speed);
  const oldGaps=protectedGaps(p).map(g=>Math.min(g,0));
  const pathGap=(node:Placement)=>Math.min(...protectedGaps(node).map((gap,i)=>gap-oldGaps[i]));
  const range={positions:[] as Candidate[],start:p.parameter,end:p.parameter,farthest:distance(p,host)};
  const add=(node:Placement)=>{
   range.farthest=Math.max(range.farthest,distance(node,host));
   if(!blocks(node)&&Math.min(...protectedGaps(node))>=0){
    range.positions.push({node,travel:Math.abs(node.parameter-p.parameter)*speed,shape:shapeAt(node,node.r,labelsOf(node))});
   }
  };
  const at=(parameter:number)=>({...p,...point(track,parameter,p.normalOffset),parameter});
  add(p);
  for(const sign of [-1,1]){
   const limit=track.kind==='band'?180:sign<0?p.parameter-track.start:track.end-p.parameter;
   for(let previous=0;previous<limit;){
    const delta=Math.min(limit,previous+step),angle=p.parameter+sign*delta;
    const node=at(angle);
    const gap=pathGap(node);
    const beforeGap=pathGap(at(p.parameter+sign*previous));
    if(!alongPath(t=>pathGap(at(p.parameter+sign*(previous+(delta-previous)*t))),speed*(delta-previous),beforeGap,gap,0))break;
    range.start=Math.min(range.start,angle);range.end=Math.max(range.end,angle);
    add(node);previous=delta;
   }
  }
  range.positions.sort((a,b)=>a.travel-b.travel);cache.set(p.key,range);
  return range;
 }

 for(const p of affected){
  const d=domains(p);
  if(!d.positions.length)return {failure:{reason:'track-interval',objects:[p.key],orbit:{id:p.trackId!,start:d.start,end:d.end,farthest:d.farthest,required:required(p)}}};
 }
 function computeSafePair(a:Candidate,b:Candidate){
  const left=original(a.node.key),right=original(b.node.key);
  const startGap=clearance(origin.get(left.key)!,origin.get(right.key)!);
  const endGap=clearance(a.shape,b.shape);
  if(endGap<0)return false;
  const aTrack=tracks[left.trackId!],bTrack=tracks[right.trackId!];
  const u=a.node.parameter-left.parameter,v=b.node.parameter-right.parameter;
  if(left.trackId===right.trackId){
   const diff=right.parameter-left.parameter,after=diff+v-u;
   if(aTrack.kind==='band'){
    if(Math.floor(diff/360)!==Math.floor(after/360))return false;
   }else if(diff*after<=0)return false;
  }
  if(startGap>a.travel+b.travel+.1)return true;
  return alongPath(t=>{
   const at=point(aTrack,left.parameter+u*t,left.normalOffset),bt=point(bTrack,right.parameter+v*t,right.normalOffset);
   return clearance(shapeAt(at,left.r,labelsOf(left)),shapeAt(bt,right.r,labelsOf(right)));
  },a.travel+b.travel,startGap,endGap);
 }
 const pairs=new WeakMap<Candidate,WeakMap<Candidate,boolean>>();
 function safePair(a:Candidate,b:Candidate){
  let map=pairs.get(a);
  if(!map){map=new WeakMap();pairs.set(a,map)}
  const cached=map.get(b)??pairs.get(b)?.get(a);
  if(cached!==undefined)return cached;
  const accepted=computeSafePair(a,b);map.set(b,accepted);return accepted;
 }
 const originalByKey=new Map(mobile.map(p=>[p.key,p]));
 function original(key:string){return originalByKey.get(key)!}
 const rest=mobile.map(p=>({node:p,travel:0,shape:origin.get(p.key)!}));
 // A local arc is open at both ends. For one host on that arc,
 // clear outward on each side in member order. A displaced point may
 // move the next one, but cannot exchange places with its neighbors.
 const local=host.trackId?tracks[host.trackId]:undefined;
 if(local?.curve||local?.denseArc){
  const moved:Candidate[]=[];
  const sameTrack=rest.filter(c=>c.node.trackId===local.id);
  const otherTracks=rest.filter(c=>c.node.trackId!==local.id);
  let complete=true;
  for(const base of otherTracks.filter(c=>blocks(c.node))){
   const destination=domains(base.node).positions.find(candidate=>
    otherTracks.every(other=>other.node.key===base.node.key||
     safePair(candidate,moved.find(c=>c.node.key===other.node.key)||other)));
   if(!destination){complete=false;break}
   moved.push(destination);
  }
  for(const side of [-1,1]){
   if(!complete)break;
   const group=sameTrack.filter(c=>side*(c.node.parameter-host.parameter)>0)
    .sort((a,b)=>side*(a.node.parameter-b.node.parameter));
   for(const base of group){
    const safe=(candidate:Candidate)=>moved.every(other=>!(candidate.travel||other.travel)||safePair(candidate,other))&&
     (!candidate.travel||otherTracks.every(other=>moved.some(c=>c.node.key===other.node.key)||safePair(candidate,other)));
    const destination=!blocks(base.node)&&safe(base)?base:domains(base.node).positions.find(candidate=>
     side*(candidate.node.parameter-base.node.parameter)>=0&&safe(candidate));
    if(!destination){complete=false;break}
    moved.push(destination);
   }
   if(!complete)break;
  }
  if(complete&&affected.every(p=>moved.some(c=>c.node.key===p.key&&c.travel))){
   return {placements:moved.filter(c=>c.travel).map(c=>c.node)};
  }
 }
 // Resolve one queue at a time. A destination can recruit only the
 // neighbors its trajectory would actually hit. There is no backtracking
 // through combinations of destinations.
 const initialKeys=affected.map(p=>p.key);
 const projections=new Map<string,number[]>();
 const wrapped=(difference:number)=>((difference+540)%360+360)%360-180;
 function projectionAngles(p:Placement){
  const track=tracks[p.trackId!],saved=projections.get(track.id);
  if(saved)return saved;
  const cyclic=track.kind==='band';
  const samples=Array.from({length:cyclic?60:61},(_,i)=>{
   const angle=track.start+(track.end-track.start)*i/60;
   return {angle,gap:distance(point(track,angle,p.normalOffset),host)};
  });
  const nearest=samples.reduce((best,s)=>s.gap<best.gap?s:best);
  // A centered preview can meet the top and bottom of an ellipse
  // separately. Keep both exits instead of pushing through the other gap.
  const contact=radius+Math.max(...mobile.filter(node=>node.trackId===track.id).map(node=>node.r));
  const minima=cyclic?samples.filter((sample,i)=>{
   const left=samples[(i+samples.length-1)%samples.length].gap;
   const right=samples[(i+1)%samples.length].gap;
   return sample.gap<=contact&&sample.gap<=left&&sample.gap<right;
  }).map(s=>s.angle):[];
  const result=minima.length?minima:[nearest.angle];
  projections.set(track.id,result);
  return result;
 }
 const fromProjection=(p:Placement)=>{
  const cyclic=tracks[p.trackId!].kind==='band';
  return projectionAngles(p).map(angle=>cyclic?wrapped(p.parameter-angle):p.parameter-angle)
   .reduce((best,offset)=>Math.abs(offset)<Math.abs(best)?offset:best);
 };
 function advanceBands(){
  const ids=[...new Set(affected.map(p=>p.trackId!))];
  if(ids.some(id=>tracks[id].kind!=='band'))return null;
  const assigned:Candidate[]=[];
  const unchanged=rest.filter(c=>!ids.includes(c.node.trackId!));
  // Resolve each affected band inward to outward from the projection.
  // Assigning a band together lets its points use the same free interval
  // before testing the next band, with the same path and body checks.
  for(const id of ids.sort((a,b)=>tracks[a].rx-tracks[b].rx)){
   for(const side of [-1,1]){
    const group=rest.filter(c=>c.node.trackId===id&&(fromProjection(c.node)<0?-1:1)===side)
     .sort((a,b)=>side*(fromProjection(a.node)-fromProjection(b.node)));
    for(const base of group){
     const safe=(candidate:Candidate)=>assigned.every(other=>!(candidate.travel||other.travel)||safePair(candidate,other))&&
      (!candidate.travel||unchanged.every(other=>safePair(candidate,other)));
     const next=!blocks(base.node)&&safe(base)?base:domains(base.node).positions.find(candidate=>
      side*(candidate.node.parameter-base.node.parameter)>=0&&safe(candidate));
     if(!next)return null;
     assigned.push(next);
    }
   }
  }
  return assigned.filter(c=>c.travel).map(c=>c.node);
 }
 function sweep(order:'deepest'|'constrained'|'forward'|'outward',preferSide:-1|0|1){
  const placed=new Map<string,Candidate>();
  const pending=new Set(initialKeys);
  const excluded=new Set<string>();
  const viable=new Map<string,Candidate[]>();
  let last:Candidate|undefined;
  while(pending.size){
   const future=new Map([...pending].map(key=>[key,domains(original(key)).positions]));
   if(order==='forward')for(const [key,choices] of future){
    const cached=viable.get(key);
    const allowed=cached&&last?cached.filter(candidate=>safePair(candidate,last!)):
     choices.filter(candidate=>[...placed.values()].every(other=>safePair(candidate,other)));
    if(!allowed.length)return {obstacles:[key,...placed.keys()]};
    viable.set(key,allowed);
    future.set(key,allowed);
   }
   const [key]=[...pending].sort((a,b)=>{
    const left=future.get(a)!,right=future.get(b)!;
    if(order==='outward'){
     const x=original(a),y=original(b);
     if(x.trackId===y.trackId)return Math.abs(fromProjection(x))-Math.abs(fromProjection(y));
     return left.length-right.length;
    }
    return order==='deepest'?right[0].travel-left[0].travel:left.length-right.length;
   });
   const node=original(key),start=origin.get(key)!;
   const positions=future.get(key)!;
   const direction=order==='outward'?Math.sign(fromProjection(node)):preferSide;
   const ordered=direction?[...positions].sort((a,b)=>
    Number((b.node.parameter-node.parameter)*direction>=0)-Number((a.node.parameter-node.parameter)*direction>=0)):positions;
   let choice:{candidate:Candidate;push:string[]}|undefined;
   for(const candidate of ordered){
    if([...placed.values()].some(other=>!safePair(candidate,other)))continue;
    const push=rest.filter(other=>other.node.key!==key&&!pending.has(other.node.key)&&!placed.has(other.node.key)&&
     clearance(start,other.shape)<=candidate.travel+.1&&!safePair(candidate,other)).map(other=>other.node.key);
    if(push.some(other=>!domains(original(other)).positions.length)){push.forEach(k=>excluded.add(k));continue}
    // Avoid freezing an endpoint that leaves a remaining neighbor with
    // no continuous move of its own. A sweep still commits one choice
    // per object and never enumerates joint combinations.
    if(order==='forward'){
     const later=new Set([...pending,...push]);later.delete(key);
     if([...later].some(other=>
      !(future.get(other)||domains(original(other)).positions).some(endpoint=>safePair(candidate,endpoint))
     ))continue;
    }
    choice={candidate,push};
    break;
   }
   if(!choice)return {obstacles:[key,...placed.keys(),...excluded]};
   pending.delete(key);
   placed.set(key,choice.candidate);
   last=choice.candidate;
   for(const other of choice.push)pending.add(other);
  }
  return {placements:[...placed.values()].map(c=>c.node)};
 }
 let obstacles=initialKeys;
 if(affected.length>=4){
  const bands=advanceBands();
  if(bands)return {placements:bands};
  const result=sweep('outward',0);
  if(result.placements)return {placements:result.placements};
  obstacles=result.obstacles;
 }
 for(const [order,side] of [['deepest',0],['constrained',0],['deepest',-1],['deepest',1],['forward',0]] as const){
  const result=sweep(order,side);
  if(result.placements)return {placements:result.placements};
  obstacles=result.obstacles;
 }
 return {failure:{reason:'sweep-stalled',objects:obstacles}};
}
