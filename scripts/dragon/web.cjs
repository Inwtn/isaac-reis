// What the page downloads, made from what the other scripts wrote: node scripts/dragon/web.cjs (build.py runs it last).
//   print.webp, dragon.webp   -> print-phone.webp, dragon-phone.webp   half the size, for phones
//   map.png, aux-map.png      -> map.webp, aux-map.webp                the same numbers, lossless
//   plate.jpg                 -> plate.webp                            only what the dragon hides; the rest is never shown, so it is left flat
// and lib/heroFiles.ts, whose version (a hash of all the files) goes in every address: they can be cached for good.
const sharp = require('sharp'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = path.resolve(__dirname, '../../public/hero'), at = (f) => path.join(dir, f);
const lossy = { quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true };
(async () => {
  const half = async (a, b) => { const { width } = await sharp(at(a)).metadata(); await sharp(at(a)).resize(width / 2).webp(lossy).toFile(at(b)); };
  const plate = async () => {
    const p = await sharp(at('plate.jpg')).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = p.info, m = await sharp(at('map.png')).extractChannel(0).raw().toBuffer(), R = 6;
    const pass = (src, step, n, line, m) => { const o = Buffer.alloc(w * h); for (let l = 0; l < m; l++) for (let i = 0; i < n; i++) for (let k = Math.max(0, i - R); k <= Math.min(n - 1, i + R); k++) if (src[l * line + k * step]) { o[l * line + i * step] = 1; break; } return o; };
    const near = pass(pass(m, 1, w, w, h), w, h, 1, w); let sum = [0, 0, 0], n = 0; for (let i = 0; i < w * h; i++) if (near[i]) { n++; for (let c = 0; c < 3; c++) sum[c] += p.data[i * 3 + c]; }
    for (let i = 0; i < w * h; i++) if (!near[i]) for (let c = 0; c < 3; c++) p.data[i * 3 + c] = sum[c] / n;
    await sharp(p.data, { raw: { width: w, height: h, channels: 3 } }).webp({ ...lossy, quality: 88 }).toFile(at('plate.webp'));
  };
  await Promise.all([half('print.webp', 'print-phone.webp'), half('dragon.webp', 'dragon-phone.webp'), plate(), ...['map', 'aux-map'].map((f) => sharp(at(f + '.png')).webp({ lossless: true, effort: 6 }).toFile(at(f + '.webp')))]);
  const files = ['print.webp', 'print-phone.webp', 'plate.webp', 'map.webp', 'aux-map.webp', 'dragon.webp', 'dragon-phone.webp', 'dragon.bin'], hash = crypto.createHash('sha256'); files.forEach((f) => hash.update(fs.readFileSync(at(f))));
  const v = hash.digest('hex').slice(0, 10), out = path.resolve(__dirname, '../../lib/heroFiles.ts');
  fs.writeFileSync(out, fs.readFileSync(out, 'utf8').replace(/VERSION = '[^']*'/, `VERSION = '${v}'`));
  files.forEach((f) => console.log(f.padEnd(20), Math.round(fs.statSync(at(f)).size / 1024) + ' KB')); console.log('version', v);
})();
