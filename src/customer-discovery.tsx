import React,{useLayoutEffect,useMemo,useRef} from 'react';
import {data} from './engine';
import {GeographyControl} from './geography-control';
import type {Action} from './navigation';
import {queryDiscovery,type DiscoveryFilter} from './discovery-model';
import {discoveryIndex,useLocalDate} from './research-index';
import {Glyph} from './art';

export function CustomerDiscovery({filter,send}:{filter:DiscoveryFilter;send:(a:Action)=>void}){
 const today=useLocalDate(),result=useMemo(()=>queryDiscovery(data,discoveryIndex,filter,today),[filter,today]),scroll=useRef<HTMLDivElement>(null);
 const update=(patch:Partial<DiscoveryFilter>)=>send({type:'DISCOVERY_FILTER',patch});
 useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=filter.scrollTop},[filter.page,filter.mode,filter.from,filter.to,filter.regions,filter.query]);
 const startMonth=filter.mode==='months'?filter.from:result.window.start.slice(0,7),endMonth=filter.mode==='months'?filter.to:result.window.end.slice(0,7);
 const periodLabel={quarter:'近三个月',recent:'近半年',year:'近一年',months:'自定义时段'}[filter.mode];
 const inspect=(id:string)=>{send({type:'DISCOVERY_SCROLL',scrollTop:scroll.current?.scrollTop||0});send({type:'ARCHIVE',ref:{kind:'subject',id}})};
 return <div className="overlay" onClick={()=>send({type:'DISCOVERY_CLOSE'})}><section className="directory discovery-window panel functional-window" role="dialog" aria-label="发现新客户" onClick={e=>e.stopPropagation()}>
  <header className="function-head">
   <h2><Glyph name="person-add" size={22}/>发现新客户</h2>
   <button type="button" className="function-close" aria-label="关闭" autoFocus onClick={()=>send({type:'DISCOVERY_CLOSE'})}><span aria-hidden="true">×</span></button>
  </header>
  <div className="discovery-chrome">
  <p className="discovery-intro">{data.build_scope==='synthetic_demo'?periodLabel+'合成示例主体 · 仅演示检索和日期口径。':periodLabel+'公开报道主体 · 仅为进一步研究的公开线索，不代表新注册企业、银行新客户或已验证的拓客机会。'}</p>
  <div className="discovery-controls v341-controls">
   <label>公开报道时间<select aria-label="公开报道时间" value={filter.mode} onChange={e=>update({mode:e.target.value as DiscoveryFilter['mode'],from:startMonth,to:endMonth})}><option value="quarter">近三个月</option><option value="recent">近半年</option><option value="year">近一年</option><option value="months">自定义</option></select></label>
   <label>开始月份<input aria-label="开始月份" type="month" value={startMonth} max={today.slice(0,7)} onChange={e=>update({mode:'months',from:e.target.value,to:endMonth})}/></label>
   <label>结束月份<input aria-label="结束月份" type="month" value={endMonth} max={today.slice(0,7)} onChange={e=>update({mode:'months',from:startMonth,to:e.target.value})}/></label>
   <GeographyControl regions={filter.regions} onChange={regions=>update({regions})}/>
   <label>关键词<input aria-label="发现线索关键词" placeholder="主体、产品或经营业务" value={filter.query} onChange={e=>update({query:e.target.value})}/></label>
  </div>
  <p className="filter-count">符合条件：<b data-testid="discovery-count">{result.total}</b> 个主体</p>
  {result.window.error&&<p role="alert">{result.window.error}</p>}
  </div>
  <div className="directory-results discovery-results function-scroll" ref={scroll}>
   {!result.total&&<p className="empty-note">当前条件无符合报道口径的主体。可调整月份、地区或关键词；未核实的来源不会补成报道。</p>}
   {result.pageRows.map(row=>{const article=row.latest,locations=[...new Set(row.locations.map((r:any)=>r.raw||[r.place.province,r.place.city].filter(Boolean).join(' · ')))];const descriptions=[...new Set([...row.products.map(p=>p.name),...row.businesses.map(b=>b.name)])];return <article className="discovery-row" key={row.id} data-discovery-subject={row.id}>
    <div className="discovery-row-heading">
     <time>{article.date.display}{article.date.precision==='month'&&<small>（月精度）</small>}</time>
     <div className="discovery-row-title">
      <h3>{row.subject.display_name||row.subject.name}</h3>
      <span className="discovery-business">{descriptions.slice(0,3).join('；')||row.subject.summary||'产品或业务资料待补充'}</span>
     </div>
    </div>
    <button type="button" className="directory-row-action" onClick={()=>inspect(row.id)}><Glyph name="external" size={16}/>查看详情</button>
    <div className="discovery-row-details">
     <p className="discovery-location">主体地域线索：{locations.join('；')||'地点待核'}<small>公开地点依据，不等于工商注册地址。</small></p>
     <div className="discovery-source"><span>{article.publisher}</span>{article.kind==='example'?<span>虚构记录</span>:<a href={article.url} target="_blank" rel="noopener noreferrer">原始报道 ↗</a>}</div>
     <small className="discovery-basis">归属依据：{article.basis.map((b:string)=>b.replace(/业务归属：(.+)/,(_,id)=>'业务：'+(data.businesses[id]?.name||'主体业务')).replace(/经营卡证据：(.+)/,(_,id)=>'经营资料：'+(data.businesses[id]?.name||'主体经营卡')).replace(/产品归属：(.+)/,(_,id)=>'产品：'+(data.products[id]?.name||'主体产品'))).join('；')}</small>
     {row.reports.length>1&&<details><summary>其他报道来源（{row.reports.length-1}，含时间窗外）</summary>{row.reports.filter(r=>r!==article).map(r=><div className="discovery-other-source" key={r.url}><time>{r.date.display}</time><span>{r.publisher}</span>{r.kind==='example'?<span>虚构记录</span>:<a href={r.url} target="_blank" rel="noopener noreferrer">查看原文 ↗</a>}</div>)}</details>}
    </div>
   </article>})}
  </div>
  <div className="directory-pagination function-footer"><span>第{result.page+1}/{result.pageCount}页</span><button disabled={!result.page} onClick={()=>send({type:'DISCOVERY_PAGE',page:result.page-1})}>上一页</button><button disabled={result.page+1>=result.pageCount} onClick={()=>send({type:'DISCOVERY_PAGE',page:result.page+1})}>下一页</button></div>
 </section></div>;
}
