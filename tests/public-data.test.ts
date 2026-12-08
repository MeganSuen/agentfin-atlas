import test from 'node:test';
import assert from 'node:assert/strict';
import {data,queries as q,ref} from '../src/engine';
import {tourSteps} from '../src/tours';
import {initialState,navigate} from '../src/navigation';
import {buildScene} from '../src/layout';

test('通用五层、五方向和十九场景不依赖研究数据库',()=>{
  assert.equal(data.layers.length,5);
  assert.equal(Object.values(data.classifications).filter(c=>c.classification_kind==='policy_direction').length,5);
  assert.equal(Object.values(data.classifications).filter(c=>c.classification_kind==='policy_scene').length,19);
});
test('默认对象独立合成，OPC 集合使用有效主体',()=>{
  for(const table of [data.subjects,data.products,data.businesses,data.communities]){
    assert.ok(Object.keys(table).length);
    assert.ok(Object.entries(table).every(([id,row])=>id.startsWith('DEMO-')&&row.synthetic===true));
  }
  assert.ok(data.relations.opcSelection.subject_ids.every((id:string)=>data.subjects[id]));
});
test('收费和社区导览保留原配置，目标及证据关系均可解析',()=>{
  assert.ok((data as any).tourConfig.community.subject_id.startsWith('DEMO-'));
  for(const id of ['community','fees']){
    const steps=tourSteps(q,id);assert.ok(steps.length>0);
    for(const step of steps){
      if(step.ref)assert.ok(q.object(step.ref),JSON.stringify(step.ref));
      if(step.id)assert.ok(data.businessCards[step.id]||data.archive.catalogue[step.id],step.id);
    }
  }
});
test('公开证据与具名关联可解析；未挂到不存在对象',()=>{
  const sources=(value:any)=>{if(Array.isArray(value))value.forEach(sources);else if(value&&typeof value==='object')for(const [key,x] of Object.entries(value)){if(key==='source_ids')for(const id of x as string[])assert.ok(data.sources[id],id);sources(x)}};
  sources(data);
  for(const b of Object.values(data.businesses)){
    if(b.owner_id)assert.ok(data.subjects[b.owner_id],b.id);
    assert.ok(b.product_ids.every(id=>data.products[id]),b.id);
  }
  for(const e of data.relations.communityLinks)assert.ok(data.subjects[e.subject_id]&&data.communities[e.community_id]);
});
test('合成来源不冒充报道，事实和角色保留示例标识',()=>{
  for(const source of Object.values(data.sources)){
    assert.equal(new URL(source.url).hostname,'example.invalid');
    assert.equal(source.synthetic,true);
    assert.equal(source.source_type,'synthetic_notice');
  }
  for(const card of Object.values(data.businessCards)){
    assert.match(card.subtitle,/合成/);
    for(const fact of card.facts)assert.equal(fact.status,'模拟');
  }
});
test('真实查询区分企业、社区和模式，OPC范围可用',()=>{
  const base={tab:'industry' as const,filter:'ALL',industries:[],query:'',regions:[],page:0};
  const all=q.directory(base,{fixtures:false});assert.equal(all.subjectCount,Object.keys(data.subjects).length);
  assert.ok(q.directory({...base,query:'格帧'},{fixtures:false}).subjectCount>0);
  assert.ok(q.directory({...base,tab:'community',filter:'DEMO-COMMUNITY-ORBIT'},{fixtures:false}).subjectCount>0);
  assert.ok(q.directory({...base,tab:'mode',filter:'CLASS-分类总览-2'},{fixtures:false}).subjectCount>0);
  const opc=q.directory(base,{fixtures:false,audience:'opc'});assert.ok(opc.subjectCount>0&&opc.subjectCount<=data.relations.opcSelection.subject_ids.length);
});
test('产业下钻与返回恢复原视图',()=>{
  const state=initialState();const original=structuredClone(state.view);
  const next=navigate(state,{type:'ENTER',ref:ref('classification','V3-APPLICATION')},q);
  assert.equal(next.view.focus.id,'V3-APPLICATION');
  assert.deepEqual(navigate(next,{type:'EXIT'},q).view,original);
  assert.ok(Object.keys(buildScene(next.view,q,{fixtures:false})).length>0);
});

test('Removed demo-region action and legacy flag cannot filter the directory',()=>{
  const state=initialState();
  assert.equal('jurisdiction' in state.view.search,false);
  assert.deepEqual(navigate(state,{type:'JURISDICTION'},q),state);
  const filter={...state.view.search,open:true};
  const base=q.directory(filter,{fixtures:false,audience:'all'});
  const legacy=q.directory({...filter,jurisdiction:true} as typeof filter,{fixtures:false,audience:'all'});
  assert.deepEqual(legacy.subjectIds,base.subjectIds);
  assert.deepEqual(legacy.referenceRows,base.referenceRows);
  const regional=q.directory({...filter,regions:['CN-C-3301']},{fixtures:false,audience:'all'});
  assert.ok(regional.subjectCount>0&&regional.subjectCount<base.subjectCount);
});

