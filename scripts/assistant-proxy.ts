import { realpathSync } from 'node:fs';
import { request } from 'node:http';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { normalizePath } from 'vite';
import type { Connect, Plugin } from 'vite';
import {loopback as upstreamHost,ports} from '../server/local-config';

const privateDirectories = ['.git','tmp','.local'];
const secretNames = /^(?:\.env(?:\.|$))|\.(?:crt|pem|key)$/i;

function blockedPath(root: string, file: string): boolean {
  const inside = relative(root,file);
  const parts = inside.split(sep);
  return isAbsolute(inside) || parts[0] === '..' ||
    privateDirectories.includes(parts[0].toLowerCase()) ||
    parts.some(part => part.toLowerCase() === '.git' || secretNames.test(part));
}

function protectFiles(root: string, served: string = root): Connect.NextHandleFunction {
  const realRoot = realpathSync(root);
  return (req,res,next) => {
    const raw = (req.url ?? '/').split(/[?#]/,1)[0];
    try {
      const path = decodeURIComponent(raw);
      if (!path.startsWith('/') || path.includes('\\') || path.includes('\0') ||
          /%[a-f0-9]{2}/i.test(path) || path.split('/').includes('..'))
        throw new Error('invalid path');
      const fsPath = path.startsWith('/@fs/') ? path.slice(4).replace(/^\/(?=[a-z]:\/)/i,'') : null;
      const file = fsPath ?? resolve(served,'.'+path);
      if (blockedPath(root,file) || (served !== root && blockedPath(root,resolve(root,'.'+path)))) throw new Error('private path');
      try {
        if (blockedPath(realRoot,realpathSync(file))) throw new Error('private target');
      } catch (error) {
        if (!['ENOENT','ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      }
    } catch {
      res.writeHead(403,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'});
      res.end('此本机路径不可访问。');
      return;
    }
    next();
  };
}
const allowed = new Map([['/api/assistant/health', { path: '/health', method: 'GET' }],
  ['/api/assistant/report', { path: '/api/assistant/report', method: 'POST' }],
  ...(['shares','create','revoke','resume'] as const).map(action=>{
    const path='/api/assistant/delivery/'+action;
    return [path,{path,method:action==='shares'?'GET':'POST'}] as const;
  })]);

export function assistantProxy({front=ports.dev,back=ports.assistant,preview=false}: {
  front?:number;back?:number;preview?:boolean;
}={}): Plugin {
  const browserHost = upstreamHost+':'+front;
  const browserOrigin = 'http://' + browserHost;
  function checkListener(host: string | boolean | undefined, port: number | undefined) {
    if (host !== upstreamHost || port !== front)
      throw new Error('本机页面必须监听 127.0.0.1，请用 ATLAS_FRONTEND_PORT 设置与代理一致的端口。');
  }
  const proxy: Connect.NextHandleFunction = (incoming, result, next) => {
    const url = incoming.url ?? '';
    if (!url.startsWith('/api/assistant')) return next();
    const send = (status: number, code: string, message: string) => {
      if (result.headersSent || result.destroyed) return;
      result.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      result.end(JSON.stringify({ state: 'failed', code, message }));
    };
    const route = allowed.get(url);
    const origin = incoming.headers.origin;
    const fetchSite = incoming.headers['sec-fetch-site'];
    if (incoming.socket.remoteAddress !== upstreamHost || incoming.headers.host !== browserHost ||
        (origin !== undefined && origin !== browserOrigin) ||
        (fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none'))
      return send(403, 'LOCAL_ORIGIN_ONLY', '只接受本机页面同源请求。');
    if (!route) return send(404, 'ROUTE_NOT_FOUND', '本机页面没有此接口。');
    if (incoming.method !== route.method) return send(405, 'METHOD', '请求方法不适用。');
    if (url.startsWith('/api/assistant/delivery/')&&incoming.headers['x-atlas-local']!=='1')
      return send(403,'LOCAL_HEADER_REQUIRED','分享控制仅接受本机同源操作。');
    if (route.method === 'POST' && (incoming.headers['x-atlas-local'] !== '1' ||
        !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(incoming.headers['content-type'] ?? '')))
      return send(403, 'LOCAL_HEADER_REQUIRED', '本机报告请求格式不符合要求。');
    const max = 16_384;
    const length = incoming.headers['content-length'];
    if (length && Number(length) > max) return send(413, 'REQUEST_LIMIT', '报告请求超过容量。');
    let size = 0;
    const backend = request({ hostname: upstreamHost, port: back, path: route.path, method: route.method,
      timeout: 155_000, headers: {
        'x-atlas-local': '1',
        ...(incoming.headers.accept==='application/x-ndjson'?{accept:'application/x-ndjson'}:{}),
        ...(route.method === 'POST' ? { 'content-type': 'application/json', ...(length ? { 'content-length': length } : {}) } : {}),
      },
    }, response => {
      if (result.destroyed) { response.resume(); return; }
      result.writeHead(response.statusCode ?? 502, { 'content-type': response.headers['content-type']==='application/x-ndjson; charset=utf-8'
          ?'application/x-ndjson; charset=utf-8':'application/json; charset=utf-8',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.on('error', () => result.destroy());
      response.pipe(result);
    });
    backend.on('timeout', () => { send(504, 'SERVICE_TIMEOUT', '本机经营服务响应超时。'); backend.destroy(); });
    backend.on('error', () => send(503, 'SERVICE_UNAVAILABLE', '本机经营服务未启动或无法访问。'));
    result.on('close', () => { if (!result.writableEnded) backend.destroy(); });
    incoming.on('aborted', () => backend.destroy());
    incoming.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > max) { incoming.unpipe(backend); send(413, 'REQUEST_LIMIT', '报告请求超过容量。'); backend.destroy(); }
    });
    incoming.pipe(backend);
  };
  return {
    name: 'atlas-local-assistant',
    apply: 'serve',
    config(config) {
      const root = normalizePath(resolve(config.root ?? '.')).replace(/[!*?()[\]{}]/g,'\\$&');
      return {server:{fs:{deny:[
        '.env','.env.*','*.{crt,pem,key}','**/.git/**',
        ...privateDirectories.flatMap(dir => [root+'/'+dir,root+'/'+dir+'/**']),
      ]}}};
    },
    configureServer(server) {
      checkListener(server.config.server.host,server.config.server.port);
      server.middlewares.use(protectFiles(server.config.root));
      server.middlewares.use(proxy);
    },
    configurePreviewServer(server) {
      checkListener(server.config.preview.host,server.config.preview.port);
      server.middlewares.use(protectFiles(server.config.root,resolve(server.config.root,server.config.build.outDir)));
      if (preview) server.middlewares.use(proxy);
    },
  };
}
