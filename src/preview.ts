import {keyOf,type ObjectRef,type Scope} from './schema';
import {OPC,APP,type Queries} from './store';
import {labelLayout} from './label-layout';
import type {Point,Scene,Placement,Track} from './layout';
import {hitsRect,sceneFrame,type Rect} from './scene-frame';
import {clearOrbit, type ClearanceFailure} from './orbit-clearance';
import {placeLayerLabels} from './layer-clearance';

export type PreviewGeometry={
 cx:number;cy:number;rx:number;ry:number;theta0:number;angleStep:number;radius:number;childRadius:number;
 childExtent:number;extents:number[];children:Point[];opc:Point|null;more:Point|null;padding:number;alternatives?:PreviewGeometry[]
};
type Footprint={hostExtent:number;childExtent:number;bodyRadius?:number;children?:number[];labels?:Rect[][];nodeLabels?:Map<string,Rect[]>};
type Disk=Point & {r:number};
const tau=2*Math.PI;
const childRadius=40;
const shellPadding=9;
const hostGap=12;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const polar=(origin:Point,r:number,angle:number)=>({x:origin.x+r*Math.cos(angle),y:origin.y+r*Math.sin(angle)});
const inside=(p:Point,r:number,b:Rect)=>p.x-r>=b.left&&p.x+r<=b.right&&p.y-r>=b.top&&p.y+r<=b.bottom;

function previewMembers(scene:Scene,host:Placement,members:ObjectRef[]){
 return members.filter(ref=>{
  const current=scene.nodes[keyOf(ref)];
  return !current||current.parentKey!==host.key||!current.interactive||!current.label||current.opacity<=.4;
 });
}

export function hasPreviewChildren(scene:Scene,key:string,q:Queries,scope:Scope){
 const host=scene.nodes[key];
 if(!host)return false;
 const set=q.resolveDisplaySet(host.ref,scope);
 return set.canPreview&&previewMembers(scene,host,set.members).length>0;
}

