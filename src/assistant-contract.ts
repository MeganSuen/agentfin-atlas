export const requestSchema = 'agentfin.assistant-request.v3' as const;
export const reportSchema = 'agentfin.client-operating-report.v3' as const;
export const taskLabels = {
  region_outreach: '经营区域客群拓展',
  community_visit: '标的社区走访',
  industry_visit: '标的行业走访',
  company_visit: '标的企业走访',
} as const;
export const goalLabels = {
  comprehensive: '综合经营', new_customer: '新增有效客户', settlement: '开户及结算',
  treasury: '存款及财资', financing: '融资业务储备', payroll: '代发及综合服务', ecosystem: '产业生态合作',
} as const;
export const eventLabels = {
  none_known: '未能掌握动态', community: '近期运营或入驻线索', capital: '近期融资消息', capital_received: '资金已到账',
  research: '研发投入', order: '新签合同或订单', delivery: '正在实施交付', acceptance: '验收事项', repayment: '回款事项',
  hiring: '团队扩张', overseas: '拓展海外业务', activity: '产业活动或对接需求', prototype: '成果转化或技术验证',
  policy: '政策扶持或资质线索', list: '已有企业线索名单', tender: '招投标', equipment: '扩产或设备更新',
  gap: '资金周转压力', compute: '算力或云资源采购', subscription: '订阅续费', license_in: '技术引进', license_out: '对外授权',
} as const;

export type OperatingTask = keyof typeof taskLabels;
export type Goal = keyof typeof goalLabels;
export type KnownEvent = keyof typeof eventLabels;
export type RegionSelection = {provinceId: string; subregionId: string | null};
export type TargetKind = 'community' | 'subject' | 'classification';
export type AtlasTarget = {kind: TargetKind; mode: 'atlas'; id: string; label: string};
export type UserTarget = {kind: 'community' | 'subject'; mode: 'user_input'; label: string};
export type TargetSelection = AtlasTarget | UserTarget | null;
export type OperatingInput = {
  region: RegionSelection; task: OperatingTask; target: TargetSelection;
  goals: Goal[]; knownEvents: KnownEvent[]; notes: string;
};
export type Draft = Omit<OperatingInput, 'task'> & {task: OperatingTask | ''};
export type Field = keyof OperatingInput;
export const caseIds=['demo-channel','demo-delivery','demo-lab'] as const;
export type CaseId=typeof caseIds[number];
export const caseVersion='2026-12-07.demo-input-1';
export type Origin = {type: 'self'} | {type: 'edited_case'; caseId: CaseId; caseVersion: string};
export type OperatingRequest = {
  schema: typeof requestSchema; requestId: string; draftRevision: number; inputFingerprint: string;
  origin: Origin; input: OperatingInput;
};

export const targetsForTask: Record<OperatingTask, TargetKind | null> = {
  region_outreach: null, community_visit: 'community', industry_visit: 'classification', company_visit: 'subject',
};
export const targetLabels: Record<TargetKind,string> = {community:'标的社区', classification:'标的行业', subject:'标的企业'};
const group: KnownEvent[] = ['none_known','community','capital','activity','prototype','policy','list'];
const company: KnownEvent[] = [
  'none_known','capital','capital_received','research','order','delivery','acceptance','repayment','hiring','overseas',
  'prototype','policy','tender','equipment','gap','compute','subscription','license_in','license_out',
];
export const eventsForTask = (task: Draft['task']) => task === 'company_visit' ? company : task === 'industry_visit' ?
  [...new Set<KnownEvent>([...group,...company])] : group;

export class InputError extends Error {
  constructor(readonly field: Field, message: string) {super(message);}
}
const allowedKeys = (value: Record<string,unknown>, keys: string[]) => Object.keys(value).every(key=>keys.includes(key));
function requiredObject(value: unknown, field: Field): Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InputError(field,'请检查本次经营输入。');
  return value as Record<string,unknown>;
}

function options<T extends string>(value: unknown, allowed: readonly T[], field: 'goals' | 'knownEvents'): T[] {
  if (!Array.isArray(value) || !value.length || value.some(item=>!allowed.includes(item)))
    throw new InputError(field,field === 'goals' ? '请选择产品落地目标。' : '请选择已掌握的动态。');
  return [...new Set(value)] as T[];
}

