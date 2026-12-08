import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const loopback = '127.0.0.1';
export const ports = {dev:5196, preview:5197, assistant:5198, share:5199} as const;

export function localPort(name: string, fallback: number): number {
  const raw = process.env[name] ?? String(fallback);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1024 || value > 65535)
    throw new Error(`${name} 须为 1024 至 65535 的端口号。`);
  return value;
}

const root = fileURLToPath(new URL('../', import.meta.url));

export function privateRunDirectory() {
  const id = process.env.ATLAS_RUN_ID;
  if (id === undefined) return undefined;
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id))
    throw new Error('ATLAS_RUN_ID 须为 1 至 64 字符的字母、数字、连字符或下划线标识。');
  const tmp = join(root,'tmp');
  const runs = join(tmp,'atlas-runs');
  const run = join(runs,id);
  for (const directory of [tmp,runs,run,join(run,'audit'),join(run,'delivery')]) {
    const entry = lstatSync(directory, {throwIfNoEntry:false});
    if (entry && (!entry.isDirectory() || entry.isSymbolicLink()))
      throw new Error('Atlas 私有运行目录须为项目内的真实目录。');
  }
  return run;
}
