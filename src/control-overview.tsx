import React,{useLayoutEffect,useMemo,useRef,useState} from 'react';
import {data} from './engine';
import type {Action} from './navigation';
import {initialDiscoveryFilter,queryDiscovery} from './discovery-model';
import {controlMetrics as metrics,discoveryIndex,useLocalDate} from './research-index';
import {provinceHighlights} from './overview-metrics';
import {Glyph} from './art';

type Point={x:number;y:number};
type FloatId='enterprise'|'assistant';
type Positions=Partial<Record<FloatId,Point>>;

function FloatingWindow({id,title,entry,onOpen,position,onMove,children}:{
 id:FloatId;title:string;entry?:string;onOpen?:()=>void;
 position?:Point;onMove:(p:Point)=>void;children:React.ReactNode
}){
 const ref=useRef<HTMLElement>(null),drag=useRef<{start:Point;position:Point}|null>(null);
 const pending=useRef<Point|null>(null),raf=useRef(0),guides=useRef<DOMRect>();
 const constrain=(p:Point)=>{
  const e=ref.current!;
  const width=e.offsetWidth,height=e.offsetHeight;
  const limit=(x:number,y:number)=>({
   x:Math.max(8,Math.min(innerWidth-width-8,x)),y:Math.max(8,Math.min(innerHeight-height-8,y))
  });
  const next=limit(p.x,p.y),guide=guides.current;
  if(!guide)return next;
  const gap=7;
  const overlaps=({x,y}:Point)=>x+width>guide.left-gap&&x<guide.right+gap&&y+height>guide.top-gap&&y<guide.bottom+gap;
  if(!overlaps(next))return next;
  // Avoid covering the fixed guide buttons after a drag or a viewport resize.
  const above=limit(next.x,guide.top-height-gap);
  const beside=limit(guide.left-width-gap,next.y);
  if(overlaps(beside))return above;
  return Math.abs(next.x-beside.x)<Math.abs(next.y-above.y)?beside:above;
 };
 const point=useRef(position),move=useRef(onMove);
 point.current=position;move.current=onMove;
 useLayoutEffect(()=>{
  const e=ref.current!,guide=document.querySelector('.guide-tags');
  const clamp=()=>{
   guides.current=guide?.getBoundingClientRect();
   const current=point.current;
   if(!current||!e.offsetWidth)return;
   const next=constrain(current);
   if(next.x!==current.x||next.y!==current.y)move.current(next);
  };
  const observer=new ResizeObserver(clamp);
  observer.observe(e);if(guide)observer.observe(guide);addEventListener('resize',clamp);clamp();
  return()=>{observer.disconnect();removeEventListener('resize',clamp);cancelAnimationFrame(raf.current)};
 },[]);

 const finish=(e:React.PointerEvent)=>{
  if(!drag.current)return;
  e.stopPropagation();cancelAnimationFrame(raf.current);raf.current=0;
  if(pending.current)onMove(pending.current);
  pending.current=null;drag.current=null;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 };
 const transform=position?
  `translate3d(calc(${position.x}px - var(--float-x)),calc(${position.y}px - var(--float-y)),0)`:undefined;
 return <section ref={ref} className="control-float" data-float-id={id} aria-label={title+'浮窗'} style={{transform}}
  onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()} onContextMenu={e=>e.stopPropagation()}>
  <header className="float-titlebar" onPointerDown={e=>{
    if(e.button!==0||(e.target as Element).closest('button,a'))return;
    e.preventDefault();e.stopPropagation();
    const {left:x,top:y}=ref.current!.getBoundingClientRect();
    drag.current={start:{x:e.clientX,y:e.clientY},position:{x,y}};
    e.currentTarget.setPointerCapture(e.pointerId);
   }}
   onPointerMove={e=>{
    const d=drag.current;if(!d)return;
    e.stopPropagation();
    const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y;
    if(!pending.current&&Math.abs(dx)+Math.abs(dy)<2)return;
    pending.current=constrain({x:d.position.x+dx,y:d.position.y+dy});
    if(!raf.current)raf.current=requestAnimationFrame(()=>{
     raf.current=0;if(pending.current)move.current(pending.current);
    });
   }} onPointerUp={finish} onPointerCancel={finish}>
   <h2>{id==='assistant'&&<Glyph name="person" size={25}/>} {title}</h2>
   {entry&&<button type="button" onClick={onOpen}><Glyph name="search" size={17}/>{entry}</button>}
  </header>{children}
 </section>;
}