// Intersection of a ray with expanded, immovable disks. Moving the entire
// ring out to the last exit keeps every child's angle and common R intact.
function diskInterval(x:number,y:number,c:number,s:number,r:number):[number,number][] {
 const along=x*c+y*s,across=x*s-y*c,delta=r*r-across*across;
 if(delta<=0)return [];
 const half=Math.sqrt(delta);return [[along-half,along+half]];
}
function slabInterval(b:Rect,c:number,s:number):[number,number][] {
 let low=-Infinity,high=Infinity;
 for(const [lo,hi,dir] of [[b.left,b.right,c],[b.top,b.bottom,s]]){
  if(Math.abs(dir)<1e-10){if(lo>0||hi<0)return [];continue}
  const a=lo/dir,z=hi/dir;low=Math.max(low,Math.min(a,z));high=Math.min(high,Math.max(a,z));
 }
 return low<high?[[low,high]]:[];
}
function shift(b:Rect,p:Point):Rect{return {left:b.left+p.x,right:b.right+p.x,top:b.top+p.y,bottom:b.bottom+p.y}}
function boxOverlap(a:Rect,b:Rect,gap=0){return a.left<b.right+gap&&b.left<a.right+gap&&a.top<b.bottom+gap&&b.top<a.bottom+gap}
type Shape=Point & {r:number;boxes:Rect[];round?:number};
type Range=[number,number];
function roundedRect(b:Rect,r:number,c:number,s:number):Range[] {
 if(!r)return slabInterval(b,c,s);
 const ranges=[...slabInterval({...b,left:b.left-r,right:b.right+r},c,s),...slabInterval({...b,top:b.top-r,bottom:b.bottom+r},c,s)];
 for(const x of [b.left,b.right])for(const y of [b.top,b.bottom])ranges.push(...diskInterval(x,y,c,s,r));
 return ranges;
}
// At a given phase every body translates linearly as R increases. Intersect
// relative rays with the Minkowski sums of the real spheres and label rows.
function blockedRadii(a:Shape,v:Point,b:Shape,gap:number):Range[]{
 const speed=Math.hypot(v.x,v.y);if(speed<1e-8)return [];
 const c=v.x/speed,s=v.y/speed,x=b.x-a.x,y=b.y-a.y;
 const list:Range[]=a.r&&b.r?diskInterval(x,y,c,s,a.r+b.r+gap):[];
 if(a.r)for(const box of b.boxes)list.push(...roundedRect(shift(box,{x,y}),a.r+(b.round||0)+gap,c,s));
 if(b.r)for(const box of a.boxes)list.push(...roundedRect({left:x-box.right,right:x-box.left,top:y-box.bottom,bottom:y-box.top},b.r+gap,c,s));
 for(const A of a.boxes)for(const B of b.boxes)list.push(...roundedRect({
  left:x+B.left-A.right,right:x+B.right-A.left,top:y+B.top-A.bottom,bottom:y+B.bottom-A.top
 },(b.round||0)+gap,c,s));
 return list.map(([lo,hi])=>[lo/speed,hi/speed]);
}
function firstClear(min:number,blocked:Range[]){
 for(const [lo,hi] of blocked)if(min>lo&&min<hi)min=hi+1e-5;
 return min;
}
const zero={x:0,y:0};
const diff=(a:Point,b:Point)=>({x:a.x-b.x,y:a.y-b.y});
// Only the ring geometry is cached. Frame, HUD, neighbors and collision plans
// are still checked on every preview. Bound retention for dense navigation.
const ringCache=new Map<string,PreviewGeometry[]>();
function geometryOptions(host:Placement,count:number,more:boolean,footprint:Footprint,satellite?:Placement,fanSpan=0){
 const cacheKey=JSON.stringify([host.x,host.y,host.r,count,more,fanSpan,footprint.hostExtent,footprint.childExtent,
  footprint.children,footprint.labels,footprint.bodyRadius,footprint.nodeLabels?.get(host.key),satellite&&[satellite.x,satellite.y,satellite.r]]);
 const cached=ringCache.get(cacheKey);if(cached)return cached.slice();
 const bodyRadius=footprint.bodyRadius??childRadius;
 const padding=shellPadding,opRadius=27,extents=footprint.children||Array(count).fill(footprint.childExtent);
 // The central ball already supplies a large readable separation. A
 // smaller empty gap keeps its positive-radius inner band usable.
 const innerGap=satellite?6:hostGap;
 const angleStep=fanSpan&&count>1?fanSpan*Math.PI/180/(count-1):tau/count;
 const shapes:Shape[]=extents.map((r,i)=>({...host,r:footprint.labels?bodyRadius:r,boxes:footprint.labels?.[i]||[]}));
 const hostShape={...host,boxes:footprint.nodeLabels?.get(host.key)||[]};
 const fixed:Shape[]=satellite?[{...satellite,boxes:[]}]:[];
 const variants:PreviewGeometry[]=[];
 for(let degrees=0;degrees<360;degrees+=5){
  const theta=degrees*Math.PI/180,dirs=shapes.map((_,i)=>polar(zero,1,theta+angleStep*i)),ranges:Range[]=[];
  for(let i=0;i<count;i++){
   ranges.push(...blockedRadii(shapes[i],dirs[i],hostShape,innerGap));
   for(const mark of fixed)ranges.push(...blockedRadii(shapes[i],dirs[i],mark,1));
   for(let j=0;j<i;j++)ranges.push(...blockedRadii(shapes[i],diff(dirs[i],dirs[j]),shapes[j],10));
  }
  ranges.sort((a,b)=>a[0]-b[0]);
  const radius=firstClear(host.r+bodyRadius+innerGap,ranges);
   const children=dirs.map(v=>({x:host.x+v.x*radius,y:host.y+v.y*radius}));
   const contents=shapes.map((s,i)=>({...s,...children[i]}));
   const operations:(Point|null)[]=more?dirs.map((_,i)=>{
    const angle=theta+(i+.5)*angleStep,dir=polar(zero,1,angle),op={...host,r:opRadius,boxes:[]};
    const occupied=[hostShape,...contents,...fixed].flatMap(o=>blockedRadii(op,dir,o,7)).sort((a,b)=>a[0]-b[0]);
    return polar(host,firstClear(host.r+opRadius+12,occupied),angle);
   }):[null];
   const extentOf=(s:Shape)=>Math.max(distance(host,s)+s.r,...s.boxes.flatMap(b=>[b.left,b.right].flatMap(x=>[b.top,b.bottom].map(y=>Math.hypot(s.x+x-host.x,s.y+y-host.y)))));
   const inner=Math.max(footprint.hostExtent,...contents.map(extentOf),satellite?distance(host,satellite)+satellite.r:0);
   for(const op of operations){
    const extent=Math.max(inner,op?distance(host,op)+opRadius:0)+padding;
    variants.push({cx:host.x,cy:host.y,rx:extent,ry:extent,theta0:degrees,angleStep:angleStep*180/Math.PI,radius,childRadius:bodyRadius,childExtent:Math.max(...extents),extents,children,more:op,opc:satellite?{x:satellite.x,y:satellite.y}:null,padding});
   }
 }
 if(ringCache.size>=32)ringCache.delete(ringCache.keys().next().value!);
 ringCache.set(cacheKey,variants);return variants.slice();
}
export function fitPreview(host:Placement,count:number,app:boolean,more:boolean,_neighbors:Placement[],_viewport:string,fixedSatellite?:Placement,footprint:Footprint={hostExtent:host.r,childExtent:40}):PreviewGeometry{
 const sat=app?fixedSatellite:undefined;
 const alternatives=geometryOptions(host,count,more,footprint,sat).sort((a,b)=>a.rx-b.rx);
 return {...alternatives[0],alternatives};
}
function contentDisks(g:PreviewGeometry):Disk[]{
 const disks=g.children.map(p=>({...p,r:g.childRadius}));
 if(g.more)disks.push({...g.more,r:27});
 return disks;
}
type PreviewFailure = ClearanceFailure | {reason:'frame'|'layer-label-space'|'floating-panel';objects:string[]};
type PreviewPlan = {
 geometry:PreviewGeometry;
 placements:Placement[];
 layerLabelOffsets:Record<string,Point>;
 failure?:undefined;
} | {geometry:PreviewGeometry;failure:PreviewFailure;placements?:undefined};

