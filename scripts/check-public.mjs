import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readApprovedAssets,approvedAsset,hasUnapprovedEmbeddedImage} from './approved-assets.mjs';

const here=fileURLToPath(new URL('../',import.meta.url));
const extension=/\.(?:xlsx?|pdf|docx|png|webp|jpe?g|svg|gif|avif|woff2?|pem|key|map|zip|gz|tar|geojson|shp|pbf)$/i;
const secrets={
  'private-absolute-path':/(?<![\w/])\/(?:Users|Volumes|home)\/[\w.-]+\/|[A-Z]:\\Users\\/i,
  'private-key':/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  'service-token':/\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9_]{24,}|github_pat_[A-Za-z0-9_]{24,}|AKIA[A-Z0-9]{16})\b/,
  'secret-assignment':/\b(?:DASHSCOPE_API_KEY|OPENAI_API_KEY|GITHUB_TOKEN)\s*[:=]\s*["']?[\w-]{26,}/i,
  'private-contact':/(?<!\d)1[3-9]\d{9}(?!\d)|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  'source-map':/\/[/\*][#@]\s*sourceMappingURL\s*=|application\/json;(?:charset=[^;,]*;)?base64,/i,
};
const geometry=/(?:"type"\s*:\s*"(?:FeatureCollection|MultiPolygon|Polygon)"|(?:^|[^\w])(?:geometry|coordinates)\s*:\s*\[\[\[\[|(?:^|[^\w])adcode\s*:\s*["']100000_JD|[ML]\s*-?\d+(?:\.\d+)?[ ,]+-?\d+(?:\.\d+)?(?:\s*[ML]\s*-?\d+(?:\.\d+)?[ ,]+-?\d+(?:\.\d+)?){120})/m;
const archiveMagic=/^(?:UEsDB|H4sI|JVBER)/;
const mediaNotice='<template id="atlas-distribution-notices"><pre>';
const decoder=new TextDecoder('utf-8',{fatal:true});
const buildTrees=new Set(['node_modules','.git','.local','tmp','test-results','playwright-report']);
function geometryIn(text){
  const parsed=text.replace(/%22|%3a|%5b|%5d|%2c/gi,s=>decodeURIComponent(s));
  if(geometry.test(parsed))return true;
  const encoded=parsed.match(/[A-Za-z0-9+/_-]{120,}={0,2}/g)??[];
  for(const item of encoded){
    if(archiveMagic.test(item))return true;
    if(/^(?:ey|ew|W1|TT)/.test(item)&&geometry.test(Buffer.from(item,'base64').toString('utf8')))return true;
  }
  return false;
}

const docMediaRegistry = 'assets/documentation-media.json';
function readDocumentationMedia(root) {
  const registry = JSON.parse(fs.readFileSync(path.join(root, docMediaRegistry), 'utf8'));
  const permitted = /^docs\/(?:showcase\/(?:01-overview|(?:0[2-5]|0[89]|10)-[a-z0-9-]+)\.png|diagrams\/[a-z0-9-]+(?:\.zh-CN)?\.svg|brand\/agentfin-atlas-(?:icon|social-preview)\.png)$/;
  if (registry.schema !== 'agentfin.documentation-media.v1' || !Array.isArray(registry.assets)) {
    throw new Error('Invalid documentation media registry');
  }
  const media = new Map();
  for (const item of registry.assets) {
    const mime = item.path?.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
    if (typeof item.path !== 'string' || !permitted.test(item.path) || media.has(item.path) ||
        item.media_type !== mime || !Number.isSafeInteger(item.bytes) || item.bytes < 1 ||
        !/^[a-f0-9]{64}$/.test(item.sha256)) throw new Error('Invalid documentation media entry');
    media.set(item.path, item);
  }
  return media;
}
const isExactMedia = (asset,bytes) =>
  bytes.length === asset.bytes && createHash('sha256').update(bytes).digest('hex') === asset.sha256;
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10]);
const unsafeSvg = /<!doctype|<!entity|<(?:script|foreignObject|image|use|style|iframe|object|embed|animate|set)\b|\bon[a-z]+\s*=|\b(?:xlink:)?href\s*=|url\((?!#)/i;

export function scanPublic(root,{dist=false,localData=false}={}){
  const documentationMedia=readDocumentationMedia(root);
  const seenDocumentationMedia=new Set();
  const assets=readApprovedAssets(root);
  const distName=localData?'dist-local-data':'dist';
  const artifact=distName+'/index.html';
  const problems=[];
  const add=(name,kind)=>problems.push({path:name,category:kind});
  let scanned=0;
  function visit(dir){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name),rel=path.relative(root,file);
      if(entry.isSymbolicLink()){add(rel,'symlink');continue;}
      if(dir===root&&buildTrees.has(entry.name))continue;
      if(dir===root&&['dist','dist-local-data'].includes(entry.name)&&(!dist||entry.name!==distName)){
        if(!localData&&entry.name==='dist-local-data')add(rel,'local-data-output-excluded');
        continue;
      }
      if(entry.isDirectory()){visit(file);continue;}
      if(!entry.isFile()){add(rel,'non-regular');continue;}
      if(entry.name.startsWith('.env')&&entry.name!=='.env.example')add(rel,'real-env-file');
      if(/^(?:data\/maps\/|(?:.*\/)?(?:CURRENT|MANIFEST|KNOWLEDGE_CATALOG)\.json$)/i.test(rel))add(rel,'restricted-resource');
      const bytes=fs.readFileSync(file);
      scanned++;
      if(assets.some(asset=>asset.path===rel)){
        if(!approvedAsset(rel,bytes,assets))add(rel,'changed-approved-asset');
        continue;
      }
      const docAsset=documentationMedia.get(rel);
      if(docAsset){
        seenDocumentationMedia.add(rel);
        if(!isExactMedia(docAsset,bytes)){add(rel,'changed-documentation-media');continue;}
        if(docAsset.media_type==='image/png'){
          if(!bytes.subarray(0,8).equals(pngSignature))add(rel,'invalid-documentation-png');
          continue;
        }
      }else if(extension.test(rel))add(rel,'unapproved-asset');
      let text;
      try{text=decoder.decode(bytes);}catch{add(rel,'unapproved-binary');continue;}
      if(docAsset&&(!/^\s*<svg(?:\s|>)/i.test(text)||unsafeSvg.test(text)))add(rel,'unsafe-documentation-svg');
      if(text.includes(String.fromCharCode(0)))add(rel,'unapproved-binary');
      if(geometryIn(text))add(rel,'geometry-or-archive');
      if(hasUnapprovedEmbeddedImage(text,assets))add(rel,'embedded-image');
      if(rel===artifact){
        const noticeIndex=text.indexOf(mediaNotice);
        const noticeEnd=text.indexOf('</pre></template>',noticeIndex);
        const block=text.slice(noticeIndex,noticeEnd);
        if(noticeIndex<0||noticeEnd<0||!['Apache License','Megan Suen','Facebook, Inc.','Arjun Barrett','Kazuhiko Arase','Permission is hereby granted'].every(x=>block.includes(x)))add(rel,'incomplete-distribution-notices');
        else text=text.slice(0,noticeIndex)+text.slice(noticeEnd);
        if(/<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=|(?:src|href)\s*=\s*["']https?:/i.test(text))add(rel,'external-static-reference');
      }
      for(const [kind,rule] of Object.entries(secrets)){
        let inspected=text;
        if(kind==='private-contact'){
          if(/^docs\/(?:THIRD_PARTY_NOTICES|BROWSER_LICENSES)\.md$/.test(rel)){
            inspected=inspected.replace(/^[ \t]*Copyright[^\n]*$/gm,'');
          }
          if(rel===docMediaRegistry||rel==='docs/release-files.json'){
            inspected=inspected.replace(/^(\s*"sha256":\s*)"[a-f0-9]{64}"(,?)$/gm,'$1""$2');
          }
        }
        if(rule.test(inspected))add(rel,kind);
      }
    }
  }
  visit(root);
  for(const rel of documentationMedia.keys())if(!seenDocumentationMedia.has(rel))add(rel,'missing-documentation-media');
  if(dist&&!fs.existsSync(path.join(root,artifact)))add(artifact,'missing-artifact');
  const atlas=JSON.parse(fs.readFileSync(path.join(root,'data/public/atlas.json'),'utf8'));
  const relations=JSON.parse(fs.readFileSync(path.join(root,'data/public/product-relations.json'),'utf8'));
  const forbidden=new Set(['contact','phone','mobile','email','account_number','contact_status','银行接触状态','reportToken','shareIndex','customer_account','internal_research','private_notes','contact_person','caseSnapshot','archivedReport']);
  function inspect(v,at){
    if(Array.isArray(v)){v.forEach((x,i)=>inspect(x,at+'.'+i));return;}
    if(!v||typeof v!=='object')return;
    for(const [key,value] of Object.entries(v)){
      if(forbidden.has(key))add(at+'.'+key,'private-field');
      if(key==='public'&&value===false||key==='data_scope'&&['internal','restricted','government_restricted'].includes(value))add(at,'nonpublic-record');
      if(key==='source_ids'&&(!Array.isArray(value)||value.some(id=>!Object.hasOwn(atlas.sources,id))))add(at,'dangling-source');
      inspect(value,at+'.'+key);
    }
  }
  inspect(atlas,'atlas');
  inspect(relations,'product-relations');
  const tables=['subjects','products','businesses','businessCards','communities','workflows','sources'];
  if(atlas.schema!=='agentfin.atlas.store.v0.1'||atlas.build_scope!==(localData?'local_authorized':'synthetic_demo'))
    add('data/public/atlas.json','dataset-profile-mismatch');
  if(!localData){
    for(const table of tables)for(const [id,row] of Object.entries(atlas[table]??{})){
      if(!id.startsWith('DEMO-')||row.synthetic!==true)
        add('atlas.'+table+'.'+id,'demo-identity-required');
    }
    const demoRows=[...relations,...atlas.relations.communityLinks,...atlas.relations.mounts,...atlas.relations.modeLinks,
      ...atlas.geography.records,...atlas.geography.community_records,...Object.values(atlas.archive.catalogue),
      ...Object.values(atlas.businessCards).flatMap(card=>card.facts)];
    if(demoRows.some(row=>row.synthetic!==true))
      add('data/public/atlas.json','demo-identity-required');
    if(Object.keys(atlas.archive.cases_by_id??{}).length)
      add('atlas.archive.cases_by_id','archived-case-excluded');
  }
  for(const [id,source] of Object.entries(atlas.sources)){
    const urls=String(source.url??'').split(/\s*[;；]\s*|\s+/);
    for(const raw of urls){
      try{
        const url=new URL(raw);
        if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error();
        if(!localData&&(url.hostname!=='example.invalid'||source.source_type!=='synthetic_notice'))throw Error();
      }catch{add('atlas.sources.'+id,'invalid-source-url');}
    }
  }
  const exists=(table,id)=>typeof id==='string'&&Object.hasOwn(atlas[table],id);
  for(const [id,b] of Object.entries(atlas.businesses)){
    if((b.can_render||b.owner_id!==null)&&!exists('subjects',b.owner_id))add('atlas.businesses.'+id,'bad-owner');
    if((b.product_ids??[]).some(product=>!exists('products',product)||atlas.products[product].owner_id!==b.owner_id))
      add('atlas.businesses.'+id,'bad-product');
    if(b.can_render&&(!exists('businessCards',id)||!exists('classifications',b.primary_container_id)))
      add('atlas.businesses.'+id,'bad-business-mount');
  }
  for(const row of [...atlas.geography.records,...atlas.geography.community_records]){
    if(!(row.subject_id?exists('subjects',row.subject_id):exists('communities',row.community_id))||
      row.geo_path?.some(id=>!Object.hasOwn(atlas.geography.node_definitions,id)))
      add('atlas.geography','bad-location');
  }
  for(const id of atlas.relations.opcSelection.subject_ids){
    if(!exists('subjects',id))add('atlas.relations.opcSelection','bad-member');
  }
  if(Object.keys(atlas.assets).length||atlas.testOverlay.length)add('data/public/atlas.json','embedded-asset-or-test-overlay');
  return {status:problems.length?'FAIL':'PASS',scanned,dist,mapStatus:'NO_GEOMETRY',problems};
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const result=scanPublic(here,{dist:process.argv.includes('--dist'),localData:process.argv.includes('--local-data')});
  console.log(JSON.stringify(result));
  if(result.problems.length)process.exitCode=1;
}
