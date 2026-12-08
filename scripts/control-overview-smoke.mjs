import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {data} from '../src/engine.ts';
import {overviewMetrics} from '../src/overview-metrics.ts';
import {buildDiscoveryIndex,queryDiscovery,initialDiscoveryFilter,todayISO} from '../src/discovery-model.ts';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=process.env.ATLAS_BROWSER_OUTPUT??path.join(root,'.local/control-overview-round1');
const origin=process.env.ATLAS_BROWSER_ORIGIN??'http://127.0.0.1:5196/';
const offlineIndex=process.env.ATLAS_BROWSER_DIST??path.join(root,'dist/index.html');fs.mkdirSync(out,{recursive:true});
const metrics=overviewMetrics(data),expected=queryDiscovery(data,buildDiscoveryIndex(data),initialDiscoveryFilter(),todayISO());
const browser=await chromium.launch({channel:'chrome',headless:true}),report={checks:[],errors:[],externalRequests:[],expectedRecent:expected.total};let page;
const check=(id,detail)=>report.checks.push({id,status:'PASS',detail});
const ready=()=>page.waitForFunction(()=>document.querySelector('[data-testid="viewport"]')?.getAttribute('data-moving')==='false');
const state=()=>page.evaluate(()=>window.__AP_READONLY__.state());
const move=async(id,x,y)=>{const header=page.locator(`[data-float-id="${id}"] .float-titlebar`),r=await header.boundingBox();await page.mouse.move(r.x+180,r.y+18);await page.mouse.down();await page.mouse.move(x+180,y+18,{steps:12});await page.mouse.up();await page.waitForTimeout(80)};
try{
 const context=await browser.newContext();await context.route('**/*',route=>{const u=route.request().url();if(/^https?:/.test(u)&&!u.startsWith(origin)){report.externalRequests.push(u);return route.abort()}return route.continue()});
 for(const [width,height]of [[1600,900],[1366,768],[1920,1080]]){
  page=await context.newPage({viewport:{width,height}});await page.setViewportSize({width,height});page.on('pageerror',e=>report.errors.push(e.message));await page.goto(origin);await ready();
  for(const [label,value]of Object.entries({'企业／个人':metrics.subjects,'智能体产品':metrics.products,'社区载体':metrics.communities,'社区关联主体':metrics.communitySubjects,'OPC／轻组织':metrics.opc,'近半年新增':expected.total}))await expect(page.locator(`[data-stat="${label}"]`)).toHaveText(String(value));
  await expect(page.locator('[data-float-id="enterprise"] button')).toHaveCount(1);await expect(page.locator('[data-province-stat]')).toHaveCount(5);await expect(page.locator('.province-statistics svg')).toHaveCount(0);
  const bad=await page.locator('.control-float:visible').evaluateAll(es=>es.some(e=>{const r=e.getBoundingClientRect();return r.left<0||r.top<60||r.right>innerWidth||r.bottom>innerHeight}));if(bad)throw Error('Default float is outside the viewport/header clearance');
  await page.screenshot({path:path.join(out,`overview-${width}.png`)});check('overview-'+width,`${width}x${height}: database totals, scenario bars, five ranked textual province rows, compact float bounds`);await page.close();
 }
 page=await context.newPage({viewport:{width:1366,height:768}});await page.setViewportSize({width:1366,height:768});page.on('pageerror',e=>report.errors.push(e.message));await page.goto(origin);await ready();
 const sceneBefore=await page.evaluate(()=>window.__AP_READONLY__.formalScene()),viewBefore=(await state()).view;
 await page.screenshot({path:path.join(out,'floats-before.png')});await move('enterprise',12,145);await move('assistant',12,460);
 const sceneAfter=await page.evaluate(()=>window.__AP_READONLY__.formalScene());if(JSON.stringify(sceneBefore)!==JSON.stringify(sceneAfter))throw Error('Float drag changed graph geometry');if(JSON.stringify((await state()).view.pan)!==JSON.stringify(viewBefore.pan))throw Error('Float drag panned the graph');
 const density=(await state()).view.density;const floating=await page.locator('[data-float-id="enterprise"]').boundingBox();await page.mouse.move(floating.x+120,floating.y+90);await page.mouse.wheel(0,450);await page.waitForTimeout(200);if((await state()).view.density!==density)throw Error('Float wheel zoomed the graph');
 const pos=await page.locator('.control-float:visible').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));await page.screenshot({path:path.join(out,'floats-after.png')});check('independent-float-drag','Both panels moved; graph geometry and pan unchanged');
 await page.locator('[data-object-key="classification:V3-APPLICATION"][role="button"]').hover();await page.waitForSelector('.dome-shell');await page.waitForTimeout(550);await expect(page.locator('.control-float:visible')).toHaveCount(2);await page.screenshot({path:path.join(out,'bubble-with-floats.png')});
 const children=page.locator('[data-parent-key="classification:V3-APPLICATION"][data-object-kind="classification"][role="button"]');let chosen;
 for(let i=0;i<await children.count();i++){const r=await children.nth(i).boundingBox();if(r&&r.x>390&&r.x+r.width<1250){chosen=children.nth(i);break}}
 if(!chosen)throw Error('No reachable preview child');const childKey=await chosen.getAttribute('data-object-key');await chosen.click();await ready();await expect(page.locator('.control-float:visible')).toHaveCount(0);if((await state()).view.focus.id!==childKey.slice(childKey.indexOf(':')+1))throw Error('Preview child did not drill');await page.keyboard.press('Escape');await ready();
 if((await state()).view.focus.kind!=='root')throw Error('Preview Escape did not restore overview');const restored=await page.locator('.control-float:visible').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));if(JSON.stringify(pos)!==JSON.stringify(restored))throw Error('Float session positions did not survive navigation');check('bubble-and-return','Both floats remain visible on preview; real child hit and Escape restore, float positions retained');
 await move('enterprise',1300,700);await page.setViewportSize({width:1600,height:900});await move('assistant',1590,890);await page.setViewportSize({width:1366,height:768});await page.waitForTimeout(100);
 const clipped=await page.locator('.control-float:visible').evaluateAll(es=>es.some(e=>{const r=e.getBoundingClientRect(),g=document.querySelector('.guide-tags').getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth+.1||r.bottom>innerHeight+.1||r.left<g.right&&g.left<r.right&&r.top<g.bottom&&g.top<r.bottom}));if(clipped)throw Error('Resized float escaped viewport or obscured guides');check('float-clamping','Drag-to-edge and resize keep both panels in view and every guide reachable');
 await page.getByRole('button',{name:'进入检索',exact:true}).click();await expect(page.getByRole('dialog',{name:'智能体企业库检索',exact:true})).toBeVisible();await expect(page.locator('.control-float:visible')).toHaveCount(0);await expect(page.getByRole('button',{name:'示例经营区域',exact:true})).toHaveCount(0);await page.keyboard.press('Escape');await ready();
 await page.getByRole('button',{name:'发现新客户',exact:false}).click();await expect(page.getByRole('dialog',{name:'发现新客户',exact:true})).toBeVisible();await expect(page.locator('.control-float:visible')).toHaveCount(0);await expect(page.locator('[data-testid="discovery-count"]')).toHaveText(String(expected.total));await expect(page.locator('.discovery-row')).toHaveCount(Math.min(12,expected.total));await page.screenshot({path:path.join(out,'discovery-default.png')});
 check('discovery-default','Rolling recent window derives from the synthetic notice dates');
 await page.getByLabel('公开报道时间',{exact:true}).selectOption('months');await page.getByLabel('开始月份',{exact:true}).fill('2026-11');await page.getByLabel('结束月份',{exact:true}).fill('2026-11');
 await page.getByRole('button',{name:'地域筛选',exact:true}).click();await page.getByRole('button',{name:'展开浙江省',exact:true}).click();await page.getByRole('checkbox',{name:'选择杭州',exact:true}).check();await page.getByRole('button',{name:'关闭地域树',exact:true}).click();
 await page.getByRole('textbox',{name:'发现线索关键词'}).fill('格帧');await expect(page.locator('.discovery-row')).toHaveCount(1);
 await expect(page.locator('.discovery-row')).toContainText('虚构记录');await expect(page.locator('.discovery-source a')).toHaveCount(0);
 await page.getByRole('button',{name:'查看详情',exact:true}).click();await expect(page.locator('[data-panel-kind="subject"]')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'发现新客户',exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'发现线索关键词'})).toHaveValue('格帧');
 await page.keyboard.press('Escape');check('discovery-filter-sources-profile','Date, region and search; the synthetic source never opens an external site');
 await page.getByRole('button',{name:'进入经营助手',exact:true}).click();await page.getByRole('button',{name:'协作场渠道演练',exact:true}).click();await page.getByRole('button',{name:'生成经营报告',exact:true}).click();await expect(page.locator('.ar-sheet')).toHaveCount(2);await expect(page.locator('.control-float:visible')).toHaveCount(0);await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expect(page.locator('.control-float:visible')).toHaveCount(2);check('assistant-rename','Original entry opens the third-round assistant and its direct two-page case report');
 await context.close();
 const offline=await browser.newContext({offline:true,viewport:{width:1600,height:900}});page=await offline.newPage();page.on('pageerror',e=>report.errors.push(e.message));await page.goto(pathToFileURL(offlineIndex).href);await ready();await expect(page.locator('[data-province-stat]')).toHaveCount(5);await page.getByRole('button',{name:'发现新客户',exact:false}).click();await expect(page.locator('[data-testid="discovery-count"]')).toHaveText(String(expected.total));check('offline-control-and-discovery','Single HTML includes non-map metrics and discovery without network');await offline.close();
 if(report.errors.length)throw Error('Browser error');report.status='PASS';
}catch(e){report.status='FAIL';report.failure=e.message;process.exitCode=1;if(page&&!page.isClosed())await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});}
finally{await browser.close();fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));}
