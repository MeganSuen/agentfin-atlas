import React,{useReducer,useLayoutEffect,useMemo,useRef,useEffect,useState} from 'react';import {createRoot} from 'react-dom/client';
import {data,queries as q,layers,layerMap,ROOT,APP,OPC,keyOf,ref,buildScene,geometryError,layerLabels,navigate,initialState,type ObjectRef,type Action,type Scene} from './engine';
import {Directory} from './directory';
import {ControlOverview} from './control-overview';
import {CustomerDiscovery} from './customer-discovery';
import {Dossier} from './dossier';
import {calendarDate} from './presentation';
import {BusinessDetail} from './business-detail';
import {useDetailFocus} from './detail-focus';
import brandLogo from './assets/brand/tech-finance.png?inline';
import {OpcAssistant} from './opc-assistant';
import {tourSteps} from './tours';
import {sceneFrame,type Rect} from './scene-frame';
import {hasPreviewChildren,previewPanBounds,minimumPreviewRadius} from './preview';
import {labelLayout} from './label-layout';
import {BAND_LIGHTS,BAND_OVERVIEW} from './band-material';import './band-material.css';
import {useSceneMotion} from './motion';import {Glyph,Defs,Background,PlanetMaterial} from './art';import './style.css';import './cosmos.css';import './control-overview.css';
import './micro-planets.css';import './solid-panels.css';
import './blue-theme.css';
import './overview-hifi.css';
import './functional-windows.css';
if(typeof globalThis.structuredClone!=='function')(globalThis as any).structuredClone=(value:any)=>JSON.parse(JSON.stringify(value));
const baseScope={fixtures:data.testOverlay.length>0},scopeName=data.build_scope;
const parseKey=(key:string):ObjectRef=>{const i=key.indexOf(':');return {kind:key.slice(0,i) as ObjectRef['kind'],id:key.slice(i+1)}};
function BubbleArt({radius}:{radius:number}){
 const arc='M '+(-radius*.98)+' '+(radius*.16)+' C '+(-radius*1.04)+' '+(-radius*.55)+' '+(-radius*.56)+' '+(-radius)+' 0 '+(-radius)+' C '+(radius*.54)+' '+(-radius)+' '+(radius*.98)+' '+(-radius*.48)+' '+(radius*.99)+' '+(radius*.1);
 return <g className="overview-bubble-film" pointerEvents="none">
  <circle r={radius} fill="url(#overview-preview-film)" stroke="url(#overview-preview-edge)" strokeWidth="1.15"/>
  <path d={arc} fill="none" stroke="url(#overview-preview-edge)" strokeWidth="2.7" opacity=".25"/>
  <path d={`M ${-radius*.87} ${-radius*.39} A ${radius*.962} ${radius*.962} 0 0 1 ${radius*.3} ${-radius*.91}`}
   fill="none" stroke="url(#preview-rim)" strokeWidth="1.35" opacity=".72"/>
  <path d={`M ${-radius*.46} ${radius*.86} Q 0 ${radius*1.08} ${radius*.46} ${radius*.86}`}
   fill="none" stroke="#B5D7F0" strokeWidth=".85" opacity=".38"/>
 </g>;
}
function App(){
 const [state,dispatch]=useReducer((s:ReturnType<typeof initialState>,a:Action)=>navigate(s,a,q),undefined,initialState),v=state.view,home=v.focus.kind==='root',scope={...baseScope,audience:v.audience};
 const app=useRef<HTMLDivElement>(null);
 const detailKey=v.lightbox?'image':v.archiveRef?keyOf(v.archiveRef):v.cardId?'business:'+v.cardId:'';
 const detailFocus=useDetailFocus(app,detailKey,v.detailTrail.length,v.search.open);
 const [viewportVersion,setViewportVersion]=useState(()=>innerWidth+'x'+innerHeight),svg=useRef<SVGSVGElement>(null),drag=useRef<{x:number;y:number;pan:{x:number;y:number};limits:Rect}|null>(null),closeTimer=useRef(0),wheelTimer=useRef(0),lastPointer=useRef({x:-1,y:-1}),hoverTimer=useRef(0);
 const wheelArc=useRef({sum:0,last:0,step:0});
 const keyArcAt=useRef(0);
 const frame=sceneFrame(viewportVersion,home,v.pan);
 const showWidgets=home&&v.audience==='all'&&!state.assistantOpen&&!state.discovery.open&&!v.search.open&&!v.cardId&&!v.archiveId&&!v.lightbox;
 const [controls,setControls]=useState<Rect[]>([]);
 const [keyboardBand,setKeyboardBand]=useState('');
 const [statistics,setStatistics]=useState<Rect|null>(null);
 const [defaultAssistant,setDefaultAssistant]=useState<Rect|null>(null);
 useLayoutEffect(()=>{
  const elements=Array.from(document.querySelectorAll('.identity,.top-tools,.breadcrumbs,.guide-tags,.canvas-shortcuts,.tour-caption,.leaf-summary'));
  const measure=()=>{const next=elements.map(el=>{const {left,right,top,bottom}=el.getBoundingClientRect();return {left,right,top,bottom}}).filter(r=>r.right>r.left&&r.bottom>r.top);setControls(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next);
   const box=document.querySelector('.overview-totals')?.getBoundingClientRect();if(box&&box.height>0){const r={left:box.left,right:box.right,top:box.top,bottom:box.bottom};setStatistics(prev=>JSON.stringify(prev)===JSON.stringify(r)?prev:r)}
   const assistant=document.querySelector<HTMLElement>('[data-float-id=assistant]');
   if(assistant?.offsetWidth){const {offsetLeft:left,offsetTop:top,offsetWidth:width,offsetHeight:height}=assistant;const r={left,top,right:left+width,bottom:top+height};setDefaultAssistant(prev=>JSON.stringify(prev)===JSON.stringify(r)?prev:r)}};
  measure();const observer=new ResizeObserver(measure);elements.forEach(el=>observer.observe(el));const stats=document.querySelector('.overview-totals');if(stats)observer.observe(stats);return ()=>observer.disconnect();
 },[viewportVersion,home,v.path.length,v.tour?.step,v.activeBranchKey]);
 const currentSet=useMemo(()=>q.resolveDisplaySet(v.focus,scope),[v.focus,v.audience]);
 const orbitControls=!home&&currentSet.members.length>6?controls:undefined;
 const geomKey=[keyOf(v.focus),v.density,v.arcOffset??0,v.entry.kind,keyOf(v.entry.ref),v.expanded.join(','),v.activeBranchKey,v.audience].join('|');
 const geometry=useMemo(()=>state.restored&&state.restored.focusKey===keyOf(v.focus)&&state.restored.density===v.density&&(state.restored.arcBrowse?.offset??0)===(v.arcOffset??0)&&state.restored.activeBranchKey===v.activeBranchKey&&state.restored.viewportVersion===viewportVersion?{...structuredClone(state.restored),viewportVersion}:buildScene({...v,pan:{x:0,y:0}},q,scope,'',viewportVersion,orbitControls,{statistics:statistics||undefined,defaultAssistant:defaultAssistant||undefined}),[geomKey,state.restored,viewportVersion,orbitControls,statistics,defaultAssistant]);
 // Panning moves the viewport; it does not repack the industry graph.
 const formal=useMemo(()=>({...geometry,pan:v.pan}),[geometry,v.pan]);
 const scene=useMemo(()=>{
  if(!state.hover.active)return formal;
  const previewPanels=home?Array.from(document.querySelectorAll('.control-float'),el=>el.getBoundingClientRect()).filter(rect=>rect.width&&rect.height):[];
  return buildScene(v,q,scope,state.hover.active,viewportVersion,controls,{statistics:statistics||undefined,defaultAssistant:defaultAssistant||undefined,previewPanels});
 },[formal,state.hover.active,controls,statistics,defaultAssistant,home]);
 const motion=useSceneMotion(scene,state.transition,token=>dispatch({type:'MOTION_DONE',token}),state.dragging||state.transition===0);
 const latest=useRef({state,formal,scene});latest.current={state,formal,scene};
 useEffect(()=>{
  // Finite idle work, one ring per callback. Keep first drag off the cold
  // geometry path, and cancel immediately when navigation or dragging starts.
  if(state.moving||state.dragging||!window.requestIdleCallback)return;
  const hosts=Object.values(geometry.nodes).filter(p=>p.interactive&&p.opacity>.4&&hasPreviewChildren(geometry,p.key,q,scope));
  let index=0,handle=0,cancelled=false;
  const warm=()=>{
   if(cancelled||latest.current.state.moving||latest.current.state.dragging||index>=hosts.length)return;
   const host=hosts[index++];minimumPreviewRadius(host,q,scope,host.key===keyOf(APP)?geometry.nodes[keyOf(OPC)]:undefined);
   if(index<hosts.length)handle=window.requestIdleCallback(warm);
  };
  if(hosts.length)handle=window.requestIdleCallback(warm);
  return()=>{cancelled=true;window.cancelIdleCallback(handle)};
 },[geometry,state.moving,state.dragging]);
 const clearTimers=()=>{clearTimeout(hoverTimer.current);clearTimeout(closeTimer.current);clearTimeout(wheelTimer.current);closeTimer.current=0};
 const send=(a:Action)=>{
  if(['ARCHIVE','OPEN_CARD','IMAGE','TOUR_START'].includes(a.type)||(a.type==='ENTER'&&['subject','product','business','workflow','archive','source'].includes(a.ref.kind)))detailFocus.remember();
  if(!a.guided&&v.tour&&!['MOTION_DONE','TOUR_START','TOUR_SET','TOUR_STOP'].includes(a.type))dispatch({type:'TOUR_STOP'});if(['ENTER','MORE','ZOOM','EXIT','HOME','CRUMB','OPEN_CARD','TOUR_START','PAN','ARCHIVE','SEARCH_OPEN','ASSISTANT_OPEN','DISCOVERY_OPEN','SEARCH_TAB','SEARCH_FILTER'].includes(a.type))clearTimers();dispatch({...a,formalScene:formal,viewportVersion})};
 useEffect(()=>{const resize=()=>setViewportVersion(innerWidth+'x'+innerHeight);addEventListener('resize',resize);return()=>removeEventListener('resize',resize)},[]);
 useEffect(()=>{clearTimeout(hoverTimer.current);const h=state.hover;if(!h.requested||h.active===h.requested||state.moving||state.dragging)return;hoverTimer.current=window.setTimeout(()=>dispatch({type:'HOVER_OPEN',key:h.requested,version:h.version}),160);return()=>clearTimeout(hoverTimer.current)},[state.hover.requested,state.hover.version,state.moving,state.dragging]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const s=latest.current.state;if(e.key==='Escape'){e.preventDefault();dispatch({type:'EXIT',formalScene:latest.current.formal,viewportVersion});clearTimers();return}if(!['ArrowUp','ArrowDown'].includes(e.key)||s.assistantOpen||s.discovery.open||s.view.cardId||s.view.search.open||s.view.lightbox||s.view.archiveId||(e.target as Element)?.closest('input,textarea,select,[contenteditable=true],[role=dialog]'))return;e.preventDefault();const now=performance.now(),arc=latest.current.formal.arcBrowse;
  if(!e.repeat||(arc&&now-keyArcAt.current>=120)){keyArcAt.current=now;clearTimers();dispatch({type:'ZOOM',direction:e.key==='ArrowUp'?1:-1,formalScene:latest.current.formal,viewportVersion})}};const blur=()=>{clearTimers();dispatch({type:'HOVER_CLEAR'})};addEventListener('keydown',key);addEventListener('blur',blur);return()=>{removeEventListener('keydown',key);removeEventListener('blur',blur);clearTimers()}},[viewportVersion]);
 useEffect(()=>{const api=Object.freeze({data:()=>structuredClone(data),state:()=>structuredClone(latest.current.state),scene:()=>structuredClone(motion.current.current),formalScene:()=>structuredClone(latest.current.formal),query:(r:ObjectRef,fixtures=scope.fixtures)=>structuredClone(q.resolveDisplaySet(r,{fixtures,audience:latest.current.state.view.audience})),directory:(f:any)=>structuredClone(q.directory(f,{fixtures:false,audience:latest.current.state.view.audience})),registry:()=>structuredClone(q.registry()),counts:()=>q.counts()});Object.defineProperty(window,'__AP_READONLY__',{value:api,configurable:true});return()=>{delete (window as any).__AP_READONLY__}},[]);
 useEffect(()=>{const id=decodeURIComponent(location.hash.slice(1));if(!id)return;const routes=q.legacyNav(id);if(routes.length===1)send({type:routes[0].kind==='business'?(data.businesses[routes[0].id]?.owner_id?'OPEN_CARD':'ARCHIVE'):'ENTER',id:routes[0].id,ref:routes[0]});else if(routes.length>1)(send({type:'SEARCH_OPEN',tab:'industry'}),send({type:'SEARCH_FILTER',patch:{query:id}}))},[]);
 const requested=(key:string)=>{if(state.moving||state.dragging||key===keyOf(OPC))return;clearTimeout(closeTimer.current);closeTimer.current=0;const b=scene.bubble;if(b&&(b.members.includes(key)))return;if(!hasPreviewChildren(formal,key,q,scope))return;send({type:'HOVER_REQUEST',key,immediate:!!state.hover.active&&state.hover.active!==key})};
 const coords=(e:React.PointerEvent)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(motion.viewport.current!.getScreenCTM()!.inverse());
 const leaveSoon=()=>{if(v.tour)return;if(!closeTimer.current){const version=state.hover.version;closeTimer.current=window.setTimeout(()=>{dispatch({type:'HOVER_CLEAR',version});closeTimer.current=0},250)}};
 const pointerMove=(e:React.PointerEvent)=>{lastPointer.current={x:e.clientX,y:e.clientY};if(drag.current){const s=frame.scale,panBounds=drag.current.limits;send({type:'PAN',pan:{x:Math.max(panBounds.left,Math.min(panBounds.right,drag.current.pan.x+(e.clientX-drag.current.x)/s)),y:Math.max(panBounds.top,Math.min(panBounds.bottom,drag.current.pan.y+(e.clientY-drag.current.y)/s))},dragging:true});return}if(v.tour)return;const hit=(e.target as Element).closest('[data-object-key]')?.getAttribute('data-object-key');if(hit&&hasPreviewChildren(formal,hit,q,scope)){if(!state.moving&&state.hover.requested!==hit&&!scene.bubble?.members.includes(hit)&&scene.bubble?.opcKey!==hit)requested(hit);clearTimeout(closeTimer.current);closeTimer.current=0;return}const b=scene.bubble;if(b){const p=coords(e);if(((p.x-b.cx)/b.rx)**2+((p.y-b.cy)/b.ry)**2<=1.05){clearTimeout(closeTimer.current);closeTimer.current=0}else leaveSoon()}};
 // Tours dispatch the same navigation actions as manual operation, preserving actual history.
 useEffect(()=>{if(!v.tour)return;const {id,step}=v.tour;const timer=window.setTimeout(()=>{
  if(id==='resources'){if(step<4)dispatch({type:'TOUR_SET',tour:{id,step:step+1},layer:step<3?['foundation','development','support','operation'][step+1]:'',preview:step===3?keyOf(APP):undefined});return;}
  try{const target=tourSteps(q,id)[step];if(target){dispatch({type:target.action,ref:target.ref,id:target.id,guided:true,formalScene:latest.current.formal,viewportVersion});dispatch({type:'TOUR_SET',tour:{id,step:step+1},layer:''})}}
  catch(error){dispatch({type:'TOUR_STOP'});console.error(String(error))}
 },id==='fees'?1600:900);return()=>clearTimeout(timer)},[v.tour?.id,v.tour?.step]);

 const startTour=(id:string)=>{send({type:'TOUR_START',id});dispatch({type:'TOUR_SET',tour:{id,step:0},layer:id==='resources'?'foundation':'support'})};
 const activeLayer=v.layer||v.pinnedLayer,currentObject=q.object(v.focus)!,card=v.cardId?data.businessCards[v.cardId]:null;
 const spotlightBand=activeLayer||keyboardBand||(scene.bubble?scene.nodes[scene.bubble.hostKey]?.layer:'');
 const search=v.search;
 const browse=formal.arcBrowse;
 const zoomBlocked=browse?v.density>0&&browse.offset>=browse.last:v.density>=scene.activeMaxDensity;
 const wheel=(event:React.WheelEvent<SVGSVGElement>)=>{
  if(event.ctrlKey||event.metaKey||search.open||!event.deltaY)return;
  if(!browse){
   clearTimeout(wheelTimer.current);
   wheelTimer.current=window.setTimeout(()=>send({type:'ZOOM',direction:event.deltaY<0?1:-1}),100);
   return;
  }
  if(state.dragging||Math.abs(event.deltaY)<Math.abs(event.deltaX))return;
  const now=performance.now(),input=wheelArc.current;
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?100:1);
  if(now-input.last>150||Math.sign(input.sum)!==Math.sign(delta))input.sum=0;
  input.last=now;
  input.sum=Math.max(-80,Math.min(80,input.sum+delta));
  // One item per accepted tick, even for a large wheel notch or trackpad burst.
  if(Math.abs(input.sum)<34||now-input.step<112)return;
  input.step=now;
  const direction=input.sum<0?1:-1;
  input.sum-=Math.sign(input.sum)*34;
  send({type:'ZOOM',direction});
 };
 useEffect(()=>{wheelArc.current={sum:0,last:0,step:0};},[v.focus.kind,v.focus.id]);
 const archiveBusiness=v.archiveRef?.kind==='business'&&data.businesses[v.archiveRef.id]?.owner_id?data.businessCards[v.archiveRef.id]:null;
 const onlyCard=archiveBusiness||(!v.archiveId?card:null);
 const archiveQuery=v.archiveRef&&search.open?q.directory(search,scope):null;
 const rootLabels=layerLabels(scene),nodes=Object.values(scene.nodes).filter(p=>p.ref.kind!=='root'&&(p.opacity>.04||motion.renderKeys.has(p.key))).sort((a,b)=>a.z-b.z||a.key.localeCompare(b.key));
 const selectedKeys=new Set([v.selectedKey,state.hover.active,...scene.highlightKeys]);
 const openArchive=(id:string)=>{if(data.communities[id]){send({type:'ARCHIVE',id});return;}const matches=Object.values(data.businesses).filter(b=>data.businessCards[b.id]&&(b.id===id||b.owner_id===id||b.product_ids.includes(id)));if(matches.length===1)send({type:'OPEN_CARD',id:matches[0].id,fromSearch:search.open});else if(matches.length>1)(send({type:'SEARCH_OPEN',tab:'industry'}),send({type:'SEARCH_FILTER',patch:{query:id}}));else send({type:'ARCHIVE',id})};
 const sourceRows=(ids:string[])=>ids.map(id=>data.sources[id]).filter(Boolean).map((s:any)=>{
  const details=[s.publisher,calendarDate(s.published_at),s.checked_at&&s.checked_at!=='未知'?'核验 '+calendarDate(s.checked_at):'']
   .filter(value=>value&&value!=='未知');
  return <article key={s.id||s.url}>
   {!s.synthetic&&/^(https?):\/\//.test(s.url)?<a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>:<span>{s.title||'原资料出处'}</span>}
   <button className="source-link" data-source-ref={s.id} onClick={()=>send({type:'ARCHIVE',ref:ref('source',s.id)})}>资料说明</button>
   {s.boundary&&<p className="research-boundary">{s.boundary}</p>}{details.length>0&&<small>{details.join(' · ')}</small>}
  </article>;
 });
 return <div ref={app} onClickCapture={e=>detailFocus.capture(e.target)} onKeyDownCapture={e=>{if(e.key==='Enter'||e.key===' ')detailFocus.capture(e.target);}} className="planet-app v33" data-root-overview={home} data-dataset={data.build_scope} data-version={data.version} data-audience={v.audience} data-active-branch={v.activeBranchKey||''} data-scope={scopeName} data-focus-key={keyOf(v.focus)} data-density={v.density} data-path={v.path.map(keyOf).join('/')} data-formal-count={currentSet.formalCount} data-fixture-count={currentSet.fixtureCount} data-preview-status={scene.previewStatus} data-orbit-error={geometryError(scene)} data-hover-version={state.hover.version} data-transition={state.transition} data-tour={v.tour?.id||''}>
  <header className="header">
   <div className="identity">
    <span className="atlas-wordmark"><img src={brandLogo} alt="科创金融"/></span><span className="divider"/>
    <div className="title-decoration"><h1>智能体产业星图</h1><span className="title-en" lang="en">AgentFin Atlas{data.build_scope==='synthetic_demo'&&<small lang="zh-CN"> · 示例数据</small>}</span><svg className="brand-orbit" viewBox="0 0 304 65" preserveAspectRatio="none" aria-hidden="true">
     <defs><linearGradient id="brand-orbit-light"><stop stopColor="#2698D9" stopOpacity="0"/><stop offset=".37" stopColor="#2698D9" stopOpacity=".53"/><stop offset=".82" stopColor="#82D4FF"/><stop offset="1" stopColor="#F1F9FF"/></linearGradient></defs>
     <path d="M2 59C60 79 288 51 298 12" fill="none" stroke="url(#brand-orbit-light)" strokeWidth="1.35"/>
    </svg><i/></div>
   </div>
   <div className="top-tools">
    <button onClick={()=>send({type:'EXIT'})} disabled={!state.assistantOpen&&!state.discovery.open&&!state.history.length&&!card&&!search.open&&!state.hover.active&&!v.pinnedLayer&&!v.tour}><Glyph name="back" size={17}/>返回上一级</button>
    <button className="return-root" onClick={()=>send({type:'HOME'})}><Glyph name="overview" size={17}/>返回总览</button>
    <div className="density-control"><button aria-label="缩小" disabled={home&&v.density===0} onClick={()=>send({type:'ZOOM',direction:-1})}>− 缩小</button><button aria-label="放大" disabled={zoomBlocked} onClick={()=>send({type:'ZOOM',direction:1})}>＋ 放大</button></div>
   </div>
  </header>
  <nav className="breadcrumbs" aria-label="星轨路径">{v.path.map((r,i)=><React.Fragment key={keyOf(r)}>{i>0&&<span>›</span>}<button disabled={i===v.path.length-1} aria-current={!home&&i===v.path.length-1?'page':undefined} onClick={()=>send({type:'CRUMB',ref:r})}>{q.object(r)?.name||r.id}</button></React.Fragment>)}</nav>
  {scope.fixtures&&<div className="structure-note">结构占位演示 · 60个结构位</div>}
  {scopeName==='scale'&&<div className="structure-note">隔离装载测试 · 非真实企业</div>}
  <Background/>
  <svg ref={svg} className="space-canvas" viewBox="0 0 1600 900" aria-label="可交互智能体产业星图" onPointerMove={pointerMove} onPointerLeave={leaveSoon} onPointerDown={e=>{if(e.button===0&&!(e.target as Element).closest('[data-object-key],[data-layer-label],[data-action]')){drag.current={x:e.clientX,y:e.clientY,pan:v.pan,limits:previewPanBounds(formal,q,scope)};send({type:'HOVER_CLEAR'});svg.current?.setPointerCapture(e.pointerId)}}} onPointerUp={()=>{drag.current=null;send({type:'PAN_END'})}} onPointerCancel={()=>{drag.current=null;send({type:'PAN_END'})}} onContextMenu={e=>{e.preventDefault();send({type:'EXIT'})}} onWheel={wheel}>
   <Defs/><defs><linearGradient id="preview-rim"><stop stopColor="#8ca5b5" stopOpacity=".08"/><stop offset=".25" stopColor="#c5d8e4" stopOpacity=".6"/><stop offset=".48" stopColor="#e5f0f6"/><stop offset=".85" stopColor="#91afc1" stopOpacity=".2"/><stop offset="1" stopColor="#7b95a6" stopOpacity=".02"/></linearGradient></defs>
   <g transform={frame.transform}><g ref={motion.viewport} data-testid="viewport">
    {Object.values(scene.tracks).filter(t=>t.kind!=='preview').map(t=><g key={t.id} className={'track-layer '+(t.kind==='band'?'band-material ':'')+(activeLayer&&activeLayer!==t.layer?'layer-muted':'')} data-band-state={spotlightBand?(spotlightBand===t.layer?'active':'muted'):'idle'} data-layer={t.layer} data-track-id={t.id}>
     {t.kind==='band'?<>
      <path ref={e=>{motion.trackRefs.current[t.id+'|envelope']=e}} data-track={t.id} data-part="ribbon"
       fill={'url(#overview-band-'+(spotlightBand===t.layer?'focus-':'')+t.layer+')'} fillRule="evenodd"
       stroke={'url(#overview-edge-'+t.layer+')'} strokeWidth={1.1} pointerEvents="none"/>
      <path ref={e=>{motion.trackRefs.current[t.id+'|surface']=e}} data-track={t.id} data-part="luster"
       fill="none" stroke={'url(#overview-luster-'+t.layer+')'}
       strokeWidth={t.width*.62} strokeLinejoin="round" pointerEvents="none"/>
      <g pointerEvents="none" fill="none" stroke="url(#overview-glint)" strokeLinecap="round">
       <defs><path id={'rim-'+t.layer} ref={e=>{motion.trackRefs.current[t.id+'|glint']=e}}/></defs>
       <use href={'#rim-'+t.layer} strokeWidth="7" opacity=".23"/>
       <use href={'#rim-'+t.layer} strokeWidth="1.35" opacity=".92"/>
      </g>
     </>:<>
      <path ref={e=>{motion.trackRefs.current[t.id+'|front']=e}} data-track={t.id} data-part="front" fill="none" stroke={home?'url(#orbit-'+t.layer+')':'url(#overview-luster-'+t.layer+')'} strokeWidth={t.width} strokeOpacity={home?.06:spotlightBand===t.layer?.43:.28}/>
      <path ref={e=>{motion.trackRefs.current[t.id+'|front-edge']=e}} fill="none" stroke={home?'url(#orbit-rim)':'url(#overview-edge-'+t.layer+')'} strokeWidth=".7" strokeOpacity={home?.2:spotlightBand===t.layer?.7:.48} pointerEvents="none"/>
     </>}
    </g>)}
    {scene.bubble&&<g key={scene.bubble.hostKey} className="preview-bubble dome-shell" data-host-key={scene.bubble.hostKey} transform={'translate('+scene.bubble.cx+' '+scene.bubble.cy+')'}><BubbleArt radius={scene.bubble.rx}/></g>}
    {nodes.map(p=>{const n=q.object(p.ref)!,dense=Boolean(p.trackId&&scene.tracks[p.trackId]?.denseArc);
     const label=labelLayout(q,p.ref,dense?(scene.arcBrowse?.radius??p.r):p.r),lines=label.lines,lr=layerMap[p.layer],active=selectedKeys.has(p.key);
     const hasArcArt=dense&&(p.label||(motion.current.current.nodes[p.key]?.r??0)>10),canUse=()=>!dense||(motion.current.current.nodes[p.key]?.r??0)>=22,canHit=p.interactive&&p.opacity>.4,canHover=canHit||(p.role==='micro'&&p.opacity>.4&&hasPreviewChildren(formal,p.key,q,scope));return <g key={p.key} className={'node-layer '+(activeLayer&&activeLayer!==p.layer?'layer-muted':'')} data-layer={p.layer}><g ref={e=>{motion.nodeRefs.current[p.key]=e}} data-object-key={p.key} data-object-kind={p.ref.kind} data-object-id={p.ref.id} data-parent-key={p.parentKey||''} data-role={p.role} data-track-id={p.trackId||''} data-parameter={p.parameter} data-normal-offset={p.normalOffset} data-x={p.x} data-y={p.y} data-radius={p.r} data-visible={p.opacity>.04?'true':'false'} data-fixture={n.isFixture?'true':'false'} className={'star-node '+(active?'selected ':'')+(n.isFixture?'fixture-star':'')} opacity="0" style={{pointerEvents:canHover?'auto':'none'}} role={canHit?'button':undefined} tabIndex={canHit?0:-1} aria-label={canHit?n.name:undefined} aria-hidden={!canHit} onPointerEnter={()=>requested(p.key)} onFocus={()=>requested(p.key)} onClick={e=>{if(canHit&&canUse()){e.stopPropagation();send({type:'ENTER',ref:p.ref})}}} onKeyDown={e=>{if(canHit&&canUse()&&(e.key==='Enter'||e.key===' ')){e.preventDefault();send({type:'ENTER',ref:p.ref})}}}>
     <title>{[n.name,p.ref.kind==='business'&&data.subjects[data.businesses[p.ref.id]?.owner_id||'']?.name].filter(Boolean).join(' · ')}</title>{dense?<><g ref={el=>{(motion.arcArt.current[p.key]??={}).micro=el;}}>
      <circle className="sphere micro-sphere" data-material="small-planet" r="100" fill={'url(#small-body-'+lr.id+')'}/>
      <use className="micro-relief" href="#small-planet-relief" pointerEvents="none"/>
     </g>{hasArcArt&&<><g ref={el=>{(motion.arcArt.current[p.key]??={}).body=el;}}>
      <PlanetMaterial layer={p.layer} overview active={active}/>
     </g><g className="star-label" pointerEvents="none" ref={el=>{(motion.arcArt.current[p.key]??={}).label=el;}}>
      {lines.length<=2&&<g transform="translate(-19 -57)"><Glyph name={n.icon} size={38}/></g>}
      <text textAnchor="middle" fontSize={label.fontSize} fontWeight="500" fill="#EFF6FF">{lines.map((line,i)=><tspan key={i} x="0" y={label.ys[i]}>{line}</tspan>)}</text>
     </g></>}</>:!p.label&&p.r<=12&&(home||p.role!=='preview')?<><circle className="sphere micro-sphere" data-material="small-planet" r="100" fill={'url(#small-body-'+lr.id+')'}/><use className="micro-relief" href="#small-planet-relief" pointerEvents="none"/></>:p.ref.id===OPC.id?<><PlanetMaterial layer={p.layer} opc overview active={active}/><g visibility={p.label?'visible':'hidden'} className="star-label" pointerEvents="none"><foreignObject x="-20" y="-65" width="40" height="40"><Glyph name="people" size={40}/></foreignObject><text textAnchor="middle" fontSize={p.r<60?44:29} fill="#fff1ce"><tspan x="0" y="12">OPC</tspan><tspan x="0" y={p.r<60?58:45}>客群</tspan></text></g></>:<><PlanetMaterial layer={p.layer} core={p.ref.id===APP.id||(!home&&p.role==='focus')} application={p.ref.id===APP.id} overview previewChild={p.role==='preview'} active={active}/><g visibility={p.label?'visible':'hidden'} className="star-label" pointerEvents="none"><foreignObject visibility={!p.label||lines.length>2?'hidden':'visible'} x="-19" y="-57" width="38" height="38"><Glyph name={n.icon} size={38}/></foreignObject><text textAnchor="middle" fontSize={label.fontSize} fontWeight={p.ref.id===APP.id?600:500} fill={home&&p.ref.id===APP.id?"#FFF0D5":"#EFF6FF"}>{lines.map((s,i,a)=><tspan key={i} x="0" y={label.ys[i]}>{s}</tspan>)}</text></g></>}
    </g></g>})}
    {home&&<g className="horizontal-layer-labels">{rootLabels.map(pos=>{const l=layerMap[pos.id];return <g key={l.id} ref={e=>{motion.labelRefs.current[l.id]=e}} data-layer-label={l.id} data-band-state={activeLayer===l.id?'active':'idle'} style={{'--band-light':BAND_LIGHTS[l.id]} as React.CSSProperties} role="button" tabIndex={0} aria-label={l.name+'整层高亮'} transform={`translate(${pos.x} ${pos.y})`} onPointerEnter={()=>{send({type:'HOVER_CLEAR'});send({type:'LAYER',id:l.id})}} onPointerLeave={()=>send({type:'LAYER',id:''})}
      onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setKeyboardBand(l.id)}} onBlur={()=>setKeyboardBand('')} onClick={()=>send({type:'PIN_LAYER',id:l.id})} onKeyDown={e=>e.key==='Enter'&&send({type:'PIN_LAYER',id:l.id})}><rect x="-58" y="-19" width="116" height="38" rx="19" fill={'url(#layer-chip-'+(activeLayer===l.id?'active-':'')+l.id+')'} stroke={BAND_OVERVIEW[l.id].edge} strokeOpacity=".64" strokeWidth="1"/><text textAnchor="middle" y="7" fill="#EFF6FF" fontSize="20" fontWeight="600">{l.name}</text></g>})}</g>}
    {scene.bubble?.more&&<g data-action="more" data-host-key={scene.bubble.hostKey} role="button" aria-label="更多" tabIndex={0} className="bubble-more" transform={'translate('+scene.bubble.morePoint!.x+' '+scene.bubble.morePoint!.y+')'} onClick={e=>{e.stopPropagation();send({type:'MORE',ref:parseKey(scene.bubble!.hostKey)})}} onKeyDown={e=>e.key==='Enter'&&send({type:'MORE',ref:parseKey(scene.bubble!.hostKey)})}><circle r="27" fill="#143349" stroke="#a0d4f3" strokeOpacity=".6"/><text textAnchor="middle" y="6">更多</text></g>}
    {!home&&<g key={keyOf(v.focus)} className="scene-caption"><text x="505" y="184">{currentObject.name}</text><text className="scene-subcaption" x="505" y="213">{currentSet.formalCount}{({classification:'项分类',community:'个社区',business:'项业务'} as any)[currentSet.memberKind||'']||'项资料'}{currentSet.fixtureCount?' · '+currentSet.fixtureCount+'个结构位':''}</text></g>}
   </g></g>
  </svg>
  <ControlOverview overview={home} showWidgets={showWidgets} send={send}/>
  {state.discovery.open&&<CustomerDiscovery filter={state.discovery.filter} send={send}/>}
  <div className="guide-tags" aria-label="预设导览">
   <button aria-pressed={v.tour?.id==='resources'} onClick={()=>startTour('resources')}><Glyph name="layers" size={22}/>OPC靠哪些外部资源？</button>
   <button aria-pressed={v.tour?.id==='community'} onClick={()=>startTour('community')}><Glyph name="compass" size={22}/>去哪里找到这类创业者？</button>
   <button aria-pressed={v.tour?.id==='fees'} onClick={()=>startTour('fees')}><Glyph name="message" size={22}/>这些AI生意怎么收费？</button>
  </div><div className="canvas-shortcuts">↑↓ / 滚轮缩放 · Esc返回</div>
  {v.tour&&<div className="tour-caption"><span>{v.tour.id==='resources'?(v.tour.step<4?['基础能力','开发组织','外围支撑','经营服务'][v.tour.step]+' · OPC可组织的外部资源':'应用泡泡内的独立OPC入口 · 能力示意'):v.tour.id==='fees'?'项目交付 / 产品收费 / 内容分账 · 具体依据见同一业务资料':'社区 → 主体 → 业务 · 关联依据见资料卡'}</span><button onClick={()=>send({type:'TOUR_STOP'})}>结束导览</button></div>}
  {!home&&!currentSet.members.length&&<div className="leaf-summary"><b>{currentObject.name}</b><span>{currentObject.summary||'当前保留的产业分类。'}</span>{v.focus.kind==='community'&&<button onClick={()=>send({type:'ARCHIVE',id:v.focus.id})}>社区资料与来源</button>}</div>}
  {!home&&v.focus.kind==='community'&&currentSet.members.length>0&&<div className="leaf-summary"><button onClick={()=>send({type:'ARCHIVE',id:v.focus.id})}>社区资料与来源</button></div>}{search.open&&<Directory search={search} audience={v.audience} focusScope={v.lightbox?"image":onlyCard?"card:"+onlyCard.business_id:v.archiveId?"archive:"+v.archiveId:"directory"} send={send}/>}
  {state.assistantOpen&&<OpcAssistant regions={(data as any).geography?.jurisdiction||[]} onClose={()=>send({type:'EXIT'})}/>}
  {onlyCard&&<BusinessDetail card={onlyCard} sourceOpen={v.sourceOpen} send={send} sources={sourceRows}/>}
  {v.archiveId&&!archiveBusiness&&<Dossier relations={v.archiveRef?[...q.evidence(v.focus,v.archiveRef),
   ...(archiveQuery?.relationEvidence.filter((e:any)=>keyOf(e.ref)===keyOf(v.archiveRef!))||[])]
   .filter((e,i,a)=>a.findIndex(x=>JSON.stringify(x.source_ids)===JSON.stringify(e.source_ids)&&x.classification_id===e.classification_id)===i):[]}
   id={v.archiveId} kind={v.archiveRef?.kind} send={send} sources={sourceRows}
   match={search.query.trim()&&v.archiveRef?.kind==='subject'?archiveQuery?.subjectMatches[v.archiveRef.id]:undefined}/>}
  {v.lightbox&&<div className="image-lightbox" role="dialog" aria-label="产品图片" onClick={()=>send({type:'EXIT'})}><button onClick={()=>send({type:'EXIT'})}>关闭图片</button><img src={v.lightbox} alt="产品图片放大"/></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>);
