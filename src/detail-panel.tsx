import React,{useLayoutEffect,useRef} from 'react';
import {Glyph} from './art';

type DetailPanelProps={
 kind:string;id:string;title:string;overline?:string;onClose:()=>void;onOutside:()=>void;
 businessId?:string;subjectId?:string;productIds?:string[];
 headerMedia?:React.ReactNode;titleActions?:React.ReactNode;children:React.ReactNode;drawer?:React.ReactNode;
};

const headings:Record<string,[string,string]> = {
 subject:['经营主体资料','building'], product:['产品与作品资料','cube'],
 business:['具体业务','document'], community:['社区公开资料','people'],
 workflow:['任务流程','workflow'], source:['公开来源','book'], archive:['公开资料摘要','document'],
};

export function DetailPanel({kind,id,title,overline,onClose,onOutside,businessId,subjectId,productIds,headerMedia,titleActions,children,drawer}:DetailPanelProps){
 const operating=Boolean(businessId);
 const [heading,icon]=headings[kind]??headings.archive;
 const overlay=useRef<HTMLDivElement>(null);
 const pressedOutside=useRef(false);
 useLayoutEffect(()=>{
  const node=overlay.current;
  const app=node?.parentElement;
  if(!node||!app)return;
  const top=app.querySelector('.top-tools');
  const bottom=app.querySelector('.guide-tags');
  const measure=()=>{
   const bounds=app.getBoundingClientRect();
   const controlsBottom=(top?.getBoundingClientRect().bottom??bounds.top)-bounds.top;
   // Narrow windows share the breadcrumb's horizontal space. Reserve room for
   // the path's wrapped lines without moving the panel when the path changes.
   const breadcrumbSpace=bounds.width<=650?175:bounds.width<=960?Math.max(94,bounds.height*.138)+54:0;
   const topEdge=Math.max(controlsBottom,breadcrumbSpace);
   const bottomEdge=bottom?.getBoundingClientRect().top??bounds.bottom;
   node.style.setProperty('--detail-top',topEdge+14+'px');
   node.style.setProperty('--detail-bottom',bounds.bottom-bottomEdge+14+'px');
  };
  measure();
  const observer=new ResizeObserver(measure);
  for(const element of [app,top,bottom])if(element)observer.observe(element);
  return ()=>observer.disconnect();
 },[]);
 return <div className="overlay card-overlay detail-backdrop" data-panel-kind={kind} ref={overlay}
  onPointerDown={event=>{
   pressedOutside.current=event.isPrimary&&event.button===0&&event.target===event.currentTarget;
   if(pressedOutside.current)event.preventDefault();
  }}
  onPointerCancel={()=>{pressedOutside.current=false;}}
  onClick={event=>{
   const outside=pressedOutside.current&&event.target===event.currentTarget;
   pressedOutside.current=false;
   if(outside){event.stopPropagation();onOutside();}
  }}>
  <section className={'business-card panel functional-window side-detail'+(operating?'':' archive-summary')} role="dialog"
   aria-label={operating?'经营卡':'归档资料'} aria-modal="false" data-detail-panel="true"
   data-record-kind={kind} data-record-id={id} data-business-id={businessId}
   data-subject-id={subjectId} data-product-ids={productIds?.join(',')} key={kind+':'+id}>
   <header className="function-head">
    <h2><Glyph name={icon} size={22}/>{heading}</h2>
    <button type="button" className="card-close function-close" aria-label={operating?'关闭经营卡':'关闭'} autoFocus onClick={onClose}>
     <span aria-hidden="true">×</span>
    </button>
   </header>
   <div className="function-scroll detail-scroll" tabIndex={0} aria-label={title+'的资料'}>
    <div className="card-copy">
     {headerMedia}
     {overline&&overline!==heading&&<span className="overline">{overline}</span>}
     <div className="detail-heading"><h2>{title}</h2>{titleActions}</div>
     {children}
    </div>
    {drawer}
   </div>
  </section>
 </div>;
}