function evaluatePreview(scene:Scene,hostKey:string,selectedKeys:string[],count:number,more:boolean,point:(t:Track,a:number,n?:number)=>Point,footprint:Footprint={hostExtent:scene.nodes[hostKey].r,childExtent:40},controls:Rect[]=[],floatingPanels:Rect[]=[],fanSpan=0):PreviewPlan{
 const host=scene.nodes[hostKey],home=scene.focusKey.startsWith('root:');
 const frame=sceneFrame(scene.viewportVersion,home,scene.pan);
 const hud=controls.map(frame.toWorld);
 const panels=floatingPanels.map(frame.toWorld);
 const labels=home?Object.values(scene.tracks).filter(t=>t.kind==='band').map(t=>({id:t.layer,...point(t,180)})):[];
 const satellite=hostKey===keyOf(APP)?scene.nodes[keyOf(OPC)]:undefined;
 const neighbors=Object.values(scene.nodes).filter(p=>p.opacity>.04&&p.key!==hostKey&&p.key!==satellite?.key&&!selectedKeys.includes(p.key));
 const labelsOf=(p:Placement)=>footprint.nodeLabels?.get(p.key)||[];
 const appKey=keyOf(APP);
 const fixedApplication=scene.nodes[appKey];
 const edgeOnly=neighbors.filter(p=>!p.trackId&&(
  p.key===appKey&&p.role==='focus' ||
  p.key===keyOf(OPC)&&p.role==='entry'&&p.parentKey===appKey&&fixedApplication?.role==='focus'
 ));
 const isEdgeOnly=(p:Placement)=>edgeOnly.includes(p);
 const options=geometryOptions(host,count,more,footprint,satellite,fanSpan).sort((a,b)=>a.rx-b.rx||a.radius-b.radius);
 const inFrame=options.filter(candidate=>inside(host,candidate.rx+.5,frame.bounds)&&
  !hud.some(rect=>hitsRect(host,candidate.rx+.5,rect)));
 if(!inFrame.length)return {geometry:options[0],failure:{reason:'frame',objects:[]}};
 const composition=(g:PreviewGeometry)=>({
  g,disks:contentDisks(g),text:g.children.flatMap((p,i)=>(footprint.labels?.[i]||[]).map(b=>shift(b,p)))
 });
 const overlapsContents=(p:Placement,{disks,text}:ReturnType<typeof composition>)=>{
  const boxes=labelsOf(p).map(b=>shift(b,p));
  return disks.some(d=>distance(d,p)<d.r+p.r||boxes.some(b=>hitsRect(d,d.r,b)))||
   text.some(b=>hitsRect(p,p.r,b)||boxes.some(box=>boxOverlap(b,box)));
 };
 // A fixed application ball or its attached gold satellite may touch only
 // the empty shell. Their entire bodies still obstruct content and motion.
 const withClearContent=inFrame.map(composition).filter(({disks,text})=>panels.every(rect=>
  !disks.some(d=>hitsRect(d,d.r+2,rect))&&!text.some(b=>boxOverlap(b,rect,2))));
 if(!withClearContent.length)return {geometry:inFrame[0],failure:{reason:'floating-panel',objects:[]}};
 const admissible=withClearContent.filter(option=>edgeOnly.every(p=>
  distance(p,host)>=option.g.rx&&!overlapsContents(p,option)));
 if(!admissible.length)return {geometry:withClearContent[0].g,failure:{reason:'fixed-star',objects:edgeOnly.map(p=>p.key)}};

 const blocks=(p:Placement,option:ReturnType<typeof composition>)=>{
  const radius=option.g.rx;
  // In a compact fan a neighboring rim can touch the empty shell.
  // Its center and every visible preview sphere and label must stay clear.
  const clearance=fanSpan||isEdgeOnly(p)?radius:Math.max(radius,.9*radius+p.r);
  return distance(p,host)<clearance||overlapsContents(p,option);
 };
 const primary=admissible[0];
 // Try other orientations of the same compact inner ring if the primary
 // arrangement meets a congested arc. The measured outline may vary
 // slightly with the rotated label rectangles.
 const choices=function*(){
  yield primary;
  const compact=admissible.filter(option=>option.g.radius<=primary.g.radius+.01&&option.g.rx<=primary.g.rx+shellPadding/2&&
   Math.abs(option.g.theta0-primary.g.theta0)>=20);
  // An alternate tangent can free a crowded exit. Keep the child's
  // orbital radius unchanged. Only the rotated text bounds can affect
  // the measured outer radius.
  let alternate:typeof primary|undefined;
  if(count===1&&host.trackId){
   const band=scene.tracks[host.trackId],before=point(band,host.parameter-.5,host.normalOffset);
   const after=point(band,host.parameter+.5,host.normalOffset);
   const tangent=(Math.round(Math.atan2(after.y-before.y,after.x-before.x)*4/Math.PI)*45+360)%360;
   alternate=admissible.find(option=>option!==primary&&option.g.theta0===tangent&&
    option.g.radius<=primary.g.radius+1e-5);
   if(alternate)yield alternate;
  }
  const alternatives=compact.map(option=>({
   option,touched:neighbors.filter(p=>blocks(p,option)).length
  })).sort((a,b)=>a.touched-b.touched||a.option.g.rx-b.option.g.rx);
  const secondary=alternatives[0]?.option;
  if(secondary&&secondary!==alternate)yield secondary;
  const different=alternatives.find(({option})=>Math.abs(option.g.theta0-(secondary?.g.theta0??0))>=45)?.option;
  if(different&&different!==alternate)yield different;

 };
 let observed:PreviewPlan|undefined;
 for(const selected of choices()){
  const {g,disks,text}=selected;
  const result=clearOrbit({host,neighbors,tracks:scene.tracks,point,controls:hud,bounds:frame.bounds,
   labelsOf,radius:g.rx,protectedPlacements:satellite?[satellite]:[],blocks:p=>blocks(p,selected)});
  if('failure' in result){observed??={geometry:g,failure:result.failure};continue}
  const worldNodes=[host,...(satellite?[satellite]:[]),...neighbors];
  const destinations=new Map(result.placements.map(p=>[p.key,p]));
  const finalNodes=worldNodes.map(p=>destinations.get(p.key)||p);
  const layerPlan=placeLayerLabels({labels,bounds:frame.bounds,controls:hud,
   disks:[...disks,...finalNodes],text:[...text,...finalNodes.flatMap(p=>labelsOf(p).map(b=>shift(b,p)))],
   neighbors,moved:result.placements,tracks:scene.tracks,point});
  if(layerPlan.blocked.length){
   observed??={geometry:g,failure:{reason:'layer-label-space',objects:layerPlan.blocked}};
   continue;
  }
  return {geometry:g,placements:result.placements,layerLabelOffsets:layerPlan.offsets};
 }
 return observed!;

}
export function planPreview(...args:Parameters<typeof evaluatePreview>){
 const solution=evaluatePreview(...args);
 return solution.failure?null:solution;
}
function previewFootprint(host:Placement,selected:ObjectRef[],q:Queries,nodeLabels?:Map<string,Rect[]>,bodyRadius=childRadius):Footprint{
 const footprints=selected.map(r=>labelLayout(q,r,bodyRadius));
 const extents=footprints.map(f=>f.extent);
 return {hostExtent:labelLayout(q,host.ref,host.r).extent,
  childExtent:Math.max(...extents),bodyRadius,children:extents,labels:footprints.map(f=>f.boxes),nodeLabels};
}

