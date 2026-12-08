import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {assistantCases} from '../src/assistant-cases';
import {InputError} from '../src/assistant-contract';
import type {OperatingResponse} from '../src/assistant-contract';
import {atlasIdentity,localDate,lookup,parseRequest,publicSource} from './atlas-tools';
import {buildOutbound,buildPlanningOutbound,assertAuthorized} from './assistant-outbound';
import {scopedEntries} from './assistant-analysis';
import {decide} from './assistant-decision';
import type {createModelProvider} from './model-provider';
import {composeReport} from './operating-report';
import type {createSimBank} from './simbank';
import {WorkflowError} from './simbank';

const root=fileURLToPath(new URL('../tmp/assistant-runtime-v4/',import.meta.url));
export type Stage='searching'|'analyzing'|'matching'|'planning'|'formatting';

export function createWorkflow(bank:ReturnType<typeof createSimBank>,model:ReturnType<typeof createModelProvider>,
  options:{recordDir?:string|null}={}){
  const outputDir=options.recordDir===undefined?root:options.recordDir;
  return async function generate(raw:unknown,client=new AbortController().signal,onStage:(stage:Stage)=>void=()=>undefined):Promise<OperatingResponse>{
    const deadline=AbortSignal.timeout(150_000);
    const signal=AbortSignal.any([client,deadline]);
    try{
      const request=parseRequest(raw);
      const {requestId,draftRevision,inputFingerprint}=request, identity={requestId,draftRevision,inputFingerprint};
      signal.throwIfAborted();
      onStage('searching');
      const found=lookup(request.input);
      if('choices' in found)return {...identity,state:'needs_selection',field:'target',choices:found.choices,message:found.message};
      const selectedCase=assistantCases.find(entry=>request.origin.type==='edited_case'&&entry.id===request.origin.caseId);
      if(selectedCase?.input.target&&found.input.target?.mode==='atlas'&&found.input.notes.includes(selectedCase.input.notes))
        throw new InputError('notes','标的已改为真实对象，请将案例经营描述改为本次实际情况。');
      const outbound=buildOutbound(found,request.origin);
      if(!model.configured)throw new WorkflowError('MODEL_KEY_MISSING',503,'本机百炼服务尚未配置凭据。','model');
      const asOf=localDate();
      const knowledge=await bank.inspect(signal);
      signal.throwIfAborted();
      onStage('analyzing');
      const stageA=await model.analyze(outbound.authorized,outbound.identities,requestId,signal);
      const entries=scopedEntries(stageA.value,outbound.packet,knowledge,asOf);
      onStage('matching');
      const matched=await bank.evaluate(knowledge.identity,entries,signal);
      if(matched.identity.manifestSha256!==knowledge.identity.manifestSha256)
        throw new WorkflowError('KB_SNAPSHOT_CHANGED',503,'本次专业知识版本发生变化，请重新生成。','knowledge');
      const decision=decide(stageA.value,outbound.packet,matched.results,request.input.goals);
      signal.throwIfAborted();
      onStage('planning');
      const planning=buildPlanningOutbound(outbound.authorized,stageA.value);
      const stageB=await model.organize(planning,requestId,signal);
      signal.throwIfAborted();
      onStage('formatting');
      const output=composeReport(found,decision,stageB.value,request.origin);
      const reportId=requestId;
      if(outputDir){
        const facts=outbound.packet.facts.map(f=>({key:f.key,kind:f.kind,subject:f.subject,asOf:f.asOf,
          source:outbound.links.get(f.key)?.id,sources:outbound.links.get(f.key)?.sources,
          digest:createHash('sha256').update(f.text).digest('hex')}));
        const citations=[...new Set(outbound.packet.facts.flatMap(f=>outbound.links.get(f.key)?.sources??[]))].map(publicSource);
        const observations=stageA.value.scopes.map(s=>({scope:s.key,context:s.context,project:s.project||null,transaction:s.transaction||null,
          purpose:s.purpose,refs:s.refs,preference:s.preference,intent:{state:s.intent.state,ref:s.intent.ref,applies:s.intent.applies},
          events:s.events.map(e=>({key:e.key,state:e.state,ref:e.ref}))}));
        const findings=decision.items.map(s=>({scope:s.scope.key,priority:s.priority,covered:s.covered,cashUnits:s.cashUnits,knowledge:s.knowledge,
          businessPractice:s.practice?.name??null,appliedCard:s.appliedCard,
          selected:s.selected?.row.candidate??null,choices:s.choices.map(c=>({candidate:c.row.candidate,status:c.row.status,channel:c.row.channel,
            disposition:c.disposition,reason:c.reason,common:c.row.common_evidence,pending:c.row.pending_evidence,
            path:c.row.path_diagnostics.map(p=>({rule:p.rule_id,state:p.status})),relations:c.row.recommendation_position.relations,
            ignored:c.row.ignored_evidence,sourceIds:c.row.source_ids})),
          retrieval:matched.results.find(m=>m.id===s.scope.key)?.retrieval}));
        const audit={schema:output.report.schema,reportId,identity,asOf,origin:request.origin,task:request.input.task,
          atlas:atlasIdentity,bank:matched.identity,facts,citations,observations,findings,
          organized:{channel:decision.channel?.label??null,method:decision.method,selection:outbound.selection},
          model:[stageA.audit,stageB.audit],outbound:{permission:'approved_atlas_only',factsA:facts.map(f=>f.key),
            anchorsB:assertAuthorized(planning).anchors.map(a=>({anchor:a.key,refs:a.refs})),
            privateKnowledgeSent:false,privacyFiltered:outbound.privacyFiltered,excluded:outbound.excluded,
            omittedRepresentatives:stageA.value.omitted},
          report:output.report,trace:output.trace,hidden:output.hidden,rejectedPlanning:output.rejected,
          modelFocus:output.modelFocus,localFocus:output.localFocus};
        await mkdir(outputDir,{recursive:true,mode:0o700});
        signal.throwIfAborted();
        await writeFile(join(outputDir,reportId+'.json'),JSON.stringify(audit,null,2),{flag:'wx',mode:0o600,signal});
      }
      return {...identity,reportId,state:'completed',report:output.report};
    }catch(error){
      if(deadline.aborted&&!client.aborted)throw new WorkflowError('WORKFLOW_TIMEOUT',504,'本次分析超过处理时限，请精简多笔安排后重试。','workflow');
      throw error;
    }
  };
}
