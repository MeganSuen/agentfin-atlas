import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';
import {assistantProxy} from './scripts/assistant-proxy';
import {qrMatrixBuild} from './scripts/qr-matrix-build';
import {localPort,loopback,ports} from './server/local-config';

export default defineConfig(({command,mode,isPreview}) => {
  const localBuild = mode === 'atlas-local';
  const dev = command === 'serve' && !isPreview;
  const front = localPort('ATLAS_FRONTEND_PORT',dev ? ports.dev : ports.preview);
  const back = localPort('ATLAS_ASSISTANT_PORT',ports.assistant);
  const share = localPort('ATLAS_SHARE_PORT',ports.share);
  if (new Set([front,back,share]).size !== 3)
    throw new Error('前端、助手及分享必须使用不同端口。');
  return {
    base: './',
    envDir: false,
    publicDir: false,
    define: {
      'import.meta.env.VITE_ATLAS_ASSISTANT_ORIGIN': JSON.stringify(`http://${loopback}:${front}`),
      'import.meta.env.VITE_ATLAS_LOCAL_BUILD': JSON.stringify(localBuild ? '1' : '0'),
    },
    plugins: [qrMatrixBuild(),viteSingleFile(),assistantProxy({front,back,preview:localBuild})],
    server: {host:loopback,port:front,strictPort:true},
    preview: {host:loopback,port:front,strictPort:true},
    build: {outDir:'dist',target:'es2020',sourcemap:false,assetsInlineLimit:10000000},
  };
});