function fixedApplicationPrecludesRing(scene:Scene,host:Placement,count:number){
 const app=scene.nodes[keyOf(APP)];
 if(count<3||!app||app===host||app.role!=='focus'||app.trackId)return false;
 const gap=distance(host,app);
 const low=host.r+childRadius+hostGap,high=gap-childRadius-shellPadding;
 if(high<low)return true;
 // The closest of n equally spaced children lies within pi/n of the main star.
 // Its maximum squared separation is convex in the orbit radius. Checking both
 // ends proves impossibility without treating a failed phase search as proof.
 const cosine=Math.cos(Math.PI/count);
 const separationSquared=(r:number)=>gap*gap+r*r-2*gap*r*cosine;
 return Math.max(separationSquared(low),separationSquared(high))<(app.r+childRadius)**2;
}

export function minimumPreviewRadius(host:Placement,q:Queries,scope:Scope,satellite?:Placement):number{
 const set=q.resolveDisplaySet(host.ref,scope),selected=set.members.slice(0,6);
 if(!set.canPreview)return host.r;
 const footprints=new Map([[host.key,labelLayout(q,host.ref,host.r).boxes]]);
 return Math.min(...geometryOptions(host,selected.length,set.members.length>6,
  previewFootprint(host,selected,q,footprints),satellite).map(g=>g.rx));
}