const provinceRows=provinceHighlights(data,metrics.provinceCounts);
function ProvinceStatistics(){
 const maximum=provinceRows[0]?.count||1;
 return <section className="province-statistics" aria-label="省域主体线索">
  <h3>{data.build_scope==='synthetic_demo'?'省域主体线索 · 示例':'省域主体线索'}</h3>
  {provinceRows.length===0?<p>暂无有据省域线索</p>:<>
   <ol>{provinceRows.map(({id,name,count})=><li key={id} data-province-stat={id} data-count={count}>
    <span>{name}</span><b>{count}</b>
    <i aria-hidden="true" style={{width:count/maximum*100+'%'}}/>
   </li>)}</ol>
   <p>前 {provinceRows.length} 个有据省域 · 省内去重</p>
  </>}
 </section>;
}

export function ControlOverview({overview,showWidgets,send}:{overview:boolean;showWidgets:boolean;send:(a:Action)=>void}){
 const [positions,setPositions]=useState<Positions>({});
 const positionProps=(id:FloatId)=>({position:positions[id],onMove:(p:Point)=>setPositions(previous=>({...previous,[id]:p}))});
 const today=useLocalDate(),discovered=useMemo(()=>queryDiscovery(data,discoveryIndex,initialDiscoveryFilter(),today).total,[today]);
 const top=metrics.scenes.slice(0,5),max=Math.max(1,...top.map(s=>s.count));
 return <div className="control-overview" data-overview={overview}>
  <div className="overview-totals" hidden={!overview} aria-label="图谱实时数据统计">{[[metrics.subjects,'企业／个人'],[metrics.products,'智能体产品'],[metrics.communities,'社区载体']].map(([n,label])=><div key={label}><strong data-stat={label}>{n}</strong><span>{label}</span></div>)}</div>
  <div className="overview-widgets" hidden={!showWidgets}>
  <FloatingWindow id="enterprise" {...positionProps("enterprise")} title="智能体企业库" entry="进入检索" onOpen={()=>send({type:'SEARCH_OPEN'})}>
   <div className="enterprise-float-body"><div className="scene-bars"><h3>应用场景 · 业务项</h3>{top.map(s=><div className="scene-bar" key={s.id} data-scene-id={s.id}><div><span>{s.name}</span><b>{s.count}</b></div><i style={{width:s.count/max*100+'%'}}/></div>)}</div><ProvinceStatistics/></div>
  </FloatingWindow>
  <FloatingWindow id="assistant" {...positionProps("assistant")} title="客户经营助手">
   <div className="assistant-float-body"><div className="relationship-totals"><div><span>社区关联主体</span><strong data-stat="社区关联主体">{metrics.communitySubjects}</strong></div><div><span>OPC / 轻组织</span><strong data-stat="OPC／轻组织">{metrics.opc}</strong></div><div><span>近半年新增</span><strong data-stat="近半年新增">{discovered}</strong></div></div>
    <div className="assistant-actions"><button type="button" onClick={()=>send({type:'ASSISTANT_OPEN'})}><Glyph name="external" size={21}/>进入经营助手</button><button type="button" className="discovery-entry" onClick={()=>send({type:'DISCOVERY_OPEN'})}><Glyph name="person-add" size={21}/>发现新客户</button></div>
   </div>
  </FloatingWindow>
  </div>
 </div>;
}
