// build.mjs — v2.0 构建：128 全量表情 SVG + 40 引擎原生剧本 GIF
// EMBEDDED[shape][expression] = 单表情 SVG（眨眼，手动点击/回退用）
// SCRIPT_GIFS[shape][mood] = base64 引擎原生 GIF（自动状态剧本，主轨道）
// GIF 用 data:image/gif base64 内嵌

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)));
const exprDir = join(root, 'assets-expressions');
const gifDir = join(root, 'assets-scripts');
const templatePath = join(root, 'client-template.js');
const outPath = join(root, 'lib', 'client.js');

const template = readFileSync(templatePath, 'utf-8');

const SHAPES = ['cercle', 'galet', 'squircle', 'capsule', 'triangle', 'hexagone', 'nuage', 'goutte'];
const EXPRESSIONS = ['neutre', 'attentif', 'surpris', 'excite', 'heureux', 'hilare', 'colere', 'triste', 'effraye', 'mefiant', 'confus', 'curieux', 'fier', 'timide', 'blase', 'somnolent'];
const MOODS = ['idle', 'running', 'interaction', 'completed', 'sleepy'];

// ===== 1. 表情 SVG =====
const shapeEntries = [];
let missing = 0;
for (const shape of SHAPES) {
  const exprEntries = [];
  for (const expr of EXPRESSIONS) {
    const p = join(exprDir, `${shape}-${expr}.svg`);
    if (!existsSync(p)) { missing++; exprEntries.push('null'); continue; }
    let text = readFileSync(p, 'utf-8').trim();
    if (!(text.startsWith('<svg') || text.startsWith('<?xml'))) { missing++; exprEntries.push('null'); continue; }
    text = text.replace(/(<svg\b[^>]*?) xmlns="http:\/\/www\.w3\.org\/2000\/svg"([^>]* xmlns="http:\/\/www\.w3\.org\/2000\/svg")/, '$1$2');
    exprEntries.push(JSON.stringify(text));
  }
  const pairs = EXPRESSIONS.map((e, i) => `\t\t\t${JSON.stringify(e)}: ${exprEntries[i]}`).join(',\n');
  shapeEntries.push(`\t\t${JSON.stringify(shape)}: {\n${pairs}\n\t\t}`);
}
if (missing > 0) console.warn(`缺 ${missing} 表情（回退 neutre）`);
const assetsLiteral = `{\n${shapeEntries.join(',\n')}\n\t}`;
let out = template.replace('/*__ASSETS__*/ {}', `/*__ASSETS__*/ ${assetsLiteral}`);
console.log(`✓ 表情 SVG: ${128 - missing}/128`);

// ===== 2. 剧本 GIF（base64） =====
const gifEntries = [];
let gifOk = 0;
for (const shape of SHAPES) {
  const moods = [];
  for (const mood of MOODS) {
    const p = join(gifDir, `${shape}-${mood}.gif`);
    if (!existsSync(p)) { moods.push(null); continue; }
    const b64 = readFileSync(p).toString('base64');
    moods.push(JSON.stringify('data:image/gif;base64,' + b64));
    gifOk++;
  }
  const pairs = MOODS.map((m, i) => `\t\t\t${JSON.stringify(m)}: ${moods[i] === null ? 'null' : moods[i]}`).join(',\n');
  gifEntries.push(`\t\t${JSON.stringify(shape)}: {\n${pairs}\n\t\t}`);
}
const gifLiteral = `{\n${gifEntries.join(',\n')}\n\t}`;
out = out.replace('/*__SCRIPT_GIFS__*/ {}', `/*__SCRIPT_GIFS__*/ ${gifLiteral}`);
console.log(`✓ 剧本 GIF: ${gifOk}/40`);

writeFileSync(outPath, out);
console.log(`✓ lib/client.js (${(out.length / 1024 / 1024).toFixed(1)} MB)`);
if (missing >= 128 && gifOk === 0) process.exit(2);
