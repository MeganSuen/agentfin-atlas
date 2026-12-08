import {reportSchema,taskLabels} from '../src/assistant-contract';
import type {Origin,ReportRow,ReportView} from '../src/assistant-contract';
import {purposes} from './assistant-analysis';
import type {Plan} from './assistant-analysis';
import type {Choice,Decision,ScopeDecision} from './assistant-decision';
import {regionText} from './atlas-tools';
import type {Lookup} from './atlas-tools';

const availability={priority:'优先沟通',conditional:'条件待核',partner:'由合作机构独立评估'} as const;
const meeting={
  region_outreach:['筛选依据、自愿接洽及分户负责人','首笔实际交易或未转化原因'],
  community_visit:['运营方分工与经营者同意','分户试对账及首笔实际业务记录'],
  industry_visit:['代表业务的付款与责任差异','一笔合同的结算安排及复访节点'],
  company_visit:['客户认可的服务方向及责任人','待补事项与下一付款或交付节点'],
};
const sentence=(text:string)=>text.trim().replace(/[。；！？!?]+$/u,'');
const finish=(text:string)=>sentence(text)+'。';
const join=(parts:string[])=>parts.filter(Boolean).map(part=>sentence(part)).join('。')+'。';

function businessBoundary(item:ScopeDecision){
  if(item.covered)return '本笔已有资金覆盖的陈述，先把付款与实际余额对上';
  if(item.nonAcceptance)return '本笔尚无可用应收基础，等交付验收和买方义务分别确认';
  if(['debt_declined','services_only'].includes(item.scope.preference))return '按客户意愿先做可独立开展的非债务服务';
  return '';
}
function summarizeChoice(choice:Choice|null){
  if(!choice||!(choice.disposition in availability))return '';
  return choice.row.name+'（'+availability[choice.disposition as keyof typeof availability]+'）';
}
const advance=/申请.{0,5}(?:贷款|借款|融资)|(?:办理|提交|推进|安排|启动).{0,8}(?:贷款|借款|融资)|另行.{0,4}借款/;
const batchOpening=/(?:批量|批次|分批|集中|统一).{0,10}(?:开户|开立.{0,8}账户)/;
function usable(item:ScopeDecision,text:string){
  const restricted=businessBoundary(item)||!item.selected;
  if(restricted&&advance.test(text))return '';
  if(item.nonAcceptance&&/(?:已|完成)验收后|已确权|已验收的尾款/.test(text))return '';
  return sentence(text);
}
function serviceRow(item:ScopeDecision,grouped:GroupTask|null,plan?:Plan['rows'][number]):{row:ReportRow; source:'local'|'B'}{
  const selected=summarizeChoice(item.selected);
  const alternative=item.choices.find(c=>c.disposition==='alternative'&&c.row.status==='verify'&&c.row.channel!=='partner_consultation');
  const companion=item.choices.find(c=>c.disposition==='component'&&c.row.status==='priority'&&c.row.channel!=='partner_consultation');
  const purpose=item.practice?.name??purposes[item.scope.purpose];
  const title=item.label===purpose?item.label:item.label+'｜'+purpose;
  const detail=join([selected,item.strategy.mechanism,
    alternative&&item.scope.purpose==='delivery'?'一般周转可作同笔备选；另有独立用途时再核现金周期和偿付': '',
    companion?'可另行讨论'+companion.row.name:'']);
  const condition=item.selected?.checks.length?'先核'+item.selected.checks.join('、'):'';
  const local=item.professionalAction||(grouped&&item.practice&&(item.practice.bankAction||item.practice.follow));
  const model=(!grouped||!item.practice)&&plan&&usable(item,plan.next);
  const action=local||model||item.strategy.next;
  return {row:[title,detail,join([condition,action])],source:!local&&model?'B':'local'};
}

