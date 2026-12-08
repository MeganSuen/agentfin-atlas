import test from 'node:test';
import assert from 'node:assert/strict';
import {queries as q,ref} from '../src/engine';
import {buildScene,trackPath,trackPoint,geometryError,type Track} from '../src/layout';
import {sceneFrame,hitsRect} from '../src/scene-frame';
import {interpolateScene} from '../src/motion';
import {initialState,navigate} from '../src/navigation';
import {labelLayout} from '../src/label-layout';

test('缓存轨道路径在几何或曲线变化后失效，采样点不变',()=>{
  const track:Track={id:'sample',kind:'band',cx:10,cy:20,rx:100,ry:50,layer:'support',width:4,opacity:1,start:0,end:180,fields:[]};
  const first=trackPath(track);assert.ok(first.startsWith('M110.00 20.00'));
  assert.equal(trackPath(track),first);
  track.cx=30;assert.notEqual(trackPath(track),first);assert.ok(trackPath(track).startsWith('M130.00 20.00'));
  track.curve={start:{x:0,y:0},bend:{x:40,y:80},end:{x:100,y:20}};
  assert.ok(trackPath(track).startsWith('M0.00 0.00'));
  track.curve.start.x=5;assert.ok(trackPath(track).startsWith('M5.00 0.00'));
});
test('中断转场中的零半径轨道保持有限的中心坐标',()=>{
  const track:Track={id:'collapsed',kind:'branch',cx:120,cy:300,rx:0,ry:0,layer:'support',width:4,opacity:0,start:0,end:180,fields:[]};
  for(const polar of [false,true])for(const angle of [0,45,90,180]){
    track.polar=polar;assert.deepEqual(trackPoint(track,angle),{x:120,y:300});
  }
  assert.ok(!/NaN|Infinity/.test(trackPath(track)));
});
test('缩放和中断后的插值保留轨道关系及返回位置',()=>{
  const state=initialState(),scope={fixtures:false},a=buildScene(state.view,q,scope);
  const next=navigate(state,{type:'ZOOM',direction:1},q),b=buildScene(next.view,q,scope);
  const middle=interpolateScene(a,b,.4),interrupted=interpolateScene(middle,a,1);
  for(const [key,p] of Object.entries(a.nodes)){
    const restored=interrupted.nodes[key];assert.ok(restored,key);
    assert.ok(Math.hypot(p.x-restored.x,p.y-restored.y)<1e-6,key);
    if(restored.trackId&&restored.opacity>.04){const onTrack=trackPoint(interrupted.tracks[restored.trackId],restored.parameter,restored.normalOffset);assert.ok(Math.hypot(onTrack.x-restored.x,onTrack.y-restored.y)<1e-6,key)}
  }
  assert.ok(Object.values(middle.nodes).every(p=>Number.isFinite(p.x+p.y+p.r)));
});
test('标签缓存区分半径，已结束的动画不会额外更新导航状态',()=>{
  const target=ref('classification','V3-APPLICATION'),small=labelLayout(q,target,40),large=labelLayout(q,target,123);
  assert.ok(large.extent>small.extent);assert.deepEqual(labelLayout(q,target,40),small);
  const state=initialState();assert.equal(navigate(state,{type:'MOTION_DONE',token:state.transition},q),state);
});

test('斜向星带的路径、法向偏移和缓存使用同一个等距投影',()=>{
 const t:Track={id:'tilted',kind:'band',cx:810,cy:466,rx:618,ry:260,layer:'foundation',width:38,opacity:1,start:-180,end:180,roll:-7,fields:[]};
 for(const parameter of [-180,-90,-35,0,65,145,180])for(const offset of [0,6,-6]){
  const plain=trackPoint({...t,roll:0},parameter,offset),a=-7*Math.PI/180,x=plain.x-t.cx,y=plain.y-t.cy,actual=trackPoint(t,parameter,offset);
  assert.ok(Math.abs(actual.x-(t.cx+x*Math.cos(a)-y*Math.sin(a)))<1e-8);
  assert.ok(Math.abs(actual.y-(t.cy+x*Math.sin(a)+y*Math.cos(a)))<1e-8);
  assert.ok(Math.abs(Math.hypot(actual.x-t.cx,actual.y-t.cy)-Math.hypot(x,y))<1e-8);
 }
 const first=trackPath(t);t.roll=-9;assert.notEqual(trackPath(t),first);t.roll=-7;assert.equal(trackPath(t),first);
});