export function previewPanBounds(scene:Scene,q:Queries,scope:Scope):Rect{
 const canvas=sceneFrame(scene.viewportVersion,scene.focusKey.startsWith('root:')).bounds;
 let left=canvas.left,right=canvas.right,top=canvas.top,bottom=canvas.bottom;
 for(const host of Object.values(scene.nodes)){
  if(!host.interactive||host.opacity<=.4)continue;
  const sat=host.key===keyOf(APP)?scene.nodes[keyOf(OPC)]:undefined;
  const extent=(hasPreviewChildren(scene,host.key,q,scope)?minimumPreviewRadius(host,q,scope,sat):host.r)+.75;
  left=Math.max(left,canvas.left-host.x+extent);right=Math.min(right,canvas.right-host.x-extent);
  top=Math.max(top,canvas.top-host.y+extent);bottom=Math.min(bottom,canvas.bottom-host.y-extent);
 }
 // Neutral placement stays reachable in tightly cropped detail views.
 return {left:Math.min(left,0),right:Math.max(right,0),top:Math.min(top,0),bottom:Math.max(bottom,0)};
}
export function applyPreview(scene:Scene,hostKey:string,q:Queries,scope:Scope,point:(t:Track,a:number,n?:number)=>Point,add:(r:ObjectRef,pos:Point|Track,radius:number,role:string,parent?:string|null,track?:Track|null,angle?:number,offset?:number,label?:boolean,opacity?:number)=>Placement,controls:Rect[]=[],floatingPanels:Rect[]=[]){
 const host=scene.nodes[hostKey],set=host&&q.resolveDisplaySet(host.ref,scope);if(!host||!set?.canPreview)return;
 let selected=previewMembers(scene,host,set.members).slice(0,6);
 if(!selected.length)return;
 const nodeLabels=new Map(Object.values(scene.nodes).filter(p=>p.opacity>.04&&p.label).map(p=>[p.key,labelLayout(q,p.ref,p.r).boxes]));
 let more=set.members.length>6;
 const solve=(radius=childRadius,fanSpan=0)=>evaluatePreview(scene,hostKey,selected.map(keyOf),selected.length,more,point,previewFootprint(host,selected,q,nodeLabels,radius),controls,floatingPanels,fanSpan);
 let solution=solve();
 if(solution.failure&&scene.focusKey.startsWith('root:')){
  // A crowded area can put the children on the open side of the host.
  // All children keep a common radius and the host remains the shell center.
  for(const radius of [34,29]){
   solution=solve(radius,120);
   if(!solution.failure)break;
  }
  if(solution.failure?.reason==='floating-panel')solution=solve(29,80);
 }
 if(solution.failure&&host.trackId&&scene.tracks[host.trackId]?.denseArc){
  // Keep a full, evenly spaced ring when a dense sibling arc has less room
  // for the usual preview footprint. The same clearance solver still applies.
  for(const radius of [34,29]){
   solution=solve(radius);
   if(!solution.failure)break;
  }
 }
 if(solution.failure?.reason==='fixed-star'&&fixedApplicationPrecludesRing(scene,host,selected.length)){
  selected=selected.slice(0,2);
  more=true;
  solution=solve();
 }
 if(solution.failure){
  scene.previewStatus='collision-failed:'+hostKey;
  scene.previewFailure={...solution.failure,radius:solution.geometry.rx,contentRadius:solution.geometry.radius};
  return;
 }
 const {geometry:g,placements}=solution,moves=placements.filter(p=>Math.hypot(p.x-scene.nodes[p.key].x,p.y-scene.nodes[p.key].y)>.01).map(p=>{const previous=scene.nodes[p.key];return {key:p.key,from:{x:previous.x,y:previous.y},to:{x:p.x,y:p.y},distance:Math.hypot(p.x-previous.x,p.y-previous.y),ownDiameter:p.r*2}});
 scene.layerLabelOffsets=solution.layerLabelOffsets;
 for(const p of placements)Object.assign(scene.nodes[p.key],p);
 const t:Track={id:'preview:'+hostKey,kind:'preview',cx:host.x,cy:host.y,rx:g.radius,ry:g.radius,layer:host.layer,width:0,opacity:0,start:0,end:360,polar:true,fields:[]};scene.tracks[t.id]=t;
 host.z=7000+host.y;
 selected.forEach((r,i)=>add(r,t,g.childRadius,'preview',hostKey,t,g.theta0+i*g.angleStep,0,true,1));
 scene.bubble={hostKey,cx:g.cx,cy:g.cy,rx:g.rx,ry:g.ry,members:selected.map(keyOf),more,formalCount:set.formalCount,fixtureCount:set.fixtureCount,theta0:g.theta0,opcKey:g.opc?keyOf(OPC):null,origin:{x:host.x,y:host.y},contentRadius:g.radius,childRadius:g.childRadius,morePoint:g.more,neighborMoves:moves,unresolvedCollisions:[]};scene.previewStatus='bubble';
}
