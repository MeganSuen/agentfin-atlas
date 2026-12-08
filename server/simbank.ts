import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type {OperatingTask} from '../src/assistant-contract';

export class WorkflowError extends Error {
  constructor(readonly code: string, readonly status: number, message: string, readonly stage = 'request') {
    super(message);
  }
}

export type BankIdentity = {
  bank: string; packageId: string; knowledgeVersion: string; schemaVersion: string;
  manifestSha256: string; filesVerified: number;
};
export type BankContract={identity:BankIdentity;signalKeys:string[];conditionKeys:string[];stageKeys:string[];preferenceKeys:string[]};
export type BusinessScope = { subject: string; project: string; transaction: string; purpose: string };
type Entry = { state: 'asserted' | 'verified' | 'conflict' | 'unknown'; value: boolean | null;
  scope: BusinessScope; observed_at?: string; ref: string; valid_through?: string };
export type MatchInput = { scope: BusinessScope; as_of: string; stage: string | null;
  financing_preference: string; signals: Record<string, Entry>; evidence: Record<string, Entry> };
export type Candidate = {
  candidate: string; name: string; scope: BusinessScope; status: 'priority' | 'verify' | 'research_only' | 'excluded';
  rule_id: string; channel: string; need: string; first_question: string; next_action: string;
  source_ids: string[]; pending_evidence: string[]; failed_evidence: string[]; blockers: string[];
  no_financing_requested: boolean; intent_to_verify: boolean; stage_to_verify: boolean; signal_hypothesis: boolean;
  triggered_rule_ids: string[]; path_diagnostics: { rule_id: string; status: string }[];
  common_evidence: { failed_evidence: string[]; pending_evidence: string[] };
  alternatives_to_verify:string[];handoff:string[];ignored_evidence:Record<string,string>;
  recommendation_position: { lane:string; key:string; relations:OfferRelation[]; incremental_capacity_established:false };
};
export type OfferRelation={kind:string;target:string};
export type Profile={class:string;instrument:string;status:string|null;mechanism:string|null;uses:string[]|null;
  action:string|null;conditions:string[]|null;risks:string[]|null;offer_relations:OfferRelation[]|null;
  actions:string[]|null;boundary:string|null;deliverable:string|null;
  operating_design:{cash_and_capacity:string;evidence_and_first_visit:string;negative_controls:string;sequence:string[]}|null;
  gate_policy:{common:string[]}|null};
export type BankResult = {
  id:string;rows:Candidate[];units:{net_gap_count:number;lane:string;offers:{candidate:string;status:string;relations:OfferRelation[]}[]}[];
  retrieval:Record<string,{id:string;chunk_id:string;source_ids:string[]}[]>;
  profiles:Record<string,Profile>;conditionLabels:Record<string,string>;
  professional:{modules:{id:string;locator:string;sections:{section:string;text:string}[]}[];
    methods:{id:string;name:string;actions:string[];verify:string[];record:string;boundary:string}[];
    cases:{id:string;title:string;kind:string;need:string;product_ids:string[];service_ids:string[];limits:string}[]};
  sources:{id:string;title:string;url:string|null;published_at:string|null}[];
};

const root = fileURLToPath(new URL('../', import.meta.url));
const bridge = fileURLToPath(new URL('./simbank_bridge.py', import.meta.url));
const setupErrors: Record<string,string> = {
  KB_PYTHON_UNAVAILABLE:'无法启动 Python 解释器，请核对 ATLAS_SIMBANK_PYTHON。',
  KB_PYTHON_DEPENDENCIES:'Python 缺少知识桥依赖，请按开发文档安装 server/requirements.txt。',
  KB_ROOT:'未找到获准的正式 FINAL，请核对 ATLAS_SIMBANK_ROOT。',
  KB_MANIFEST_HASH:'知识包清单摘要不符，请核对获准的正式版本。',
  KB_FILE_HASH:'知识包文件摘要不符，请核对获准的正式版本。',
  KB_SCHEMA_INVALID:'知识包或匹配数据与正式 Schema 不兼容。',
};

export function createSimBank(options: { python?: string; root?: string } = {}) {
  const python = options.python ?? process.env.ATLAS_SIMBANK_PYTHON ?? 'python3';
  const configuredRoot = (options.root ?? process.env.ATLAS_SIMBANK_ROOT)?.trim();
  const bankRoot = configuredRoot ? resolve(root,configuredRoot) : null;
  function invoke<T>(payload: object,signal?:AbortSignal): Promise<T> {
    signal?.throwIfAborted();
    if (!bankRoot) return Promise.reject(new WorkflowError('KB_ROOT',503,setupErrors.KB_ROOT,'knowledge'));
    const input = JSON.stringify(payload);
    if (Buffer.byteLength(input) > 256_000) throw new WorkflowError('KB_INPUT_LIMIT', 400, '匹配输入超出容量。', 'knowledge');
    return new Promise((ok, reject) => {
      // Only Python runtime essentials are inherited. In particular no model credentials are passed.
      const env = { PATH: process.env.PATH, LANG: 'en_US.UTF-8', PYTHONDONTWRITEBYTECODE: '1' };
      const child = spawn(python, ['-B', '-I', bridge, bankRoot], { cwd: root, shell: false, env,signal });
      const chunks: Buffer[] = [];
      let size = 0;
      const fail = (code: string) => reject(new WorkflowError(code, 503, setupErrors[code] ?? '正式知识包或匹配程序核验未通过。', 'knowledge'));
      const timer = setTimeout(() => { child.kill('SIGKILL'); fail('KB_TIMEOUT'); }, 12_000);
      child.on('error', () => { clearTimeout(timer); fail('KB_PYTHON_UNAVAILABLE'); });
      child.stdout.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 6_000_000) { child.kill('SIGKILL'); fail('KB_OUTPUT_LIMIT'); }
        else chunks.push(chunk);
      });
      child.stderr.resume();
      child.stdin.on('error', () => undefined);
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) { fail('KB_PROCESS_FAILED'); return; }
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (typeof parsed.code === 'string' && /^KB_[A-Z_]+$/.test(parsed.code)) fail(parsed.code);
          else if (!parsed.result) fail('KB_INVALID_RESPONSE');
          else ok(parsed.result as T);
        } catch { fail('KB_INVALID_RESPONSE'); }
      });
      child.stdin.end(input);
    });
  }
  return {
    inspect: (signal?:AbortSignal) => invoke<BankContract>({ operation: 'inspect' },signal),
    evaluate: (identity: BankIdentity, entries: { id: string; input: MatchInput; query: string;task?:OperatingTask }[],signal?:AbortSignal) =>
      invoke<{ identity: BankIdentity; results: BankResult[] }>({ operation: 'evaluate', manifest: identity.manifestSha256, entries },signal),
    fixture: (identity: BankIdentity, fixture: string, query: string) =>
      invoke<{ identity: BankIdentity; results: BankResult[] }>({ operation: 'fixture', manifest: identity.manifestSha256, fixture, query }),
  };
}
