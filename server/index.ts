import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkflow } from './assistant-workflow';
import { createModelProvider, modelConfiguration } from './model-provider';
import { InputError } from '../src/assistant-contract';
import { createSimBank, WorkflowError } from './simbank';
import { record } from './atlas-tools';
import {createReportStore,DeliveryError} from './report-store';
import {createReportShare,deliveryRoutes} from './report-share';

import {localPort,loopback,ports,privateRunDirectory} from './local-config';

function respond(res: ServerResponse, status: number, data: object) {
  if (res.destroyed) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" });
  res.end(JSON.stringify(data));
}

async function input(req: IncomingMessage) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
    throw new WorkflowError('CONTENT_TYPE', 415, '接口只接受 JSON 请求。');
  const max = 16_384;
  if (Number(req.headers['content-length']) > max)
    throw new WorkflowError('REQUEST_LIMIT', 413, '请求超过本地接口容量。');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const value = Buffer.from(chunk);
    size += value.length;
    if (size > max) {
      req.resume();
      throw new WorkflowError('REQUEST_LIMIT', 413, '请求超过本地接口容量。');
    }
    parts.push(value);
  }
  try { return record(JSON.parse(Buffer.concat(parts).toString('utf8'))); }
  catch { throw new WorkflowError('INVALID_REQUEST',400,'请输入符合要求的经营任务。'); }
}

export function createAssistantServer(options: {
  bank?: ReturnType<typeof createSimBank>; model?: ReturnType<typeof createModelProvider>; recordDir?: string|null;
  delivery?: ReturnType<typeof createReportShare>|null;
} = {}) {
  const run = privateRunDirectory();
  const bank = options.bank ?? createSimBank();
  const model = options.model ?? createModelProvider(modelConfiguration());
  const generate = createWorkflow(bank, model, {recordDir:options.recordDir === undefined && run ? join(run,'audit') : options.recordDir});
  const delivery=options.delivery===undefined?(options.recordDir===null?null:createReportShare({
    store:run?createReportStore(join(run,'delivery')):undefined,
    port:localPort('ATLAS_SHARE_PORT',ports.share),
  })):options.delivery;
  let active = false;
  let health: ReturnType<typeof bank.inspect> | null = null;
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 7_000, maxHeaderSize: 8_192 }, async (req, res) => {
    let locked = false, streaming = false;
    const controller = new AbortController();
    res.on('close',()=>{if(!res.writableEnded)controller.abort();});
    const send=(status:number,result:object)=>{
      if(streaming){if(!res.destroyed)res.end(JSON.stringify({kind:'result',result})+'\n');}
      else respond(res,status,result);
    };
    try {
      const address = server.address();
      const host = address && typeof address !== 'string' ? '127.0.0.1:' + address.port : null;
      const origin = req.headers.origin;
      if (!host || req.headers.host !== host || req.socket.remoteAddress !== '127.0.0.1' ||
          (origin !== undefined && origin !== 'http://' + host) ||
          ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'] ?? ''))
        throw new WorkflowError('LOCAL_ORIGIN_ONLY', 403, '只接受同源本机请求。');
      const route=req.url??'';
      if(Object.hasOwn(deliveryRoutes,route)){
        if(req.headers['x-atlas-local']!=='1')throw new DeliveryError(403,'分享控制仅接受本机同源操作。');
        const deliveryRoute=route as keyof typeof deliveryRoutes;
        if(req.method!==deliveryRoutes[deliveryRoute])throw new DeliveryError(405,'请求方法不适用。');
        if(!delivery)throw new DeliveryError(503,'本机分享服务暂不可用。');
        const body=req.method==='POST'?await input(req):undefined;
        send(200,await delivery.owner(deliveryRoute,body));
        return;
      }
      if (!['/health', '/api/assistant/report', '/api/assistant/model-audit'].includes(req.url ?? ''))
        throw new WorkflowError('ROUTE_NOT_FOUND', 404, '接口不存在。');
      if (req.url === '/health' && req.method === 'GET') {
        try {
          health ??= bank.inspect().finally(() => { health = null; });
          const { identity } = await health;
          respond(res, 200, { state: 'ready', knowledge: identity, modelConfigured: model.configured, model: model.model });
        } catch (error) {
          respond(res, 503, { state: 'unavailable', code: error instanceof WorkflowError ? error.code : 'KB_UNAVAILABLE',
            modelConfigured: model.configured, model: model.model });
        }
        return;
      }
      if (req.headers['x-atlas-local'] !== '1') throw new WorkflowError('LOCAL_HEADER_REQUIRED', 403, '本机业务接口需要指定请求头。');
      if (req.url === '/api/assistant/model-audit' && req.method === 'GET') {
        respond(res, 200, { attempts: model.attempts() });
        return;
      }
      if (req.url !== '/api/assistant/report' || req.method !== 'POST')
        throw new WorkflowError('METHOD', 405, '请求方法不适用。');
      if (active) throw new WorkflowError('WORKFLOW_BUSY', 429, '本机已有报告正在生成。');
      active = locked = true;
      const body = await input(req);
      const stream = req.headers.accept === 'application/x-ndjson';
      const value = await generate(body,controller.signal,stage=>{
        if(!stream||res.destroyed)return;
        if(!streaming){
          streaming=true;
          res.writeHead(200,{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store',
            'x-content-type-options':'nosniff'});
        }
        res.write(JSON.stringify({kind:'stage',stage})+'\n');
      });
      if(value.state==='completed'&&delivery){
        controller.signal.throwIfAborted();
        try{
          value.delivery=await delivery.store.complete(value.reportId,value.report,controller.signal);
        }catch{ /* The existing report remains available if local delivery storage is unavailable. */ }
        controller.signal.throwIfAborted();
      }
      send(value.state==='needs_selection'?409:200,value);
    } catch (error) {
      if(controller.signal.aborted){send(499,{state:'cancelled',code:'CANCELLED',stage:'request',message:'已取消本次生成。'});return;}
      if(error instanceof InputError){send(400,{state:'invalid_input',field:error.field,code:'INVALID_INPUT',message:error.message});return;}
      if(error instanceof DeliveryError){send(error.status,{state:'failed',code:'REPORT_DELIVERY',message:error.message});return;}
      const safe = error instanceof WorkflowError ? error : new WorkflowError('WORKFLOW_FAILED', 500, '本次报告未能完成。', 'workflow');
      send(safe.status, { state: 'failed', code: safe.code, stage: safe.stage, message: safe.message });
    } finally {
      if (locked) active = false;
    }
  });
  server.on('close',()=>delivery?.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const port = localPort('ATLAS_ASSISTANT_PORT',ports.assistant);
    const server = createAssistantServer();
    server.on('error', (error: NodeJS.ErrnoException) => {
      console.error(error.code === 'EADDRINUSE' ? '本地业务端口已被占用。' : '本地业务服务启动失败。');
      process.exitCode = 1;
    });
    server.listen(port, loopback, () => console.log('本地客户经营服务已启动于 127.0.0.1:' + port));
  } catch (error) {
    console.error(error instanceof Error ? error.message : '本地业务配置无效。');
    process.exitCode = 1;
  }
}
