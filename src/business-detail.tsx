import React from 'react';
import {data,queries as q} from './engine';
import {DetailPanel} from './detail-panel';
import {calendarDate,visibleSubtitle,visibleFacts} from './presentation';
import {ref,type BusinessCard} from './schema';
import type {Action} from './navigation';

export function BusinessDetail({card,sourceOpen,send,sources}:{card:BusinessCard;sourceOpen:boolean;
 send:(a:Action)=>void;sources:(ids:string[])=>React.ReactNode}){
 const assets=card.assets.map(id=>data.assets[id]).filter(a=>a?.data_url&&a.export_approved===true);
 const facts=visibleFacts(card.facts);
 const subtitle=visibleSubtitle(card.subtitle);
 const workflows=Object.values(data.workflows).filter(w=>w.business_id===card.business_id&&w.steps?.length);
 const media=assets.length?<aside className="compact-product-images">{assets.slice(0,2).map((a,i)=>
  <button key={i} aria-label="放大产品图片" onClick={()=>send({type:'IMAGE',src:a.data_url})}>
   <img src={a.data_url} alt="产品或交付成果"/>
  </button>)}</aside>:card.image_placeholder?<div className="product-thumbnail-placeholder">产品截图待补</div>:null;
 const drawer=sourceOpen&&<section className="source-drawer">
  <div className="panel-head"><h3>来源与研究边界</h3><button onClick={()=>send({type:'SOURCE'})}>收起来源</button></div>
  {sources([...new Set([...card.source_ids,...facts.flatMap(f=>f.source_ids)])])}
  {[...new Set(card.unknown)].map(note=><p className="research-boundary" key={note}>{note}</p>)}
 </section>;
 const owner=q.object(ref('subject',card.subject_id));
 return <DetailPanel kind="business" id={card.business_id} title={card.title}
  overline={card.is_test?'隔离测试业务':'具体业务 · '+(owner?.name||card.operator)}
  onClose={()=>send({type:'EXIT'})} onOutside={()=>send({type:'EXIT',wholeDetail:true})} businessId={card.business_id}
  subjectId={card.subject_id} productIds={card.product_ids} headerMedia={media} drawer={drawer}>
  {subtitle&&subtitle!==card.title&&!facts.some(f=>calendarDate(f.text)===subtitle)&&<p className="operator">{subtitle}</p>}
  {facts.map(f=><section className="card-section" key={f.id} data-fact-id={f.id}>
   <h3>{f.label}{f.as_of&&<small>{calendarDate(f.as_of)}</small>}</h3>
   {f.metric_value&&!f.text.includes(f.metric_value)&&<strong className="metric-value">{f.metric_value}</strong>}
   <p>{calendarDate(f.text)}</p>
  </section>)}
  {workflows.map(w=><button className="source-link" key={w.id}
   onClick={()=>send({type:'ARCHIVE',ref:ref('workflow',w.id)})}>任务流程</button>)}
  <section className="card-section">
   <h3>主体与产品资料</h3>
   <div className="detail-actions">{owner&&<button data-owner-ref={card.subject_id} onClick={()=>send({type:'ARCHIVE',ref:owner.ref})}>{owner.name}</button>}
   {q.productRoots(card.product_ids).map(id=><button key={id} data-product-ref={id}
    onClick={()=>send({type:'ARCHIVE',ref:ref('product',id)})}>{q.object(ref('product',id))?.name}</button>)}</div>
  </section>
  <button className="source-link" onClick={()=>send({type:'SOURCE'})}>来源</button>
 </DetailPanel>;
}
