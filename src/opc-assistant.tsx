import {localAssistantPage} from './assistant-local';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {FormEvent,KeyboardEvent,MouseEvent} from 'react';
import {DynamicReport} from './assistant-results';
import {caseDate,caseReportVersion} from './report-delivery';
import type {CompletedReport} from './report-delivery';

import {assistantCases,loadCase} from './assistant-cases';
import {blankDraft,caseVersion,eventLabels,eventsForTask,goalLabels,InputError,inputFingerprint,normalizeOperatingInput,
  requestSchema,reportSchema,targetLabels,targetsForTask,taskLabels} from './assistant-contract';
import type {AtlasTarget,CaseId,Draft,Field,OperatingRequest,OperatingResponse,OperatingTask,Origin,RegionSelection} from './assistant-contract';
import {findTargetChoices,inRegion,industryDirectory,regionDirectory,regionLevels,regionText,resolveRegion,subregionHeading,subregionLabel} from './assistant-directory';
import './assistant.css';
import {Glyph} from './art';

const items=<T extends Record<string,string>>(map:T)=>Object.entries(map) as [keyof T & string,string][];
const draftState=()=>({draft:blankDraft(),text:'',revision:0,loaded:null as ReturnType<typeof loadCase>['loaded']|null,origin:{type:'self'} as Origin});
let remembered=draftState();

function reportBlank(event:MouseEvent<HTMLDialogElement>){
  if(!(event.target instanceof Element)||event.target.closest('.ar-toolbar,.ar-sheet-wrap'))return false;
  const dialog=event.currentTarget,rect=dialog.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom)return true;
  const x=event.clientX-rect.left-dialog.clientLeft,y=event.clientY-rect.top-dialog.clientTop;
  // The native scrollbar and border are outside the dialog's client area.
  return x>=0&&x<dialog.clientWidth&&y>=0&&y<dialog.clientHeight;
}

