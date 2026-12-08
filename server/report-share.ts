import {createServer} from 'node:http';
import type {Server} from 'node:http';
import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {parseDeliveryRef} from '../src/report-delivery';
import {createReportStore,DeliveryError} from './report-store';
import {readerCss,readerHtml,readerScript,renderReader} from './report-reader';

const int=(value:string)=>value.split('.').reduce((n,x)=>((n<<8)|Number(x))>>>0,0);
const privateAddress=(value:string)=>{
  if(!isIPv4(value))return false;
  const [a,b]=value.split('.').map(Number);
  return a===10||a===172&&b>=16&&b<=31||a===192&&b===168;
};
export type ShareNetwork={name:string;address:string;netmask:string};
export function availableNetworks():ShareNetwork[]{
  return Object.entries(networkInterfaces()).flatMap(([name,entries])=>
    /^en\d+$/.test(name)?(entries??[]).flatMap(item=>{
      if(item.family!=='IPv4'||item.internal||!privateAddress(item.address)||!isIPv4(item.netmask))return [];
      const prefix=item.cidr?.split('/')[1];
      if(!prefix||Number(prefix)<8||Number(prefix)>30)return [];
      return [{name,address:item.address,netmask:item.netmask}];
    }):[]);
}
export function sameSubnet(remote:string,network:ShareNetwork){
  if(!isIPv4(remote))return false;
  const mask=int(network.netmask);
  return (int(remote)&mask)===(int(network.address)&mask);
}

const security={
  'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
};
export const deliveryRoutes={
  '/api/assistant/delivery/shares':'GET',
  '/api/assistant/delivery/create':'POST',
  '/api/assistant/delivery/revoke':'POST',
  '/api/assistant/delivery/resume':'POST',
} as const;
const keys=(input:Record<string,unknown>,names:string[])=>Object.keys(input).length===names.length&&names.every(name=>Object.hasOwn(input,name));
const ownerInput=()=>new DeliveryError(400,'请检查分享操作或刷新当前报告。');

export function createReportShare(options:{
  store?:ReturnType<typeof createReportStore>; port?:number; networks?:()=>ShareNetwork[];
}={}){
  const store=options.store??createReportStore();
  const networks=options.networks??availableNetworks;
  const port=options.port??Number(process.env.ATLAS_SHARE_PORT??5199);
  let listener:Server|undefined,bound:ShareNetwork|undefined;
  let queue=Promise.resolve();
  const run=<T>(action:()=>Promise<T>)=>{
    const next=queue.then(action);queue=next.then(()=>undefined,()=>undefined);return next;
  };
  async function listen(address:unknown){
    if(typeof address!=='string')throw ownerInput();
    const network=networks().find(n=>n.address===address);
    if(!network)throw new DeliveryError(409,'此局域网地址已不可用，请重新选择 Wi-Fi 或以太网。');
    if(listener?.listening){
      if(bound?.address!==address||bound.netmask!==network.netmask)
        throw new DeliveryError(409,'分享服务仍绑定先前网络，请重启本机业务服务后选择当前网络。');
      return 'http://'+address+':'+port;
    }
    if(!Number.isInteger(port)||port<1024||port>65535)throw new DeliveryError(503,'分享端口未正确配置。');
    const host=address+':'+port;
    let tick=0,requests=0;
    const server=createServer({requestTimeout:5000,headersTimeout:3500,keepAliveTimeout:2000,maxHeaderSize:4096},
      async(req,res)=>{
        const send=(status:number,type:string,body:string,digest?:string)=>{
          if(res.destroyed)return;
          res.writeHead(status,{...security,'Content-Type':type+'; charset=utf-8',...(digest?{'X-Atlas-Report-Digest':digest}:{})});
          res.end(body);
        };
        const reject=(status:number)=>send(status,'text/plain','此地址无法提供报告。');
        const second=Math.floor(Date.now()/1000);
        if(tick!==second){tick=second;requests=0;}
        if(++requests>100)return reject(429);
        const remote=req.socket.remoteAddress??'';
        const origin=req.headers.origin,site=req.headers['sec-fetch-site'];
        if(req.headers.host!==host||!sameSubnet(remote,network)||
          origin!==undefined&&origin!=='http://'+host||req.url==='/shared'&&site!==undefined&&site!=='same-origin'&&site!=='none')
          return reject(403);
        if(req.method!=='GET')return reject(405);
        if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0)return reject(400);
        if(req.url==='/r')return send(200,'text/html',readerHtml);
        if(req.url==='/r.js')return send(200,'text/javascript',readerScript);
        if(req.url==='/r.css')return send(200,'text/css',readerCss);
        if(req.url!=='/shared')return reject(404);
        const token=req.headers['x-atlas-share'];
        if(typeof token!=='string')return reject(404);
        try {
          const snap=await store.read(token);
          if(!snap)return reject(404);
          send(200,'text/html',renderReader(snap.report),snap.digest);
        }catch{return reject(503);}
      });
    server.maxConnections=24;
    server.maxRequestsPerSocket=30;
    await new Promise<void>((resolve,reject)=>{
      server.once('error',reject);
      server.listen(port,address,()=>{server.off('error',reject);resolve();});
    }).catch(()=>{throw new DeliveryError(503,'无法开启局域网分享，地址不可用或分享端口已占用。');});
    server.on('error',()=>server.close());
    listener=server;bound=network;
    return 'http://'+address+':'+port;
  }
  return {
    store,
    close(){listener?.close();},
    async owner(route:keyof typeof deliveryRoutes,body?:Record<string,unknown>){
      if(route==='/api/assistant/delivery/shares'){
        const available=networks(),listening=!!listener?.listening;
        const networkChanged=listening&&!available.some(n=>n.address===bound?.address&&n.netmask===bound.netmask);
        return {networks:available.map(({name,address})=>({name,address})),reports:await store.list(),listener:listening,networkChanged};
      }
      if(!body)throw ownerInput();
      if(route==='/api/assistant/delivery/revoke'){
        if(!keys(body,['id'])||typeof body.id!=='string'||!/^(?:report|case):[a-z0-9-]{1,50}$/.test(body.id))throw ownerInput();
        await store.revoke(body.id);
        return {state:'revoked'};
      }
      if(route==='/api/assistant/delivery/resume'){
        if(!keys(body,['address']))throw ownerInput();
        return run(async()=>{
          if(!(await store.list()).some(item=>item.status==='active'))throw new DeliveryError(409,'没有有效分享需要恢复。');
          await listen(body.address);
          return {state:'listening'};
        });
      }
      if(!keys(body,['ref','digest','address'])||typeof body.digest!=='string'||!/^[a-f0-9]{64}$/.test(body.digest))throw ownerInput();
      let ref;
      try{ref=parseDeliveryRef(body.ref);}catch{throw ownerInput();}
      const snapshot=await store.verify(ref,body.digest);
      return run(async()=>{
        const base=await listen(body.address);
        const issued=await store.issue(snapshot);
        return {url:base+'/r#'+issued.token,entry:issued.entry};
      });
    },
  };
}
