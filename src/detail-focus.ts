import {useLayoutEffect,useRef,type RefObject} from 'react';
import {trapSurfaceFocus} from './directory-focus';

type Control=HTMLElement|SVGElement;
const controlSelector='button, [role="button"], a[href], summary';
const selectors=['data-object-key','data-product-ref','data-business-ref','data-source-ref','data-owner-ref','aria-label'];
const canFocus=(node:Control|null|undefined):node is Control=>
  Boolean(node?.isConnected&&node.tabIndex>=0&&node.getClientRects().length&&!node.matches(':disabled,[aria-hidden="true"]')&&!node.closest('[inert]'));

const equivalent=(previous:Control|null|undefined,surface:HTMLElement)=>{
  if(!previous)return;
  const key=selectors.find(id=>previous.hasAttribute(id));
  return Array.from(surface.querySelectorAll<Control>(controlSelector)).find(node=>canFocus(node)&&
    (key?node.getAttribute(key)===previous.getAttribute(key):
      node.tagName===previous.tagName&&node.textContent===previous.textContent));
};

export function useDetailFocus(root:RefObject<HTMLDivElement>,key:string,depth:number,managedByDirectory:boolean){
  const eventControl=useRef<Control|null>(null);
  const entry=useRef<Control|null>(null);
  const stack=useRef<{key:string;opener:Control|null}[]>([]);
  function capture(target:EventTarget){
    if(!(target instanceof Element))return;
    const node=target.closest<Control>(controlSelector);
    eventControl.current=node;
    queueMicrotask(()=>{if(eventControl.current===node)eventControl.current=null;});
  }
  function remember(){
    const active=document.activeElement as Control|null;
    const opener=eventControl.current||(canFocus(active)?active:null);
    if(managedByDirectory)return;
    if(key){
      const current=stack.current[stack.current.length-1];
      if(current?.key===key+':'+depth)current.opener=opener;
    }else if(opener)entry.current=opener;
  }

  useLayoutEffect(()=>{
    const identity=key+':'+depth;
    const app=root.current;
    if(!app)return;
    if(managedByDirectory){stack.current=[];entry.current=null;return;}
    if(!key){
      if(!stack.current.length)return;
      stack.current=[];
      const discovery=app.querySelector('.discovery-window');
      const fallback=app.querySelector<HTMLElement>(discovery?'.discovery-controls input[aria-label="发现线索关键词"]':'.return-root');
      (canFocus(entry.current)?entry.current:fallback)?.focus({preventScroll:true});
      entry.current=null;
      return;
    }
    const surface=app.querySelector<HTMLElement>(key==='image'?':scope > .image-lightbox':':scope > .card-overlay');
    if(!surface)return;
    const previous=stack.current.findIndex(item=>item.key===identity);
    const restored=previous>=0?stack.current[previous].opener:null;
    if(previous>=0)stack.current.length=previous+1;
    else stack.current.push({key:identity,opener:null});
    const focusTarget=canFocus(restored)&&surface.contains(restored)?restored:equivalent(restored,surface);
    if(focusTarget)focusTarget.focus({preventScroll:true});
    else if(!surface.contains(document.activeElement))surface.querySelector<HTMLElement>(controlSelector)?.focus({preventScroll:true});
    return trapSurfaceFocus(surface);
  },[root,key,depth,managedByDirectory]);
  return {capture,remember};
}
