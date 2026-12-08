import {caseIds,caseVersion,reportSchema,inputFingerprint} from './assistant-contract';
import type {CaseId,OperatingInput,ReportRow,ReportView} from './assistant-contract';

export type ReviewCase={id:CaseId;label:string;hover:string[];input:OperatingInput;report:ReportView};

type Demonstration={id:CaseId; label:string; region:string; input:OperatingInput;
  subject:string; checkpoint:string; evidence:string; next:string; questions:ReportRow[]};
const samples:Demonstration[]=[
 {
  id:caseIds[0],label:'协作场渠道演练',region:'浙江省',subject:'模拟渠道与分户取证',
  input:{region:{provinceId:'CN-P-33',subregionId:'CN-C-3301'},task:'community_visit',
    target:{kind:'community',mode:'atlas',id:'DEMO-COMMUNITY-ORBIT',label:'示例·折线协作场'},
    goals:['ecosystem','settlement'],knownEvents:['activity'],notes:'虚构练习：在一次开放交流后核对自愿跟访的条件。'},
  checkpoint:'把渠道接洽与单个经营角色分开记录',
  evidence:'请渠道说明活动时间与自愿后续的范围',
  next:'先制作仅含同意状态的分户待办',
  questions:[
    ['活动组织者','哪一环节允许参与者主动留下跟访意向？','确认接洽范围'],
    ['示例经营者','愿意用哪类材料说明收付流程？','安排后续取证'],
    ['跟进角色','哪些渠道信息需要在复访前重新核对？','给每项线索指定责任人'],
  ],
 },
 {
  id:caseIds[1],label:'巡检交付演练',region:'江苏省',subject:'模拟巡检交付取证',
  input:{region:{provinceId:'CN-P-32',subregionId:'CN-C-3205'},task:'company_visit',
    target:{kind:'subject',mode:'atlas',id:'DEMO-SUBJECT-WEAVE',label:'示例·迟纬协作组'},
    goals:['settlement'],knownEvents:['delivery'],notes:'虚构练习：交付清单已草拟，结算触发条件还需核对。'},
  checkpoint:'分别询问交付状态、验收证据及付款触发条件',
  evidence:'查示意交付清单与各角色的确认职责',
  next:'安排一次材料核对，记录可能的付款凭据',
  questions:[
    ['交付负责人','哪项材料需要对方签收？','区分准备与完成'],
    ['结算角色','付款需要哪些确认动作？','核对时间与责任人'],
    ['跟进角色','哪些材料尚无法从当前访谈取得？','形成缺证清单'],
  ],
 },
 {
  id:caseIds[2],label:'实验资源演练',region:'上海市',subject:'模拟实验排期与付款',
  input:{region:{provinceId:'CN-P-31',subregionId:null},task:'company_visit',
    target:{kind:'subject',mode:'atlas',id:'DEMO-SUBJECT-SAND',label:'示例·砂阶实验组'},
    goals:['treasury'],knownEvents:['prototype'],notes:'虚构练习：拟为一次台架测试排资源，费用归属待明确。'},
  checkpoint:'先核实验资源和支付安排',
  evidence:'记录虚构的设备使用期与可提供的凭证',
  next:'确认经办角色并形成待核清单',
  questions:[
    ['实验计划角色','要怎样确认设备可以按时使用？','核实排期依据'],
    ['费用经办角色','哪些支出需要提前确认归属？','划清用途和经办责任'],
    ['跟进角色','如果排期变化，哪些凭据要重新确认？','约定复核顺序'],
  ],
 },
];
export const assistantCases:ReviewCase[]=samples.map(sample=>({
 id:sample.id,label:sample.label,hover:[sample.checkpoint,'独立合成场景'],input:sample.input,
 report:{schema:reportSchema,title:sample.subject,region:sample.region,simulation:true,
  plan:{focus:sample.checkpoint,analysis:['本页是独立合成场景。对话角色、进展和可用证据均用于演练。',sample.evidence],
   figure:{title:'拟验证的操作顺序',tracks:[{label:'场景核对',steps:['确认范围','收集示意依据','记录缺口'],highlight:1},
     {label:'下一步',steps:['分配经办','核对记录','回访']}],note:'示意步骤，不表示已有交易结果。'},
   services:[['资料整理','依据待核',sample.next],['后续沟通','先核对象和意向','按获得同意的范围约见']],
   decision:'以可复核记录推进，场景中尚无实际资金结论。',
   actions:[sample.next,'按角色记录信息来源与时间','在复访中确认剩余未知项']},
  visit:{preparation:'准备空白记录表，说明各角色及证据均为模拟。',
   questions:sample.questions,outcome:'从模拟对话中得到一项可核对的下一步。',
   records:['角色与联系同意状态','证据缺口和预期复核时间','负责角色与复访事项']}}
}));

export function loadCase(id:CaseId){
 const entry=assistantCases.find(item=>item.id===id)!;
 return {draft:structuredClone(entry.input),loaded:{caseId:id,caseVersion,inputFingerprint:inputFingerprint(entry.input)}};
}
