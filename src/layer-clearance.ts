import type {Placement,Point,Track} from './layout';
import {hitsRect,type Rect} from './scene-frame';

type Disk = Point & {r:number};
type LayerLabel = Point & {id:string};

const halfWidth=58,halfHeight=19,axisHalfWidth=halfWidth-halfHeight;
const boxAt=(p:Point):Rect=>({left:p.x-halfWidth,right:p.x+halfWidth,top:p.y-halfHeight,bottom:p.y+halfHeight});
const axisAt=(p:Point):Rect=>({left:p.x-axisHalfWidth,right:p.x+axisHalfWidth,top:p.y,bottom:p.y});
function rectGap(a:Rect,b:Rect){
 return Math.hypot(Math.max(0,a.left-b.right,b.left-a.right),Math.max(0,a.top-b.bottom,b.top-a.bottom));
}
function touchesLabel(text:Rect,p:Point){
 return rectGap(text,axisAt(p))<halfHeight;
}

export function placeLayerLabels(options:{
 labels:LayerLabel[];bounds:Rect;controls:Rect[];disks:Disk[];text:Rect[];
 neighbors:Placement[];moved:Placement[];tracks:Record<string,Track>;
 point:(track:Track,angle:number,offset:number)=>Point;
}):{offsets:Record<string,Point>;blocked:string[]}{
 const {labels,bounds,controls,disks,text,neighbors,moved,tracks,point}=options;
 if(!labels.length)return {offsets:{},blocked:[]};
 const ballPaths=[...disks],originals=new Map(neighbors.map(n=>[n.key,n]));
 for(const end of moved){
  const start=originals.get(end.key)!;
  const track=tracks[start.trackId!];
  const angle=end.parameter-start.parameter;
  const rate=Math.max(track.rx,track.ry)+Math.abs(start.normalOffset)*Math.max(track.rx/track.ry,track.ry/track.rx);
  const steps=Math.max(1,Math.ceil(Math.abs(angle)*Math.PI/180*rate/8));
  // Intermediate spheres padded by half a sampling interval. A parked
  // label clears the segment throughout the later orbital animation.
  for(let i=0;i<=steps;i++){
   const position=point(track,start.parameter+angle*i/steps,start.normalOffset);
   ballPaths.push({...position,r:start.r+4});
  }
 }
 const offsets:Record<string,Point>={},blocked:string[]=[];
 const occupied=new Map(labels.map(label=>[label.id,label as Point]));
 const intersectsContent=(p:Point)=>ballPaths.some(d=>hitsRect(d,d.r+halfHeight,axisAt(p)))||
  text.some(label=>touchesLabel(label,p));
 function allowed(label:LayerLabel,p:Point){
  const box=boxAt(p);
  return box.left>=bounds.left&&box.right<=bounds.right&&box.top>=bounds.top&&box.bottom<=bounds.bottom&&
   !controls.some(control=>rectGap(box,control)===0)&&!intersectsContent(p)&&
   ![...occupied].some(([id,other])=>id!==label.id&&rectGap(box,boxAt(other))<5);
 }
 for(const label of labels){
  if(!intersectsContent(label))continue;
  let target:Point|undefined;
  // Prefer short, readable shifts along the horizontal row or perpendicular
  // to it. The eight alternatives at a distance are never combined.
  for(let distance=4;distance<=Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)&&!target;distance+=4){
   target=[[-1,0],[1,0],[0,1],[0,-1],[-.707,.707],[.707,.707],[-.707,-.707],[.707,-.707]]
    .map(([x,y])=>({x:label.x+x*distance,y:label.y+y*distance})).find(p=>allowed(label,p));
  }
  if(!target){blocked.push(label.id);continue}
  occupied.set(label.id,target);
  offsets[label.id]={x:target.x-label.x,y:target.y-label.y};
 }
 return {offsets,blocked};
}
