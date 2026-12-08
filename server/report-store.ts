import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {link,mkdir,readFile,rename,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assistantCases} from '../src/assistant-cases';
import type {CaseId,ReportView} from '../src/assistant-contract';
import {canonicalReport,caseReportDate,caseReportVersion,parseDeliveryRef,reportIdPattern,reportTemplate,reportView} from '../src/report-delivery';
import type {DeliveryRef} from '../src/report-delivery';

export const deliveryRoot=fileURLToPath(new URL('../tmp/assistant-delivery-v6/',import.meta.url));
export const lifetime=7*24*60*60*1000;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const digestPattern=/^[a-f0-9]{64}$/;
export class DeliveryError extends Error {
  constructor(readonly status:number,message:string){super(message);}
}
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
type Snapshot={ref:DeliveryRef;createdAt:string;template:string;digest:string;report:ReportView};
type ShareEntry={ref:DeliveryRef;title:string;digest:string;tokenHash:string;createdAt:string;expiresAt:string;revokedAt?:string};
const key=(ref:DeliveryRef)=>ref.type+':'+ref.id;
const authStatus=(entry:ShareEntry,now:number)=>entry.revokedAt?'revoked':Date.parse(entry.expiresAt)<=now?'expired':'active';
const timestamp=(now:number)=>new Date(now).toISOString();

export function createReportStore(root=deliveryRoot,clock:()=>number=Date.now){
  const index=join(root,'shares.json');
  let pending=Promise.resolve();
  const serial=<T>(action:()=>Promise<T>)=>{
    const next=pending.then(action);pending=next.then(()=>undefined,()=>undefined);return next;
  };
  async function atomic(path:string,data:object,immutable=false,signal?:AbortSignal){
    await mkdir(root,{mode:0o700,recursive:true});
    const temp=join(root,'.'+randomBytes(16).toString('hex')+'.json');
    try{
      await writeFile(temp,JSON.stringify(data),{mode:0o600,flag:'wx',signal});
      signal?.throwIfAborted();
      if(immutable){
        await link(temp,path);
        if(signal?.aborted)await unlink(path);
      }
      else await rename(temp,path);
    }finally{await unlink(temp).catch(()=>undefined);}
  }
  function snapshot(ref:DeliveryRef,report:unknown,createdAt:string):Snapshot{
    const view=reportView(report);
    return {ref,createdAt,template:reportTemplate,digest:hash(canonicalReport(view)),report:view};
  }
  async function readJson(path:string){
    try{return JSON.parse(await readFile(path,'utf8')) as unknown;}
    catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw error;}
  }
  async function dereference(ref:DeliveryRef){
    if(ref.type==='case'){
      // Historical local links resolve their exact archived content. Do not substitute the current case.
      const report=ref.version===caseReportVersion?assistantCases.find(item=>item.id===ref.id)?.report:
        (await readJson(join(root,'case-versions',ref.version+'.json')) as Partial<Record<CaseId,unknown>>|undefined)?.[ref.id];
      return report?snapshot(ref,report,caseReportDate(ref.version)):null;
    }
    const raw=await readJson(join(root,ref.id+'.json')) as Snapshot|undefined;
    if(!raw||JSON.stringify(parseDeliveryRef(raw.ref))!==JSON.stringify(ref)||raw.template!==reportTemplate||!Number.isFinite(Date.parse(raw.createdAt)))return null;
    const rebuilt=snapshot(ref,raw.report,raw.createdAt);
    return raw.digest===rebuilt.digest?rebuilt:null;
  }
  async function records(){
    const raw=await readJson(index);
    if(raw===undefined)return [];
    if(!Array.isArray(raw)||raw.length>256)throw new Error('invalid share index');
    return raw as ShareEntry[];
  }
  function display(entry:ShareEntry){
    return {id:key(entry.ref),title:entry.title,digest:entry.digest,createdAt:entry.createdAt,
      expiresAt:entry.expiresAt,status:authStatus(entry,clock())};
  }
  return {
    async complete(id:string,report:ReportView,signal?:AbortSignal){
      if(!reportIdPattern.test(id))throw new Error('invalid report id');
      const stored=snapshot({type:'report',id},report,timestamp(clock()));
      await atomic(join(root,id+'.json'),stored,true,signal);
      return {createdAt:stored.createdAt,digest:stored.digest};
    },
    async list(){return (await records()).map(display).reverse();},
    async verify(ref:DeliveryRef,digest:string){
      const found=await dereference(parseDeliveryRef(ref));
      if(!found||!digestPattern.test(digest)||found.digest!==digest)
        throw new DeliveryError(404,'找不到与当前报告一致的本机完成快照。');
      return found;
    },
    issue(found:Snapshot){
      return serial(async()=>{
        const now=clock();
        let rows=(await records()).filter(item=>key(item.ref)!==key(found.ref)&&
          (authStatus(item,now)==='active'||now-Date.parse(item.revokedAt??item.expiresAt)<lifetime));
        while(rows.length>=256){
          const removable=rows.findIndex(item=>authStatus(item,now)!=='active');
          if(removable<0)throw new DeliveryError(409,'有效分享已达上限，请先撤销不用的分享。');
          rows.splice(removable,1);
        }
        const token=randomBytes(32).toString('base64url');
        const entry:ShareEntry={ref:found.ref,title:found.report.title,digest:found.digest,tokenHash:hash(token),
          createdAt:timestamp(now),expiresAt:timestamp(now+lifetime)};
        rows=[...rows,entry];
        await atomic(index,rows);
        return {token,entry:display(entry)};
      });
    },
    revoke(id:string){
      return serial(async()=>{
        const rows=await records(),target=rows.find(item=>key(item.ref)===id);
        if(!target)throw new DeliveryError(404,'该分享记录不存在。');
        if(!target.revokedAt){target.revokedAt=timestamp(clock());await atomic(index,rows);}
      });
    },
    async read(token:string){
      if(!tokenPattern.test(token))return null;
      const tokenHash=Buffer.from(hash(token),'hex');
      const rows=await records();
      const found=rows.find(item=>digestPattern.test(item.tokenHash)&&timingSafeEqual(Buffer.from(item.tokenHash,'hex'),tokenHash));
      if(!found||authStatus(found,clock())!=='active')return null;
      const snapshot=await dereference(parseDeliveryRef(found.ref));
      return snapshot&&found.digest===snapshot.digest?snapshot:null;
    },
  };
}
