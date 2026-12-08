import {useLayoutEffect,useRef} from 'react';
import {data,queries as q} from './engine';
import {keyOf,ref} from './schema';
import {GeographyControl} from './geography-control';
import type {Search,Action} from './navigation';
import {IndustryControl} from './industry-control';
import {Glyph} from './art';
import {useDirectoryFocus} from './directory-focus';
import {directoryIdentityBadge} from './directory-identity';

const entryTabs=[['industry','按行业','layers'],['community','按社区','people'],['mode','按经营模式','workflow']] as const;

function subjectGlyph(type:string) {
 if(/^(个人|报道具名创业者)/.test(type))return 'person';
 if(/^(团队|非营利|生态服务组织)/.test(type))return 'people';
 if(/^(企业（|报道企业)/.test(type))return 'building';
 return 'box';
}

export function Directory({search,audience,focusScope,send}:{search:Search;audience:'all'|'opc';focusScope:string;send:(a:Action)=>void}){
 const result=q.directory(search,{fixtures:false,audience});
 const scroll=useRef<HTMLDivElement>(null),overlay=useRef<HTMLDivElement>(null),lastResult=useRef<HTMLElement|null>(null);
 useDirectoryFocus(overlay,focusScope,lastResult);
 useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=search.scrollTop},[search.open,search.page]);
 const labels={industry:'全部行业',community:'全部社区',mode:'全部经营模式'};
 const options=search.tab==='community'?Object.values(data.communities).map(c=>({id:c.id,name:c.name})):
  search.tab==='mode'?Object.values(data.entries).filter(e=>e.entry_kind==='revenue_mode').map(e=>({id:e.id,name:e.name})):
  q.classificationOptions().map(c=>({id:c.id,name:'　'.repeat(c.depth)+c.name}));

 function close(){send({type:'SEARCH',patch:{open:false}});}
 function choose(row:(typeof result.rows)[number],trigger:HTMLButtonElement){
  const {ref:r}=row;
  lastResult.current=trigger;
  if(scroll.current)send({type:'SEARCH',patch:{scrollTop:scroll.current.scrollTop}});
  if(r.kind==='business'&&data.businesses[r.id]?.owner_id)send({type:'OPEN_CARD',id:r.id,fromSearch:true});
  else send({type:'ARCHIVE',id:r.id,ref:r});
 }

 return <div className="overlay enterprise-overlay" ref={overlay} onClick={close}>
  <section className="directory panel functional-window enterprise-dialog" role="dialog" tabIndex={-1}
   aria-label="智能体企业库检索" aria-modal={focusScope==='directory'?true:undefined} onClick={e=>e.stopPropagation()}>
   <header className="function-head">
    <h2 id="enterprise-title"><Glyph name="database" size={22}/>智能体企业库检索{audience==='opc'?' · OPC范围':''}</h2>
    <button type="button" className="function-close" aria-label="关闭" onClick={close}><span aria-hidden="true">×</span></button>
   </header>
   <div className="directory-chrome">
    <div className="entry-tabs">{entryTabs.map(([tab,label,icon])=><button key={tab} type="button"
     aria-pressed={search.tab===tab} onClick={()=>send({type:'SEARCH_TAB',tab})}><Glyph name={icon} size={17}/>{label}</button>)}</div>
    <div className="directory-controls v341-controls">
     {search.tab==='industry'?<IndustryControl selection={search.industries} onChange={industries=>send({type:'SEARCH_FILTER',patch:{industries}})}/>:
      <select aria-label="入口分类" value={search.filter} onChange={e=>send({type:'SEARCH_FILTER',patch:{filter:e.target.value}})}>
       <option value="ALL">{labels[search.tab]}</option>{options.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}
     <GeographyControl regions={search.regions} onChange={regions=>send({type:'SEARCH_FILTER',patch:{regions}})}/>
     <label className="directory-query">
      <Glyph name="search" size={18}/>
      <input aria-label="资料关键词" placeholder="业务、主体、产品或社区" value={search.query}
       onChange={e=>send({type:'SEARCH_FILTER',patch:{query:e.target.value}})}/>
     </label>
    </div>
    <p className="filter-count" data-testid="filter-count">筛选结果：<b>{result.subjectCount}</b>个经营主体 · {result.businessCount}项业务
     <small>{result.referenceCount}项参考资料另列，不计经营主体</small></p>
   </div>
   <div className="directory-results function-scroll" ref={scroll} role="region" aria-label="检索结果" tabIndex={0}>
    {!result.subjectCount&&<p className="empty-note">{result.emptyMessage}</p>}
    {result.pageRows.map(row=>{
     const r=row.ref,n=q.object(r),owner=data.subjects[row.subject_id];
     const identity=owner.subject_type||owner.identity_status||'主体身份待核';
     const badge=directoryIdentityBadge(owner.subject_type,owner.identity_status);
     const loc=[...new Set(result.geoEvidence[row.subject_id]?.flatMap(x=>x.place?
      [[x.place.region||x.place.city||x.place.country,x.kind].join(' · ')]:[]))].join('；');
     return <button type="button" className="directory-row" key={keyOf(r)} data-result-key={keyOf(r)} data-subject-ref={row.subject_id}
      onClick={e=>choose(row,e.currentTarget)}>
      <span className="directory-subject-icon"><Glyph name={subjectGlyph(identity)} size={23}/></span>
      <span className="directory-row-body">
       <span className="directory-row-heading"><strong>{n?.name||r.id}</strong><span className="directory-identity" data-category={badge.category} title={identity}>{badge.label}</span></span>
       {row.candidate&&<span className="directory-meta">模式待核/收费未披露</span>}
       {row.product_ids.length>0&&<span className="directory-meta">匹配产品：{row.product_ids.map(id=>q.object(ref('product',id))?.name).join('、')}</span>}
       {row.business_ids.length>0&&<span className="directory-meta">匹配业务：{row.business_ids.map(id=>q.object(ref('business',id))?.name).join('、')}</span>}
       {loc&&<span className="location-basis directory-meta">{loc}</span>}
      </span>
      <span className="directory-row-action"><Glyph name="external" size={16}/>查看详情</span>
     </button>;
    })}
    {result.referenceRows.length>0&&<details className="related-references">
     <summary>相关资料 · {result.referenceCount}项（不计经营主体与业务）</summary>
     {result.referenceRows.map(row=><button type="button" className="archive-row" key={keyOf(row.ref)}
      data-result-key={keyOf(row.ref)} data-archive-id={row.ref.id} onClick={e=>choose(row,e.currentTarget)}>
      <strong>{q.object(row.ref)?.name||row.ref.id}</strong>
      <span>{({community:'社区资料',business:'独立平台规则',archive:'公开资料'} as Record<string,string>)[row.ref.kind]||'相关资料'}</span>
     </button>)}
    </details>}
   </div>
   <div className="directory-pagination function-footer"><span>第{result.page+1}/{result.pageCount}页</span>
    <button type="button" disabled={result.page===0} onClick={()=>send({type:'SEARCH',patch:{page:result.page-1,scrollTop:0}})}>上一页</button>
    <button type="button" disabled={result.page+1>=result.pageCount} onClick={()=>send({type:'SEARCH',patch:{page:result.page+1,scrollTop:0}})}>下一页</button>
    {search.filter!=='ALL'&&<button type="button" onClick={()=>{
     const entry=ref(search.tab==='community'?'community':search.tab==='mode'?'entry':'classification',search.filter);
     send({type:'ENTER',ref:entry,entry:{kind:search.tab,ref:entry}});
    }}>在星图查看此入口</button>}
   </div>
  </section>
 </div>;
}