test('角度插值与中断返回保持真实节点在投影后的星带上',()=>{
 const a=buildScene(initialState().view,q,{fixtures:false}),b=structuredClone(a);
 for(const t of Object.values(b.tracks))if(t.kind==='band')t.roll=(t.roll||0)-3;
 for(const p of Object.values(b.nodes))if(p.trackId)Object.assign(p,trackPoint(b.tracks[p.trackId],p.parameter,p.normalOffset));
 for(const u of [0,.2,.5,.8,1]){const s=interpolateScene(a,b,u);assert.ok(geometryError(s)<1e-6);assert.ok(Object.values(s.nodes).every(p=>Number.isFinite(p.x+p.y+p.r)))}
 const restored=interpolateScene(interpolateScene(a,b,.4),a,1);assert.ok(geometryError(restored)<1e-6);
 for(const [key,p]of Object.entries(a.nodes))assert.ok(Math.hypot(restored.nodes[key].x-p.x,restored.nodes[key].y-p.y)<1e-6);
});

test('固定统计的真实CSS边界只触发同轨局部避让，不改变对象集合',()=>{
 const view=initialState().view,stats={left:25,right:314,top:145,bottom:201};
 for(const viewport of ['1366x700','1366x768','1440x900','1600x900','1920x1080']){
  const a=buildScene(view,q,{fixtures:false},'',viewport),b=buildScene(view,q,{fixtures:false},'',viewport,[],{statistics:stats}),frame=sceneFrame(viewport,true),box=frame.toWorld(stats);
  assert.deepEqual(Object.keys(a.nodes),Object.keys(b.nodes));assert.ok(geometryError(b)<1e-6);
  for(const p of Object.values(b.nodes).filter(p=>p.interactive&&p.opacity>.4))assert.equal(hitsRect(p,p.r+11.9/frame.scale,box),false);
 }
});

test('六处语义断行保留全名和共享的安全文字占位，不改变字号',()=>{
 const pairs:Record<string,string[]>={
  'V3-DEV-KNOW':['知识与','记忆'],'V3-BASE-DATA':['模型与','数据'],
  'V3-DEV-FRAME':['框架与','编排'],'V3-DEV-TOOLS':['工具与','质量'],
  'V3-OP-TRADE':['交易与','结算'],'V3-OP-DELIVERY':['项目与','内容'],
 };
 for(const [id,lines]of Object.entries(pairs))for(const radius of [32,40,51,123]){
  const r=ref('classification',id),layout=labelLayout(q,r,radius);
  assert.deepEqual(layout.lines,lines,id);assert.equal(layout.lines.join(''),q.object(r)!.name);
  assert.equal(layout.fontSize,radius<45?43:radius<70?32:27);
  assert.equal(layout.boxes.length,layout.lines.length);assert.ok(layout.extent>=radius);
  assert.ok(layout.boxes.every(b=>b.left<0&&b.right>0&&b.top<b.bottom));
  // The four-column cell stays stable when 4+1 is typeset as 3+2. All six
  // labels share the same rendered and collision layout, including small balls.
  assert.equal(layout.boxes[0].right,layout.boxes[1].right);
 }
});

test('带面轮廓沿真实法向形成，中心路径与反光短弧不另造几何',async()=>{
 const {bandMaterialPaths,BAND_FACE_RATIO,BAND_FEATHER_RATIO}=await import('../src/band-material');
 const t:Track={id:'material-spec',kind:'band',cx:810,cy:466,rx:618,ry:260,layer:'foundation',width:38,opacity:1,start:-180,end:180,roll:-7,fields:[]},p=bandMaterialPaths(t);
 const parse=(s:string)=>[...s.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])}));
 for(const [path,ratio]of [[p.envelope,1]] as const){
  const points=parse(path);assert.equal(points.length,258);assert.equal((path.match(/Z/g)||[]).length,2);
  for(let i=0;i<=128;i++){const a=-180+i*360/128,out=trackPoint(t,a,t.width*ratio/2),inside=trackPoint(t,a,-t.width*ratio/2);assert.ok(Math.hypot(points[i].x-out.x,points[i].y-out.y)<.008);assert.ok(Math.hypot(points[257-i].x-inside.x,points[257-i].y-inside.y)<.008)}
 }
 const center=trackPath(t,-180,0)+trackPath(t,0,180).replace(/^M/,'L')+'Z';
 assert.equal(p.feather,center);assert.equal(p.surface,center);
 assert.ok(BAND_FACE_RATIO<BAND_FEATHER_RATIO&&BAND_FEATHER_RATIO<1);
 const reflected=parse(p.glint),envelope=parse(p.envelope),start=envelope.findIndex(p=>p.x===reflected[0].x&&p.y===reflected[0].y);
 assert.ok(start>=0&&start+reflected.length<=129);
 assert.ok(reflected.length>1&&reflected.length/129<.15);
 assert.deepEqual(reflected,envelope.slice(start,start+reflected.length));
});
test('带面几何缓存忽略透明度，响应宽度、倾斜和变形变化',async()=>{
 const {bandMaterialPaths}=await import('../src/band-material');
 const t:Track={id:'material-cache',kind:'band',cx:810,cy:466,rx:490,ry:210,layer:'development',width:38,opacity:1,start:-180,end:180,roll:-7,fields:[]};
 const a=bandMaterialPaths(t);t.opacity=.22;assert.equal(bandMaterialPaths(t),a);
 for(const mutate of [()=>t.width=40,()=>t.roll=-6,()=>t.fields=[{cx:350,cy:420,rx:190,ry:170,protectLabels:false}]]){const before=bandMaterialPaths(t);mutate();assert.notEqual(bandMaterialPaths(t),before)}
 t.rx=t.ry=0;assert.ok(Object.values(bandMaterialPaths(t)).every(d=>!/(?:NaN|Infinity)/.test(d)));
 assert.throws(()=>bandMaterialPaths({...t,kind:'branch'}));
});

