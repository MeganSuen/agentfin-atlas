import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=process.env.ATLAS_BROWSER_OUTPUT??path.join(root,'.local');
const origin=process.env.ATLAS_BROWSER_ORIGIN??'http://127.0.0.1:5196/';
const offlineIndex=process.env.ATLAS_BROWSER_DIST??path.join(root,'dist/index.html');fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report={checks:[],errors:[],network:[],browser:browser.version()};
const check=(id,detail)=>report.checks.push({id,status:'PASS',detail});
let page;
const state=()=>page.evaluate(()=>window.__AP_READONLY__.state());
const ready=()=>page.waitForFunction(()=>window.__AP_READONLY__&&!window.__AP_READONLY__.state().moving);
const home=async()=>{
  for(let i=0;i<8;i++){
    const s=await state();
    if(!s.assistantOpen&&!s.view.cardId&&!s.view.archiveId&&!s.view.search.open&&!s.view.lightbox)break;
    await page.keyboard.press('Escape');await ready();
  }
  await page.getByRole('button',{name:'返回总览',exact:true}).click();await ready();
};
try{
  page=await browser.newPage({viewport:{width:1366,height:768}});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(/^https?:/.test(url)&&!url.startsWith(origin)){report.network.push(new URL(url).origin);return route.abort();}
    return route.continue();
  });
  await page.goto(origin);await ready();
  const asset=JSON.parse(fs.readFileSync(path.join(root,'assets/approved-assets.json'))).assets[0];
  const assertLogo=async()=>{
    await expect(page.getByRole('img',{name:'科创金融',exact:true})).toBeVisible();
    await expect(page.locator('.identity img')).toHaveCount(1);
    await expect(page.locator('.atlas-wordmark > *')).toHaveCount(1);
    await expect(page.locator('.atlas-wordmark')).toHaveText('');
    await expect(page.locator('.atlas-wordmark img')).toHaveCSS('transform','matrix(1.05, 0, 0, 1.05, 0, 0)');
    await expect(page.locator('.atlas-wordmark svg')).toHaveCount(0);
    const source=await page.locator('.atlas-wordmark img').getAttribute('src');
    if(!source?.startsWith('data:'+'image/png;base64,')||createHash('sha256').update(Buffer.from(source.split(',')[1],'base64')).digest('hex')!==asset.sha256)throw Error('Logo is not the exact approved PNG');
    const geometry=await page.evaluate(()=>{
      const img=document.querySelector('.atlas-wordmark img'),title=document.querySelector('.title-decoration h1');
      if(!img.complete||!img.naturalWidth)throw Error('Logo did not decode');
      const context=document.createElement('canvas').getContext('2d');context.font=getComputedStyle(title).font;
      const metrics=context.measureText(title.textContent),r=img.getBoundingClientRect(),t=title.getBoundingClientRect();
      return {visibleLogoHeight:r.height*498/725,titleInkHeight:metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent,titleX:t.x,titleY:t.y,titleFont:getComputedStyle(title).font,headerHeight:document.querySelector('.header').getBoundingClientRect().height};
    });
    await expect(page.locator('.atlas-wordmark')).toHaveCSS('transform','matrix(1.2, 0, 0, 1.2, 0, 0)');
    if(Math.abs(geometry.visibleLogoHeight/geometry.titleInkHeight/1.2-1)>.08)throw Error('Wordmark does not retain the original ink proportion before the overview scale');
    return geometry;
  };
  const logo1366=await assertLogo();
  if(logo1366.titleX<155||logo1366.titleX>230||logo1366.headerHeight>55)throw Error('Compact header misaligned');
  await expect(page.locator('.title-en').first()).toHaveText('AgentFin Atlas · 示例数据');
  await expect(page.locator('.density-control button')).toHaveCount(2);
  await expect(page.locator('.title-decoration h1')).toHaveText('智能体产业星图');
  check('approved-logo',JSON.stringify(logo1366));
  check('dev-1366x768','npm run dev serves the migrated graph');
  await page.screenshot({path:path.join(out,'overview-1366.png')});

  for(let i=0;i<2;i++){
    await page.mouse.move(1220,650);await page.mouse.down();await page.mouse.move(1190,630,{steps:10});await page.mouse.up();await ready();
  }
  const panBefore=await page.evaluate(()=>window.__AP_READONLY__.state().view.pan);
  if(!Number.isFinite(panBefore.x+panBefore.y))throw Error('Canvas drag produced invalid coordinates');
  check('repeated-canvas-drag','Repeated dragging settles without state-update loops');

  await page.locator('[data-object-key="classification:V3-APPLICATION"][role="button"]').click();await ready();
  if((await state()).view.focus.id!=='V3-APPLICATION')throw Error('Application drill-down failed');
  await expect(page.locator('.control-float:visible')).toHaveCount(0);
  const child=page.locator('[data-parent-key="classification:V3-APPLICATION"][data-object-kind="classification"][role="button"]').first();
  await child.click();await ready();
  if((await state()).view.path.length<3)throw Error('Second-level drill-down failed');
  await page.keyboard.press('Escape');await ready();
  if((await state()).view.focus.id!=='V3-APPLICATION')throw Error('Escape did not restore context');
  await page.keyboard.press('Escape');await ready();
  if(JSON.stringify((await state()).view.pan)!==JSON.stringify(panBefore))throw Error('Return did not restore canvas position');
  check('industry-drill-return','Two classification levels and Escape restore');await home();
  await page.locator('[data-object-key="classification:V3-APPLICATION"][role="button"]').click();
  await page.keyboard.press('Escape');await ready();
  if((await state()).view.focus.kind!=='root')throw Error('Interrupted transition did not restore the overview');
  check('interrupted-return','Escape during a transition restores the original overview');

  await page.getByRole('button',{name:'OPC靠哪些外部资源？',exact:true}).click();
  await page.waitForFunction(()=>window.__AP_READONLY__.state().view.tour?.id==='resources'&&window.__AP_READONLY__.state().view.tour.step>=4);
  check('resources-tour','Resource highlights complete');
  await page.getByRole('button',{name:'结束导览',exact:true}).click();await home();
  await page.getByRole('button',{name:'去哪里找到这类创业者？',exact:true}).click();
  await page.waitForFunction(()=>window.__AP_READONLY__.state().view.cardId==='DEMO-BIZ-LENS');
  check('community-tour','The synthetic community relationship opens its business card');await home();
  await page.getByRole('button',{name:'这些AI生意怎么收费？',exact:true}).click();
  await page.waitForFunction(()=>window.__AP_READONLY__.state().view.archiveId==='DEMO-BIZ-MECHANISM',{},{timeout:25000});
  check('fees-tour','Synthetic fee examples lead to the mechanism card');await home();

  await page.getByRole('button',{name:'进入检索',exact:true}).click();
  await expect(page.getByRole('button',{name:'示例经营区域',exact:true})).toHaveCount(0);
  const filters=page.locator('.enterprise-dialog .directory-controls');
  await expect(filters.locator(':scope > *')).toHaveCount(3);
  await expect(filters.locator(':scope > :last-child').getByRole('textbox',{name:'资料关键词'})).toHaveCount(1);
  if('jurisdiction' in (await state()).view.search)throw Error('Removed directory state remains');
  const allCount=await page.locator('.filter-count b').innerText();
  const nextPage=page.getByRole('button',{name:'下一页',exact:true});
  if(await nextPage.count()&&await nextPage.isEnabled()){
    await nextPage.click();
    await expect(page.locator('.directory-pagination > span')).toHaveText(/^第2\//);
  }
  await page.getByRole('button',{name:'地域筛选',exact:true}).click();
  await page.getByRole('button',{name:'展开浙江省',exact:true}).click();
  await page.getByRole('checkbox',{name:'选择杭州',exact:true}).check();
  await page.getByRole('button',{name:'关闭地域树',exact:true}).click();
  const hangzhouCount=await page.locator('.filter-count b').innerText();
  if(Number(hangzhouCount)<=0||Number(hangzhouCount)>=Number(allCount))throw Error('Normal geographic filtering failed');
  await page.screenshot({path:path.join(out,'directory-hangzhou.png')});
  check('directory-filter-removal',`${allCount} subjects; normal Hangzhou filter ${hangzhouCount}; three controls and pagination, no demo-region filter`);
  await page.getByRole('dialog',{name:'智能体企业库检索',exact:true}).getByRole('button',{name:'关闭',exact:true}).click();
  await home();
  await page.getByRole('button',{name:'进入检索',exact:true}).click();
  await page.getByRole('textbox',{name:'资料关键词'}).fill('格帧');
  await expect(page.locator('.directory-row')).toHaveCount(1);
  await page.locator('.directory-row').click();
  await expect(page.locator('[data-panel-kind="subject"]')).toBeVisible();
  check('enterprise-search-card','Search result opens the original subject dossier');await home();
  await page.getByRole('button',{name:'进入检索',exact:true}).click();
  await page.getByRole('button',{name:'按社区',exact:true}).click();
  await page.getByRole('combobox',{name:'入口分类'}).selectOption('DEMO-COMMUNITY-ORBIT');
  await expect(page.locator('.directory-row').first()).toBeVisible();
  await page.locator('.related-references summary').click();
  await page.locator('[data-archive-id="DEMO-COMMUNITY-ORBIT"]').click();
  await expect(page.locator('[data-panel-kind="community"]')).toBeVisible();
  check('community-search-card','Community filter and sourced dossier open');await home();
  await page.getByRole('button',{name:'进入检索',exact:true}).click();
  await page.getByRole('button',{name:'按经营模式',exact:true}).click();
  await page.getByRole('combobox',{name:'入口分类'}).selectOption('CLASS-分类总览-2');
  await expect(page.locator('.directory-row').first()).toBeVisible();
  check('mode-directory','The product-fee mode has matching synthetic businesses');await home();


  await page.locator('[data-object-key="classification:V3-APPLICATION"][role="button"]').click();await ready();
  await page.locator('[data-object-key="entry:V3-OPC"][role="button"]').click();await ready();
  if((await state()).view.audience!=='opc')throw Error('OPC scope not enabled');
  await expect(page.locator('.control-float:visible')).toHaveCount(0);
  const opcSubjects=await page.evaluate(()=>{const api=window.__AP_READONLY__;return api.directory(api.state().view.search).subjectCount;});
  await home();
  await expect(page.locator('.control-float:visible')).toHaveCount(2);
  const allSubjects=await page.evaluate(()=>{const api=window.__AP_READONLY__;return api.directory(api.state().view.search).subjectCount;});
  if(opcSubjects<=0||opcSubjects>=allSubjects)throw Error('OPC audience scope does not constrain the original directory query');
  check('opc-filter','Original OPC directory query remains scoped, with overview entry restored only at root');

  await page.getByRole('button',{name:'进入经营助手',exact:true}).click();
  await page.getByRole('button',{name:'协作场渠道演练',exact:true}).click();
  await expect(page.locator('#aa-region-value')).toHaveText('浙江省 / 杭州市');
  await page.getByRole('button',{name:'巡检交付演练',exact:true}).click();
  await expect(page.locator('#aa-region-value')).toHaveText('江苏省 / 苏州市');
  await expect(page.getByLabel('标的企业',{exact:true})).toHaveValue('示例·迟纬协作组');
  await page.getByLabel('其他情况').fill('验证草稿编辑。');
  await expect(page.getByRole('button',{name:'巡检交付演练',exact:true})).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:'协作场渠道演练',exact:true}).click();
  const note=await page.getByLabel('其他情况').inputValue();
  await page.getByRole('button',{name:'生成经营报告',exact:true}).click();
  const reportPage=page.getByRole('article',{name:'报告第1页'});
  await expect(reportPage).toBeVisible();
  await expect(reportPage.getByRole('heading',{level:1})).toHaveText('客户经营行动方案');
  await expect(reportPage.locator('header')).toContainText('AgentFin Atlas');
  await expect(reportPage.locator('figure .ar-track')).toHaveCount(2);
  if(await page.locator('.ar-sheet').evaluateAll(pages=>pages.some(p=>p.scrollWidth>p.clientWidth+1)))throw Error('Report overflows horizontally');
  const interview=page.getByRole('article',{name:'报告第2页'});
  await expect(interview.getByRole('heading',{level:1})).toHaveText('拜访问题清单');
  await expect(interview.locator('tbody tr')).toHaveCount(3);
  await expect(page.locator('.ar-sheet a')).toHaveCount(0);
  await interview.scrollIntoViewIfNeeded();
  await expect(interview).toBeInViewport();
  await page.screenshot({path:path.join(out,'report-page2-1366.png')});
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog',{name:'本次经营报告'})).toHaveCount(0);
  await expect(page.getByLabel('其他情况')).toHaveValue(note);
  await page.getByRole('button',{name:'生成经营报告',exact:true}).click();
  await page.getByRole('button',{name:'返回客户经营助手',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'本次经营报告'})).toHaveCount(0);
  check('assistant-demo','Direct A4 scenario and Escape/return preserve current draft');await home();

  await page.setViewportSize({width:1920,height:1080});await ready();
  await expect(page.locator('.space-canvas')).toBeVisible();
  check('approved-logo-1920',JSON.stringify(await assertLogo()));
  await page.screenshot({path:path.join(out,'overview-1920.png')});check('dev-1920x1080','Graph visible after resizing');
  await page.close();

  const context=await browser.newContext({offline:true,viewport:{width:1366,height:768}});
  page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(pathToFileURL(offlineIndex).href);await ready();
  await assertLogo();
  await page.getByRole('button',{name:'进入经营助手',exact:true}).click();
  await page.getByRole('button',{name:'协作场渠道演练',exact:true}).click();
  await page.getByRole('button',{name:'生成经营报告',exact:true}).click();
  await expect(page.getByRole('article',{name:'报告第1页'})).toBeVisible();
  check('offline-dist','Self-contained file opens with network disabled and report is readable');
  await context.close();
  if(report.errors.length||report.network.length)throw Error('Unexpected browser errors or external requests');
  report.status='PASS';
}catch(e){report.status='FAIL';report.failure=e.message;process.exitCode=1;if(page&&!page.isClosed())await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});}
finally{await browser.close();fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));}
