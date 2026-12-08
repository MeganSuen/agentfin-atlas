import {randomUUID} from 'node:crypto';
import {blankDraft,inputFingerprint,normalizeOperatingInput,requestSchema} from '../src/assistant-contract';

const port=process.env.ATLAS_ASSISTANT_PORT??'5198';
const base='http://127.0.0.1:'+port;
const health=await fetch(base+'/health',{signal:AbortSignal.timeout(10_000)});
if(!health.ok)throw new Error('经营服务未就绪');
console.log(await health.json());
if(process.argv.includes('--generate')){
  const input=normalizeOperatingInput({...blankDraft(),task:'region_outreach',region:{provinceId:'CN-P-33',subregionId:'CN-C-3301'}});
  const response=await fetch(base+'/api/assistant/report',{method:'POST',headers:{'content-type':'application/json','x-atlas-local':'1'},
    body:JSON.stringify({schema:requestSchema,requestId:randomUUID(),draftRevision:0,inputFingerprint:inputFingerprint(input),origin:{type:'self'},input}),
    signal:AbortSignal.timeout(75_000)});
  const body=await response.json();
  console.log({status:response.status,state:body.state,reportId:body.reportId});
  if(!response.ok)process.exitCode=1;
}
