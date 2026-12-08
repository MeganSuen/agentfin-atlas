import {localAssistantPage} from './assistant-local';
import {useEffect,useId,useRef,useState} from 'react';
import qrCode from 'qrcode-generator';
import {browserReportDigest} from './report-delivery';
import type {CompletedReport} from './report-delivery';

type Network={name:string;address:string};
type Entry={id:string;title:string;digest:string;createdAt:string;expiresAt:string;status:'active'|'expired'|'revoked'};
type OwnerState={networks:Network[];reports:Entry[];listener:boolean;networkChanged:boolean};
type Link={url:string;entry:Entry};
const displayDate=(value:string)=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));

async function local<T>(route:string,action?:object):Promise<T>{
  if(!localAssistantPage())throw new Error('请在本机服务页面中使用扫码。');
  try {
    const response=await fetch('/api/assistant/delivery/'+route,{method:action?'POST':'GET',
      headers:{'x-atlas-local':'1',...(action?{'content-type':'application/json'}:{})},cache:'no-store',
      body:action?JSON.stringify(action):undefined,signal:AbortSignal.timeout(7000)});
    const result=await response.json();
    if(!response.ok)throw new Error(result.message||'当前无法使用分享服务。');
    return result;
  } catch(error){
    if(error instanceof TypeError||error instanceof SyntaxError||error instanceof DOMException)
      throw new Error('本机分享服务暂不可用，请确认服务已启动。');
    throw error;
  }
}

const exampleText='AgentFin Atlas - QR code demo';

function Code({value,label,simulated=false}:{value:string;label:string;simulated?:boolean}){
  const qr=qrCode(0,simulated?'H':'M');
  qr.addData(value);qr.make();
  const n=qr.getModuleCount(),segments:string[]=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))segments.push('M'+x+' '+y+'h1v1h-1z');
  const center=n/2,badge=(n+8)*.29;
  return <svg role="img" aria-label={label} viewBox={[-4,-4,n+8,n+8].join(' ')} shapeRendering="crispEdges" width="174" height="174">
    <rect x="-4" y="-4" width={n+8} height={n+8} fill="#fff"/><path d={segments.join('')} fill="#101820"/>
    {simulated&&<>
      <rect x={center-badge/2} y={center-badge/2} width={badge} height={badge} fill="#fff"/>
      <text x={center} y={center} textAnchor="middle" dominantBaseline="central"
        fill="#143653" fontSize={badge/4.6} fontWeight="700">模拟示例</text>
    </>}
  </svg>;
}

function ExampleCode({simulated=false}:{simulated?:boolean}){
  return <>
    <Code value={exampleText} label={simulated?'示例二维码（模拟示例）':'示例二维码'} simulated={simulated}/>
    <p className="ar-share-expiry">示例二维码</p>
  </>;
}

const sessionLinks=new Map<string,Link>();
const pendingLinks=new Map<string,Promise<Link>>();
const snapshotKey=(snapshot:CompletedReport)=>snapshot.ref.type+':'+snapshot.ref.id;

function issue(snapshot:CompletedReport,address:string){
  const key=snapshotKey(snapshot);
  const running=pendingLinks.get(key);
  if(running)return running;
  const issued=(async()=>{
    const digest=await browserReportDigest(snapshot.report);
    if(snapshot.digest&&snapshot.digest!==digest)throw new Error('报告内容核对失败，请重新打开。');
    const link=await local<Link>('create',{ref:snapshot.ref,digest,address});
    sessionLinks.set(key,link);
    return link;
  })().finally(()=>pendingLinks.delete(key));
  pendingLinks.set(key,issued);
  return issued;
}

function NetworkPicker({networks,address,onChange}:{
  networks:Network[];address:string;onChange:(value:string)=>void;
}){
  return <label>分享网络 <select aria-label="分享网络" value={address} onChange={event=>onChange(event.target.value)}>
    <option value="">请选择</option>
    {networks.map((network,i)=><option key={network.address} value={network.address}>{network.name}（网络 {i+1}）</option>)}
  </select></label>;
}

type CodeState={kind:'loading'}|{kind:'ready';link:Link}|{kind:'example'}|
  {kind:'choice';networks:Network[];existing:boolean};
