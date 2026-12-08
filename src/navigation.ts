import {initialDiscoveryFilter,type DiscoveryFilter} from './discovery-model';
import {keyOf,ref,type ObjectRef,type Scope} from './schema';import {ROOT,OPC,type Queries} from './store';import {buildScene,type Scene} from './layout';
export type Search={open:boolean;tab:'industry'|'community'|'mode';filter:string;industries:string[];query:string;region:string;regions:string[];page:number;scrollTop:number};
export type View={audience:'all'|'opc';activeBranchKey:string|null;focus:ObjectRef;path:ObjectRef[];entry:{kind:string;ref:ObjectRef};density:number;arcOffset?:number;pan:{x:number;y:number};camera:{scale:number};expanded:string[];search:Search;cardId:string;sourceOpen:boolean;lightbox:string;archiveId:string;archiveRef:ObjectRef|null;detailTrail:ObjectRef[];selectedKey:string;layer:string;pinnedLayer:string;tour:{id:string;step:number}|null};
export type Snapshot={view:View;scene:Scene|null;dataVersion:string;viewportVersion:string};
export type State={view:View;history:Snapshot[];hover:{requested:string;active:string;version:number};transition:number;moving:boolean;dragging:boolean;restored:Scene|null;assistantOpen:boolean;discovery:{open:boolean;filter:DiscoveryFilter}};
export type Action={type:string;[key:string]:any};
export const initialView=():View=>({audience:'all',activeBranchKey:null,focus:ROOT,path:[ROOT],entry:{kind:'map',ref:ROOT},density:0,pan:{x:0,y:0},camera:{scale:1},expanded:[],search:{open:false,tab:'industry',filter:'ALL',industries:[],query:'',region:'ALL',regions:[],page:0,scrollTop:0},cardId:'',sourceOpen:false,lightbox:'',archiveId:'',archiveRef:null,detailTrail:[],selectedKey:'',layer:'',pinnedLayer:'',tour:null});
export const initialState=():State=>({view:initialView(),history:[],hover:{requested:'',active:'',version:0},transition:0,moving:false,dragging:false,restored:null,assistantOpen:false,discovery:{open:false,filter:initialDiscoveryFilter()}});
const parseRef=(key:string):ObjectRef=>{const split=key.indexOf(':');return ref(key.slice(0,split) as ObjectRef['kind'],key.slice(split+1))};
const cleared=(s:State):State=>({...s,hover:{requested:'',active:'',version:s.hover.version+1}});
const snapshot=(s:State,a:Action,q:Queries):Snapshot=>({view:structuredClone({...s.view,tour:null}),scene:a.formalScene?structuredClone(a.formalScene):null,dataVersion:q.store.data_version,viewportVersion:a.viewportVersion||'1600x900'});
export function expandedFor(r:ObjectRef,density:number,q:Queries,scope:Scope):string[]{if(!density)return [];const children=q.resolveDisplaySet(r,scope).members;if(r.kind==='root'){const parents=children.filter(c=>q.object(c)?.ref.id!=='V3-APPLICATION');return [keyOf(r),...parents.map(keyOf),...(density===2?parents.flatMap(p=>q.resolveDisplaySet(p,scope).members).filter(c=>q.resolveDisplaySet(c,scope).members.length).map(keyOf):[])]}return [keyOf(r),...(density===2?children.filter(c=>q.resolveDisplaySet(c,scope).members.length).map(keyOf):[])]}
export function navigate(s:State,a:Action,q:Queries):State{
 const scope:Scope={fixtures:q.store.testOverlay.length>0,audience:s.view.audience},finish=(v:View,history=s.history,restored:Scene|null=null)=>({...cleared(s),view:{...v,tour:a.guided||a.type==='TOUR_START'?v.tour:null},history,restored,transition:s.transition+1,moving:true,assistantOpen:false,discovery:{...s.discovery,open:false}});
 if(a.type==='MOTION_DONE')return a.token===s.transition&&s.moving?{...s,moving:false}:s;
 if(a.type==='HOVER_REQUEST'&&a.key===keyOf(OPC))return s;
 if(a.type==='HOVER_REQUEST')return {...s,hover:{requested:a.key,active:a.immediate?a.key:s.hover.active,version:s.hover.version+1}};
 if(a.type==='HOVER_OPEN')return a.key===s.hover.requested&&a.version===s.hover.version&&!s.moving&&!s.dragging?{...s,hover:{...s.hover,active:a.key}}:s;
 if(a.type==='HOVER_CLEAR')return a.version!==undefined&&a.version!==s.hover.version?s:cleared(s);
 if(a.type==='LAYER')return {...s,view:{...s.view,layer:a.id||''}};
 if(a.type==='PIN_LAYER'){
  const pinned=s.view.pinnedLayer===a.id?'':a.id;
  const active=s.view.focus.kind==='root'&&s.view.density>0&&pinned?'layer:'+pinned:s.view.focus.kind==='root'?null:keyOf(s.view.focus);
  const expanded=expandedFor(s.view.focus,s.view.density,q,scope).filter(k=>!active?.startsWith('layer:')||k===keyOf(ROOT)||q.object(parseRef(k))?.layer===pinned);
  return finish({...s.view,pinnedLayer:pinned,activeBranchKey:active,expanded});
 }
 if(a.type==='DISCOVERY_OPEN')return {...cleared(s),assistantOpen:false,discovery:{...s.discovery,open:true},view:{...s.view,tour:null,cardId:'',archiveId:'',archiveRef:null,detailTrail:[],search:{...s.view.search,open:false}}};
 if(a.type==='DISCOVERY_CLOSE')return {...s,discovery:{...s.discovery,open:false}};
 if(a.type==='DISCOVERY_FILTER')return {...s,discovery:{...s.discovery,filter:{...s.discovery.filter,...a.patch,page:0,scrollTop:0}}};
 if(a.type==='DISCOVERY_PAGE')return {...s,discovery:{...s.discovery,filter:{...s.discovery.filter,page:a.page,scrollTop:0}}};
 if(a.type==='DISCOVERY_SCROLL')return {...s,discovery:{...s.discovery,filter:{...s.discovery.filter,scrollTop:a.scrollTop}}};
 if(a.type==='ASSISTANT_OPEN')return {...cleared(s),assistantOpen:true,discovery:{...s.discovery,open:false},view:{...s.view,tour:null,archiveId:'',archiveRef:null,detailTrail:[],cardId:'',sourceOpen:false,lightbox:'',search:{...s.view.search,open:false}}};
 if(a.type==='SEARCH_OPEN')return {...cleared(s),assistantOpen:false,discovery:{...s.discovery,open:false},view:{...s.view,tour:null,archiveId:'',archiveRef:null,detailTrail:[],cardId:'',sourceOpen:false,search:{...s.view.search,open:true,filter:a.filter||'ALL',industries:a.tab==='industry'&&a.filter&&a.filter!=='ALL'?[a.filter]:[],tab:a.tab||s.view.search.tab,region:a.context?s.view.search.region:'ALL',regions:a.context?s.view.search.regions:[],query:a.context?s.view.search.query:'',page:0,scrollTop:0}}};
 if(a.type==='SEARCH_TAB')return {...cleared(s),view:{...s.view,tour:null,search:{...s.view.search,tab:a.tab,filter:'ALL',industries:[],page:0,scrollTop:0}}};
 if(a.type==='SEARCH_FILTER'){const patch=a.patch||{};return {...cleared(s),view:{...s.view,tour:null,search:{...s.view.search,...patch,...('filter' in patch?{industries:s.view.search.tab==='industry'&&patch.filter!=='ALL'?[patch.filter]:[]}: 'industries' in patch?{filter:patch.industries.length===1?patch.industries[0]:'ALL'}:{}),...('region' in patch?{regions:patch.region==='ALL'?[]:[patch.region]}:'regions' in patch?{region:'ALL'}:{}),page:0,scrollTop:0}}}}
 if(a.type==='SEARCH')return {...cleared(s),view:{...s.view,tour:null,search:{...s.view.search,...a.patch}}};
 if(a.type==='SOURCE')return {...s,view:{...s.view,sourceOpen:!s.view.sourceOpen}};
 if(a.type==='IMAGE')return {...s,view:{...s.view,lightbox:a.src||''}};
 if(a.type==='ARCHIVE'){const r=a.ref||q.legacyNav(a.id)[0]||ref('archive',a.id);return {...cleared(s),assistantOpen:false,view:{...s.view,archiveId:r.id,archiveRef:r,detailTrail:s.view.archiveRef?[...s.view.detailTrail,s.view.archiveRef]:s.view.cardId?[...s.view.detailTrail,ref('business',s.view.cardId)]:s.view.detailTrail}}}
 if(a.type==='PAN')return {...cleared(s),view:{...s.view,pan:a.pan,tour:null},dragging:a.dragging,restored:null};
 if(a.type==='PAN_END')return {...s,dragging:false};
 if(a.type==='HOME')return {...initialState(),transition:s.transition+1,moving:true};
 if(a.type==='TOUR_START'){const v={...initialView(),tour:{id:a.id,step:0}};return finish(v,[...s.history,snapshot(s,a,q)],null)}
 if(a.type==='TOUR_SET')return {...s,view:{...s.view,tour:a.tour,layer:a.layer??s.view.layer},hover:a.preview&&a.preview!==keyOf(OPC)?{requested:a.preview,active:a.preview,version:s.hover.version+1}:s.hover};
 if(a.type==='TOUR_STOP')return {...cleared(s),view:{...s.view,tour:null,layer:''}};
 if(a.type==='EXIT'){
  if(s.assistantOpen)return {...cleared(s),assistantOpen:false};
  const v=s.view;if(v.lightbox)return {...s,view:{...v,lightbox:''}};if(v.archiveId){const back=v.detailTrail[v.detailTrail.length-1],toCard=back?.kind==='business'&&back.id===v.cardId;return {...cleared(s),view:{...v,archiveId:toCard?'':back?.id||'',archiveRef:toCard?null:back||null,detailTrail:v.detailTrail.slice(0,-1)}}}if(v.sourceOpen&&!a.wholeDetail)return {...s,view:{...v,sourceOpen:false}};if(v.cardId){const back=v.detailTrail[v.detailTrail.length-1];return {...cleared(s),view:{...v,cardId:'',sourceOpen:false,tour:null,archiveId:back?.id||'',archiveRef:back||null,detailTrail:v.detailTrail.slice(0,-1)}}};if(s.discovery.open)return {...s,discovery:{...s.discovery,open:false}};if(v.search.open)return {...s,view:{...v,search:{...v.search,open:false}}};if(v.pinnedLayer)return navigate(s,{...a,type:'PIN_LAYER',id:v.pinnedLayer},q);
  if(!s.history.length)return {...cleared(s),view:{...v,tour:null,layer:''}};const h=s.history[s.history.length-1];return finish({...h.view,tour:null},s.history.slice(0,-1),h.dataVersion===q.store.data_version?h.scene:null);
 }
 if(a.type==='CRUMB'){const k=keyOf(a.ref),i=s.history.map((h,i)=>({h,i})).reverse().find(x=>keyOf(x.h.view.focus)===k)?.i??-1;if(i>=0){const h=s.history[i];return finish(h.view,s.history.slice(0,i),h.dataVersion===q.store.data_version?h.scene:null)}if(k===keyOf(s.view.focus))return s;return navigate(s,{...a,type:'ENTER'},q)}
 if(a.type==='ZOOM'){
  const {view}=s;
  const direction=a.direction as number;
  const count=view.focus.kind==='root'?0:q.resolveDisplaySet(view.focus,scope).members.length;
  if(view.density>0&&count>6){
   const current=a.formalScene?.focusKey===keyOf(view.focus)?a.formalScene.arcBrowse:undefined;
   const last=(current??buildScene(view,q,scope,'',a.viewportVersion).arcBrowse!).last;
   const offset=Math.min(last,view.arcOffset??0);
   if(direction>0||offset>0){
    const next=Math.max(0,Math.min(last,offset+direction));
    return next===offset?s:finish({...view,arcOffset:next});
   }
  }
  const density=Math.max(0,Math.min(q.maxDensity(s.view.focus,scope),s.view.density+a.direction));if(a.direction<0&&s.view.density===0)return navigate(s,{...a,type:'EXIT'},q);if(density===s.view.density)return cleared({...s,view:{...s.view,tour:null}});const active=s.view.focus.kind==='root'?(s.view.pinnedLayer&&density>0?'layer:'+s.view.pinnedLayer:null):keyOf(s.view.focus);return finish({...s.view,density,activeBranchKey:active,expanded:expandedFor(s.view.focus,density,q,scope).filter(k=>!active?.startsWith('layer:')||k===keyOf(ROOT)||q.object(parseRef(k))?.layer===s.view.pinnedLayer)})}
 if(a.type==='OPEN_CARD'){
  if(!q.store.businessCards[a.id])return s;let next=s;
  if(a.entry&&keyOf(a.entry)!==keyOf(s.view.focus))next=navigate(s,{...a,type:'ENTER',ref:a.entry,entry:{kind:a.entryKind||'search',ref:a.entry},density:1},q);
  return {...cleared(next),assistantOpen:false,view:{...next.view,cardId:a.id,selectedKey:keyOf(ref('business',a.id)),sourceOpen:false,lightbox:'',archiveId:'',archiveRef:null,detailTrail:next.view.archiveRef?[...next.view.detailTrail,next.view.archiveRef]:next.view.detailTrail,search:{...next.view.search,open:a.fromSearch?next.view.search.open:false},tour:a.guided?next.view.tour:null}};
 }
 if(a.type==='ENTER'||a.type==='MORE'||a.type==='JUMP'){
  const r=a.ref as ObjectRef;if(!q.object(r))return s;
  if(['subject','product','workflow','archive','source'].includes(r.kind))return navigate(s,{type:'ARCHIVE',ref:r},q);
  if(r.kind==='test_fixture')return {...cleared(s),view:{...s.view,selectedKey:keyOf(r),tour:null}};
  if(r.kind==='business')return navigate(s,{...a,type:'OPEN_CARD',id:r.id},q);
  if(keyOf(r)===keyOf(s.view.focus)){if(a.type==='MORE')return finish({...s.view,density:Math.min(1,q.maxDensity(r,scope)),expanded:expandedFor(r,Math.min(1,q.maxDensity(r,scope)),q,scope)});return navigate(s,{...a,type:'ZOOM',direction:1},q)}
  if(!q.resolveDisplaySet(r,scope).canFocus)return s;
  const audience=r.id==='V3-OPC'?'opc':r.id==='V3-APPLICATION'?'all':s.view.audience;scope.audience=audience;
  const entry=a.entry||s.view.entry,path=r.kind==='entry'?[ROOT,r]:q.scopePathTo(r,scope),density=a.density??Math.min(1,q.maxDensity(r,scope));
  const view={...s.view,arcOffset:undefined,audience,activeBranchKey:keyOf(r),pinnedLayer:'',focus:r,path,entry,density,pan:{x:0,y:0},expanded:expandedFor(r,density,q,scope),cardId:'',sourceOpen:false,lightbox:'',archiveId:'',archiveRef:null,detailTrail:[],search:{...s.view.search,open:false},layer:'',tour:a.guided?s.view.tour:null};
  return finish(view,[...s.history,snapshot(s,a,q)]);
 }
 return s;
}
