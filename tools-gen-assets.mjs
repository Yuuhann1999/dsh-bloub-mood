// gen-all.mjs — 批量导出 8 形状 × 5 表情 = 40 个动画 SVG
// 用法: node gen-all.mjs [输出目录]
// 逐组合 spin 一个 jsdom 实例（稳定但慢，~4s/个，共约3分钟）

import { JSDOM } from 'jsdom';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const OUT = process.argv[2] || '/tmp/bloub-run/all-assets';
mkdirSync(OUT, { recursive: true });

const SHAPES = ['cercle', 'galet', 'squircle', 'capsule', 'triangle', 'hexagone', 'nuage', 'goutte'];
const MOOD_EXPR = {
  idle: 'neutre',
  running: 'attentif',
  interaction: 'curieux',
  completed: 'fier',
  sleepy: 'somnolent',
};

const html = readFileSync('/tmp/bloub.html', 'utf-8');
const js = readFileSync('/tmp/bloub.js', 'utf-8');

async function exportOne(shape, mood) {
  const expression = MOOD_EXPR[mood];
  const dom = new JSDOM(html.replace('<script type="module" crossorigin src="/assets/index-CLadlNyn.js"></script>', ''), {
    url: 'https://bloub.vercel.app/',
    runScripts: 'outside-only',
    pretendToBeVisual: false,
  });
  const { window } = dom;
  window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  window.performance.getEntriesByType = () => [{ type: 'navigate' }];
  window.performance.mark = window.performance.mark || (() => {});
  window.performance.measure = window.performance.measure || (() => {});
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  let frame = 0;
  window.requestAnimationFrame = (cb) => { if (frame++ < 4000) return setTimeout(() => cb(window.performance.now()), 4); return 0; };
  window.cancelAnimationFrame = (id) => clearTimeout(id);

  let capturedBlob = null;
  const RealBlob = window.Blob;
  window.Blob = class extends RealBlob {
    constructor(parts, opts) {
      super(parts, opts);
      if (opts && String(opts.type).includes('svg')) capturedBlob = this;
    }
  };
  window.URL.createObjectURL = () => 'blob:captured';
  window.URL.revokeObjectURL = () => {};

  window.localStorage.setItem('bloub:forme', shape);
  window.localStorage.setItem('bloub:expression', expression);
  window.localStorage.setItem('bloub:couleur', 'encre');

  let code = js.replace(/export\{[^}]*\};?\s*$/, '');
  code = `var __im={resolve:undefined,url:'x.js'};` + code.replaceAll('import.meta', '__im');
  window.eval(code);

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  await sleep(1100);
  const doc = window.document;
  const moreBtn = [...doc.querySelectorAll('button')].find(b => b.getAttribute('aria-haspopup') === 'true');
  if (!moreBtn) throw new Error('no export dropdown');
  moreBtn.click();
  await sleep(250);
  const animeBtn = [...doc.querySelectorAll('button')].find(b => /animation SVG|SVG 动图|animated SVG/i.test(b.textContent || ''));
  if (!animeBtn) throw new Error('no anime button');
  animeBtn.click();
  for (let i = 0; i < 150 && !capturedBlob; i++) await sleep(200);
  if (!capturedBlob) throw new Error('blob timeout');
  const text = await capturedBlob.text();
  window.close();
  return text;
}

let ok = 0, fail = [];
for (const shape of SHAPES) {
  for (const mood of Object.keys(MOOD_EXPR)) {
    const file = `${OUT}/${shape}-${mood}.svg`;
    if (existsSync(file)) { ok++; continue; } // 断点续跑
    try {
      const text = await exportOne(shape, mood);
      if (!text.includes('@keyframes')) throw new Error('no keyframes');
      writeFileSync(file, text);
      ok++;
      console.log(`✓ ${shape}-${mood} (${text.length}B)`);
    } catch (e) {
      fail.push(`${shape}-${mood}: ${e.message}`);
      console.error(`✗ ${shape}-${mood}: ${e.message}`);
    }
  }
}
console.log(`\n完成 ${ok}/40，失败: ${fail.length ? fail.join('; ') : '无'}`);
process.exit(fail.length ? 1 : 0);
