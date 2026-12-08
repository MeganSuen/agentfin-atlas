import type {Placement,Point,Track} from './layout';
import {hitsRect,type Rect} from './scene-frame';
import {labelLayout} from './label-layout';
import {keyOf,type ObjectRef,type Scope} from './schema';
import type {Queries} from './store';

export const arcAdvanceMs=210;
const samples=600;

type Slot={ref:ObjectRef;angle:number;radius:number;label:boolean};
type WindowFit={size:number;indexes:number[]};
type FitPlan={last:number;windows:Map<number,WindowFit>;collapsed?:number[];fit:(start:number,size:number,gap?:number)=>number[]|null};
type Arc={track:Track;points:Point[];radius:number;micro:number;first:number;last:number;plans:Map<string,FitPlan>};

const arcs=new WeakMap<Queries,Map<string,Arc>>();
const angleAt=(track:Track,index:number)=>track.start+(track.end-track.start)*index/samples;
const lengths=new WeakMap<Track,Float64Array>();

// On an elongated ellipse equal angles are not equal travel. Interpolate
// distance so that the normal stars keep their spacing around the tight bend.
export function advanceAlongArc(track:Track,from:number,to:number,progress:number){
 const path=lengths.get(track);
 if(!path)return from+(to-from)*progress;
 const distanceAt=(angle:number)=>{
  const mark=Math.min(samples,Math.max(0,(angle-track.start)/(track.end-track.start)*samples));
  const index=Math.floor(mark);
  return path[index]+((path[index+1]??path[index])-path[index])*(mark-index);
 };
 const start=distanceAt(from),end=distanceAt(to),target=start+(end-start)*progress;
 let lo=0,hi=samples;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(path[mid]<target)lo=mid;
  else hi=mid;
 }
 return angleAt(track,lo+(target-path[lo])/(path[hi]-path[lo]));
}


