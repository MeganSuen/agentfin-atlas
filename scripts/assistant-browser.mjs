import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {unzipSync,strFromU8} from 'fflate';

const offline=process.argv[2]==='offline';
const entry=offline?pathToFileURL(resolve(process.env.ATLAS_TEST_HTML??'dist/index.html')).href:process.argv[2];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({offline,viewport:{width:Number(process.env.ATLAS_TEST_WIDTH||1366),height:Number(process.env.ATLAS_TEST_HEIGHT||768)},deviceScaleFactor:2});
const page=await context.newPage();
const cases=[
  ['demo-channel','协作场渠道演练'],
  ['demo-delivery','巡检交付演练'],
  ['demo-lab','实验资源演练'],
];
const api=[],external=[],errors=[],results=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('request',request=>{
  const url=request.url();
  if(url.includes('/api/assistant/'))api.push(new URL(url).pathname);
  if(/^https?:/.test(url)&&(offline||!url.startsWith(entry)))external.push(new URL(url).origin);
});
try {
  await page.goto(entry);
  await expect(page.locator('.space-canvas')).toBeVisible();
  await expect(page.locator('[data-province-stat]')).toHaveCount(5);
  await expect(page.locator('.province-statistics svg')).toHaveCount(0);
  const provinceRows=await page.locator('[data-province-stat]').evaluateAll(rows=>rows.map(row=>[
    row.getAttribute('data-province-stat'),Number(row.getAttribute('data-count'))]));
  assert.equal(provinceRows.length,5);
  assert.deepEqual(provinceRows,[...provinceRows].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])));
  assert.ok(provinceRows.every(row=>row[1]>0));
  const geoRect=await page.locator('.province-statistics').boundingBox();
  const floatRect=await page.locator('[data-float-id="enterprise"]').boundingBox();
  assert.ok(geoRect.x+geoRect.width<=floatRect.x+floatRect.width+1);
  assert.ok(geoRect.y+geoRect.height<=floatRect.y+floatRect.height+1);
  await page.getByRole('button',{name:'发现新客户',exact:true}).click();
  const discovery=page.getByRole('dialog',{name:'发现新客户',exact:true});
  await expect(discovery.getByTestId('discovery-count')).toBeVisible();
  await discovery.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'进入经营助手',exact:true}).click();
  const load=label=>page.getByRole('button',{name:label,exact:true});
  const generate=page.getByRole('button',{name:'生成经营报告',exact:true});
  let boundary='NOT RUN';
  if(offline){
    await load(cases[0][1]).click();
    const previous=await page.getByLabel('其他情况').inputValue();
    await page.getByLabel('其他情况').fill('已编辑，需要本机工作流。');
    await generate.click();
    await expect(page.getByText('请在本机服务页面生成自填任务。三个模拟案例仍可直接查看。',{exact:true})).toBeVisible();
    await expect(page.getByRole('article',{name:'报告第1页'})).toHaveCount(0);
    await page.getByLabel('其他情况').fill(previous);
    await generate.click();
    await expect(page.getByText('请在本机服务页面生成自填任务。三个模拟案例仍可直接查看。',{exact:true})).toBeVisible();
    await expect(page.getByRole('article',{name:'报告第1页'})).toHaveCount(0);
    await load(cases[0][1]).click();
    await generate.click();
    await expect(page.getByRole('article',{name:'报告第1页'})).toBeVisible();
    await page.getByRole('button',{name:'返回客户经营助手',exact:true}).click();
    const clear=page.getByRole('button',{name:/清空/});
    await clear.click();
    const confirm=page.getByRole('button',{name:/确认清空/});
    if(await confirm.count())await confirm.click();
    await page.locator('[data-field="task"] .aa-field').click();
    await page.getByRole('button',{name:'经营区域客群拓展',exact:true}).click();
    const province=page.locator('[data-field="region"] .aa-field');
    await province.click();
    await page.locator('.aa-regions').getByRole('button',{name:/浙江省/}).first().click();
    await page.getByRole('button',{name:/全部浙江/}).click();
    await page.getByRole('checkbox',{name:'综合经营',exact:true}).check();
    await page.getByRole('checkbox',{name:'未能掌握动态',exact:true}).check();
    await page.getByLabel('其他情况').fill('隔离的区域拓客表单。');
    await generate.click();
    await expect(page.getByRole('article',{name:'报告第1页'})).toHaveCount(0);
    await expect(page.getByText('请在本机服务页面生成自填任务。三个模拟案例仍可直接查看。',{exact:true})).toBeVisible();
    boundary='PASS';
  }
  for(const [id,label] of cases){
    await load(label).click();
    const note=await page.getByLabel('其他情况').inputValue();
    await generate.click();
    await expect(page.getByRole('article',{name:'报告第1页'})).toBeVisible();
    await expect(page.getByRole('article',{name:'报告第2页'})).toHaveCount(1);
    const ready=page.waitForEvent('download');
    await page.getByRole('button',{name:'下载Word',exact:true}).click();
    const download=await ready;
    const bytes=readFileSync(await download.path());
    if(offline&&process.env.ATLAS_TEST_OUTPUT)writeFileSync(resolve(process.env.ATLAS_TEST_OUTPUT,id+'.docx'),bytes);
    const entries=unzipSync(bytes);
    const xml=strFromU8(entries['word/document.xml']);
    assert.match(xml,/<w:tbl>/);
    assert.match(xml,/w:pgSz w:w="11906" w:h="16838"/);
    assert.doesNotMatch(Object.keys(entries).join(','),/vbaProject/);
    assert.ok(Object.entries(entries).filter(([k])=>k.endsWith('.rels')).every(([,v])=>!strFromU8(v).includes('TargetMode="External"')));
    assert.equal(xml.match(/<w:pageBreakBefore\/>/g)?.length,1);
    assert.ok(!Object.keys(entries).some(name=>name.includes('/media/')));
    await page.getByRole('button',{name:'扫码查看',exact:true}).click();
    const code=page.getByRole('img',{name:'示例二维码（模拟示例）',exact:true});
    await expect(code.locator('text')).toHaveText('模拟示例');
    const payload=process.env.ATLAS_TEST_QR?
      execFileSync(process.env.ATLAS_TEST_QR,[],{input:await code.screenshot(),encoding:'utf8'}):null;
    if(payload!==null)assert.equal(payload,'AgentFin Atlas - QR code demo');
    await page.keyboard.press('Escape');
    await expect(code).toHaveCount(0);
    await page.getByRole('button',{name:'返回客户经营助手',exact:true}).click();
    await expect(page.getByLabel('其他情况')).toHaveValue(note);
    results.push({id,pages:2,wordSHA256:createHash('sha256').update(bytes).digest('hex'),qr:payload});
  }
  assert.deepEqual(api,[]);
  assert.deepEqual(external,[]);
  if(!offline){
    await load(cases[0][1]).click();
    const note='验证编辑案例保留草稿。';
    await page.getByLabel('其他情况').fill(note);
    const result=page.waitForResponse(response=>response.url().endsWith('/api/assistant/report'));
    await generate.click();
    const body=(await (await result).text()).trim().split('\n').map(JSON.parse);
    assert.equal((body.at(-1)?.result??body.at(-1)).code,'MODEL_KEY_MISSING');
    await expect(page.getByText('本机百炼服务尚未配置凭据。')).toBeVisible();
    await expect(page.getByLabel('其他情况')).toHaveValue(note);
    assert.equal(api.length,1);
    let release;
    const hold=new Promise(resolveHold=>{release=resolveHold;});
    let calls=0;
    await page.route('**/api/assistant/report',async route=>{
      calls++;
      await hold;
      await route.fulfill({json:{state:'failed',message:'隔离迟到响应'}}).catch(()=>{});
    });
    await generate.click();
    await expect.poll(()=>calls).toBe(1);
    await page.locator('.aa-content form').dispatchEvent('submit');
    await page.getByRole('button',{name:'取消等待'}).click();
    release();
    await expect(generate).toBeEnabled();
    await expect(page.getByText('隔离迟到响应')).toHaveCount(0);
    await expect(page.getByLabel('其他情况')).toHaveValue(note);
    assert.equal(calls,1);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({offline,chrome:browser.version(),cases:results,caseApiCalls:0,externalRequests:external.length,
    editAndCancellation:offline?'NOT APPLICABLE':'PASS',discoveryWindow:'PASS',provinceRows,offlineBoundary:boundary,viewport:page.viewportSize()},null,2));
} finally {
  await browser.close();
}
