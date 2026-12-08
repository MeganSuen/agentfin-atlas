import {useLayoutEffect,useRef,useState} from 'react';
import {ReportPages} from './report-pages';
import {ReportShareControls} from './report-share-panel';
import {reportFilename,reportMime} from './report-delivery';
import type {CompletedReport} from './report-delivery';
import {ReportLayoutError,wordBytes} from './report-word';

const a4width=210*96/25.4;
const a4height=297*96/25.4;
export function DynamicReport({snapshot,onBack}:{snapshot:CompletedReport;onBack:()=>void}) {
  const pages=useRef<HTMLDivElement>(null),backButton=useRef<HTMLButtonElement>(null);
  const [scale,setScale]=useState(1);
  const [saving,setSaving]=useState(false);
  const [downloadMessage,setDownloadMessage]=useState('');

  useLayoutEffect(()=>{
    const node=pages.current!;
    backButton.current?.focus({preventScroll:true});
    const update=()=>setScale(Math.min(1,node.clientWidth/a4width));
    const observer=new ResizeObserver(update);observer.observe(node);update();
    return ()=>observer.disconnect();
  },[]);

  function download(){
    if(saving)return;
    setSaving(true);setDownloadMessage('');
    try {
      const bytes=wordBytes(snapshot.report);
      const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:reportMime}));
      const a=document.createElement('a');
      a.href=url;a.download=reportFilename(snapshot);
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30_000);
      setDownloadMessage('Word 文件已生成');
    } catch(error) {
      setDownloadMessage(error instanceof ReportLayoutError?error.message:'Word 下载失败，请重试。');
    } finally {setSaving(false);}
  }
  return <section className="ar-view" aria-label="本次经营报告">
    <div className="ar-toolbar">
      <button ref={backButton} type="button" onClick={onBack}>返回客户经营助手</button>
      <button type="button" onClick={download} disabled={saving}>下载Word</button>
      <ReportShareControls snapshot={snapshot}/>
      {downloadMessage&&<span className="ar-delivery-status" role="status">{downloadMessage}</span>}
    </div>
    <div className="ar-pages" ref={pages}>
      <ReportPages report={snapshot.report} wrap={page=>
        <div className="ar-sheet-wrap" style={{width:a4width*scale,height:a4height*scale}}>
          <div className="ar-sheet-scale" style={{transform:'scale('+scale+')'}}>{page}</div>
        </div>}/>
    </div>
  </section>;
}
