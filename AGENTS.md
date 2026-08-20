# AGENTS.md — dsh-bloub-mood 本地开发指南

bloub mood 心情图标插件（v2.2.0）：把 DSH web 端 logo/状态点换成 bloub 心情形象，
并内置「桌面启动」子功能。**本地 fork，未推送 npm/GitHub**；改动后按下方流程重新构建安装。

## 结构

- `client-template.js` — 浏览器半边源码（表情系统 + 设置页 UI）。**唯一需要手改的前端文件**
- `lib/client.js` — 构建产物（`node build.mjs` 生成，勿手改；内嵌 128 SVG + 40 GIF，约 13MB）
- `lib/index.js` — 宿主半边入口：物化桌面入口 + 注册 `/desktop-entry/*` 路由
- `lib/desktop-entry.mjs` — 桌面启动核心（mac/win 双平台物化、开关/图标 API）
- `assets-expressions/` `assets-scripts/` — 表情素材（构建时内嵌进 client.js）
- `assets-appicons/` — 桌面入口图标：`AppIcon.{classic,joy,excite}.icns`（mac）+ 同名 256px PNG（win 转 ico + 设置页预览）
- `build.mjs` — 把素材内嵌进 template 生成 `lib/client.js`
- `cordis.patch.yml` — 挂载行 + `config.desktopEntry` 默认值（enabled/icon/appName/windowSize）

## 桌面启动子功能（v2.2.0，原 dsh-desktop-entry 插件合并而来）

- mac：`~/Applications/DSH Desktop.app`；win：开始菜单 `.cmd` + 桌面 `.lnk`（PNG→ICO + PowerShell WScript.Shell）
- 启动器逻辑：后端在线复用 → 离线 `nohup dsh web`（win `start /B`）→ 轮询就绪 → Chromium `--app` 无栏窗口；日志 `~/.dsh/logs/desktop-entry.log`
- 图标三选一（bloub 形象）：classic=cercle·neutre（默认）/ joy=galet·hilare / excite=capsule·excite
- 持久化：`$DSH_HOME/dsh-bloub-mood/desktop-entry.json`，优先级 持久化 > config > 默认
- API：`GET /desktop-entry/api/state` · `POST .../enabled` `{enabled}` · `POST .../icon` `{icon}` · `GET /desktop-entry/icon/:id.png`
- 关闭 = 移除入口文件；重启后尊重持久化状态，不会擅自重建

## 开发循环

```sh
node build.mjs                                        # 1. 改 client-template.js 后构建
cd ~/.dsh/profiles/web && dsh plugin --profile web remove dsh-bloub-mood
cd /Users/zeng/Documents/Project/harness/dsh-bloub-mood && dsh plugin --profile web add "file:$PWD"
pkill -f "dsh web" && open ~/Applications/DSH\ Desktop.app   # 3. 重启后端（.app 会冷启动它）
```

注意：`file:` 安装是硬链接，remove→add 才会刷新已改文件；只 add 显示 "Already up to date" 是正常的。

## 约定

- **设置页文案极简**：一句话引导即可，不写机翻式长注释。区块标题不与行内开关文案重复
  （标题「桌面启动 / Desktop Launch」+ 开关「已启用/已停用」，不要「桌面启动 · 已启用」）。
- 图标预览必须用 `/desktop-entry/icon/:id.png`（真实生成图），保证所见即桌面所得。
- 换图标源图后：重跑 `scripts/build-icon.sh`（在已删除的 dsh-desktop-entry 仓库；如无则用
  sips+iconutil 从 1024px PNG 生成各尺寸 icns + 256px PNG）。
- 宿主半边只依赖 `webServer`（inject 声明）；不引第三方依赖。
- 语义化版本：功能变更 bump package.json + 代码内 `version` 常量（desktop-entry.mjs 两处）。
