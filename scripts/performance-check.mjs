import {chromium} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const label=process.argv[2]||'after';
if(!/^[a-z0-9_-]+$/i.test(label))throw Error('Use a simple benchmark label');
const html=path.resolve(root,process.argv[3]||'dist/index.html');
const out=process.env.PERF_OUTPUT??path.join(root,'.local/performance-round1');fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1366,height:768},offline:true});
const page=await context.newPage(),cdp=await context.newCDPSession(page);
const cpu=Number(process.env.PERF_CPU_RATE||4);
await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});await cdp.send('Performance.enable');
await page.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window),tasks=[],frames=[];
  const stats={rafRequests:0,attributes:0};
  window.requestAnimationFrame=callback=>{stats.rafRequests++;return raf(callback)};
  const observer=new MutationObserver(records=>{stats.attributes+=records.filter(r=>r.target instanceof SVGElement).length});
  new PerformanceObserver(list=>{for(const t of list.getEntries())tasks.push({start:t.startTime,duration:t.duration})}).observe({type:'longtask',buffered:true});
  document.addEventListener('DOMContentLoaded',()=>observer.observe(document.documentElement,{subtree:true,attributes:true}));
  const sample=now=>{frames.push(now);raf(sample)};raf(sample);
  window.__PERF__={stats,tasks,frames,mark:()=>({time:performance.now(),...stats,frame:frames.length}),read:start=>{
    const end=performance.now(),gaps=frames.slice(start.frame).slice(1).map((v,i)=>v-frames[start.frame+i]);
    gaps.sort((a,b)=>a-b);const long=tasks.filter(t=>t.start>=start.time&&t.start<end);
    return {wallMs:end-start.time,appRafRequests:stats.rafRequests-start.rafRequests,svgAttributeWrites:stats.attributes-start.attributes,
      frameP95Ms:gaps[Math.floor(gaps.length*.95)]||0,frameMaxMs:gaps.at(-1)||0,slowFrameCount:gaps.filter(t=>t>34).length,
      longTaskCount:long.length,blockingMs:long.reduce((n,t)=>n+Math.max(0,t.duration-50),0),maxTaskMs:Math.max(0,...long.map(t=>t.duration))};
  }};
});
const results={label,cpuThrottle:cpu,viewport:'1366x768',browser:browser.version(),scenarios:[],errors:[],notes:['CPU throttling is a synthetic comparison, not a Windows hardware result.','No independent planet-rotation control exists; existing zoom, orbit transitions and canvas drag are exercised.']};
page.on('pageerror',e=>results.errors.push(e.message));
// Poll the rendered motion flag, not the debug API's deep-cloned navigation history.
const ready=()=>page.waitForFunction(()=>document.querySelector('[data-testid="viewport"]')?.getAttribute('data-moving')==='false',null,{timeout:7000});
const home=async()=>{
  for(let i=0;i<8;i++){if(!await page.locator('.card-overlay,.directory,.image-lightbox,dialog[open]').count())break;await page.keyboard.press('Escape');await ready()}
  await page.getByRole('button',{name:'返回总览',exact:true}).click();await ready();await page.mouse.move(1320,690);
};
const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
const measure=async(id,action)=>{
  const start=await page.evaluate(()=>window.__PERF__.mark()),before=await metrics();
  await action();await page.waitForTimeout(120);
  const measured=await page.evaluate(start=>window.__PERF__.read(start),start),after=await metrics();
  for(const key of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'])measured[key+'Ms']=(after[key]-before[key])*1000;
  measured.heapMb=after.JSHeapUsedSize/1048576;results.scenarios.push({id,...measured});
};
try{
  await page.goto(pathToFileURL(html).href);await ready();await page.waitForTimeout(200);
  results.header=await page.evaluate(()=>{
    const box=selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,font:s.font,fontSize:s.fontSize,text:e.textContent}};
    return {wordmark:box('.atlas-wordmark'),title:box('.title-decoration'),heading:box('.title-decoration h1'),header:box('.header')};
  });
  await page.screenshot({path:path.join(out,label+'-overview.png')});
  await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
  await measure('idle-overview',()=>page.waitForTimeout(2200));
  await measure('zoom-orbit-transitions',async()=>{
    for(let round=0;round<2;round++)for(const name of ['放大','放大','缩小','缩小']){await page.getByRole('button',{name,exact:true}).click();await ready()}
  });
  await home();
  await measure('five-layer-switches',async()=>{
    for(const id of ['support','foundation','development','operation','application']){await page.locator('[data-layer-label="'+id+'"]').click();await ready();await page.locator('[data-layer-label="'+id+'"]').click();await ready()}
  });
  await home();
  await measure('canvas-drag',async()=>{
    await page.mouse.move(1220,650);await page.mouse.down();await page.mouse.move(1170,620,{steps:12});await page.mouse.up();await ready();
  });
  await home();
  await measure('classification-drill-return',async()=>{
    await page.locator('[data-object-key="classification:V3-APPLICATION"][role="button"]').click();await ready();
    await page.locator('[data-parent-key="classification:V3-APPLICATION"][data-object-kind="classification"][role="button"]').first().click();await ready();
    await page.keyboard.press('Escape');await ready();await page.keyboard.press('Escape');await ready();
  });
  await home();
  await measure('continuous-three-tours',async()=>{
    await page.getByRole('button',{name:'OPC靠哪些外部资源？',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.tour-caption span')?.textContent.includes('应用泡泡内'));await home();
    await page.getByRole('button',{name:'去哪里找到这类创业者？',exact:true}).click();
    await page.locator('[data-business-id="DEMO-BIZ-LENS"]').waitFor();await home();
    await page.getByRole('button',{name:'这些AI生意怎么收费？',exact:true}).click();
    await page.locator('[data-record-id="DEMO-BIZ-MECHANISM"]').waitFor({timeout:30000});await home();
  });
  await measure('enterprise-community-dossiers',async()=>{
    await page.getByRole('button',{name:'进入检索',exact:true}).click();await page.getByRole('textbox',{name:'资料关键词'}).fill('格帧');
    await page.locator('.directory-row').first().click();await page.keyboard.press('Escape');await home();
    await page.getByRole('button',{name:'进入检索',exact:true}).click();await page.getByRole('button',{name:'按社区',exact:true}).click();
    await page.getByRole('combobox',{name:'入口分类'}).selectOption('DEMO-COMMUNITY-ORBIT');await page.locator('.related-references summary').click();
    await page.locator('[data-archive-id="DEMO-COMMUNITY-ORBIT"]').click();await page.keyboard.press('Escape');await home();
  });
  await measure('assistant-dialog-report',async()=>{
    await page.getByRole('button',{name:'进入经营助手',exact:true}).click();await page.getByRole('button',{name:'协作场渠道演练',exact:true}).click();
    await page.getByRole('button',{name:'生成经营报告',exact:true}).click();await page.getByRole('article',{name:'报告第2页'}).scrollIntoViewIfNeeded();
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await ready();
  });
  const profile=(await cdp.send('Profiler.stop')).profile;fs.writeFileSync(path.join(out,label+'.cpuprofile'),JSON.stringify(profile));
  results.profileTop=profile.nodes.filter(n=>n.hitCount).sort((a,b)=>b.hitCount-a.hitCount).slice(0,15).map(n=>({function:n.callFrame.functionName,samples:n.hitCount}));
  if(results.errors.length)throw Error('Browser error');results.status='PASS';
}catch(e){results.status='FAIL';results.failure=e.message;process.exitCode=1;await page.screenshot({path:path.join(out,label+'-failure.png')}).catch(()=>{});}
finally{await browser.close();fs.writeFileSync(path.join(out,label+'.json'),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2));}
