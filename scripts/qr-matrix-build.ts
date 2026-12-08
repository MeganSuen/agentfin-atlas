import {createHash} from 'node:crypto';
import type {Plugin} from 'vite';

// Atlas renders the matrix as SVG. The two GIF-producing public methods otherwise
// keep the private encoder reachable in the CommonJS module.
const lockedSource = '18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780';

export function qrMatrixBuild(): Plugin {
  return {
    name: 'atlas-qr-matrix-build',
    apply: 'build',
    enforce: 'pre',
    transform(source, id) {
      if (!/\/node_modules\/qrcode-generator\/qrcode\.js$/.test(id)) return;
      if (createHash('sha256').update(source).digest('hex') !== lockedSource)
        this.error('二维码库源文件与锁定的 1.4.4 版本不一致，请重新复核矩阵构建。');
      const images = source.indexOf('    _this.createDataURL =');
      const escape = source.indexOf('    var escapeXml =', images);
      const encoder = source.indexOf('  var createDataURL =', escape);
      const end = source.indexOf('  // returns qrcode function.', encoder);
      return source.slice(0, images) + source.slice(escape, encoder) + source.slice(end);
    },
  };
}