export function packDenseArc(host:Placement,members:ObjectRef[],q:Queries,scope:Scope,
 density:number,offset:number,viewport:string,bounds:Rect,point:(t:Track,angle:number)=>Point,controls:Rect[]){
 let cache=arcs.get(q);
 if(!cache){cache=new Map();arcs.set(q,cache);}
 const key=[host.key,viewport,scope.audience,members.map(keyOf).join(',')].join('|');
 let arc=cache.get(key);
 if(!arc){
  const expanding=members.some(ref=>q.resolveDisplaySet(ref,scope).canPreview);
  const rx=Math.min(members.length>48?1050:members.length>16?880:748,bounds.right-host.x-80);
  const ry=expanding?214:members.length>48?302:275;
  const track:Track={id:'branch:'+host.key+':siblings',kind:'branch',
   cx:host.x,cy:host.y,rx,ry,layer:host.layer,width:18,opacity:.6,
   start:expanding?-74:-65,end:expanding?104:90,denseArc:true,fields:[]};
  const points=Array.from({length:samples+1},(_,i)=>point(track,angleAt(track,i)));
  const distances=new Float64Array(points.length);
  for(let i=1;i<points.length;i++)distances[i]=distances[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
  lengths.set(track,distances);
  const radius=members.length<=24?48:members.length<=48?44:42;
  const micro=members.length>48?3.3:4.5;
  // Open ends leave the existing preview solver free to slide neighboring
  // stars along this same arc without changing the formal layout.
  const first=expanding?Math.ceil(samples*(-62-track.start)/(track.end-track.start)):0;
  const last=expanding?Math.floor(samples*(81-track.start)/(track.end-track.start)):samples;
  arc={track,points,radius,micro,first,last,plans:new Map()};
  if(cache.size>=64)cache.clear();
  cache.set(key,arc);
 }

 const {track,radius,micro}=arc;
 // Measuring overlays can change without changing the shape of the orbit.
 const keyForControls=JSON.stringify(controls);
 let plan=arc.plans.get(keyForControls);
 if(!plan){
  plan=createFitPlan(arc,members.map(ref=>labelLayout(q,ref,radius)),bounds,controls);
  if(arc.plans.size>=4)arc.plans.clear();
  arc.plans.set(keyForControls,plan);
 }
 const start=Math.min(plan.last,Math.max(0,offset));
 let view=plan.windows.get(start);
 if(density===0){
  plan.collapsed??=spaceOut(plan.fit,0,0);
  view={size:0,indexes:plan.collapsed};
 }else if(!view){
  let low=0,high=members.length-start;
  while(low<high){
   const size=Math.ceil((low+high)/2);
   if(plan.fit(start,size))low=size;
   else high=size-1;
  }
  view={size:low,indexes:spaceOut(plan.fit,start,low)};
  plan.windows.set(start,view);
 }

 const {size,indexes}=view;
 const slots:Slot[]=members.map((ref,i)=>{
  const label=i>=start&&i<start+size;
  return {ref,angle:angleAt(track,indexes[i]),radius:label?radius:micro,label};
 });
 return {track,slots,browse:{offset:start,last:plan.last,radius,visible:size}};
}

function createFitPlan(arc:Arc,labels:ReturnType<typeof labelLayout>[],bounds:Rect,controls:Rect[]):FitPlan{
 const {points,radius,micro,first,last}=arc;
 // A body and its text share the same SVG transform. Keep both clear of the
 // measured controls. Masks are cached for the whole sequence of browse steps.
 const reserved=controls.map(rect=>({left:rect.left-6,right:rect.right+6,top:rect.top-6,bottom:rect.bottom+6}));
 const inside=(x:number,y:number,r:number)=>x-r>=bounds.left&&x+r<=bounds.right&&y-r>=bounds.top&&y+r<=bounds.bottom;
 const dots=points.map(p=>inside(p.x,p.y,micro)&&!reserved.some(rect=>hitsRect(p,micro,rect)));
 const full=new Map<number,boolean[]>();
 const allowed=(item:number)=>{
  let mask=full.get(item);
  if(!mask){
   const {boxes}=labels[item];
   mask=points.map(p=>inside(p.x,p.y,radius)&&
    boxes.every(box=>p.x+box.left>=bounds.left&&p.x+box.right<=bounds.right&&p.y+box.top>=bounds.top&&p.y+box.bottom<=bounds.bottom)&&
    !reserved.some(rect=>hitsRect(p,radius,rect)||boxes.some(box=>
     p.x+box.right>rect.left&&p.x+box.left<rect.right&&p.y+box.bottom>rect.top&&p.y+box.top<rect.bottom)));
   full.set(item,mask);
  }
  return mask;
 };
 const fit:FitPlan['fit']=(start,size,extra=0)=>{
  const indexes:number[]=[];
  let cursor=first,extentBefore=0,normalBefore=false;
  for(let item=0;item<labels.length;item++){
   const normal=item>=start&&item<start+size;
   const extent=normal?labels[item].extent:micro;
   const mask=normal?allowed(item):dots;
   const previous=points[indexes[item-1]];
   const end=last-Math.round(extent/4);
   if(!previous)cursor+=Math.round(extent/4);
   const both=normal&&normalBefore,one=normal||normalBefore;
   const clearance=extentBefore+extent+(one?16:3)+extra*(both?1:one?.65:.20);
   while(cursor<=end){
    const p=points[cursor];
    if(mask[cursor]&&(!previous||Math.hypot(previous.x-p.x,previous.y-p.y)>=clearance))break;
    cursor++;
   }
   if(cursor>end)return null;
   indexes.push(cursor++);
   extentBefore=extent;
   normalBefore=normal;
  }
  return indexes;
 };
 // At the first offset that can show the complete remaining suffix, every
 // item has been reachable. Shrinking one earlier item cannot consume space.
 let low=0,high=labels.length;
 while(low<high){
  const offset=(low+high)>>1;
  if(fit(offset,labels.length-offset))high=offset;
  else low=offset+1;
 }
 return {last:low,windows:new Map(),fit};
}

function spaceOut(fit:FitPlan['fit'],start:number,size:number){
 let low=0,high=120,indexes=fit(start,size);
 if(!indexes)throw Error('Single sibling arc capacity exhausted');
 // Use surplus primarily between the normal bodies, after deciding how
 // many bodies fit. The small stars then use their share of the remaining arc.
 for(let attempt=0;attempt<8;attempt++){
  const spacing=(low+high)/2,trial=fit(start,size,spacing);
  if(trial){indexes=trial;low=spacing;}
  else high=spacing;
 }
 return indexes;
}
