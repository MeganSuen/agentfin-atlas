import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {scanPublic} from './check-public.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const manifestPath='docs/release-files.json';
const ignoreBuild=new Set(['.git','node_modules','dist','tmp','.local','playwright-report','test-results']);
const safePath=name=>typeof name==='string'&&!path.isAbsolute(name)&&!name.includes('\\')&&
  name.split('/').every(part=>part&&part!=='.'&&part!=='..');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const compare=(actual,wanted)=>{
  assert.deepEqual(actual.map(x=>x.path).sort(),wanted.map(x=>x.path).sort(),'Candidate path set differs from reviewed list');
  const expected=new Map(wanted.map(x=>[x.path,x]));
  for(const row of actual){
    const approved=expected.get(row.path);
    assert.equal(row.mode,approved.mode,'Unexpected file mode: '+row.path);
    if(row.path===manifestPath)continue;
    assert.equal(row.bytes,approved.bytes,'Unexpected file size: '+row.path);
    assert.equal(row.sha256,approved.sha256,'Unexpected file digest: '+row.path);
  }
};
const bytesFor=(name,bytes,mode)=>({path:name,mode,bytes:bytes.length,sha256:hash(bytes)});
function filesAt(dir,{ignore=ignoreBuild}={}){
  const found=[];
  function walk(current){
    for(const entry of fs.readdirSync(current,{withFileTypes:true})){
      const file=path.join(current,entry.name),rel=path.relative(dir,file);
      assert.ok(!entry.isSymbolicLink(),'Symlink: '+rel);
      if(current===dir&&ignore.has(entry.name))continue;
      if(entry.isDirectory())walk(file);
      else{
        assert.ok(entry.isFile(),'Non-regular file: '+rel);
        found.push(bytesFor(rel,fs.readFileSync(file),fs.statSync(file).mode&0o111?'100755':'100644'));
      }
    }
  }
  walk(dir);
  return found;
}
function filesInTree(tree,repo){
  assert.match(tree,/^(?:HEAD|[a-f0-9]{40})$/,'A reviewed tree or commit object ID is required');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:repo,maxBuffer:10_000_000});
  return git('ls-tree','-r','-z',tree).toString().split('\0').filter(Boolean).map(item=>{
    const tab=item.indexOf('\t');
    const [mode,type,oid]=item.slice(0,tab).split(' ');
    const name=item.slice(tab+1);
    assert.ok(type==='blob'&&['100644','100755'].includes(mode)&&safePath(name),'Unsafe Git entry: '+name);
    const blob=git('cat-file','blob',oid);
    if(name===manifestPath)assert.equal(hash(blob),hash(fs.readFileSync(path.join(root,manifestPath))),'Git uses a different review manifest');
    return bytesFor(name,blob,mode);
  });
}
function run(){
  const args=process.argv.slice(2);
  const allowed=new Set(['--candidate','--dist','--dist-local','--git-tree','--repo']);
  const flags=new Set();
  let tree,repo=root;
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    assert.ok(allowed.has(arg)&&!flags.has(arg),'Unexpected release-check argument');
    flags.add(arg);
    if(arg==='--git-tree'||arg==='--repo'){
      const value=args[++i];
      assert.ok(value&&!value.startsWith('--'),'Missing release-check argument value');
      if(arg==='--repo')repo=value;
      else tree=value;
    }
  }
  assert.ok(!flags.has('--repo')||tree,'--repo requires a Git tree');
  assert.ok(!(flags.has('--dist')&&flags.has('--dist-local')),'Select one artifact mode');
  const manifest=JSON.parse(fs.readFileSync(path.join(root,manifestPath),'utf8'));
  assert.equal(manifest.schema,'agentfin.release-review.v1');
  assert.equal(new Set(manifest.paths.map(row=>row.path)).size,manifest.paths.length,'Duplicate reviewed path');
  for(const row of manifest.paths){
    assert.ok(safePath(row.path)&&['100644','100755'].includes(row.mode)&&row.decision,'Invalid review record');
    if(row.path!==manifestPath)assert.ok(/^[a-f0-9]{64}$/.test(row.sha256)&&Number.isSafeInteger(row.bytes),'Missing reviewed bytes');
  }
  assert.ok(manifest.paths.some(row=>row.path===manifestPath),'The reviewed roster must be included');
  compare(filesAt(root),manifest.paths);
  if(tree)compare(filesInTree(tree,repo),manifest.paths);
  const artifactMode=flags.has('--dist')?'offline':flags.has('--dist-local')?'local':null;
  if(artifactMode){
    const expected=manifest.artifacts[artifactMode];
    assert.ok(expected?.path==='index.html'&&/^[a-f0-9]{64}$/.test(expected.sha256),'Missing reviewed artifact');
    compare(filesAt(path.join(root,'dist'),{ignore:new Set()}),[expected]);
  }
  const scan=scanPublic(root,{dist:!!artifactMode});
  assert.equal(scan.status,'PASS',JSON.stringify(scan.problems));
  const acceptedStates=new Set(['APPROVED_FOR_PUBLIC','CLOSED_BY_EXCLUSION']);
  const rights=manifest.rights.filter(entry=>!acceptedStates.has(entry.status));
  const publicationStatus=rights.length?'BLOCKED_PENDING_RIGHTS':'RIGHTS_GATE_PASS';
  console.log(JSON.stringify({technical:'PASS',publicationStatus,paths:manifest.paths.length,artifactMode,
    treeChecked:!!tree,openRights:rights.map(entry=>entry.id)}));
  if(rights.length&&!flags.has('--candidate'))process.exitCode=2;
}
try{run();}catch(error){
  const immediate=String(error.message).split('\n')[0];
  console.error(JSON.stringify({technical:'FAIL',reason:immediate}));
  process.exitCode=1;
}
