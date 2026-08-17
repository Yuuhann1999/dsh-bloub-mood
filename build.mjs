// build.mjs — 把 assets/ 下的 SVG 动图内嵌进 lib/client.js（单文件自包含插件）
// 用法: node build.mjs
// 模板: client-template.js（占位符 /*__ASSETS__*/ 被替换为素材对象字面量）
// 注意：仓库中同时提交 lib/client.js（生成物），GitHub 安装方无需自行构建。

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)));
const assetsDir = join(root, 'assets');
const templatePath = join(root, 'client-template.js');
const outPath = join(root, 'lib', 'client.js');

const template = readFileSync(templatePath, 'utf-8');

/** 状态键 → 素材文件名（与 README 的下载清单一致） */
const ASSET_MAP = {
  idle: 'idle.svg',            // 平静 neutre
  running: 'thinking.svg',     // 专注 attentif
  interaction: 'curious.svg',  // 好奇 curieux
  completed: 'proud.svg',      // 得意 fier
  sleepy: 'sleepy.svg',        // 困倦 somnolent
};

if (!existsSync(assetsDir)) {
  console.error('✗ 缺少 assets/ 目录');
  process.exit(1);
}

const entries = [];
let ok = 0;
for (const [key, file] of Object.entries(ASSET_MAP)) {
  const p = join(assetsDir, file);
  if (!existsSync(p)) {
    entries.push(`\t\t${key}: null`);
    console.warn(`⚠ 缺少 assets/${file}（状态 "${key}" 将回退 idle）`);
    continue;
  }
  const text = readFileSync(p, 'utf-8').trim();
  if (!(text.startsWith('<svg') || text.startsWith('<?xml'))) {
    console.warn(`⚠ ${file} 不像 SVG（开头: ${text.slice(0, 30)}），已跳过`);
    entries.push(`\t\t${key}: null`);
    continue;
  }
  entries.push(`\t\t${key}: ${JSON.stringify(text)}`);
  ok += 1;
}

const assetsLiteral = `{\n${entries.join(',\n')}\n\t}`;
const out = template.replace('/*__ASSETS__*/ {}', `/*__ASSETS__*/ ${assetsLiteral}`);
writeFileSync(outPath, out);

const totalKB = (entries.reduce((s, e) => s + e.length, 0) / 1024).toFixed(1);
console.log(`✓ lib/client.js 已生成（内嵌 ${ok}/${Object.keys(ASSET_MAP).length} 个素材，素材共 ${totalKB} KB）`);
if (ok < Object.keys(ASSET_MAP).length) process.exit(2);
