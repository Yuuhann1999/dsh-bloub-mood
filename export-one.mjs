// export-one.mjs — 在 jsdom 里驱动 bloub 网站导出"SVG 动图"
// 用法: node export-one.mjs <shape> <expression> <输出文件>
// 原理: 预置 localStorage(forme/expression) → 拦截 URL.createObjectURL 捕获 Blob
//       → 点击导出下拉里的 "Télécharger l'animation SVG" → 等待 Blob 落地

import { JSDOM } from 'jsdom';
import { readFileSync, writeFileSync } from 'fs';

const shape = process.argv[2] || 'cercle';
const expression = process.argv[3] || 'neutre';
const outFile = process.argv[4] || `/tmp/bloub-run/test-${shape}-${expression}.svg`;

const html = readFileSync('/tmp/bloub.html', 'utf-8');
const js = readFileSync('/tmp/bloub.js', 'utf-8');

const dom = new JSDOM(html.replace('<script type="module" crossorigin src="/assets/index-CLadlNyn.js"></script>', ''), {
  url: 'https://bloub.vercel.app/#etat=neutre&stop',
  runScripts: 'outside-only',
  pretendToBeVisual: false,
});
const { window } = dom;

// ---- stubs（与 extract.mjs 相同的成功配方）----
window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.performance.getEntriesByType = () => [{ type: 'navigate' }];
window.performance.mark = window.performance.mark || (() => {});
window.performance.measure = window.performance.measure || (() => {});
window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
let frame = 0;
window.requestAnimationFrame = (cb) => { if (frame++ < 4000) return setTimeout(() => cb(window.performance.now()), 4); return 0; };
window.cancelAnimationFrame = (id) => clearTimeout(id);

// ---- 关键拦截：捕获导出的 Blob ----
let capturedBlob = null;
const RealBlob = window.Blob;
window.Blob = class extends RealBlob {
  constructor(parts, opts) {
    super(parts, opts);
    if (opts && String(opts.type).includes('svg')) {
      capturedBlob = this;
    }
  }
};
window.URL.createObjectURL = () => 'blob:captured';
window.URL.revokeObjectURL = () => {};

// ---- 预置 localStorage：形状 + 表情 + 颜色 ----
window.localStorage.setItem('bloub:forme', shape);
window.localStorage.setItem('bloub:expression', expression);
window.localStorage.setItem('bloub:couleur', 'encre');

// ---- 执行 bundle ----
let code = js.replace(/export\{[^}]*\};?\s*$/, '');
code = `var __im={resolve:undefined,url:'x.js'};` + code.replaceAll('import.meta', '__im');
window.eval(code);

// ---- 等待挂载 → 打开导出下拉 → 点 SVG 动图 ----
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await sleep(1200);

const doc = window.document;
// 找导出下拉按钮（aria-haspopup 或 aria-expanded 的按钮，在 barre-export 里）
const buttons = [...doc.querySelectorAll('button')];
const moreBtn = buttons.find(b => b.getAttribute('aria-haspopup') === 'true');
if (!moreBtn) { console.error('未找到导出下拉按钮'); process.exit(1); }
moreBtn.click();
await sleep(300);
// 下拉菜单里的 SVG 动图按钮（法文/中文/英文都匹配）
const menuBtns = [...doc.querySelectorAll('button')];
const animeBtn = menuBtns.find(b => /animation SVG|SVG 动图|animated SVG/i.test(b.textContent || ''));
if (!animeBtn) { console.error('未找到 SVG 动图按钮, 菜单文本:', menuBtns.slice(-8).map(b => b.textContent.trim()).join(' | ')); process.exit(1); }
console.log(`点击导出: ${animeBtn.textContent.trim()} (shape=${shape}, expression=${expression})`);
animeBtn.click();

// 等待导出完成（90帧渲染）
for (let i = 0; i < 120 && !capturedBlob; i++) await sleep(200);
if (!capturedBlob) { console.error('超时未捕获 Blob'); process.exit(1); }

const text = await capturedBlob.text();
writeFileSync(outFile, text);
console.log(`✓ 已导出 ${outFile} (${text.length} bytes, keyframes: ${(text.match(/@keyframes/g)||[]).length}, fill #0a0a0c: ${text.includes('#0a0a0c')})`);
process.exit(0);
