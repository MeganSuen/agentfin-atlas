import test from 'node:test';
import assert from 'node:assert/strict';
import {data,queries} from '../src/engine';
import {overviewMetrics,provinceHighlights} from '../src/overview-metrics';
import {publicationDate,reportSourceType,buildDiscoveryIndex,queryDiscovery,initialDiscoveryFilter,discoveryWindow} from '../src/discovery-model';
import {initialState,navigate} from '../src/navigation';
import type {Store} from '../src/schema';

test('Overview uses entity IDs, primary scene ancestry and all public community associations',()=>{
 const m=overviewMetrics(data);
 assert.equal(m.subjects,Object.keys(data.subjects).length);
 assert.equal(m.products,Object.keys(data.products).length);
 assert.equal(m.communities,Object.keys(data.communities).length);
 assert.equal(m.communitySubjects,new Set(data.relations.communityLinks.map(link=>link.subject_id)).size);
 assert.equal(m.opc,data.relations.opcSelection.subject_ids.length);
 assert.ok(m.scenes.some(scene=>scene.name==='智能制造'&&scene.count>8));
 const changed=structuredClone(data);changed.subjects['TEST-PUBLIC']={name:'测试主体',public:true};changed.products['TEST-PUBLIC']={name:'测试产品'};changed.communities['TEST-PUBLIC']={name:'测试载体'};
 changed.relations.communityLinks.push({...changed.relations.communityLinks[0]});
 changed.relations.opcSelection.subject_ids.push(changed.relations.opcSelection.subject_ids[0]);
 const n=overviewMetrics(changed);assert.deepEqual([n.subjects,n.products,n.communities,n.communitySubjects,n.opc],[m.subjects+1,m.products+1,m.communities+1,m.communitySubjects,m.opc]);
 const b=Object.values(changed.businesses).find(b=>b.primary_container_id==='POLICY-SCENE-COMMERCE')!;
 changed.businesses['TEST-ALIAS']={...b};assert.equal(overviewMetrics(changed).scenes.find(s=>s.id==='POLICY-SCENE-COMMERCE')!.count,m.scenes.find(s=>s.id==='POLICY-SCENE-COMMERCE')!.count);
 changed.businesses['TEST-NEW']={...b,id:'TEST-NEW'};changed.businessCards['TEST-NEW']={...changed.businessCards[b.id],business_id:'TEST-NEW'};
 assert.equal(overviewMetrics(changed).scenes.find(s=>s.id==='POLICY-SCENE-COMMERCE')!.count,m.scenes.find(s=>s.id==='POLICY-SCENE-COMMERCE')!.count+1);
});

test('Province totals deduplicate subjects and exclude uncertain or reporting-site locations',()=>{
 const m=overviewMetrics(data),changed=structuredClone(data),records=(changed as any).geography.records;
 const r=records.find((r:any)=>r.query_eligible&&r.place?.province_id==='CN-P-31');records.push(structuredClone(r));
 records.push({...r,subject_id:'DEMO-SUBJECT-LENS',query_eligible:false,kind:'报道发布地'});
 assert.deepEqual(overviewMetrics(changed).provinceCounts,m.provinceCounts);
 assert.equal(overviewMetrics(changed).knownChina,m.knownChina);
 assert.ok(Object.values(m.provinceCounts).reduce((a,b)=>a+b,0)>=m.knownChina);
 assert.equal(m.unknown+m.knownLocation,m.subjects);
});

