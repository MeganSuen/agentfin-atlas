import React,{useMemo,useState,useRef,useEffect} from 'react';
import {data} from './engine';import {buildGeographyTree,selectedRegions,regionCheckState,toggleRegion,type GeoTreeNode} from './geography';
export function GeographyControl({regions,onChange}:{regions:string[];onChange:(ids:string[])=>void}){
 const tree=useMemo(()=>buildGeographyTree(data),[]),selection=selectedRegions(data,{regions}),[open,setOpen]=useState(false),[expanded,setExpanded]=useState<Set<string>>(()=>new Set()),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[open]);
 const expand=(id:string)=>setExpanded(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next});
 const render=(n:GeoTreeNode,depth:number)=>{const state=regionCheckState(data,n.id,selection,tree),isOpen=expanded.has(n.id);return <li key={n.id} role="treeitem" aria-expanded={n.children.length?isOpen:undefined} data-geo-id={n.id}>
  <div className="geo-tree-row" style={{paddingLeft:depth*17+5}}>{n.children.length?<button className="geo-expand" aria-label={(isOpen?'收起':'展开')+n.name} onClick={()=>expand(n.id)}>{isOpen?'▾':'▸'}</button>:<span className="geo-leaf-space"/>}<label><input type="checkbox" aria-label={'选择'+n.name} checked={state.checked} aria-checked={state.indeterminate?'mixed':state.checked} ref={e=>{if(e)e.indeterminate=state.indeterminate}} onChange={e=>onChange(toggleRegion(data,selection,n.id,e.target.checked))}/><span>{n.name}</span></label></div>
  {n.children.length>0&&isOpen&&<ul role="group">{n.children.map(c=>render(c,depth+1))}</ul>}
 </li>};
 const names=selection.map(id=>tree.nodes[id]?.name).filter(Boolean),summary=names.length?names.slice(0,2).join('、')+(names.length>2?' 等'+names.length+'项':''):'全部地域';
 return <div className="geography-control" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();e.preventDefault();setOpen(false);button.current?.focus()}}} onWheel={e=>e.stopPropagation()} onContextMenu={e=>e.stopPropagation()}>
  <span className="control-label">地域</span><button ref={button} className="geo-trigger" aria-label="地域筛选" aria-expanded={open} aria-controls="geography-tree" title={names.join('、')||'全部地域'} onClick={()=>setOpen(!open)}><span>{summary}</span><span aria-hidden="true">⌄</span></button>
  {open&&<div className="geo-popup" id="geography-tree"><div className="geo-popup-head"><span>地域多选</span><button onClick={()=>onChange([])}>清除地域</button><button aria-label="关闭地域树" onClick={()=>{setOpen(false);button.current?.focus()}}>收起</button></div><ul className="geo-tree" role="tree" aria-label="地域树" aria-multiselectable="true">{tree.roots.map(n=>render(n,0))}</ul></div>}
 </div>;
}
