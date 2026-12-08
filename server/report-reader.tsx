import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ReportPages} from '../src/report-pages';
import type {ReportView} from '../src/assistant-contract';

export const readerHtml='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta name="robots" content="noindex,nofollow"><title>客户经营报告</title><link rel="stylesheet" href="/r.css"><script src="/r.js" defer></script></head>'+
  '<body><main id="report"><p class="reader-status" role="status">正在核对分享凭证…</p></main></body></html>';
export const readerScript=String.raw`
let token='',request;
const main=document.getElementById('report');
const status=text=>{const p=document.createElement('p');p.className='reader-status';p.role='status';p.textContent=text;main.replaceChildren(p);};
async function read(){
  request?.abort();
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){status('请通过有效的分享二维码或链接打开报告。');return;}
  const current=new AbortController();
  request=current;
  status('正在核对分享凭证…');
  try{
    const response=await fetch('/shared',{cache:'no-store',headers:{'X-Atlas-Share':token},signal:current.signal});
    if(current.signal.aborted)return;
    if(!response.ok){status('此分享无法读取，可能已撤销或过期。请联系分享人。');return;}
    const html=await response.text();
    if(current.signal.aborted)return;
    const doc=new DOMParser().parseFromString(html,'text/html');
    const pages=[...doc.body.querySelectorAll('article')];
    if(pages.length!==2)throw new Error('report');
    main.replaceChildren(...pages);
  }catch{if(!current.signal.aborted)status('暂时无法读取报告，请确认电脑服务及同一局域网连接。');}
}
function openLink(){
  token=location.hash.slice(1);
  if(location.hash)history.replaceState(null,'','/r');
  read();
}
window.addEventListener('hashchange',openLink);
window.addEventListener('pageshow',e=>{if(e.persisted)read();});
openLink();
`;
export const readerCss=`
:root{color-scheme:light;background:#e9eff4;color:#243647;font:15px/1.55 "PingFang SC","Microsoft YaHei",sans-serif}
*{box-sizing:border-box}body{margin:0}main{max-width:830px;margin:auto;padding:8px}
article{background:white;margin:0 auto 16px;padding:clamp(14px,4vw,48px);overflow-wrap:anywhere}
header{display:flex;justify-content:space-between;gap:8px;padding-bottom:7px;border-bottom:1.5px solid #234b6c;color:#173d5e;font-weight:650}
header span{font-size:12px;font-weight:400;color:#516477;padding:1px 8px;border:1px solid #aebecb;border-radius:3px}
h1{font-size:clamp(21px,5vw,28px);color:#173d5e;text-align:center;margin:12px 0 2px}
h2{margin:16px 0 5px;font-size:17px;color:#213f5d}p{margin:4px 0 7px}ol{padding-left:21px}li{margin-bottom:5px}
.ar-subtitle{text-align:center;color:#53677a;font-size:13px;margin-bottom:12px}
.ar-callout,.ar-decision,.ar-outcome{background:#edf3f7;padding:9px 11px;color:#213e57}
.ar-outcome{margin-top:13px}.ar-outcome h2{margin-top:0}
.ar-figure{margin:10px 0;padding:8px 10px;border:1px solid #becedb;background:#f4f7f9;font-size:13px}
figcaption{font-weight:700}.ar-track{margin:6px 0}.ar-track div{display:flex;gap:5px}
.ar-track span{flex:1 1 0;min-width:0;background:#e9eff4;border:1px solid #cad6e0;padding:4px;text-align:center}
.ar-track .ar-highlight{background:#eee4d0;border-color:#b9a274;color:#594526;font-weight:650}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:clamp(12px,3vw,15px)}
th,td{padding:5px 6px;border:1px solid #bdcbd6;vertical-align:top}
th{background:#eaf0f5;text-align:left;color:#183d5d}th:first-child,td:first-child{width:21%;font-weight:600}
th:last-child,td:last-child{width:32%}[aria-label="报告第2页"] :is(th,td):last-child{width:27%}
.ar-record{padding:8px 0;border-bottom:1px solid #c6c9d1}footer{text-align:center;margin-top:14px;color:#52677a}.reader-status{padding:16px}
`;
export const renderReader=(report:ReportView)=>renderToStaticMarkup(<ReportPages report={report}/>);
