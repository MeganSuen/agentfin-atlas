import {sceneFrame,type Rect} from './scene-frame';
import {applyPreview} from './preview';
import {packDenseArc} from './dense-arcs';
import {layoutOverviewOnBands} from './overview';
import {keyOf,ref,type ObjectRef,type Scope} from './schema';import {ROOT,APP,OPC,type Queries} from './store';import type {View} from './navigation';
export type Point={x:number;y:number};
export type OverviewHud={statistics?:Rect;defaultAssistant?:Rect;previewPanels?:Rect[]};
export type Field={cx:number;cy:number;rx:number;ry:number;protectLabels:boolean};
export type DetailCurve={start:Point;bend:Point;end:Point};
export type Track={id:string;kind:'band'|'branch'|'preview';cx:number;cy:number;rx:number;ry:number;layer:string;width:number;opacity:number;start:number;end:number;polar?:boolean;roll?:number;denseArc?:boolean;curve?:DetailCurve;fields:Field[]};
export type Placement={key:string;ref:ObjectRef;x:number;y:number;r:number;opacity:number;label:boolean;interactive:boolean;role:string;layer:string;parentKey:string|null;trackId:string|null;parameter:number;normalOffset:number;z:number};
export type Bubble={hostKey:string;cx:number;cy:number;rx:number;ry:number;members:string[];more:boolean;formalCount:number;fixtureCount:number;theta0:number;opcKey:string|null;origin:Point;contentRadius:number;childRadius:number;morePoint:Point|null;neighborMoves:{key:string;from:Point;to:Point;distance:number;ownDiameter:number}[];unresolvedCollisions:string[]};
export type Scene={activeBranchKey:string|null;nodes:Record<string,Placement>;tracks:Record<string,Track>;bubble:Bubble|null;layerLabelOffsets?:Record<string,Point>;focusKey:string;density:number;arcBrowse?:{offset:number;last:number;radius:number;visible:number};pan:Point;formalCount:number;fixtureCount:number;formalMaxDensity:number;activeMaxDensity:number;highlightKeys:string[];previewStatus:string;previewFailure?:{reason:string;objects:string[];radius:number;contentRadius:number;orbit?:{id:string;start:number;end:number;farthest:number;required:number}};references:{objectKey:string;containerKey:string|null}[];dataVersion:string;viewportVersion:string};
export const CORE={x:245,y:390},GALAXY={x:810,y:504};
// Internal, independently reversible art-direction setting. No DOM transform:
// projected centers, sampled paths, labels and collision tests share trackPoint.
export const OVERVIEW_ROLL_DEGREES=-7;
const rollCache=new Map<number,[number,number]>();
function rollPoint(t:Track,dx:number,dy:number):Point{
 if(!t.roll)return {x:t.cx+dx,y:t.cy+dy};let rotation=rollCache.get(t.roll);
 if(!rotation){const a=t.roll*Math.PI/180;rotation=[Math.cos(a),Math.sin(a)];if(rollCache.size>=64)rollCache.delete(rollCache.keys().next().value!);rollCache.set(t.roll,rotation)}
 const [c,s]=rotation;return {x:t.cx+dx*c-dy*s,y:t.cy+dx*s+dy*c};
}
const radii:Record<string,[number,number]>={support:[748,310],foundation:[618,260],development:[490,210],operation:[355,153],application:[220,125]};
function deform(p:Point,f:Field){const dx=p.x-f.cx,dy=p.y-f.cy,n=Math.hypot(dx/f.rx,dy/f.ry);if(n>=1)return p;const factor=f.protectLabels&&p.x<640?Math.min(1,Math.max(0,(Math.abs(p.y-GALAXY.y)-15)/45)):1,k=1/Math.max(.001,n);return {x:p.x+(dx||1)*(k-1)*factor,y:p.y+dy*(k-1)*factor}}
export function trackPoint(t:Track,parameter:number,normalOffset=0):Point{
 if(t.curve){
  const {start,bend,end}=t.curve,u=(parameter-t.start)/(t.end-t.start),v=1-u;
  return {x:v*v*start.x+2*u*v*bend.x+u*u*end.x,y:v*v*start.y+2*u*v*bend.y+u*u*end.y};
 }
 // An interrupted transition can sample a newly collapsed orbit at radius 0.
 // Its exact geometric position is the center, not an undefined normal vector.
 if(Math.abs(t.rx)<1e-9&&Math.abs(t.ry)<1e-9)return {x:t.cx,y:t.cy};
const a=parameter*Math.PI/180,c=Math.cos(a),s=Math.sin(a),d=t.polar?1/Math.hypot(c/t.rx,s/t.ry):1;
 let dx=t.polar?d*c:t.rx*c,dy=t.polar?d*s:t.ry*s;
 // Most placements and every path sample have zero normal displacement.
 // Avoid a normal-vector hypot and two temporary points in that hot path.
 if(normalOffset){const nx=c/t.rx,ny=s/t.ry,length=Math.hypot(nx,ny)||1;dx+=normalOffset*nx/length;dy+=normalOffset*ny/length}
 let p=rollPoint(t,dx,dy);for(const f of t.fields)p=deform(p,f);return p}

