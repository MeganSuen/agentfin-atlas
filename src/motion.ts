import {advanceAlongArc,arcAdvanceMs} from './dense-arcs';
import {bandMaterialPaths} from './band-material';
import {useLayoutEffect,useRef,useState} from 'react';import {layerLabels,trackPath,trackPoint,type Scene,type Track,type Placement,type Point} from './layout';
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const mix=(a:Point,b:Point,t:number)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const pointEqual=(a:Point,b:Point)=>a.x===b.x&&a.y===b.y;
function trackGeometryEqual(a:Track,b:Track){
 return a===b||a.cx===b.cx&&a.cy===b.cy&&a.rx===b.rx&&a.ry===b.ry&&a.start===b.start&&a.end===b.end&&a.polar===b.polar&&(a.roll||0)===(b.roll||0)&&
  (a.curve===b.curve||!!a.curve&&!!b.curve&&pointEqual(a.curve.start,b.curve.start)&&pointEqual(a.curve.bend,b.curve.bend)&&pointEqual(a.curve.end,b.curve.end))&&
  (a.fields===b.fields||a.fields.length===b.fields.length&&a.fields.every((f,i)=>{const g=b.fields[i];return f.cx===g.cx&&f.cy===g.cy&&f.rx===g.rx&&f.ry===g.ry&&f.protectLabels===g.protectLabels}));
}
function nodeGeometryEqual(a:Placement,b:Placement){
 return a===b||a.x===b.x&&a.y===b.y&&a.r===b.r&&a.opacity===b.opacity&&a.trackId===b.trackId&&a.parameter===b.parameter&&a.normalOffset===b.normalOffset;
}
function visuallyEqual(a:Scene,b:Scene){
 if(!pointEqual(a.pan,b.pan))return false;
 for(const id of new Set([...Object.keys(a.tracks),...Object.keys(b.tracks)])){
  const from=a.tracks[id],to=b.tracks[id];if(!from||!to||from.opacity!==to.opacity||!trackGeometryEqual(from,to))return false;
 }
 for(const key of new Set([...Object.keys(a.nodes),...Object.keys(b.nodes)])){
  const from=a.nodes[key],to=b.nodes[key];
  if((from?.opacity||0)<=.04&&(to?.opacity||0)<=.04)continue;
  if(!from||!to||!nodeGeometryEqual(from,to))return false;
 }
 return JSON.stringify(a.layerLabelOffsets)===JSON.stringify(b.layerLabelOffsets);
}
export function interpolateScene(a:Scene,b:Scene,t:number):Scene{
 const tracks:Record<string,Track>={};
 for(const id of new Set([...Object.keys(a.tracks),...Object.keys(b.tracks)])){
  const existing=a.tracks[id]||b.tracks[id],owner=id.startsWith('branch:')?id.slice(7,id.lastIndexOf(':')):id.startsWith('preview:')?id.slice(8):'',fromParent=a.nodes[owner],toParent=b.nodes[owner];
  const from=a.tracks[id]||{...existing,cx:fromParent?.x??existing.cx,cy:fromParent?.y??existing.cy,rx:0,ry:0,opacity:0},to=b.tracks[id]||{...existing,cx:toParent?.x??existing.cx,cy:toParent?.y??existing.cy,rx:0,ry:0,opacity:0};
  if(from.opacity===to.opacity&&trackGeometryEqual(from,to)){tracks[id]=to;continue;}
  const collapsed=(parent:Point|undefined)=>{const p=parent||{x:existing.cx,y:existing.cy};return {start:p,bend:p,end:p}};
  const aCurve=from.curve&&a.tracks[id]?from.curve:collapsed(fromParent);
  const bCurve=to.curve&&b.tracks[id]?to.curve:collapsed(toParent);
  const curve=existing.curve?{start:mix(aCurve.start,bCurve.start,t),bend:mix(aCurve.bend,bCurve.bend,t),end:mix(aCurve.end,bCurve.end,t)}:undefined;
  tracks[id]={...to,cx:lerp(from.cx,to.cx,t),cy:lerp(from.cy,to.cy,t),rx:lerp(from.rx,to.rx,t),ry:lerp(from.ry,to.ry,t),roll:lerp(from.roll||0,to.roll||0,t),opacity:lerp(from.opacity,to.opacity,t),curve,fields:to.fields};
 }
 // Park the layer controls before stars move through their previous
 // locations. Restore them after the reverse motion has completed.
 // Jumping between two safe positions avoids sweeping a control over
 // intervening stars, and keeps the same readable, clickable SVG control.
 const offsets=a.focusKey===b.focusKey&&a.density===b.density&&
  !b.layerLabelOffsets&&t<1?a.layerLabelOffsets:b.layerLabelOffsets;
 const denseTransition=Object.values(tracks).some(track=>track.denseArc);
 const nodes:Record<string,Placement>={};for(const [key,to] of Object.entries(b.nodes)){let from=a.nodes[key]||{...to,r:0,opacity:0};
  // Hidden registry placeholders are never painted. Dense routes still use the
  // same animation for every visible world position and every entering node.
  if(denseTransition&&from.opacity===0&&to.opacity===0){nodes[key]=to;continue;}
  if(from.opacity<.04&&to.opacity>.04&&to.parentKey&&a.nodes[to.parentKey]){const host=a.nodes[to.parentKey];from={...from,x:host.x,y:host.y}}
  if(nodeGeometryEqual(from,to)&&(!to.trackId||!!a.tracks[to.trackId]&&!!b.tracks[to.trackId]&&trackGeometryEqual(a.tracks[to.trackId],b.tracks[to.trackId]))){nodes[key]=to;continue;}
  const tween={...to,x:lerp(from.x,to.x,t),y:lerp(from.y,to.y,t),r:lerp(from.r,to.r,t),opacity:lerp(from.opacity,to.opacity,t)};
  // A preview temporarily borrows space on the original band or branch.
  // Follow its curve on the way out and on restoration, including interruptions.
  if(a.focusKey===b.focusKey&&from.trackId&&from.trackId===to.trackId&&tracks[from.trackId]?.kind!=='preview'&&
   (a.density===b.density||tracks[from.trackId]?.denseArc)){
   const track=tracks[from.trackId];
   tween.parameter=track.denseArc?advanceAlongArc(track,from.parameter,to.parameter,t):lerp(from.parameter,to.parameter,t);
   Object.assign(tween,trackPoint(tracks[from.trackId],tween.parameter,lerp(from.normalOffset,to.normalOffset,t)));
  }
  nodes[key]=tween;}

 return {...b,tracks,nodes,layerLabelOffsets:offsets,pan:{x:lerp(a.pan.x,b.pan.x,t),y:lerp(a.pan.y,b.pan.y,t)}};
}
export function useSceneMotion(target:Scene,token:number,onDone:(token:number)=>void,instant=false){
 const [renderKeys,setRenderKeys]=useState(()=>new Set(Object.values(target.nodes).filter(p=>p.opacity>.04).map(p=>p.key)));
 const keySnapshot=useRef(renderKeys),completedToken=useRef<number|null>(null);
 const nodeRefs=useRef<Record<string,SVGGElement|null>>({}),trackRefs=useRef<Record<string,SVGPathElement|null>>({}),labelRefs=useRef<Record<string,SVGGElement|null>>({}),viewport=useRef<SVGGElement|null>(null),frame=useRef(target),request=useRef(0),callback=useRef(onDone);callback.current=onDone;
 const arcArt=useRef<Record<string,{micro?:SVGGElement|null;body?:SVGGElement|null;label?:SVGGElement|null}>>({});
 const painted=useRef(new WeakMap<SVGElement,Record<string,string>>());
 const attribute=(e:SVGElement|null|undefined,name:string,value:string)=>{
  if(!e)return;let previous=painted.current.get(e);if(!previous){previous={};painted.current.set(e,previous)}
  if(previous[name]!==value){e.setAttribute(name,value);previous[name]=value;}
 };
 const updateKeys=(keys:Set<string>)=>{
  const previous=keySnapshot.current;if(previous.size===keys.size&&[...keys].every(k=>previous.has(k)))return;
  keySnapshot.current=keys;setRenderKeys(keys);
 };
 const complete=(value:number)=>{if(completedToken.current!==value){completedToken.current=value;callback.current(value)}};
 const paint=(s:Scene,settled=false)=>{
  for(const [key,e] of Object.entries(nodeRefs.current)){
   const p=s.nodes[key];if(!e||!p)continue;
   attribute(e,'transform',`translate(${p.x} ${p.y}) scale(${p.r/100})`);attribute(e,'opacity',String(p.opacity));
   // Diagnostic coordinates are published at rest, not rewritten on every frame.
   const art=arcArt.current[key];
   if(art?.micro||art?.body||art?.label){
    const body=Math.max(0,Math.min(1,(p.r-8)/13));
    attribute(art.micro,'opacity',String(1-body));
    attribute(art.body,'opacity',String(body));
    attribute(art.label,'opacity',String(Math.max(0,Math.min(1,(p.r-26)/13))));
   }
   if(settled){attribute(e,'data-actual-x',String(p.x));attribute(e,'data-actual-y',String(p.y));attribute(e,'data-actual-radius',String(p.r));}
  }
  const paths=new Map<string,string>(),materials=new Map<string,ReturnType<typeof bandMaterialPaths>>();
  for(const [key,e] of Object.entries(trackRefs.current)){
   if(!e)continue;const split=key.lastIndexOf('|'),id=key.slice(0,split),part=key.slice(split+1).split('-')[0],t=s.tracks[id];
   if(!t||t.rx<.01){attribute(e,'opacity','0');continue;}
   const pathKey=id+'|'+part;
   let path=paths.get(pathKey);
   if(path===undefined){
    // Join the original 65-point halves, retaining the same sampling and
    // deformation. All material coats reuse this one path per frame.
    if(t.kind==='band'&&['envelope','feather','surface','full','glint'].includes(part)){
     let material=materials.get(id);if(!material){material=bandMaterialPaths(t);materials.set(id,material)}
     path=material[part==='full'?'surface':part as keyof ReturnType<typeof bandMaterialPaths>];
    }else path=t.kind==='band'&&part==='full'?trackPath(t,-180,0)+trackPath(t,0,180).replace(/^M/,'L')+'Z':trackPath(t,t.kind==='band'?(part==='back'?-180:0):t.start,t.kind==='band'?(part==='back'?0:180):t.end);
    paths.set(pathKey,path);
   }
   attribute(e,'d',path);
   attribute(e,'opacity',String(t.opacity));
  }
  for(const {id,x,y} of layerLabels(s)){
   const e=labelRefs.current[id],value=`translate(${x} ${y})`;
   // Labels also have a declarative initial transform; check the actual element.
   if(e&&e.getAttribute('transform')!==value)e.setAttribute('transform',value);
  }
  attribute(viewport.current,'transform',`translate(${s.pan.x} ${s.pan.y})`);
 };
 useLayoutEffect(()=>{
  cancelAnimationFrame(request.current);const from=frame.current;
  const finalKeys=new Set(Object.values(target.nodes).filter(p=>p.opacity>.04).map(p=>p.key));
  if(instant||visuallyEqual(from,target)){
   frame.current=target;paint(target,true);updateKeys(finalKeys);attribute(viewport.current,'data-moving','false');complete(token);
   return;
  }
  updateKeys(new Set([...Object.values(from.nodes),...Object.values(target.nodes)].filter(p=>p.opacity>.04).map(p=>p.key)));
  const advance=from.focusKey===target.focusKey&&from.arcBrowse&&target.arcBrowse&&from.arcBrowse.offset!==target.arcBrowse.offset;
  const start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?130:advance?arcAdvanceMs:460;
  attribute(viewport.current,'data-moving','true');
  const step=(now:number)=>{
   const u=Math.max(0,Math.min(1,(now-start)/duration)),t=u*u*u*(10+u*(-15+u*6));
   if(u<1){const scene=interpolateScene(from,target,t);frame.current=scene;paint(scene);request.current=requestAnimationFrame(step);}
   else{frame.current=target;paint(target,true);updateKeys(finalKeys);attribute(viewport.current,'data-moving','false');complete(token);}
  };step(start);
 return()=>cancelAnimationFrame(request.current);
 },[target,token,instant]);
 return {nodeRefs,trackRefs,labelRefs,arcArt,viewport,current:frame,renderKeys};
}