type Menu='region'|'task'|'target';
const notesLimit=1200;
const progress={searching:'正在检索图谱资料…',analyzing:'正在分析本次经营任务…',matching:'正在核验金融业务条件…',planning:'正在组织本次经营方案…',formatting:'正在生成两页报告…'};
async function readResponse(response:Response,onStage:(label:string)=>void):Promise<OperatingResponse>{
  if(!response.headers.get('content-type')?.startsWith('application/x-ndjson'))return response.json();
  const reader=response.body!.getReader(),decoder=new TextDecoder();
  let buffer='',result:OperatingResponse|undefined;
  try {
    for(;;){
      const part=await reader.read();
      if(part.done)break;
      buffer+=decoder.decode(part.value,{stream:true});
      if(buffer.length>64_000)throw new Error('response limit');
      const lines=buffer.split('\n');buffer=lines.pop()??'';
      for(const line of lines){
        const packet=JSON.parse(line);
        if(packet.kind==='stage'&&Object.prototype.hasOwnProperty.call(progress,packet.stage))
          onStage(progress[packet.stage as keyof typeof progress]);
        if(packet.kind==='result')result=packet.result;
      }
    }
  }finally{await reader.cancel().catch(()=>undefined);}
  if(!result)throw new Error('missing result');
  return result;
}
export function OpcAssistant({onClose}:{regions?:{geo_id:string;name:string}[];onClose:()=>void}) {
  const [current,setCurrent]=useState(remembered);
  const [menu,setMenu]=useState<Menu|null>(null),[province,setProvince]=useState<string|null>(null);
  const [error,setError]=useState<{message:string;field?:Field}|null>(null);
  const [choices,setChoices]=useState<AtlasTarget[]|null>(null);
  const [report,setReport]=useState<CompletedReport|null>(null);
  const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const dialog=useRef<HTMLDialogElement>(null),form=useRef<HTMLFormElement>(null),fields=useRef<HTMLDivElement>(null);
  const pressedBlank=useRef(false);
  const request=useRef<AbortController|null>(null), opened=useRef<HTMLElement|null>(null);
  const {draft,text}=current;
  const kind=draft.task?targetsForTask[draft.task]:null;
  useLayoutEffect(()=>{
    const node=dialog.current!;node.showModal();
    return ()=>{request.current?.abort();request.current=null;node.close();};
  },[]);
  useLayoutEffect(()=>{
    const viewport=fields.current;
    if(!viewport)return;
    const resize=()=>viewport.style.setProperty('--assistant-form-height',`${viewport.clientHeight}px`);
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(viewport);
    return ()=>observer.disconnect();
  },[report]);
  useEffect(()=>{
    const action=(event:PointerEvent)=>{
      if(!(event.target as HTMLElement)?.closest('[data-assistant-picker]')){setMenu(null);setProvince(null);}
    };
    document.addEventListener('pointerdown',action);
    return ()=>document.removeEventListener('pointerdown',action);
  },[]);
  function save(value:typeof current){remembered=value;setCurrent(value);}
  function closeMenu(restore=false){setMenu(null);setProvince(null);if(restore)opened.current?.focus();}
  function toggle(mode:Menu,trigger:HTMLElement){
    opened.current=trigger;setProvince(null);setMenu(menu===mode?null:mode);
  }
  function cancel(){request.current?.abort();request.current=null;setBusy(false);}
  function clearDraft(){
    cancel();closeMenu();opened.current=null;setStatus('');setChoices(null);setError(null);
    save({...draftState(),revision:current.revision+1});
    fields.current?.scrollTo(0,0);
  }
  function edit(next:Draft,nextText=text,clear?:Field,origin=current.origin){
    const changed=inputFingerprint(next)!==inputFingerprint(draft)||nextText.trim()!==text.trim();
    if(!changed){if(nextText!==text)save({...current,text:nextText,draft:next});return;}
    cancel();setChoices(null);setReport(null);
    if(!error?.field||error.field===clear)setError(null);
    save({...current,draft:next,text:nextText,revision:current.revision+1,loaded:null,origin});
  }
  function apply(id:CaseId){
    const loaded=loadCase(id);cancel();closeMenu();setChoices(null);setError(null);setReport(null);
    save({...loaded,text:loaded.draft.target?.label??'',revision:current.revision+1,origin:{type:'edited_case',caseId:id,caseVersion}});
  }
  function changeRegion(region:RegionSelection){
    if(region.provinceId===draft.region.provinceId&&region.subregionId===draft.region.subregionId)return;
    const target=draft.target;
    const conflict=kind&&kind!=='classification'&&(target?.mode==='atlas'
      ? !inRegion(kind,target.id,region)
      : !!text.trim()&&findTargetChoices(kind,text,undefined,true).length>0&&!findTargetChoices(kind,text,region,true).length);
    edit({...draft,region,target:conflict?null:target},conflict?'':text,'region');
    if(conflict)setError({field:'target',message:'原标的与新区域不一致，请重新选择或输入。'});
  }
  function withoutCaseAssumptions(next:Draft):Draft {
    const selected=assistantCases.find(entry=>current.origin.type==='edited_case'&&entry.id===current.origin.caseId);
    if(!selected)return next;
    const base=selected.input;
    const copiedEvents=next.knownEvents.every(event=>base.knownEvents.includes(event));
    return {...next,notes:next.notes.includes(base.notes)?'':next.notes,knownEvents:copiedEvents?['none_known']:next.knownEvents};
  }
  function changeTask(task:OperatingTask){
    if(task!==draft.task){
      const knownEvents=draft.knownEvents.filter(event=>eventsForTask(task).includes(event));
      edit(withoutCaseAssumptions({...draft,task,target:null,knownEvents:knownEvents.length?knownEvents:['none_known']}),'','task',{type:'self'});
      setError(null);
    }
    closeMenu(true);
  }
  function setTarget(value:AtlasTarget){
    edit(withoutCaseAssumptions({...draft,target:value}),value.label,'target',{type:'self'});closeMenu(true);
  }
  function changeName(value:string){
    if(!kind)return;
    const target=kind==='classification'||!value.trim()?null:{kind,mode:'user_input' as const,label:value};
    edit({...draft,target},value,'target');setMenu('target');
  }
  function flag(field:Field,message:string){
    setError({field,message});
    requestAnimationFrame(()=>{
      const node=form.current?.querySelector<HTMLElement>('[data-field='+field+']');
      node?.scrollIntoView({block:'nearest'});node?.querySelector<HTMLElement>('button,input,textarea')?.focus();
    });
  }
  async function generate(event:FormEvent){
    event.preventDefault();if(request.current)return;
    closeMenu();setError(null);setChoices(null);
    let input;
    try {
      input=normalizeOperatingInput(draft);
      if(!resolveRegion(input.region))throw new InputError('region','请选择有效的经营区域。');
    } catch(reason){if(reason instanceof InputError)flag(reason.field,reason.message);return;}
    const fingerprint=inputFingerprint(input);
    const selected=assistantCases.find(entry=>entry.id===current.loaded?.caseId);
    if(selected&&current.loaded?.caseVersion===caseVersion&&current.loaded.inputFingerprint===fingerprint&&inputFingerprint(selected.input)===fingerprint){
      setReport({report:selected.report,ref:{type:'case',id:selected.id,version:caseReportVersion},createdAt:caseDate});dialog.current?.scrollTo(0,0);return;
    }
    if(!localAssistantPage()){
      setError({message:'请在本机服务页面生成自填任务。三个模拟案例仍可直接查看。'});return;
    }
    const controller=new AbortController();request.current=controller;setStatus('正在提交本次经营任务…');setBusy(true);
    const payload:OperatingRequest={schema:requestSchema,requestId:crypto.randomUUID(),draftRevision:current.revision,
      inputFingerprint:fingerprint,origin:current.origin,input};
    try {
      const response=await fetch('/api/assistant/report',{method:'POST',signal:controller.signal,
        headers:{'content-type':'application/json','x-atlas-local':'1',accept:'application/x-ndjson'},body:JSON.stringify(payload)});
      const result=await readResponse(response,label=>{if(request.current===controller)setStatus(label);});
      if(request.current!==controller)return;
      if(result.state==='completed'||result.state==='needs_selection'){
        if(result.requestId!==payload.requestId||result.draftRevision!==payload.draftRevision||result.inputFingerprint!==fingerprint)
          throw new Error('result identity');
        if(result.state==='completed'&&response.ok&&result.report.schema===reportSchema){
          setReport({report:result.report,ref:{type:'report',id:result.reportId},createdAt:result.delivery?.createdAt??new Date().toISOString(),digest:result.delivery?.digest});dialog.current?.scrollTo(0,0);return;
        }
        if(result.state==='needs_selection'){setChoices(result.choices);flag('target',result.message);setMenu('target');return;}
        throw new Error('result contract');
      }
      if(result.state==='invalid_input'){flag(result.field,result.message);return;}
      setError({message:result.message||'本次报告未能生成，请重试。'});
    } catch {
      if(request.current===controller)setError({message:'暂时无法生成报告。请确认本机服务已启动后重试。'});
    } finally {if(request.current===controller){request.current=null;setBusy(false);}}
  }
  function escape(event:KeyboardEvent){
    if(event.key!=='Escape')return;
    event.stopPropagation();event.preventDefault();
    if(menu)closeMenu(true);else if(report)setReport(null);else onClose();
  }
  function backToForm(){
    setReport(null);
    dialog.current?.scrollTo(0,0);
  }
  const results=kind?(choices??findTargetChoices(kind,draft.target?.mode==='atlas'?'':text,draft.region)):[];

  return <dialog ref={dialog} className={'atlas-assistant'+(report?' atlas-assistant-report':' functional-window assistant-dialog')}
    data-panel-kind="assistant" aria-label={report?'本次经营报告':'客户经营助手'} onKeyDown={escape}
    onCancel={event=>{event.preventDefault();if(report)setReport(null);else if(menu)closeMenu(true);else onClose();}}
    onPointerDownCapture={event=>{pressedBlank.current=!!report&&event.button===0&&reportBlank(event);}}
    onClick={event=>{
      const fromBlank=pressedBlank.current;
      pressedBlank.current=false;
      if(report){
        if(fromBlank&&event.detail>0&&!event.defaultPrevented&&reportBlank(event))backToForm();
      }else if(event.target===event.currentTarget)onClose();
    }}>
    {report?<DynamicReport snapshot={report} onBack={backToForm}/>:
    <div className="aa-content">
      <header className="aa-head function-head">
        <h2><Glyph name="person" size={22}/>客户经营助手</h2>
        <button type="button" className="function-close" aria-label="关闭" onClick={onClose}><span aria-hidden="true">×</span></button>
      </header>
      <div className="aa-cases"><span>模拟案例试用：</span>{assistantCases.map((entry,i)=><div className="aa-case" key={entry.id}>
        <button type="button" onClick={()=>apply(entry.id)} aria-pressed={current.loaded?.caseId===entry.id} aria-describedby={'case-tip-'+i}>{entry.label}</button>
        <div className="aa-tooltip" role="tooltip" id={'case-tip-'+i}><strong>{entry.label}</strong>{entry.hover.map(line=><p key={line}>{line}</p>)}</div>
      </div>)}</div>
      <form ref={form} className="aa-form" onSubmit={generate} noValidate>
        <div ref={fields} className="aa-form-fields function-scroll" role="region" aria-label="经营表单" tabIndex={0}>
        <div className="aa-row" data-field="region" data-invalid={error?.field==='region'}>
          <label id="aa-region-label">经营区域</label>
          <div className="aa-split"><div className="aa-picker" data-assistant-picker>
            <button type="button" className={'aa-field'+(!draft.region.subregionId&&draft.region.provinceId==='CN-P-31'&&!current.loaded?' aa-muted':'')}
              aria-labelledby="aa-region-label aa-region-value" aria-expanded={menu==='region'} onClick={e=>toggle('region',e.currentTarget)}>
              <span id="aa-region-value">{regionText(draft.region)}</span><span aria-hidden="true">⌄</span></button>
            {menu==='region'&&<div className={'aa-menu aa-regions'+(province?' aa-regions-open':'')}>
              <div className="aa-region-column"><strong>省／直辖市</strong><div className="aa-menu-list">
                {regionDirectory.map(node=><button type="button" key={node.id} aria-pressed={draft.region.provinceId===node.id}
                  onClick={()=>{changeRegion(node.id===draft.region.provinceId?draft.region:{provinceId:node.id,subregionId:null});setProvince(node.id);}}>
                  <span className="aa-folder" aria-hidden="true"/>{node.name}<span className="aa-right" aria-hidden="true">›</span></button>)}
              </div></div>
              {province&&<div className="aa-region-column"><strong>{subregionHeading(province)}</strong><div className="aa-menu-list">
                <button type="button" aria-pressed={!draft.region.subregionId} onClick={()=>{changeRegion({provinceId:province,subregionId:null});closeMenu(true);}}>
                  全部{regionDirectory.find(item=>item.id===province)?.name}{!draft.region.subregionId&&<span className="aa-right">✓</span>}
                </button>
                {regionLevels(province).map(node=><button type="button" key={node.id} aria-pressed={draft.region.subregionId===node.id}
                  onClick={()=>{changeRegion({provinceId:province,subregionId:node.id});closeMenu(true);}}>{subregionLabel(node)}
                  {draft.region.subregionId===node.id&&<span className="aa-right">✓</span>}</button>)}
              </div></div>}
            </div>}
          </div></div>
        </div>
        <div className="aa-row">
          <label id="aa-task-label">本次经营任务</label>
          <div className="aa-split">
            <div className="aa-picker" data-field="task" data-assistant-picker data-invalid={error?.field==='task'}>
              <button type="button" className={'aa-field'+(!draft.task?' aa-muted':'')} aria-labelledby="aa-task-label aa-task-value"
                aria-expanded={menu==='task'} onClick={e=>toggle('task',e.currentTarget)}>
                <span id="aa-task-value">{draft.task?taskLabels[draft.task]:'请选择本次的经营任务'}</span><span aria-hidden="true">⌄</span></button>
              {menu==='task'&&<div className="aa-menu aa-menu-list">{items(taskLabels).map(([id,label])=><button type="button" key={id}
                aria-pressed={draft.task===id} onClick={()=>changeTask(id)}>{label}</button>)}</div>}
            </div>
            {kind&&<div className="aa-picker" data-field="target" data-assistant-picker data-invalid={error?.field==='target'}>
              <input aria-label={targetLabels[kind]} placeholder={'请选择或输入'+targetLabels[kind]} type="text" value={text} maxLength={100}
                autoComplete="off" aria-expanded={menu==='target'} onFocus={e=>{opened.current=e.currentTarget;}}
                onClick={()=>setMenu('target')} onChange={e=>changeName(e.target.value)}/>
              {menu==='target'&&<div className="aa-menu aa-menu-list" aria-label="标的候选">
                {results.map(row=><button type="button" onClick={()=>setTarget(row)} key={row.id} aria-pressed={draft.target?.mode==='atlas'&&draft.target.id===row.id}
                  style={kind==='classification'?{paddingInlineStart:9+12*(industryDirectory.find(n=>n.id===row.id)?.depth??0)}:undefined}>{row.label}</button>)}
                {!results.length&&<p>{kind==='classification'?'暂无匹配分类，请从目录选择。':'暂无匹配对象，可输入名称'}</p>}
              </div>}
            </div>}
          </div>
        </div>
        <div className="aa-row" data-field="goals" data-invalid={error?.field==='goals'}>
          <label id="aa-goals-label">产品落地目标</label><div className="aa-checks" role="group" aria-labelledby="aa-goals-label">
            {items(goalLabels).map(([id,label])=><label key={id}><input type="checkbox" checked={draft.goals.includes(id)}
              onChange={e=>edit({...draft,goals:e.target.checked?[...draft.goals,id]:draft.goals.filter(g=>g!==id)},text,'goals')}/>{label}</label>)}
          </div>
        </div>
        <div className="aa-row" data-field="knownEvents" data-invalid={error?.field==='knownEvents'}>
          <label id="aa-event-label">已掌握的动态</label><div className="aa-checks" role="group" aria-labelledby="aa-event-label">
            {eventsForTask(draft.task).map(id=><label key={id}><input type="checkbox" checked={draft.knownEvents.includes(id)} onChange={e=>{
              const knownEvents=!e.target.checked?draft.knownEvents.filter(v=>v!==id):id==='none_known'?[id]:[...draft.knownEvents.filter(v=>v!=='none_known'),id];
              edit({...draft,knownEvents},text,'knownEvents');
            }}/>{eventLabels[id]}</label>)}
          </div>
        </div>
        <div className="aa-row" data-field="notes" data-invalid={error?.field==='notes'}>
          <label htmlFor="aa-notes">其他情况</label>
          <div className="aa-note-field">
            <textarea id="aa-notes" maxLength={notesLimit} value={draft.notes} aria-describedby="aa-notes-count"
              onPointerDown={e=>{e.currentTarget.dataset.pointerFocus='true';}}
              onBlur={e=>{delete e.currentTarget.dataset.pointerFocus;}}
              placeholder="选填，可补充本次经营的具体情况或其他要求" onChange={e=>edit({...draft,notes:e.target.value},text,'notes')}/>
            <span className="aa-note-count" id="aa-notes-count">{draft.notes.length} / {notesLimit}</span>
          </div>
        </div>
        </div>
        {error&&<p className="aa-feedback" role={error.field?'alert':'status'}>{error.message}</p>}
        <div className="aa-footer function-footer">{busy&&<span role="status">{status}</span>}
          {busy&&<button type="button" onClick={cancel}>取消等待</button>}
          <button type="button" className="aa-clear" onClick={clearDraft}>清空</button>
          <button type="submit" className="aa-generate" disabled={busy}><Glyph name="document" size={19}/>生成经营报告</button>
        </div>
      </form>
    </div>}
  </dialog>;
}
