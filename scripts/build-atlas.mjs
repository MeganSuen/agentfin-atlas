import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';

const args=process.argv.slice(2);
const localData=args.length===1&&args[0]==='--local-data';
if(!localData&&args.length!==0&&!(args.length===2&&args[0]==='--mode'&&args[1]==='atlas-local')){
  throw new Error('Use build, build:local or build:data.');
}
const gate=fileURLToPath(new URL('./check-public.mjs',import.meta.url));
const profile=localData?['--local-data']:[];
execFileSync(process.execPath,[gate,...profile],{stdio:'inherit'});
const outDir=localData?'dist-local-data':'dist';
await build({mode:args[1],build:{outDir}});
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const index=new URL('../'+outDir+'/index.html',import.meta.url);
const notices=['LICENSE','NOTICE','docs/BROWSER_LICENSES.md','docs/ASSET-LICENSES.md'].map(read).join('\n\n')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const html=readFileSync(index,'utf8');
if(!html.includes('</body>'))throw new Error('Missing HTML body for distribution notices');
writeFileSync(index,html.replace('</body>','<template id="atlas-distribution-notices"><pre>'+notices+'</pre></template>\n</body>'));
execFileSync(process.execPath,[gate,...profile,'--dist'],{stdio:'inherit'});
