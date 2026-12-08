import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {strFromU8,unzipSync} from 'fflate';
import {assistantCases} from '../src/assistant-cases';
import {canonicalReport,caseDate,caseReportDate,caseReportVersion,legacyCaseReportVersion,parseDeliveryRef,reportFilename,reportView} from '../src/report-delivery';
import {ReportLayoutError,wordBytes} from '../src/report-word';
import {createAssistantServer} from '../server/index';
import {renderReader} from '../server/report-reader';
import {createReportStore,hash,lifetime} from '../server/report-store';
import {createReportShare,sameSubnet} from '../server/report-share';

const privateRoot=async()=>mkdtemp(join(tmpdir(),'atlas-delivery-test-'));
const freePort=async()=>{
  const socket=createServer();
  await new Promise<void>(ok=>socket.listen(0,'127.0.0.1',ok));
  const address=socket.address();
  assert.ok(address&&typeof address!=='string');
  await new Promise<void>(ok=>socket.close(()=>ok()));
  return address.port;
};
const caseEntry=assistantCases[0];
const ref=parseDeliveryRef({type:'case',id:caseEntry.id,version:caseReportVersion});
const sha=hash(canonicalReport(caseEntry.report));

test('统一快照拒绝外部字段，冻结案例 Word 由可编辑段落和表格组成',()=>{
  for(const {report} of assistantCases){
    assert.deepEqual(reportView(report),report);
    const archive=unzipSync(wordBytes(report));
    assert.ok(Object.keys(archive).every(name=>!name.includes('/media/')&&!name.includes('vba')));
    const xml=strFromU8(archive['word/document.xml']);
    assert.match(xml,/w:pgSz w:w="11906" w:h="16838"/);
    assert.equal(xml.match(/<w:pageBreakBefore\/>/g)?.length,1);
    assert.match(xml,/<w:tbl>/);
    assert.match(strFromU8(archive['word/header1.xml']),/AgentFin Atlas.*案例模拟/);
    assert.match(strFromU8(archive['word/footer1.xml']),/w:instr=" PAGE "/);
    for(const file of Object.keys(archive).filter(k=>k.endsWith('.rels')))assert.doesNotMatch(strFromU8(archive[file]),/TargetMode="External"/);
  }
  assert.throws(()=>reportView({...caseEntry.report,audit:'private'}));
  assert.throws(()=>parseDeliveryRef({type:'report',id:'../shares'}));
  const long=structuredClone(caseEntry.report);
  long.plan.analysis=Array(12).fill('字'.repeat(1480));
  assert.throws(()=>wordBytes(long),ReportLayoutError);
});