const channelQuestion={
  region_outreach:{text:'哪些在地经营者有实际收款或交付，愿意由谁引荐？',aim:'核属地、经营线索及同意，确认逐户接洽范围'},
  community_visit:{text:'哪项活动可以自愿预约？由谁确认经营者同意并转介？',aim:'约定活动窗口、授权范围与运营方经办人'},
  industry_visit:{text:'谁可以介绍实际采购、验收或验证人员？需征得谁同意？',aim:'确认可取证的交易角色及接洽入口'},
};
type GroupTask=keyof typeof channelQuestion;
const discoveryArrangement={
  focus:'先寻找符合本次范围的经营主体与可接洽渠道。',
  analysis:'目前没有已核实、可用于本次接洽的具名经营主体或渠道。',
  preparation:'从公开线索核实经营主体或渠道，取得接洽同意后，询问实际业务、收费方式及交付过程。',
  next:'会后：记录已核实的业务与待核事项，按具体交易梳理付款方和回款节点。',
  follow:'复访：有可复核的对象及交易线索后，再讨论相应的经营安排。',
  outcome:'确认可进一步核实的对象及首项取证事项。',
  decision:'先核实客群与实际交易，证据不足时暂不提出具体金融服务建议。',
};
function groupArrangement(task:GroupTask,decision:Decision,found:Lookup,rows:ScopeDecision[]){
  const host=decision.channel?.trackOnly?undefined:decision.channel?.label;
  const grounded=decision.channel?.grounded;
  const local=rows.filter(r=>r.scope.subject!=='S0'&&r.subjectLabel!==host);
  const types=[...new Set(local.map(r=>r.practice?.name??purposes[r.scope.purpose]))].slice(0,2);
  const businessTypes=types.join('和');
  const method=decision.method;
  const lead=host?(grounded?'拟先约'+host+'运营方':'先核'+host+'的实际运营方与接洽窗口'):'先向有公开业务线索的经营者核实接洽入口';
  const financing=found.input.goals.includes('financing');
  const settlement=found.input.goals.includes('settlement')||found.input.goals.includes('comprehensive');
  const first=settlement?'首笔收款与对账':'一项有实际业务场景的服务';
  if(task==='region_outreach')return {
    focus:finish(lead+'，组织'+(businessTypes||'在地经营者')+'分组交流，按户争取'+first),
    analysis:host?host+'已有公开运营线索，先核活动与接洽权限；其他载体按运营窗口和企业触达情况排后续。':
      decision.channel?.trackOnly?decision.channel.label+'的运营仍待核实，放入后续跟踪。首批交流从在地经营者开始。':
        '当前优先核实在地经营者和可接洽载体，先取得实际业务线索。',
    preparation:finish(lead+'，按属地和收费方式筛选客群，确认自愿接洽范围'),
    next:'会后：逐户核签约主体、开户用途和真实收付，与同意的经营者约一笔试对账。',
    follow:finish('复访：按下一结算或交付节点核实际使用'+(financing?'，另有资金事件才核独立缺口、回款及融资意愿':'')),
    outcome:'确认可接洽的经营户，以及符合条件并愿意推进的首笔业务。',
    decision:method==='FK-M-region'?'先筛在地客群，再以核实的经营活动和实际办理业务区分有效线索与业务转化。':'先核属地和自愿接洽，再逐户确认经营需求。',
  };
  if(task==='community_visit')return {
    focus:finish(lead+'，围绕'+(businessTypes||'不同经营模式')+'开展收付交流，争取承接首笔实际结算'),
    analysis:host&&grounded?host+'有公开运营线索；具名经营者的报道关联用于拟定话题，约访前请运营方核实。':
      '先核选定社区由谁运营、可提供哪类交流及企业是否同意接洽。',
    preparation:finish(lead+'，由运营方约活动并确认自愿邀约，由客户经理准备分户收付核对'),
    next:'会后：与同意复访的经营者各选一笔真实收付款，核收款主体和入账账户，先做试对账。',
    follow:'复访：在约定结算日核首笔实际业务，记录经办人与未转化原因。',
    outcome:'约定自愿接洽范围及逐户跟进人，商定下一次真实交易核对时间。',
    decision:'活动参与、同意接洽、试对账与实际结算分开记录。收付角色未核清的，先补证。',
  };
  const compareEquipment=local.some(r=>r.practice?.name==='装备与运营交付')&&local.some(r=>r.practice?.name==='工业软件实施');
  return {
    focus:types.length===2?finish('按'+businessTypes+'分两条经营线，优先拿到可复核的合同收付样本'):
      '先核实际交付及收付安排，寻找可复核的交易样本。',
    analysis:host?'有可进一步核实的产业接触线索，可先向'+host+'了解对接范围与同意条件。':
      '本区域与该行业的直接社区联系尚待核实；先向具名经营主体了解真实采购方和交付入口。',
    preparation:types.length===2?finish('分别约'+businessTypes+'的业务角色，准备一份交付、付款与责任对照表'):
      '先核可接洽的业务角色，准备核对交付、付款与责任的取证提纲。',
    next:finish('会后：对照'+(compareEquipment?'软件实施回款和设备或运营收款':'各经营模式的收费及交付')+'，逐笔核付款主体、入账与支出节点'),
    follow:finish('复访：在'+(compareEquipment?'软件部署验收或设备交付':'下一次约定的交付')+'前，按合同责任和付款安排复核服务选项'),
    outcome:types.length===2?'各取得一项可继续核实的交易样本，商定下一次结算、交付或运营对接时间。':
      '确认一项可继续核实的交易线索和后续对接安排。',
    decision:method==='FK-M-chain'&&compareEquipment?'软件按接入验收和持续服务核款；装备按所有权、运行和维保责任核结算。融资另看真实缺口及偿付。':
      '按实际合同分清付款方、义务方与现金周期，再确定银行服务。',
  };
}

