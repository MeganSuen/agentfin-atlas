import React from 'react';import {data,queries as q} from './engine';import {ref,type Kind,type Evidence} from './schema';import {calendarDate,publicStatus,visibleFacts} from './presentation';import type {Action} from './navigation';
import {DetailPanel} from './detail-panel';
import {directoryIdentityBadge} from './directory-identity';

type DossierMatch={product_ids:string[];business_ids:string[]};
export function Dossier({id,kind,send,sources,relations=[],match}:{id:string;kind?:Kind;relations?:Evidence[];
 match?:DossierMatch;send:(a:Action)=>void;sources:(ids:string[])=>React.ReactNode}){
 const effective=kind||(data.communities[id]?'community':data.subjects[id]?'subject':data.products[id]?'product':data.workflows[id]?'workflow':data.businesses[id]?'business':data.sources[id]?'source':'archive');
 const community=effective==='community'?data.communities[id]:null,subject=effective==='subject'?data.subjects[id]:null,product=effective==='product'?data.products[id]:null,workflow=effective==='workflow'?data.workflows[id]:null,source=effective==='source'?data.sources[id]:null,card=effective==='business'?data.businessCards[id]:null,arch=effective==='archive'?data.archive.catalogue[id]:null,record=community||subject||product||workflow||source||arch||(effective==='business'?data.businesses[id]:null);
 if(!record)return null;
 const links=data.relations.communityLinks.filter(l=>community?l.community_id===id:subject?l.subject_id===id:false),owned=Object.values(data.businesses).filter(b=>data.businessCards[b.id]&&(b.owner_id===id||b.product_ids.includes(id))),g=(data as any).geography,geo=subject?g.records.filter((r:any)=>r.subject_id===id):community?g.community_records.filter((r:any)=>r.community_id===id):[];
 const products=subject?q.productRoots(Object.keys(data.products).filter(pid=>
  (data.products[pid].owner_id||data.products[pid].subject_id)===id)).map(pid=>[pid,data.products[pid]] as const):[];
 const family=product?q.productFamily(id):null;
 const sourceIds=[...new Set<string>([...(source?[id]:[]),...(record.source_ids||[]),...links.flatMap(l=>l.source_ids||[]),...geo.flatMap((r:any)=>r.source_ids||[]),...(workflow?.steps||[]).flatMap((t:any)=>t.source_ids||[])])];
 const title=record.name||record.title||record.display_name||record.label||id;
 const summary=subject&&/^sector:[a-z][a-z0-9-]*$/.test(record.summary||'')?'':record.summary;
 const matchedProducts=subject?(match?.product_ids||[]).filter(pid=>data.products[pid]?.owner_id===id):[];
 const matchedBusinesses=subject?owned.filter(b=>match?.business_ids.includes(b.id)):[];
 const rest=owned.filter(b=>!matchedBusinesses.includes(b));
 const openProduct=(pid:string)=>send({type:'ARCHIVE',ref:ref('product',pid)});
 const openBusiness=(bid:string)=>send({type:'OPEN_CARD',id:bid,fromSearch:true});
 const overline=card&&!data.businesses[id].owner_id?'独立平台规则':undefined;
 const badge=subject?directoryIdentityBadge(subject.subject_type,subject.identity_status):null;
 return <DetailPanel kind={effective} id={id} title={title} overline={record.synthetic?'合成示例':overline} subjectId={subject?id:undefined}
  onClose={()=>send({type:'EXIT'})} onOutside={()=>send({type:'EXIT',wholeDetail:true})}
  titleActions={badge&&<span className="directory-identity" data-category={badge.category}>{badge.label}</span>}>
 {subject&&(matchedProducts.length>0||matchedBusinesses.length>0)&&<section className="card-section detail-matches">
  <h3>本次检索命中</h3>
  <div className="detail-actions">{matchedProducts.map(pid=><p key={pid}>
   <button data-product-ref={pid} data-match-product-ref={pid} onClick={()=>openProduct(pid)}>{q.object(ref('product',pid))?.name}</button> · 产品
  </p>)}
  {matchedBusinesses.map(b=><p key={b.id}>
   <button data-business-ref={b.id} data-match-business-ref={b.id} onClick={()=>openBusiness(b.id)}>{b.display_name||b.name}</button> · 业务
  </p>)}</div>
 </section>}
 {record.display_name&&record.display_name!==title&&<p>{record.display_name}</p>}{summary&&summary!==title&&summary!=='未知'&&<p>{calendarDate(summary)}</p>}
 {subject&&<><p className="detail-identity-note">{subject.subject_type||subject.identity_status||'主体身份待核'}</p>
 {subject.identity_status&&subject.subject_type&&subject.identity_status!==subject.subject_type&&<p className="detail-identity-note">{subject.identity_status}</p>}{subject.aliases&&subject.aliases!=='未知'&&subject.aliases!==title&&<p>别名：{subject.aliases}</p>}</>}
 {community&&<>{Object.entries(community.public_details||{}).map(([label,value])=><section className="card-section" key={label}><h3>{label}</h3><p>{calendarDate(value)}</p></section>)}{!community.public_details&&<section className="card-section"><h3>载体及资源</h3><p>{[community.carrier_type,community.resources,publicStatus(community.status||'')].filter(Boolean).join('；')}</p></section>}<section className="card-section"><h3>有据关联主体</h3>{links.length?<div className="detail-actions">{links.map(l=><p key={l.relation_id}><button onClick={()=>send({type:'ARCHIVE',id:l.subject_id,ref:ref('subject',l.subject_id)})}>{data.subjects[l.subject_id]?.display_name||data.subjects[l.subject_id]?.name}</button> · {l.relation||publicStatus(l.relation_type||l.status)}{l.as_of?' · '+calendarDate(l.as_of):''}</p>)}</div>:<p>本库暂未录入具名成员</p>}</section><div className="detail-actions"><button onClick={()=>send({type:'SEARCH_OPEN',tab:'community',filter:id,context:true})}>检索关联主体</button> <button onClick={()=>send({type:'ENTER',ref:ref('community',id)})}>沿星图查看有据关联</button></div></>}
 {subject&&<><section className="card-section"><h3>{matchedProducts.length?'其他产品与作品':'自有产品与作品'}</h3>{products.length?<div className="detail-actions">{products.filter(([pid])=>!matchedProducts.includes(pid)).map(([pid,p])=><p key={pid}><button data-product-ref={pid} onClick={()=>openProduct(pid)}>{p.display_name||p.name}</button></p>)}</div>:<p>本库暂未录入具名产品</p>}</section>{!owned.length&&<p>本库暂未录入可开卡业务，保留已有身份和关系资料。</p>}{links.length>0&&<section className="card-section"><h3>社区关系</h3><div className="detail-actions">{links.map(l=><p key={l.relation_id}><button onClick={()=>send({type:'ARCHIVE',id:l.community_id,ref:ref('community',l.community_id)})}>{data.communities[l.community_id]?.name}</button> · {l.relation||publicStatus(l.relation_type||l.status)} · {calendarDate(l.as_of||'原资料时点')}</p>)}</div></section>}</>}
 {geo.some((r:any)=>r.raw&&r.raw!=='未知')&&<section className="card-section"><h3>地点与依据</h3>{geo.filter((r:any)=>r.raw&&r.raw!=='未知').map((r:any,i:number)=><p key={i}>{r.kind}：{r.raw}；{r.query_eligible?'按所列来源及地点性质使用':'仅线索，不作地域命中'}{r.as_of?' · '+calendarDate(r.as_of):''}</p>)}</section>}
 {workflow&&(workflow.steps||[]).map((t:any)=><section className="card-section" key={t.id}><h3>{t.label}</h3><p>{t.value||'尚未披露'}{t.limit?'；'+t.limit:''}</p></section>)}
 {workflow?.parent_workflow_id&&<button onClick={()=>send({type:'ARCHIVE',id:workflow.parent_workflow_id,ref:ref('workflow',workflow.parent_workflow_id)})}>查看完整任务流程</button>}
 {product&&(product.owner_id||product.subject_id)&&<p className="detail-actions">经营主体：<button onClick={()=>send({type:'ARCHIVE',id:product.owner_id||product.subject_id,ref:ref('subject',product.owner_id||product.subject_id)})}>{q.object(ref('subject',product.owner_id||product.subject_id))?.name}</button></p>}
 {family?.parent&&<section className="card-section" data-product-relation-id={family.parent.id}>
  <h3>所属产品系列</h3>
  <button data-product-ref={family.parent.to_ref.id} onClick={()=>send({type:'ARCHIVE',ref:family.parent!.to_ref})}>
   {q.object(family.parent.to_ref)?.name}
  </button>
  {sources(family.parent.source_ids)}
 </section>}
 {!!family?.children.length&&<section className="card-section">
  <h3>下属产品系列与具体型号</h3>
  <div className="detail-actions">{family.children.map(edge=><p key={edge.id} data-product-relation-id={edge.id}>
   <button data-product-ref={edge.from_ref.id} onClick={()=>send({type:'ARCHIVE',ref:edge.from_ref})}>
    {q.object(edge.from_ref)?.name}
   </button>
   <small> {edge.relation==='variant_of'?'型号':'系列'}</small>
  </p>)}</div>
 </section>}
 {rest.length>0&&!card&&<section className="card-section"><h3>{matchedBusinesses.length||matchedProducts.length?'其他业务':'相关业务'}</h3><div className="detail-actions">{rest.map(b=><p key={b.id}><button data-business-ref={b.id} onClick={()=>openBusiness(b.id)}>{b.name}</button></p>)}</div></section>}
 {card&&visibleFacts(card.facts).map(f=><section className="card-section" key={f.id} data-fact-id={f.id}><h3>{f.label}{f.as_of&&<small>{calendarDate(f.as_of)}</small>}</h3><p>{calendarDate(f.text)}</p></section>)}
 {relations.length>0&&<section className="card-section"><h3>分类关联依据</h3>{relations.map((e,i)=><div key={i} data-relation-classification={String(e.classification_id||'')}><p>{data.classifications[String(e.classification_id)]?.name} · {String(e.reason||'有来源的研究关联')}</p>{sources(e.source_ids)}</div>)}</section>}
 {source?.supports&&<section className="card-section"><h3>资料支持范围</h3><p>{source.supports}</p></section>}{source?.verification_note&&<p>{source.verification_note}</p>}
 {record.type&&!subject&&!community&&<p>{publicStatus(record.type)}</p>}{record.status&&!source&&<p>{publicStatus(record.status)}</p>}{sources(sourceIds)}
 </DetailPanel>;
}
