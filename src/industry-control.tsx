import React,{useMemo,useState,useRef,useEffect} from 'react';
import {data} from './engine';import {industryTree,industryCheck,toggleIndustry,type IndustryNode} from './industry';
export function IndustryControl({selection,onChange}:{selection:string[];onChange:(ids:string[])=>void}){
 const tree=useMemo(()=>industryTree(data),[]),[open,setOpen]=useState(false),[expanded,setExpanded]=useState<Set<string>>(()=>new Set()),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[open]);
 const expand=(id:string)=>setExpanded(prev=>{const next=new Set(prev);next.has(id)?next.delete(id):next.add(id);return next});
 const render=(n:IndustryNode,depth:number)=>{const state=industryCheck(data,n.id,selection),shown=expanded.has(n.id);return <li key={n.id} role="treeitem" data-industry-id={n.id} aria-expanded={n.children.length?shown:undefined}>
  <div className="geo-tree-row" style={{paddingLeft:depth*17+5}}>{n.children.length?<button className="geo-expand" aria-label={(shown?'收起':'展开')+n.name} onClick={()=>expand(n.id)}>{shown?'▾':'▸'}</button>:<span className="geo-leaf-space"/>}<label><input type="checkbox" aria-label={'选择行业'+n.name} checked={state.checked} aria-checked={state.indeterminate?'mixed':state.checked} ref={el=>{if(el)el.indeterminate=state.indeterminate}} onChange={e=>onChange(toggleIndustry(data,selection,n.id,e.target.checked))}/><span>{n.name}</span></label></div>
  {n.children.length>0&&shown&&<ul role="group">{n.children.map(c=>render(c,depth+1))}</ul>}
 </li>};
 const names=selection.map(id=>tree.nodes[id]?.name).filter(Boolean),summary=names.length?names.slice(0,2).join('、')+(names.length>2?' 等'+names.length+'项':''):'全部行业';
 return <div className="geography-control industry-control" ref={root} onWheel={e=>e.stopPropagation()} onContextMenu={e=>e.stopPropagation()} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);button.current?.focus()}}}>
  <span className="control-label">分类</span><button ref={button} className="geo-trigger" aria-label="行业筛选" aria-expanded={open} aria-controls="industry-tree" title={names.join('、')||'全部行业'} onClick={()=>setOpen(!open)}><span>{summary}</span><span aria-hidden="true">⌄</span></button>
  {open&&<div className="geo-popup industry-popup" id="industry-tree"><div className="geo-popup-head"><span>行业多选</span><button onClick={()=>onChange([])}>清除行业</button><button aria-label="展开全部行业" onClick={()=>setExpanded(new Set(Object.keys(tree.nodes)))}>展开全部</button><button aria-label="关闭行业树" onClick={()=>{setOpen(false);button.current?.focus()}}>收起</button></div><ul className="geo-tree" role="tree" aria-label="行业树" aria-multiselectable="true">{tree.roots.map(n=>render(n,0))}</ul></div>}
 </div>;
}