export function normalizeOperatingInput(value: unknown): OperatingInput {
  const raw = requiredObject(value,'task');
  if (!allowedKeys(raw,['region','task','target','goals','knownEvents','notes'])) throw new InputError('task','请刷新页面后重新提交。');
  const region = requiredObject(raw.region,'region');
  const token = (v:unknown):v is string => typeof v==='string' && /^[\w-]{1,100}$/.test(v);
  if (!allowedKeys(region,['provinceId','subregionId']) || !token(region.provinceId) ||
    region.subregionId !== null && !token(region.subregionId)) throw new InputError('region','请选择经营区域。');
  if (typeof raw.task !== 'string' || !Object.prototype.hasOwnProperty.call(taskLabels,raw.task)) throw new InputError('task','请选择本次经营任务。');
  const task = raw.task as OperatingTask;
  const kind = targetsForTask[task];
  let target:TargetSelection=null;
  if (kind) {
    if (raw.target==null) throw new InputError('target','请'+(kind==='classification'?'从目录选择':'选择或输入')+targetLabels[kind]+'。');
    const item=requiredObject(raw.target,'target');
    if (item.kind!==kind || typeof item.label!=='string' || item.label.length>100 || !/[\p{L}\p{N}]/u.test(item.label) ||
        /[\u0000-\u001f]/.test(item.label)) throw new InputError('target','请选择或输入有效的'+targetLabels[kind]+'。');
    if (item.mode==='atlas' && allowedKeys(item,['kind','mode','label','id']) && token(item.id))
      target={kind,mode:'atlas',id:item.id,label:item.label.trim()};
    else if (kind!=='classification' && item.mode==='user_input' && allowedKeys(item,['kind','mode','label']))
      target={kind,mode:'user_input',label:item.label.trim()};
    else throw new InputError('target','请从目录选择有效标的。');
  } else if (raw.target!==null) throw new InputError('target','区域拓展无需标的，请重新选择任务。');
  const goals=options(raw.goals,Object.keys(goalLabels) as Goal[],'goals');
  const knownEvents=options(raw.knownEvents,eventsForTask(task),'knownEvents');
  if (knownEvents.includes('none_known') && knownEvents.length>1) throw new InputError('knownEvents','未能掌握动态不能与其他动态同时选择。');
  if (typeof raw.notes!=='string' || raw.notes.length>1200 || /[\u0000-\u0008\u000b-\u001f]/.test(raw.notes))
    throw new InputError('notes','其他情况请使用不超过1200字的普通文本。');
  return {region:{provinceId:region.provinceId,subregionId:region.subregionId},task,target,goals,knownEvents,notes:raw.notes.trim()};
}

export function inputFingerprint(input:Draft) {
  const target=input.target;
  const stable = JSON.stringify([input.region.provinceId,input.region.subregionId,input.task,
    target && [target.kind,target.mode,target.mode==='atlas'?target.id:null,target.label.trim()],
    [...input.goals].sort(),[...input.knownEvents].sort(),input.notes.trim()]);
  let hash=2166136261;
  for(let i=0;i<stable.length;i++) hash=Math.imul(hash^stable.charCodeAt(i),16777619);
  return (hash>>>0).toString(16).padStart(8,'0');
}

export type ReportRow = [direction:string, judgment:string, action:string];
export type ReportFigure = {title:string; tracks:{label:string; steps:string[]; highlight?:number}[]; note?:string};
export type ReportView = {
  schema:typeof reportSchema; title:string; region:string; simulation:boolean;
  plan:{focus:string; analysis:string[]; figure:ReportFigure; services:ReportRow[]; decision:string; actions:string[]};
  visit:{preparation:string; questions:ReportRow[]; outcome:string; records:string[]};
};
type Identity = Pick<OperatingRequest,'requestId'|'draftRevision'|'inputFingerprint'>;
export type OperatingResponse =
  | (Identity & {state:'completed';reportId:string;report:ReportView;delivery?:{createdAt:string;digest:string}})
  | (Identity & {state:'needs_selection'; field:'target';message:string;choices:AtlasTarget[]})
  | {state:'invalid_input';field:Field;code:string;message:string}
  | {state:'failed'|'cancelled';stage:string;code:string;message:string};

export function blankDraft():Draft {
  return {region:{provinceId:'CN-P-31',subregionId:null},task:'',target:null,goals:['comprehensive'],knownEvents:['none_known'],notes:''};
}