test('密集下钻逐个推进，真实业务和插值都留在同一条轨道',()=>{
 const scope={fixtures:false};
 for(const id of ['POLICY-SCENE-MANUFACTURING']){
  const focus=ref('classification',id);
  const members=q.resolveDisplaySet(focus,scope).members;
  let state=navigate(initialState(),{type:'ENTER',ref:focus},q);
  let scene=buildScene(state.view,q,scope,'','1366x768');
  const parent=scene.nodes['classification:'+id];
  const siblings=Object.values(scene.tracks).find(t=>t.denseArc)!;
  const visible=(s:typeof scene)=>Object.values(s.nodes).filter(p=>p.trackId===siblings.id&&p.interactive).map(p=>p.ref.id);
  const seen=new Set(visible(scene));
  assert.ok(scene.arcBrowse!.visible>7);
  const last=scene.arcBrowse!.last;
  for(let offset=1;offset<=last;offset++){
   state=navigate(state,{type:'ZOOM',direction:1},q);
   const next=buildScene(state.view,q,scope,'','1366x768');
   assert.equal(next.arcBrowse?.offset,offset);
   assert.deepEqual(visible(next),members.slice(offset,offset+next.arcBrowse!.visible).map(r=>r.id));
   assert.equal(next.arcBrowse!.last,last);
   assert.equal(next.tracks[siblings.id],siblings);
   assert.deepEqual(next.nodes[parent.key],parent);
   const halfway=interpolateScene(scene,next,.5);
   assert.ok(geometryError(halfway)<1e-6);
   const placed=Object.values(halfway.nodes).filter(p=>p.trackId===siblings.id).sort((a,b)=>a.parameter-b.parameter);
   assert.equal(placed.length,members.length);
   for(let i=1;i<placed.length;i++){
    const p=placed[i-1],n=placed[i];
    assert.ok(Math.hypot(p.x-n.x,p.y-n.y)>p.r+n.r);
   }
   for(const item of visible(next))seen.add(item);
   scene=next;
  }
  assert.equal(seen.size,members.length);
  assert.equal(navigate(state,{type:'ZOOM',direction:1},q),state);
  while(state.view.arcOffset)state=navigate(state,{type:'ZOOM',direction:-1},q);
  assert.equal(state.view.density,1);
  assert.equal(navigate(state,{type:'ZOOM',direction:-1},q).view.density,0);
 }
});

test('同一星带按实际控件占位减少正常球，球径和末尾导航同步',()=>{
 const scope={fixtures:false},viewport='1366x768';
 const focus=ref('classification','POLICY-SCENE-MANUFACTURING');
 const start=navigate(initialState(),{type:'ENTER',ref:focus},q);
 const clear=buildScene(start.view,q,scope,'',viewport);
 const controls=[{left:860,top:286,right:1020,bottom:458}];
 const constrained=buildScene(start.view,q,scope,'',viewport,controls);
 assert.ok(constrained.arcBrowse!.visible<clear.arcBrowse!.visible);
 assert.equal(constrained.arcBrowse!.radius,clear.arcBrowse!.radius);
 assert.deepEqual(constrained.tracks,clear.tracks);

 const fixed=sceneFrame(viewport,false).toWorld(controls[0]);
 assert.ok(Object.values(constrained.nodes).filter(p=>p.parentKey===constrained.focusKey&&p.label)
   .every(p=>!hitsRect(p,p.r,fixed)));
 const last=constrained.arcBrowse!.last;
 const end={...start,view:{...start.view,arcOffset:last}};
 const scene=buildScene(end.view,q,scope,'',viewport,controls);
 assert.equal(scene.arcBrowse!.visible,scene.formalCount-last);
 assert.equal(navigate(end,{type:'ZOOM',direction:1,formalScene:scene,viewportVersion:viewport},q),end);
});