const aims:Record<string,string>={
  business:'确认当前业务与签约角色，选一笔可跟进交易', payer:'核实际收付主体与入账账户，判断结算承接',
  billing:'对一笔扣费、退款及净入账，确定对账方式', delivery:'按交付责任和阶段列出应收与应付时点',
  acceptance:'核验收和付款条件，安排回款节点沟通', rights:'厘清净额和在先权利后，再决定应收服务',
  cash_gap:'先排收支，有独立缺口再核回款与融资意愿', cash_control:'核待付款、可用余额及权限，安排支付',
  staffing:'确定发薪主体与周期，讨论独立代发安排', customer_validation:'明确可核的客户评价和付费转化条件',
  channel:'形成经同意的邀约和会后承接安排', followup:'明确负责人与下一次可复核的经营节点',
};
function questionAim(item:ScopeDecision,question:Plan['rows'][number]['questions'][number]){
  if(item.scope.purpose==='payroll'&&/代发|发薪|工资发放|薪酬发放/.test(question.question))
    return '核实现有发薪安排与变更意愿，再讨论授权及独立代发安排';
  if(item.scope.purpose==='treasury'&&['payer','billing','cash_control'].includes(question.topic))
    return '核入账账户、可用资金和经办权限，安排近期支付';
  if(question.topic==='cash_gap'&&businessBoundary(item))return '核本笔待付款和可用资金，明确支付安排';
  if(question.topic==='cash_control'&&/账户|入账|收款|代收/.test(question.question)&&!/限用|余额|待付款|支出/.test(question.question))
    return aims.payer;
  return aims[question.topic]??item.strategy.questions[0].aim;
}
export function composeReport(found:Lookup,decision:Decision,plan:Plan,origin:Origin){
  const {input}=found;
  const grouped=input.task!=='company_visit'?input.task:null;
  const rejected:{scope:string;field:string;reason:string}[]=[];
  const planned=new Map(plan.rows.flatMap(row=>{
    const item=decision.items.find(i=>i.scope.key===row.anchor);
    if(!item)return [];
    const neutral=(field:string,value:string)=>{
      const mayOpenInBulk=!!grouped&&batchOpening.test(value);
      const safe=mayOpenInBulk?'':usable(item,value);
      if(!safe&&value.trim())rejected.push({scope:row.anchor,field,reason:mayOpenInBulk?'群体线索须逐户核实账户及用途':
        '本地状态不支持推进该交易或融资动作'});
      return safe;
    };
    return [[row.anchor,{...row,approach:neutral('approach',row.approach),next:neutral('next',row.next),
      follow:neutral('follow',row.follow),questions:row.questions.filter(q=>neutral('question.'+q.topic,q.question))}] as const];
  }));
  const scoped=decision.selected.filter(item=>item.scope.subject!=='S0');
  const displayed=grouped?scoped.filter(item=>item.subjectLabel!==decision.channel?.label).slice(0,2):scoped.slice(0,3);
  const channel=grouped&&!decision.channel?.trackOnly?decision.channel:null;
  const needsDiscovery=!!grouped&&!displayed.length&&!channel?.grounded;
  const scopeRows=needsDiscovery?[]:grouped?(displayed.length?displayed:scoped.slice(0,1)):displayed;
  const focus=scopeRows[0]??decision.selected[0], main=planned.get(focus.scope.key);
  const arrangement=needsDiscovery?discoveryArrangement:grouped?groupArrangement(grouped,decision,found,scopeRows):null;
  const host=needsDiscovery?null:channel;
  const results:ReportRow[]=[],trace:{scope:string;topic:string;source:'local'|'B';section:string}[]=[];
  const recorded=new Set<string>(),wording=new Set<string>();
  const pushed=(item:ScopeDecision,who:string,topic:string,question:string,aim:string,source:'local'|'B')=>{
    const taskLevel=item.scope.subject==='S0';
    const normalized=question.replace(/[，。？：、；！\s]/g,'');
    const tag=item.scope.key+'|'+(taskLevel?normalized:topic);
    const shared=(taskLevel?item.scope.subject:grouped?topic:item.label)+'|'+normalized;
    if(!normalized||recorded.has(tag)||wording.has(shared)||results.length>=7)return;
    recorded.add(tag);
    wording.add(shared);
    const role=who.trim()===item.subjectLabel||who.trim()===item.label?'经营负责人':who.trim();
    const titled=!!grouped||item.label!==item.subjectLabel;
    results.push([taskLevel?role:titled?item.label+'｜'+role:role,sentence(question)+'？',aim]);
    trace.push({scope:item.scope.key,topic,source,section:'question'});
  };
  if(grouped&&host){
    const h=host.scope;
    const question=channelQuestion[grouped];
    results.push([host.label+'｜运营方',question.text,question.aim]);
    if(h){
      trace.push({scope:h.scope.key,topic:'channel',source:'local',section:'question'});
      recorded.add(h.scope.key+'|channel');
      if(grouped==='community_visit')pushed(h,'运营方','followup','哪些经营者已有可核对的收款，并愿意分户复访？',
        '银行按户约试对账，分别记录首笔业务和未转化原因','local');
    }
  }
  // A task-level anchor can supply inquiry questions without acting as a named customer or channel.
  for(const item of decision.items.filter(item=>item.scope.subject==='S0')){
    for(const q of planned.get(item.scope.key)?.questions??[]){
      const isChannel=q.topic==='channel';
      pushed(item,isChannel?'待核实的产业渠道':'待核实的经营主体或渠道',q.topic,q.question,
        isChannel?'核实可接洽入口与同意条件':'核实本次取证线索', 'B');
    }
  }
  for(const item of scopeRows){
    for(const hint of item.strategy.questions)pushed(item,hint.who,hint.topic,hint.text,hint.aim,'local');
    const second=grouped&&item.practice?.secondQuestion;
    if(second){
      pushed(item,second.who,second.topic,second.text,second.aim,'local');
      continue;
    }
    for(const q of planned.get(item.scope.key)?.questions??[]){
      if(!usable(item,q.question))continue;
      pushed(item,q.who,q.topic,q.question,questionAim(item,q),'B');
    }
  }
  const excluded=scopeRows.filter(item=>businessBoundary(item));
  const pivotal=scopeRows.find(item=>item.scope.purpose==='receivable'&&item.selected)??focus;
  const stated=new Set<string>();
  const boundary=excluded.flatMap(item=>{
    const statement=businessBoundary(item);
    if(!item.scope.project&&!item.scope.transaction&&statement==='按客户意愿先做可独立开展的非债务服务'){
      const key=item.scope.subject;
      if(stated.has(key))return [];
      stated.add(key);
    }
    return [item.label+'：'+statement];
  });
  const compare=scopeRows.find(item=>item.choices.some(c=>c.disposition==='alternative'));
  const decisionText=arrangement?.decision??join([...boundary,
    compare?compare.label+'按净缺口比较专用交付与一般周转，备选不累计':'',
    !boundary.length&&pivotal.scope.purpose==='receivable'?'已验收不代表已确权。提前回款以净额、在先权利和付款安排可以核实为前提':
      !boundary.length&&!compare?'结算及专业服务单独沟通；尚未核实的经营线索留作复访条件':'']);
  const descriptions=scopeRows.map(item=>finish(item.scope.summary));
  const channels=host?[{label:'渠道承接',steps:['核运营方与可邀客群','按真实收费方式交流','取得同意后逐户承接'],highlight:2}]:[];
  const tracks=scopeRows.map(item=>({label:item.label===item.subjectLabel&&!grouped?purposes[item.scope.purpose]:item.label,
    steps:item.covered?[...item.steps.slice(0,2),'已申报覆盖，先对账']:item.steps,highlight:item.covered?2:1}));
  const channelRow:ReportRow[] = host?[[host.label+'｜运营接洽',grouped==='community_visit'?
    '先核运营主体、活动及可邀经营户。运营方自营收入与成员收付分别看。':
    '核实际运营主体、经营线索及接洽同意，再决定是否分户取证。',
    grouped==='community_visit'?'运营方确认自愿邀约，客户经理分户记同意、试对账与首笔结算。':
      '由渠道核接洽范围，客户经理逐户核身份和真实交易样本。']]:[];
  const services=scopeRows.map(item=>serviceRow(item,grouped,planned.get(item.scope.key)));
  const firstAction=main&&usable(focus,main.approach);
  const independent=scopeRows.find(x=>x!==focus&&x.professionalAction);
  const secondAction=independent?independent.label+'：'+independent.professionalAction:
    focus.professionalAction||(main&&usable(focus,main.next))||focus.strategy.next;
  const timedFollow=main&&usable(pivotal,planned.get(pivotal.scope.key)?.follow??'');
  const sparse=!grouped&&scopeRows.every(item=>!item.scope.refs.length);
  const report:ReportView={schema:reportSchema,title:input.target?.label??taskLabels[input.task],region:regionText(input.region),
    simulation:origin.type==='edited_case'||found.targets.some(target=>target.synthetic),
    plan:{focus:arrangement?.focus??(sparse?'先确认主营、付款人和收款方式，再讨论是否有可跟进的开户或结算场景。':finish(focus.label+'先从'+focus.strategy.milestone+'切入'+
        (focus.selected?'，沟通'+summarizeChoice(focus.selected):'，约定可核实的一项业务安排'))),
      analysis:[...(arrangement?[finish(arrangement.analysis)]:[]),...descriptions],
      figure:{title:host?'渠道与代表经营方式的承接路径':'业务付款与下一步核查路径',
        tracks:[...channels,...tracks]},
      services:[...channelRow,...services.map(item=>item.row)],
      decision:decisionText,
      actions:arrangement?[finish('首访：'+arrangement.preparation),arrangement.next,arrangement.follow]:
        [finish('首访：'+(firstAction||focus.strategy.next)),finish('会后：'+secondAction),
         finish('复访：'+(pivotal.professionalAction?pivotal.strategy.follow:timedFollow||pivotal.strategy.follow))]},
    visit:{preparation:arrangement?.preparation??finish('按'+scopeRows.map(item=>item.label!==item.subjectLabel?item.label:purposes[item.scope.purpose]).join('、')+
        '分别准备沟通提纲，先约能够说明合同、收付或近期经营动作的业务及财务角色'),
      questions:results,outcome:arrangement?.outcome??finish('商定'+focus.strategy.milestone+'的后续沟通安排，'+
        (timedFollow||pivotal.strategy.follow)),records:needsDiscovery?
          ['待核主体与可接洽渠道','收费、交付、付款方与回款节点']:meeting[input.task]}};
  const visible=host?.scope?[...scopeRows,host.scope]:scopeRows;
  const visibleScopes=new Set([...visible.map(x=>x.scope.key),...trace.map(x=>x.scope)]);
  return {report,trace:[...trace,...scopeRows.flatMap((item,index)=>[
    {scope:item.scope.key,section:'analysis',topic:item.scope.purpose,source:'A' as const},
    {scope:item.scope.key,section:'figure',topic:item.knowledge.chosenTopic??item.scope.purpose,source:'local' as const},
    {scope:item.scope.key,section:'service',topic:item.knowledge.chosenTopic??item.scope.purpose,
      source:services[index].source},
  ])],
    hidden:decision.items.filter(x=>!visibleScopes.has(x.scope.key)).map(x=>({scope:x.scope.key,reason:'按当前任务、经营差异与版面选择首批内容'})),
    rejected,modelFocus:plan.focus,localFocus:grouped?'group-plan':focus.scope.key,omitted:decision.items.length-visibleScopes.size};
}
