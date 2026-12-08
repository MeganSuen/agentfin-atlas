import assert from 'node:assert/strict';
import fs,{readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import qrCode from 'qrcode-generator';
import {approvedAsset,hasUnapprovedEmbeddedImage,readApprovedAssets} from '../scripts/approved-assets.mjs';
import {qrMatrixBuild} from '../scripts/qr-matrix-build';

test('构建只裁掉锁定二维码库的 GIF 编码，矩阵保持原样',()=>{
  const require=createRequire(import.meta.url);
  const entry=require.resolve('qrcode-generator');
  const original=readFileSync(entry,'utf8');
  const transform=qrMatrixBuild().transform;
  assert.equal(typeof transform,'function');
  const stripped=Reflect.apply(transform as Function,{error:(message:string)=>{throw new Error(message);}},[original,entry]);
  assert.ok(stripped.length<original.length);
  assert.ok(!stripped.includes('data:'+'image/gif'));
  assert.throws(()=>Reflect.apply(transform as Function,{error:(message:string)=>{throw new Error(message);}},[original+'\n',entry]),/锁定/);
  const context={module:{exports:qrCode}};
  runInNewContext(stripped,context);
  for(const [text,level] of [['AgentFin Atlas - QR code demo','H'],['http://127.0.0.1/read#fixture','M']] as const){
    const matrix=(factory:typeof qrCode)=>{
      const qr=factory(0,level);
      qr.addData(text);
      qr.make();
      return Array.from({length:qr.getModuleCount()},(_,row)=>
        Array.from({length:qr.getModuleCount()},(_,col)=>qr.isDark(row,col)));
    };
    assert.deepEqual(matrix(context.module.exports),matrix(qrCode));
  }
});

test('原资产扫描接受获准品牌，继续拦截实际嵌入的未获准图片',()=>{
  const assets=readApprovedAssets(process.cwd());
  const base='data:'+'image/';
  const logo=readFileSync(assets[0].path).toString('base64');
  assert.equal(hasUnapprovedEmbeddedImage(base+'png;base64,'+logo,assets),false);
  assert.equal(hasUnapprovedEmbeddedImage(base+'gif;base64,'+'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',assets),true);
  assert.equal(hasUnapprovedEmbeddedImage(base+'png;base64,'+logo.slice(0,-12)+'AAAA',assets),true);
});

test('Brand exception accepts only exact approved bytes and does not relax other image checks',()=>{
  const root=new URL('..',import.meta.url).pathname,assets=readApprovedAssets(root);
  const bytes=fs.readFileSync(new URL('../src/assets/brand/tech-finance.png',import.meta.url));
  assert.equal(approvedAsset(assets[0].path,bytes,assets),true);
  assert.equal(approvedAsset('src/assets/other.png',bytes,assets),false);
  const modified=Buffer.from(bytes);modified[100]^=1;
  assert.equal(approvedAsset(assets[0].path,modified,assets),false);
  assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/png;base64,')+bytes.toString('base64'),assets),false);
  assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/png;base64,')+modified.toString('base64'),assets),true);
  assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/svg+xml;base64,PHN2Zy8+'),assets),true);
  assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/png;base64,'),assets),true);
  assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/svg+xml,%3Csvg%2F%3E'),assets),true);
});

test('Original cosmos assets require exact paths, bytes and matching media types',()=>{
 const root=new URL('..',import.meta.url).pathname,assets=readApprovedAssets(root),name='src/assets/cosmos/deep-space-20261128.webp';
 const bytes=fs.readFileSync(new URL('../'+name,import.meta.url));
 assert.equal(approvedAsset(name,bytes,assets),true);
 assert.equal(approvedAsset('src/assets/unapproved.webp',bytes,assets),false);
 const modified=Buffer.from(bytes);modified[100]^=1;
 assert.equal(approvedAsset(name,modified,assets),false);
 assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/webp;base64,')+bytes.toString('base64'),assets),false);
 assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/png;base64,')+bytes.toString('base64'),assets),true);
 assert.equal(hasUnapprovedEmbeddedImage(('data:'+'image/webp;base64,')+modified.toString('base64'),assets),true);
});