function sampleStore():Store{
 const store=structuredClone(data);store.subjects={ONE:{name:'测试企业',source_ids:['NEWS-A','NEWS-B','NEWS-ALIAS','MONTH','PRODUCT','OLD','UNKNOWN']},TWO:{name:'另一主体',source_ids:['NEWS-B']}};store.businesses={};store.businessCards={};store.products={P:{name:'关键词产品',owner_id:'ONE',source_ids:[]}};
 store.sources={
  'NEWS-A':{id:'NEWS-A',url:'https://www.xinhuanet.com/20261110/test/c.html',publisher:'测试媒体',published_at:'2026-11-10'},
  'NEWS-ALIAS':{id:'NEWS-ALIAS',url:'https://www.xinhuanet.com/20261110/test/c.html?siteId=1',published_at:'2026-11-10'},
  'NEWS-B':{id:'NEWS-B',url:'https://example.test/news/story',source_type:'企业公开新闻',published_at:'2026-10-02T00:00:00'},
  MONTH:{id:'MONTH',url:'https://www.xinhuanet.com/202605/test/c.html',published_at:'2026-05'},
  PRODUCT:{id:'PRODUCT',url:'https://example.test/product/tool',published_at:'2026-11-24'},
  OLD:{id:'OLD',url:'https://www.xinhuanet.com/202401/test/c.html',published_at:'2024-01-01',checked_at:'2026-11-26'},
  UNKNOWN:{id:'UNKNOWN',url:'https://www.xinhuanet.com/202611/test/c.html',published_at:'未知',checked_at:'2026-11-26'}
 };
 (store as any).geography.records=[{subject_id:'ONE',public:true,query_eligible:true,geo_path:['CN-P-33','CN-C-3301'],place:{province:'浙江省',city:'杭州'}}];return store;
}
test('Publication dates preserve month precision, reject invented/multiple dates and clamp six calendar months',()=>{
 assert.equal(publicationDate('2026-10')?.display,'2026-10');assert.equal(publicationDate('2026-10')?.precision,'month');
 assert.equal(publicationDate('2026-02-30'),null);assert.equal(publicationDate('未知'),null);assert.equal(publicationDate('2026-09-18；2025-12-09'),null);
 assert.equal(discoveryWindow(initialDiscoveryFilter(),'2026-08-31').start,'2026-02-28');
 assert.equal(discoveryWindow(initialDiscoveryFilter(),'2026-11-27').start,'2026-05-27');
});
test('Discovery filters by publication only, deduplicates articles/subjects, and updates with new records',()=>{
 const store=sampleStore(),index=buildDiscoveryIndex(store),base=initialDiscoveryFilter(),r=queryDiscovery(store,index,base,'2026-11-27');
 assert.equal(r.total,2);assert.equal(r.rows[0].id,'ONE');assert.equal(r.rows[0].latest.date.display,'2026-11-10');
 assert.equal(r.rows[0].reports.filter(a=>a.date.display==='2026-11-10').length,1);
 assert.equal(queryDiscovery(store,index,{...base,query:'关键词产品'},'2026-11-27').total,1);
 assert.equal(queryDiscovery(store,index,{...base,regions:['CN-C-3301']},'2026-11-27').total,1);
 assert.equal(queryDiscovery(store,index,{...base,regions:['UNKNOWN']},'2026-11-27').rows[0].id,'TWO');
 const month=queryDiscovery(store,index,{...base,mode:'months',from:'2026-05',to:'2026-05'},'2026-11-27');assert.equal(month.total,1);assert.equal(month.rows[0].latest.date.display,'2026-05');
 assert.equal(queryDiscovery(store,index,base,'2027-06-01').total,0);
 store.subjects.THREE={name:'后加主体',source_ids:['NEWS-A']};assert.equal(queryDiscovery(store,buildDiscoveryIndex(store),base,'2026-11-27').total,3);
});
test('Dated product pages, index pages, policy and unknown sources do not become news',()=>{
 assert.equal(reportSourceType({id:'x',url:'https://example.test/news/story',source_type:'企业公开新闻',public:false}).kind,null);
 assert.equal(reportSourceType({id:'x',url:'https://example.test/pricing',source_type:'企业公开新闻'}).kind,null);
 assert.equal(reportSourceType({id:'x',url:'https://example.test/news/'}).kind,null);
 assert.equal(reportSourceType({id:'tech',url:'https://example.invalid/docs/reference'}).kind,null);
 assert.equal(reportSourceType({id:'mock',synthetic:true,url:'https://example.invalid/atlas-demo/sample',source_type:'synthetic_notice'}).kind,'example');
 assert.equal(reportSourceType({id:'spoof',synthetic:true,url:'https://example.org/article',source_type:'synthetic_notice'}).kind,null);
});
test('Discovery profile/Escape preserves its filters and underlying graph context',()=>{
 const s=initialState();s.view.pan={x:12,y:18};let next=navigate(s,{type:'DISCOVERY_OPEN'},queries);next=navigate(next,{type:'DISCOVERY_FILTER',patch:{query:'格帧',regions:['CN-C-3301']}},queries);next=navigate(next,{type:'DISCOVERY_SCROLL',scrollTop:120},queries);
 const filter=structuredClone(next.discovery.filter);next=navigate(next,{type:'ARCHIVE',ref:{kind:'subject',id:'DEMO-SUBJECT-LENS'}},queries);next=navigate(next,{type:'EXIT'},queries);
 assert.equal(next.discovery.open,true);assert.deepEqual(next.discovery.filter,filter);assert.equal(next.view.archiveId,'');
 next=navigate(next,{type:'EXIT'},queries);assert.equal(next.discovery.open,false);assert.deepEqual(next.view.pan,s.view.pan);assert.deepEqual(next.view.focus,s.view.focus);
});
test('Province rows report real distinct-subject counts in stable order without geometry',()=>{
 const m=overviewMetrics(data);
 const rows=provinceHighlights(data,m.provinceCounts);
 assert.equal(rows.length,Math.min(5,Object.keys(m.provinceCounts).length));
 assert.deepEqual(rows,provinceHighlights(data,Object.fromEntries(Object.entries(m.provinceCounts).reverse())));
 for(const {id,name,count} of rows){
  assert.ok(name);
  assert.match(id,/^CN-P-\d{2}$/);
  assert.equal(count,m.provinceCounts[id]);
 }
 assert.deepEqual(provinceHighlights(data,{}),[]);
});

