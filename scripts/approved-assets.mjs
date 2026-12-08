import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function readApprovedAssets(root){
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/approved-assets.json'),'utf8'));
  if(manifest.assets.length!==1||manifest.assets[0].path!=='src/assets/brand/tech-finance.png')throw Error('Only the expressly approved brand PNG may be allowlisted');
  const asset=manifest.assets[0];
  if(!/^[a-f0-9]{64}$/.test(asset.sha256)||asset.media_type!=='image/png')throw Error('Invalid asset approval');
  const originalPath=path.join(root,'assets/original-cosmos.json');
  if(!fs.existsSync(originalPath))return manifest.assets;
  const original=JSON.parse(fs.readFileSync(originalPath,'utf8'));
  const allowed=new Set(['src/assets/cosmos/deep-space-20261128.webp','src/assets/cosmos/mineral-20261128.webp','src/assets/cosmos/overview-sky-20261203.webp','src/assets/cosmos/overview-planet-20261203.webp']);
  if(original.schema!=='agentfin.original-cosmos.v1'||!original.assets.length||original.assets.some(a=>!allowed.has(a.path)||a.media_type!=='image/webp'||!/^[a-f0-9]{64}$/.test(a.sha256)))throw Error('Invalid original cosmos asset registration');
  if(new Set(original.assets.map(a=>a.path)).size!==original.assets.length)throw Error('Duplicate original asset');
  return [...manifest.assets,...original.assets];
}
const signature=(bytes,type)=>type==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):type==='image/webp'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
export function approvedAsset(relative,bytes,assets){
  return assets.some(asset=>asset.path===relative&&asset.sha256===digest(bytes)&&signature(bytes,asset.media_type));
}
export function hasUnapprovedEmbeddedImage(text,assets){
  const markers=[...text.matchAll(/data:image\//gi)];
  for(const marker of markers){
    const header=text.slice(marker.index).match(/^data:image\/(png|webp);base64,/i);if(!header)return true;
    const type='image/'+header[1].toLowerCase(),start=marker.index+header[0].length,payload=text.slice(start).match(/^[A-Za-z0-9+/]+={0,2}/)?.[0]||'';
    const bytes=Buffer.from(payload,'base64');
    if(!payload||bytes.toString('base64')!==payload||!signature(bytes,type)||!assets.some(asset=>asset.media_type===type&&asset.sha256===digest(bytes)))return true;
  }
  return false;
}