const pathCache=new WeakMap<Track,{signature:string;paths:Map<string,string>}>();
export function trackPath(t:Track,start=t.start,end=t.end,offset=0){
 // Include all geometric inputs so even an explicitly edited track invalidates.
 const signature=JSON.stringify([t.cx,t.cy,t.rx,t.ry,t.polar,t.roll,t.start,t.end,t.curve,t.fields]);
 let cache=pathCache.get(t);if(!cache||cache.signature!==signature){cache={signature,paths:new Map()};pathCache.set(t,cache)}
 const key=start+'|'+end+'|'+offset,cached=cache.paths.get(key);if(cached!==undefined)return cached;
 const value=Array.from({length:65},(_,i)=>{const p=trackPoint(t,start+(end-start)*i/64,offset);return (i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)}).join('');
 if(cache.paths.size>=8)cache.paths.delete(cache.paths.keys().next().value!);
 cache.paths.set(key,value);return value;
}
export function geometryError(s:Scene){return Math.max(0,...Object.values(s.nodes).filter(p=>p.trackId&&p.opacity>.04).map(p=>{const q=trackPoint(s.tracks[p.trackId!],p.parameter,p.normalOffset);return Math.hypot(q.x-p.x,q.y-p.y)}))}
export function layerLabels(s:Scene){return Object.values(s.tracks).filter(t=>t.kind==='band').map(t=>{const p=trackPoint(t,180),delta=s.layerLabelOffsets?.[t.layer];return {id:t.layer,x:p.x+(delta?.x||0),y:p.y+(delta?.y||0)}})}
export function buildScene(view:View,q:Queries,scope:Scope,previewKey='',viewportVersion='1600x900',controls:Rect[]=[],hud:OverviewHud={}):Scene{
 scope={...scope,audience:view.audience};
 const current=q.resolveDisplaySet(view.focus,scope),scene:Scene={activeBranchKey:view.activeBranchKey,nodes:{},tracks:{},bubble:null,focusKey:keyOf(view.focus),density:view.density,pan:view.pan,formalCount:current.formalCount,fixtureCount:current.fixtureCount,formalMaxDensity:q.maxDensity(view.focus,{...scope,fixtures:false}),activeMaxDensity:q.maxDensity(view.focus,scope),highlightKeys:[],previewStatus:'none',references:[],dataVersion:q.store.data_version,viewportVersion};
 const home=view.focus.kind==='root',priority:Record<string,number>={hidden:0,context:1,micro:2,anchor:3,detail:4,direct:5,preview:6,focus:7,entry:8};
 const track=(id:string,kind:Track['kind'],origin:Point,rx:number,ry:number,layer:string,width:number,opacity:number,start=-180,end=180,polar=false):Track=>scene.tracks[id]={id,kind,cx:origin.x,cy:origin.y,rx,ry,layer,width,opacity,start,end,polar,fields:[]};
 const put=(r:ObjectRef,p:Point|Track,radius:number,role:string,parentKey:string|null=null,t:Track|null=null,parameter=0,normalOffset=0,label=true,opacity=1)=>{const k=keyOf(r),previous=scene.nodes[k];if(previous&&priority[previous.role]>=priority[role]){const incomingPreferred=parentKey===keyOf(view.entry.ref)&&previous.parentKey!==parentKey;if(!incomingPreferred){if(previous.parentKey!==parentKey&&r.kind==='business')scene.references.push({objectKey:k,containerKey:parentKey});return previous}}const pos=t?trackPoint(t,parameter,normalOffset):('x' in p?{x:p.x,y:p.y}:{x:p.cx,y:p.cy}),object=q.object(r)!;return scene.nodes[k]={key:k,ref:r,...pos,r:radius,opacity,label,role,layer:t?.kind==='band'?t.layer:object.layer,parentKey,trackId:t?.id||null,parameter,normalOffset,interactive:role!=='hidden'&&role!=='context'&&role!=='micro'&&radius>=18,z:priority[role]*1000+pos.y}};
 const labelSafe=(p:Point,r:number)=>Object.values(radii).every(([rx])=>{const x=810-rx;return !(p.x+r>x-64&&p.x-r<x+64&&Math.abs(p.y-466)<r+30)});
 const occupied=()=>Object.values(scene.nodes).filter(p=>p.opacity>.4&&p.r>20);
 const free=(p:Point,r:number,ignore:string[]=[],_reserve=true)=>p.x>r+8&&p.x<1590-r&&p.y>162+r&&p.y<818-r&&!occupied().some(o=>!ignore.includes(o.key)&&Math.hypot(p.x-o.x,p.y-o.y)<r+o.r+(r===40?18:8));
 const angles:Record<string,number>={},rootMembers=q.resolveDisplaySet(ROOT,{fixtures:false}).members;
 const desired:Record<string,number[]>={support:[-138,35],foundation:[-95,145],development:[-150,-55,70],operation:[-135,-30,80]};
 for(const l of q.store.layers){const [rx,ry]=radii[l.id],origin=home?GALAXY:{x:215,y:515},t=track('band:'+l.id,'band',origin,rx*(home?1:1.23),ry*(home?1:1.03),l.id,38,home?1:.22);t.roll=home?OVERVIEW_ROLL_DEGREES:0;const entries=rootMembers.filter(r=>r.id!==APP.id&&q.object(r)?.layer===l.id);
  if(!home)entries.forEach((r,i)=>{const target=desired[l.id]?.[i]??(-140+i*70),candidates=Array.from({length:180},(_,j)=>-178+j*2).sort((a,b)=>Math.abs(a-target)-Math.abs(b-target));const angle=candidates.find(a=>{const p=trackPoint(t,a);return !home||free(p,50)&&labelSafe(p,50)&&Math.hypot(p.x-810,p.y-466)>200})??target;angles[keyOf(r)]=angle;put(r,t,home?(view.density?28:51):29,home?(view.density?'anchor':'direct'):'context',keyOf(ROOT),t,angle,0,home,home?1:.24)})
 }
 const satellite=(app:Placement)=>put(OPC,{x:app.x+app.r*1.02,y:app.y+app.r*.25},app.r*.34,
  app.role==='context'?'context':'entry',app.key,null,0,0,app.label,app.opacity);
 if(home){const app=put(APP,GALAXY,132,'focus',keyOf(ROOT));satellite(app);}
 // Children cluster along their real parent's existing industrial band; never a semantic GROUP.
 if(home)layoutOverviewOnBands(view,q,scope,scene.tracks,scene.nodes,viewportVersion,trackPoint,put,hud.statistics?[hud.statistics]:[],hud.defaultAssistant||null);
 // Deterministic finite fan packing. Failed placement is reported, never drawn at an occupied fallback.
 const family=(parent:ObjectRef,members:ObjectRef[])=>{
  const host=scene.nodes[keyOf(parent)];if(!host||!members.length)return;
  const radius=view.density===2?40:54;
  // Select ONE real trajectory for a small sibling set, then place the whole group.
  if(members.length<=6){
   let solution:{t:Track;points:{r:ObjectRef;a:number;p:Point}[]} | undefined;
   const expandable=members.some(r=>q.resolveDisplaySet(r,scope).canPreview);
   // Arc length spaces the whole sibling set. Only one host's preview is budgeted
   // at a time; reducing the vertical ratio uses the right-hand canvas before
   // increasing distance from the parent. This never changes overview bands.
   for(let rx=230;rx<=750&&!solution;rx+=20){
    const ry=Math.min(rx*.78,members.some(r=>q.resolveDisplaySet(r,scope).members.length>6)?250:275),start=5,end=78;
    const t:Track={id:'branch:'+keyOf(parent)+':'+'direct:siblings',kind:'branch',cx:host.x,cy:host.y,rx,ry,layer:q.object(parent)!.layer,width:18,opacity:.6,start:expandable?-18:start,end:expandable?89:end,fields:[]};
    const samples=Array.from({length:181},(_,i)=>{const a=start+(end-start)*i/180;return {a,p:trackPoint(t,a),length:0}});
    for(let i=1;i<samples.length;i++)samples[i].length=samples[i-1].length+Math.hypot(samples[i].p.x-samples[i-1].p.x,samples[i].p.y-samples[i-1].p.y);
    const points=members.map((r,i)=>{const target=samples[samples.length-1].length*(members.length===1?.4:i/(members.length-1)),c=samples.find(c=>c.length>=target)!;return {r,a:c.a,p:c.p}});
    if(points.some(c=>c.p.x<=host.x+radius+45||!free(c.p,radius)))continue;
    if(points.some((a,i)=>points.slice(i+1).some(b=>Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y)<radius*2+(expandable?52:16))))continue;
    // Individual clipping budget, not simultaneous empty envelopes.
    if(points.some(c=>{const n=q.resolveDisplaySet(c.r,scope).members.length;if(!n)return false;const cr=40,R=Math.max(radius+cr+12,n>1?(cr*2+12)/(2*Math.sin(Math.PI/Math.min(6,n))):0),extent=R+cr+9+(n>6?38:0);return (n>2&&Math.hypot(c.p.x-host.x,c.p.y-host.y)<host.r+R+cr+7)||c.p.y-extent<145||c.p.y+extent>835||c.p.x-extent<12}))continue;
    solution={t,points};
   }
   if(!solution)throw Error('Sibling arc capacity exhausted '+keyOf(parent));
   scene.tracks[solution.t.id]=solution.t;
   for(const c of solution.points)put(c.r,solution.t,radius,'direct',keyOf(parent),solution.t,c.a,0,true,.96);
  }
 };

 if(!home){
  view.path.slice(1,-1).forEach((r,i)=>{if(!q.object(r))return;put(r,{x:64,y:395+i*96},24,'context',null,null,0,0,false,.15)});
  put(view.focus,CORE,106,'focus');
  const app=scene.nodes[keyOf(APP)];
  if(view.audience==='all'&&app)satellite(app);
  if(current.members.length>6){
   const host=scene.nodes[scene.focusKey];
   const frame=sceneFrame(viewportVersion,false);
   const {track:arc,slots,browse}=packDenseArc(host,current.members,q,scope,view.density,view.arcOffset??0,viewportVersion,frame.bounds,trackPoint,controls.map(frame.toWorld));
   scene.tracks[arc.id]=arc;
   scene.arcBrowse=browse;
   for(const slot of slots)put(slot.ref,arc,slot.radius,slot.label?'direct':'micro',host.key,arc,slot.angle,0,slot.label,slot.label?.96:.72);
  }
  else if(view.density===0){const t=track('branch:'+scene.focusKey+':collapsed','branch',CORE,155,106,q.object(view.focus)!.layer,15,.2,0,84);current.members.forEach((m,i)=>put(m,t,7,'micro',scene.focusKey,t,8+i*68/Math.max(1,current.members.length-1),0,false,.6))}
  else family(view.focus,current.members);
 }
 // Review-only structural overlay: the formal registry and containment remain unchanged.
 if(previewKey){const host=scene.nodes[previewKey],set=host?q.resolveDisplaySet(host.ref,scope):null;
  if(host&&set?.members.length){
   applyPreview(scene,previewKey,q,scope,trackPoint,put,controls,hud.previewPanels);

  }
 }
 const all=[...q.registry(),...(scope.fixtures?q.store.testOverlay.map(f=>ref('test_fixture',f.id)):[])];
 const anchor=(r:ObjectRef):string|null=>r.kind==='classification'?keyOf(q.store.classifications[r.id].parent_id===ROOT.id?ROOT:ref('classification',q.store.classifications[r.id].parent_id)):r.kind==='business'?keyOf(ref('classification',q.store.businesses[r.id].primary_container_id!)):r.kind==='community'?keyOf(ref('classification',q.store.communities[r.id].directory_mount_id)):r.kind==='test_fixture'?keyOf(q.store.testOverlay.find(f=>f.id===r.id)!.host_ref):null;
 for(const r of all)if(!scene.nodes[keyOf(r)]){let p=anchor(r),a=p?scene.nodes[p]:null;for(let i=0;!a&&p&&i<8;i++){const raw=all.find(x=>keyOf(x)===p);p=raw?anchor(raw):null;a=p?scene.nodes[p]:null}put(r,a||GALAXY,.8,'hidden',anchor(r),null,0,0,false,0)}
 return scene;
}