test('Discovery quarter/year presets and custom ranges share the existing publication rules',()=>{
 const base=initialDiscoveryFilter();
 for(const [mode,start]of [['quarter','2026-08-27'],['recent','2026-05-27'],['year','2025-11-27']]as const){
  assert.deepEqual(discoveryWindow({...base,mode},'2026-11-27'),{start,end:'2026-11-27',error:''});
 }
 assert.equal(discoveryWindow({...base,mode:'quarter'},'2027-05-31').start,'2027-02-28');
 assert.equal(discoveryWindow({...base,mode:'year'},'2028-02-29').start,'2027-02-28');
 assert.ok(discoveryWindow({...base,mode:'months',from:'2026-10',to:'2026-09'},'2026-11-27').error);
 const store=sampleStore(),index=buildDiscoveryIndex(store);
 assert.equal(queryDiscovery(store,index,{...base,mode:'quarter',query:'关键词产品',regions:['CN-C-3301']},'2026-11-27').total,1);
 assert.equal(queryDiscovery(store,index,{...base,mode:'months',from:'2026-05',to:'2026-05',query:'关键词产品',regions:['CN-C-3301']},'2026-11-27').rows[0].latest.date.display,'2026-05');
 let state=navigate(initialState(),{type:'DISCOVERY_FILTER',patch:{mode:'year',query:'关键词产品',regions:['CN-C-3301']}},queries);
 state=navigate(state,{type:'DISCOVERY_PAGE',page:1},queries);state=navigate(state,{type:'DISCOVERY_FILTER',patch:{mode:'quarter'}},queries);
 assert.equal(state.discovery.filter.page,0);assert.equal(state.discovery.filter.query,'关键词产品');assert.deepEqual(state.discovery.filter.regions,['CN-C-3301']);
});
