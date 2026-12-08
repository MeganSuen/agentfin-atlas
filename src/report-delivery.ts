import {caseIds,reportSchema} from './assistant-contract';
import type {CaseId,ReportView} from './assistant-contract';

// Report wording can change independently of the case preset used for edited submissions.
export const caseReportVersion='2026-12-07.demo-report-1';
export const legacyCaseReportVersion='2026-12-06.demo-archive-0';
type CaseReportVersion=typeof caseReportVersion|typeof legacyCaseReportVersion;
export type DeliveryRef={type:'report';id:string}|{type:'case';id:CaseId;version:CaseReportVersion};
export type DeliveryMetadata={createdAt:string;digest:string};
export type CompletedReport={report:ReportView;ref:DeliveryRef;createdAt:string;digest?:string};
export const reportTemplate='atlas-report-a4.1';
export const reportMime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const caseReportDate=(version:CaseReportVersion)=>version.split('.')[0]+'T00:00:00.000+08:00';
export const caseDate=caseReportDate(caseReportVersion);
export const reportIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

const owns=(item:object,key:string)=>Object.prototype.hasOwnProperty.call(item,key);
function object(value:unknown,required:string[],optional:string[]=[]):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid report object');
  const item=value as Record<string,unknown>;
  if(!required.every(k=>owns(item,k))||Object.keys(item).some(k=>!required.includes(k)&&!optional.includes(k)))
    throw new Error('Invalid report fields');
  return item;
}
function text(value:unknown){
  if(typeof value!=='string'||value.length>1500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(value))
    throw new Error('Invalid report text');
  return value;
}
function array<T>(value:unknown,max:number,decode:(item:unknown)=>T):T[]{
  if(!Array.isArray(value)||value.length>max)throw new Error('Invalid report list');
  return value.map(decode);
}
const row=(value:unknown):[string,string,string]=>{
  const cells=array(value,3,text);
  if(cells.length!==3)throw new Error('Invalid table row');
  return [cells[0],cells[1],cells[2]];
};

export function parseDeliveryRef(value:unknown):DeliveryRef{
  const entry=object(value,['type','id'],['version']);
  if(entry.type==='report'&&typeof entry.id==='string'&&reportIdPattern.test(entry.id)&&!owns(entry,'version'))
    return {type:'report',id:entry.id};
  if(entry.type==='case'&&(entry.version===caseReportVersion||entry.version===legacyCaseReportVersion)&&
    caseIds.includes(entry.id as CaseId))
    return {type:'case',id:entry.id as CaseId,version:entry.version};
  throw new Error('Invalid delivery reference');
}

export function reportView(value:unknown):ReportView{
  const root=object(value,['schema','title','region','simulation','plan','visit']);
  if(root.schema!==reportSchema||typeof root.simulation!=='boolean')throw new Error('Invalid report schema');
  const plan=object(root.plan,['focus','analysis','figure','services','decision','actions']);
  const figure=object(plan.figure,['title','tracks'],['note']);
  const visit=object(root.visit,['preparation','questions','outcome','records']);
  const tracks=array(figure.tracks,8,track=>{
    const t=object(track,['label','steps'],['highlight']);
    const steps=array(t.steps,8,text);
    if(!steps.length)throw new Error('Invalid track');
    if(t.highlight!==undefined&&(typeof t.highlight!=='number'||!Number.isInteger(t.highlight)||t.highlight<0||t.highlight>=steps.length))
      throw new Error('Invalid highlight');
    return {label:text(t.label),steps,...(t.highlight!==undefined?{highlight:t.highlight as number}:{})};
  });
  return {schema:reportSchema,title:text(root.title),region:text(root.region),simulation:root.simulation,
    plan:{focus:text(plan.focus),analysis:array(plan.analysis,12,text),figure:{title:text(figure.title),tracks,
      ...(figure.note!==undefined?{note:text(figure.note)}:{})},services:array(plan.services,12,row),decision:text(plan.decision),actions:array(plan.actions,12,text)},
    visit:{preparation:text(visit.preparation),questions:array(visit.questions,12,row),outcome:text(visit.outcome),records:array(visit.records,10,text)}};
}

export const canonicalReport=(report:unknown)=>JSON.stringify(reportView(report));

export async function browserReportDigest(report:ReportView){
  const bytes=new TextEncoder().encode(canonicalReport(report));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

export function reportFilename(snapshot:CompletedReport){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
    .format(new Date(snapshot.createdAt)).replace(/-/g,'');
  const prefix=Array.from((snapshot.report.region+'_'+snapshot.report.title).replace(/[^\p{L}\p{N}_-]+/gu,'_')).slice(0,52)
    .join('').replace(/^_+|_+$/g,'')||'Atlas';
  return prefix+'_客户经营报告_'+day+'.docx';
}
