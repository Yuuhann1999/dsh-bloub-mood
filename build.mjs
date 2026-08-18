// build.mjs — 把 assets/ 下的 40 个动画 SVG（8形状×5表情，全部 encre 墨色）
// 内嵌进 lib/client.js（单文件自包含插件）。颜色在运行时字符串替换实现换色。
// 用法: node build.mjs
// 素材文件名: <shape>-<mood>.svg（由 gen-all.mjs 从 bloub 网站程序化导出）
// 注意：仓库中同时提交 lib/client.js（生成物），GitHub 安装方无需自行构建。

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)));
const assetsDir = join(root, 'assets');
const templatePath = join(root, 'client-template.js');
const outPath = join(root, 'lib', 'client.js');

const template = readFileSync(templatePath, 'utf-8');

/** 形状 id（bloub 官方） */
const SHAPES = ['cercle', 'galet', 'squircle', 'capsule', 'triangle', 'hexagone', 'nuage', 'goutte'];

/** mood → 素材文件名后缀（表情映射固定，不开放配置） */
const MOODS = {
  idle: 'neutre',
  running: 'attentif',
  interaction: 'curieux',
  completed: 'fier',
  sleepy: 'somnolent',
};

const shapeEntries = [];
let missing = 0;
for (const shape of SHAPES) {
  const moodEntries = [];
  for (const mood of Object.keys(MOODS)) {
    const p = join(assetsDir, `${shape}-${mood}.svg`);
    if (!existsSync(p)) { missing++; moodEntries.push('null'); continue; }
    let text = readFileSync(p, 'utf-8').trim();
    if (!(text.startsWith('<svg') || text.startsWith('<?xml'))) {
      console.warn(`⚠ ${shape}-${mood}.svg 不像 SVG，已置空`);
      missing++;
      moodEntries.push('null');
      continue;
    }
    // jsdom XMLSerializer 会在根元素重复 xmlns 声明（合法 XML 但 <img> 解析裂图），
    // 只保留第一个
    text = text.replace(/(<svg\b[^>]*?) xmlns="http:\/\/www\.w3\.org\/2000\/svg"([^>]* xmlns="http:\/\/www\.w3\.org\/2000\/svg")/, '$1$2');
    moodEntries.push(JSON.stringify(text));
  }
  shapeEntries.push(`\t\t${JSON.stringify(shape)}: {\n\t\t\t${Object.keys(MOODS).map((m, i) => `${JSON.stringify(m)}: ${moodEntries[i]}`).join(',\n\t\t\t')}\n\t\t}`);
}

if (missing > 0) console.warn(`缺少 ${missing} 个素材（空值组合运行时回退 cercle）`);

const assetsLiteral = `{\n${shapeEntries.join(',\n')}\n\t}`;
let out = template.replace('/*__ASSETS__*/ {}', `/*__ASSETS__*/ ${assetsLiteral}`);

// 剧本帧数据注入（lib/script-frames.js 的 SCRIPTS 对象字面量）
const framesPath = join(root, 'lib', 'script-frames.js');
if (existsSync(framesPath)) {
  const framesSrc = readFileSync(framesPath, 'utf-8');
  const m = framesSrc.match(/var SCRIPTS = (\{[\s\S]*\});\s*$/);
  if (m) {
    out = out.replace('/*__SCRIPTS__*/ {}', `/*__SCRIPTS__*/ ${m[1]}`);
    console.log(`✓ 剧本帧数据已注入 (${(m[1].length / 1024).toFixed(0)} KB)`);
  } else {
    console.warn('⚠ script-frames.js 里未找到 SCRIPTS 字面量');
  }
} else {
  console.warn('⚠ 无 lib/script-frames.js —— 剧本轨道禁用（单表情回退）');
}
writeFileSync(outPath, out);

const totalKB = (shapeEntries.join('').length / 1024).toFixed(0);
console.log(`✓ lib/client.js 已生成（8 形状 × 5 表情素材内嵌，共 ${totalKB} KB）`);
if (missing >= 40) process.exit(2);