test('新版案例与原有分享按报告版本查找，历史令牌仍返回原稿',async()=>{
  const root=await privateRoot();
  try{
    const oldRef=parseDeliveryRef({type:'case',id:caseEntry.id,version:legacyCaseReportVersion});
    const oldReport={...caseEntry.report,plan:{...caseEntry.report.plan,focus:'历史报告内容夹具'}};
    const oldDigest=hash(canonicalReport(oldReport));
    const store=createReportStore(root);
    await assert.rejects(store.verify(oldRef,sha),{status:404});

    const versions=join(root,'case-versions');
    await mkdir(versions);
    await writeFile(join(versions,legacyCaseReportVersion+'.json'),JSON.stringify({[caseEntry.id]:oldReport}));
    const old=await store.verify(oldRef,oldDigest);
    const newer=await store.verify(ref,sha);
    assert.equal(old.createdAt,caseReportDate(legacyCaseReportVersion));
    assert.equal(newer.createdAt,caseDate);
    assert.notEqual(reportFilename(old),reportFilename(newer));
    await assert.rejects(store.verify(oldRef,sha),{status:404});
    await assert.rejects(store.verify(ref,oldDigest),{status:404});
    assert.throws(()=>parseDeliveryRef({type:'case',id:caseEntry.id,version:'unknown'}));
    const link=await store.issue(old);
    assert.deepEqual((await createReportStore(root).read(link.token))?.report,oldReport);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('经营图和建议表分别按有效内容展示，双页保留原判断、有效备注和缺证提示',()=>{
  for(const hasTracks of [false,true])for(const hasServices of [false,true]){
    const report=structuredClone(caseEntry.report);
    report.plan.figure={title:'图标题测试',note:'保留原图备注',tracks:hasTracks?
      [{label:'有效链路',steps:['实际步骤']}]:[{label:'空步骤',steps:['　']}]};
    report.plan.services=hasServices?[['有效建议','业务判断','推进事项']]:[[' ','','　']];
    report.plan.decision=hasTracks&&!hasServices?'　':'既有专业判断';
    const source=canonicalReport(report);
    const html=renderReader(report);
    const xml=strFromU8(unzipSync(wordBytes(report))['word/document.xml']);
    for(const text of [html,xml]){
      assert.equal(text.includes('图标题测试'),hasTracks);
      assert.equal(text.includes('经营方向'),hasServices);
      assert.match(text,/保留原图备注/);
      assert.match(text,/二、重点业务及推进建议/);
      assert.ok(text.includes(hasTracks&&!hasServices?'现有证据不足，暂无法提出具体业务建议。':'既有专业判断'));
    }
    assert.equal((html.match(/<article /g)||[]).length,2);
    assert.equal((xml.match(/<w:pageBreakBefore\/>/g)||[]).length,1);
    assert.match(xml,/w:pgSz w:w="11906" w:h="16838"/);
    assert.equal(canonicalReport(report),source);
  }
});

test('第二页只渲染有效拜访问题，无有效问题时保留章节和缺证提示',()=>{
  for(const hasQuestion of [false,true]){
    const report=structuredClone(caseEntry.report);
    const question='可以在哪里核实实际付款方？';
    report.visit.questions=[['待核主体','　','待核'],...(hasQuestion?[["待核渠道",question,"核实付款方"] as [string,string,string]]:[])];
    const original=canonicalReport(report);
    const html=renderReader(report);
    const xml=strFromU8(unzipSync(wordBytes(report))['word/document.xml']);
    for(const text of [html,xml]){
      assert.match(text,/一、重点沟通事项/);
      assert.equal(text.includes('沟通对象'),hasQuestion);
      assert.equal(text.includes(question),hasQuestion);
      assert.equal(text.includes('现有证据不足，暂无法列出具体拜访问题。'),!hasQuestion);
    }
    assert.equal((html.match(/<article /g)||[]).length,2);
    assert.equal((xml.match(/<w:pageBreakBefore\/>/g)||[]).length,1);
    assert.equal(canonicalReport(report),original);
  }
});

test('独立快照不可覆盖，未完成/取消不发布，凭证重发、撤销、过期和重启均按服务端时钟',async()=>{
  const root=await privateRoot();
  try{
    let clock=Date.UTC(2026,11,2);
    const open=()=>createReportStore(root,()=>clock);
    let store=open();
    const done=parseDeliveryRef({type:'report',id:randomUUID()});
    const report={...caseEntry.report,title:'合成已完成报告'};
    const digest=hash(canonicalReport(report));
    await assert.rejects(store.verify(done,digest),{status:404});
    await assert.rejects(store.complete(done.id,report,AbortSignal.abort()));
    await assert.rejects(store.verify(done,digest),{status:404});
    assert.equal((await store.complete(done.id,report)).digest,digest);
    await assert.rejects(store.complete(done.id,report),{code:'EEXIST'});
    const doc=await store.verify(done,digest);
    const original=await store.issue(doc);
    assert.equal((await store.read(original.token))?.digest,digest);
    const replaced=await store.issue(doc);
    assert.equal(await store.read(original.token),null);
    const other=await store.issue(await store.verify(ref,sha));
    assert.equal((await store.read(other.token))?.digest,sha);
    store=open();
    assert.equal((await store.read(replaced.token))?.digest,digest);
    const record=JSON.parse(await readFile(join(root,'shares.json'),'utf8'));
    assert.equal(record[0].tokenHash,hash(replaced.token));
    assert.ok(!JSON.stringify(record).includes(replaced.token)&&!JSON.stringify(record).includes(other.token));
    await store.revoke(replaced.entry.id);
    store=open();
    assert.equal(await store.read(replaced.token),null);
    assert.equal((await store.list()).find(r=>r.id===replaced.entry.id)?.status,'revoked');
    clock+=lifetime-1;
    assert.equal((await store.read(other.token))?.digest,sha);
    clock++;
    assert.equal(await store.read(other.token),null);
    assert.equal((await open().list()).find(r=>r.id===other.entry.id)?.status,'expired');
  }finally{await rm(root,{recursive:true,force:true});}
});

test('管理仅本机，独立监听器仅有只读资源与受令牌约束的当前报告',async()=>{
  const root=await privateRoot();
  const port=await freePort();
  const net={name:'本地隔离夹具',address:'127.0.0.1',netmask:'255.255.255.255'};
  const store=createReportStore(root);
  const delivery=createReportShare({store,port,networks:()=>[net]});
  const server=createAssistantServer({recordDir:null,delivery});
  await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));
  const address=server.address();
  assert.ok(address&&typeof address!=='string');
  const local='http://127.0.0.1:'+address.port,reader='http://127.0.0.1:'+port;
  const path='/api/assistant/delivery/';
  const headers={'x-atlas-local':'1','content-type':'application/json'};
  const post=(action:string,body:object,override={})=>fetch(local+path+action,{method:'POST',headers:{...headers,...override},body:JSON.stringify(body)});
  try{
    assert.equal(sameSubnet('192.168.1.2',{...net,address:'192.168.0.4',netmask:'255.255.255.0'}),false);
    assert.equal(sameSubnet('192.168.0.123',{...net,address:'192.168.0.4',netmask:'255.255.255.0'}),true);
    assert.equal((await fetch(local+path+'shares')).status,403);
    const list=await fetch(local+path+'shares',{headers}).then(r=>r.json());
    assert.equal(list.listener,false);
    await assert.rejects(fetch(reader+'/r'));
    assert.equal((await post('create',{ref,digest:sha,address:net.address,report:'unsafe'})).status,400);
    assert.equal((await post('create',{ref,digest:sha,address:net.address},{Origin:'http://example.test'})).status,403);
    assert.equal((await post('create',{ref,digest:'0'.repeat(64),address:net.address})).status,404);
    const done=parseDeliveryRef({type:'report',id:randomUUID()});
    const report={...caseEntry.report,title:'<img src="/never" onerror="alert(1)">合成注入验证'};
    const metadata=await store.complete(done.id,report);
    const link=await post('create',{ref:done,digest:metadata.digest,address:net.address}).then(r=>r.json());
    const token=new URL(link.url).hash.slice(1);
    assert.equal(token.length,43);
    const release={'x-atlas-share':token};
    for(const route of ['/health','/api/assistant/model-audit','/api/assistant/report','/api/assistant/delivery/shares','/shared?report=elsewhere','/tmp/private','/server/index.ts'])
      assert.equal((await fetch(reader+route,{headers:release})).status,404);
    assert.equal((await fetch(reader+'/shared',{method:'POST',headers:release})).status,405);
    assert.equal((await fetch(reader+'/shared',{headers:{...release,Origin:'http://example.test'}})).status,403);
    assert.equal((await fetch(reader+'/shared')).status,404);
    assert.equal((await fetch(reader+'/shared',{headers:{'x-atlas-share':'A'.repeat(43)}})).status,404);
    const show=await fetch(reader+'/shared',{headers:release});
    assert.equal(show.status,200);
    assert.equal(show.headers.get('cache-control'),'no-store');
    assert.equal(show.headers.get('referrer-policy'),'no-referrer');
    assert.equal(show.headers.get('x-atlas-report-digest'),metadata.digest);
    const html=await show.text();
    assert.match(html,/&lt;img src=/);
    assert.doesNotMatch(html,/<img|<script|reportId|manifestSha256/);
    assert.ok(!(await (await fetch(local+path+'shares',{headers})).text()).includes(token));
    assert.equal((await post('revoke',{id:link.entry.id})).status,200);
    assert.equal((await fetch(reader+'/shared',{headers:release})).status,404);
    const restart=createReportShare({store:createReportStore(root),port,networks:()=>[net]});
    assert.equal((await restart.store.list())[0].status,'revoked');
    assert.equal(await restart.store.read(token),null);
    restart.close();
  }finally{
    await new Promise<void>(ok=>server.close(()=>ok()));
    await rm(root,{recursive:true,force:true});
  }
});