const openingCodes=new Map<string,Promise<CodeState>>();
function openCode(snapshot:CompletedReport){
  const key=snapshotKey(snapshot),opening=openingCodes.get(key);
  if(opening)return opening;
  const request=inspectCode(snapshot).finally(()=>openingCodes.delete(key));
  openingCodes.set(key,request);
  return request;
}

async function inspectCode(snapshot:CompletedReport):Promise<CodeState>{
  const key=snapshotKey(snapshot),pending=pendingLinks.get(key);
  if(pending)return {kind:'ready',link:await pending};
  const owner=await local<OwnerState>('shares');
  if(!owner.networks.length||owner.networkChanged)return {kind:'example'};
  const existing=owner.reports.find(r=>r.id===key&&r.status==='active');
  const previous=sessionLinks.get(key);
  if(existing&&previous&&existing.digest===previous.entry.digest&&existing.createdAt===previous.entry.createdAt&&
    existing.expiresAt===previous.entry.expiresAt&&Date.parse(existing.expiresAt)>Date.now()){
    const address=new URL(previous.url).hostname;
    if(owner.networks.some(network=>network.address===address)){
      if(!owner.listener)await local('resume',{address});
      return {kind:'ready',link:previous};
    }
  }else if(previous)sessionLinks.delete(key);
  if(!existing&&owner.networks.length===1)return {kind:'ready',link:await issue(snapshot,owner.networks[0].address)};
  return {kind:'choice',networks:owner.networks,existing:!!existing};
}

function LiveCode({snapshot}:{snapshot:CompletedReport}){
  const [state,setState]=useState<CodeState>({kind:'loading'});
  const [address,setAddress]=useState('');
  const running=useRef(false);
  useEffect(()=>{
    let current=true;
    void openCode(snapshot).then(result=>{
      if(!current)return;
      if(result.kind==='choice'&&result.networks.length===1)setAddress(result.networks[0].address);
      setState(result);
    }).catch(()=>{if(current)setState({kind:'example'});});
    return ()=>{current=false;};
  },[snapshot]);

  async function create(){
    if(!address||running.current)return;
    running.current=true;setState({kind:'loading'});
    try{setState({kind:'ready',link:await issue(snapshot,address)});}
    catch{setState({kind:'example'});}
    finally{running.current=false;}
  }
  return <>
    {state.kind==='ready'&&<>
      <Code value={state.link.url} label="本次报告局域网二维码"/>
      <p className="ar-share-expiry">有效至 {displayDate(state.link.entry.expiresAt)}</p>
    </>}
    {state.kind==='example'&&<ExampleCode/>}
    {state.kind==='loading'&&<p role="status">正在准备二维码…</p>}
    {state.kind==='choice'&&<>
      {state.existing&&<p>当前会话无法恢复旧码，重新签发将使旧码失效。</p>}
      {state.networks.length>1&&<NetworkPicker networks={state.networks} address={address} onChange={setAddress}/>}
      <button type="button" disabled={!address} onClick={()=>void create()}>{state.existing?'重新签发':'生成二维码'}</button>
    </>}
  </>;
}

export function ReportShareControls({snapshot}:{snapshot:CompletedReport}){
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),qr=useRef<HTMLButtonElement>(null);
  const id=useId();
  useEffect(()=>{
    if(!open)return;
    const onOutsideClick=(event:MouseEvent)=>{
      if(!root.current||event.composedPath().includes(root.current))return;
      setOpen(false);
      // A click to dismiss the popup in the blank report area must not also exit the report.
      if(event.target instanceof Element&&!event.target.closest('.ar-toolbar,.ar-sheet-wrap'))event.preventDefault();
    };
    const onEscape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopPropagation();
      setOpen(false);
      qr.current?.focus({preventScroll:true});
    };
    document.addEventListener('click',onOutsideClick,true);
    document.addEventListener('keydown',onEscape,true);
    return ()=>{
      document.removeEventListener('click',onOutsideClick,true);
      document.removeEventListener('keydown',onEscape,true);
    };
  },[open]);

  return <div className="ar-share-anchor" ref={root}>
    <button type="button" ref={qr} aria-expanded={open} aria-controls={open?id:undefined}
      onClick={()=>setOpen(value=>!value)}>扫码查看</button>
    {open&&<section id={id} className="ar-share-popover ar-share-qr" aria-label="扫码分享">
      {snapshot.ref.type==='case'?<ExampleCode simulated/>:<LiveCode snapshot={snapshot}/>}
    </section>}
  </div>;
}
