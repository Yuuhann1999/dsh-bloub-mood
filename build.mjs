// build.mjs — 全量表情内嵌构建
// EMBEDDED[shape][expression] = 完整单表情 SVG（16 表情 × 8 形状 = 128 个，含原生 180 帧眨眼）
// mood → 表情名映射: idle→neutre, running→attentif, interaction→curieux, completed→fier, sleepy→somnolent
// 剧本轨道: SCRIPTS 帧数据注入, 壳 = EMBEDDED[shape].neutre
// 素材源: assets-expressions/<shape>-<expr>.svg (gen-expressions.mjs 生成)

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)));
const exprDir = join(root, 'assets-expressions');
const templatePath = join(root, 'client-template.js');
const outPath = join(root, 'lib', 'client.js');

const template = readFileSync(templatePath, 'utf-8');

const SHAPES = ['cercle', 'galet', 'squircle', 'capsule', 'triangle', 'hexagone', 'nuage', 'goutte'];
const EXPRESSIONS = ['neutre', 'attentif', 'surpris', 'excite', 'heureux', 'hilare', 'colere', 'triste', 'effraye', 'mefiant', 'confus', 'curieux', 'fier', 'timide', 'blase', 'somnolent'];

const shapeEntries = [];
let missing = 0;
for (const shape of SHAPES) {
  const exprEntries = [];
  for (const expr of EXPRESSIONS) {
    const p = join(exprDir, `${shape}-${expr}.svg`);
    if (!existsSync(p)) { missing++; exprEntries.push('null'); continue; }
    let text = readFileSync(p, 'utf-8').trim();
    if (!(text.startsWith('<svg') || text.startsWith('<?xml'))) { missing++; exprEntries.push('null'); continue; }
    // 清洗重复 xmlns（jsdom XMLSerializer 产物会导致 <img> 裂图）
    text = text.replace(/(<svg\b[^>]*?) xmlns="http:\/\/www\.w3\.org\/2000\/svg"([^>]* xmlns="http:\/\/www\.w3\.org\/2000\/svg")/, '$1$2');
    exprEntries.push(JSON.stringify(text));
  }
  const pairs = EXPRESSIONS.map((e, i) => `\t\t\t${JSON.stringify(e)}: ${exprEntries[i]}`).join(',\n');
  shapeEntries.push(`\t\t${JSON.stringify(shape)}: {\n${pairs}\n\t\t}`);
}

if (missing > 0) console.warn(`缺少 ${missing} 个表情素材（null 项运行时回退 neutre）`);

const assetsLiteral = `{\n${shapeEntries.join(',\n')}\n\t}`;
let out = template.replace('/*__ASSETS__*/ {}', `/*__ASSETS__*/ ${assetsLiteral}`);

// 剧本帧数据注入
const framesPath = join(root, 'lib', 'script-frames.js');
if (existsSync(framesPath)) {
  const framesSrc = readFileSync(framesPath, 'utf-8');
  const m = framesSrc.match(/var SCRIPTS = (\{[\s\S]*\});\s*$/);
  if (m) {
    out = out.replace('/*__SCRIPTS__*/ {}', `/*__SCRIPTS__*/ ${m[1]}`);
    console.log(`✓ 剧本帧数据 (${(m[1].length / 1024).toFixed(0)} KB)`);
  }
}

writeFileSync(outPath, out);
console.log(`✓ lib/client.js (${(out.length / 1024 / 1024).toFixed(1)} MB, 128 表情全量, 缺 ${missing})`);
if (missing >= 128) process.exit(2);
