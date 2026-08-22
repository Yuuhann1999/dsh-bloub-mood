// dsh-bloub-mood — 桌面启动（Desktop Launch）子模块。
//
// 给共享的 `dsh web` 后端物化一个桌面入口，作为 bloub mood 插件的内置小功能：
//   - macOS  ：~/Applications/DSH Desktop.app（Chromium app 模式窗口）
//   - Windows：开始菜单 + 桌面快捷方式（.cmd 启动器 + .lnk + .ico 图标）
// 后端活着就复用；没起来就后台拉起 `dsh web`；就绪后用 Chromium 家族
// --app 模式打开无浏览器栏的桌面窗口。
//
// 设置持久化：$DSH_HOME/dsh-bloub-mood/desktop-entry.json { enabled, icon }
// 优先级：持久化 > config.desktopEntry > 默认（enabled: true, icon: classic）。
// 图标为三个 bloub 形象：classic(cercle·neutre) / joy(galet·hilare) / excite(capsule·excite)。
//
// HTTP 路由（前缀 /desktop-entry，webServer 可用时注册）：
//   GET  /desktop-entry/api/state      { enabled, icon, icons, platform, entryPath }
//   POST /desktop-entry/api/enabled    { enabled } → 开/关并物化/移除入口
//   POST /desktop-entry/api/icon       { icon }    → 换图标并重建入口
//
// 非 darwin/win32 平台只注册路由（设置页提示不支持），不物化任何东西。

import { mkdir, readFile, writeFile, chmod, copyFile, utimes, rm, stat, rename, readdir } from "node:fs/promises";
import { homedir, platform } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";

const pkgRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLATFORM = platform();
const SUPPORTED = PLATFORM === "darwin" || PLATFORM === "win32";
const CHROMIUM_BROWSERS_MAC = ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"];
const BOOT_TIMEOUT_S = 120;

// ── 图标注册表：三个 bloub 形象 ────────────────────────────────────────────
export const ICONS = {
  classic: { id: "classic", label: "经典黑球", shape: "cercle", expr: "neutre", file: "AppIcon.classic.icns" },
  joy: { id: "joy", label: "大笑鹅卵石", shape: "galet", expr: "hilare", file: "AppIcon.joy.icns" },
  excite: { id: "excite", label: "兴奋胶囊", shape: "capsule", expr: "excite", file: "AppIcon.excite.icns" },
};
const DEFAULT_ICON = "classic";

export function normalizeIcon(value) {
  return typeof value === "string" && Object.hasOwn(ICONS, value) ? value : DEFAULT_ICON;
}

function iconList() {
  return Object.values(ICONS).map(({ id, label, shape, expr }) => ({ id, label, shape, expr }));
}

// ── 持久化 ────────────────────────────────────────────────────────────────
function dataDir() {
  const home = process.env.DSH_HOME || path.join(homedir(), ".dsh");
  return path.join(home, "dsh-bloub-mood");
}

export async function readDesktopSettings() {
  try {
    return JSON.parse(await readFile(path.join(dataDir(), "desktop-entry.json"), "utf8"));
  } catch {
    return {};
  }
}

export async function writeDesktopSettings(data) {
  const dir = dataDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "desktop-entry.json"), JSON.stringify(data, null, 2) + "\n");
}

// ── 入口路径 ──────────────────────────────────────────────────────────────
export function entryPaths(appName = "DSH Desktop") {
  if (PLATFORM === "darwin") {
    const installRoot = path.join(homedir(), "Applications");
    const appPath = path.join(installRoot, `${appName}.app`);
    return { kind: "app", root: installRoot, appPath, execPath: path.join(appPath, "Contents", "MacOS", appName.replace(/[^A-Za-z0-9]/g, "") || "DSHDesktop") };
  }
  if (PLATFORM === "win32") {
    const appData = process.env.APPDATA || path.join(homedir(), "AppData", "Roaming");
    const programsDir = path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs");
    const desktop = path.join(homedir(), "Desktop");
    const cacheDir = path.join(process.env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local"), "dsh-bloub-mood");
    const cmdName = `${appName.replace(/[^A-Za-z0-9 ]/g, "") || "DSH Desktop"}.cmd`;
    return {
      kind: "cmd",
      cmdPath: path.join(programsDir, cmdName),
      lnkPath: path.join(desktop, `${appName}.lnk`),
      icoPath: path.join(cacheDir, "AppIcon.ico"),
      ps1Path: path.join(cacheDir, "create-shortcut.ps1"),
      cacheDir,
      entryPath: path.join(programsDir, cmdName),
    };
  }
  return { kind: "none", entryPath: "" };
}

// ── 主入口：创建或移除桌面入口 ────────────────────────────────────────────
export async function applyDesktopEntry({ enabled, icon, url, dshBin, serverCwd, appName = "DSH Desktop", windowSize = "1480x920", log = console } = {}) {
  if (!SUPPORTED) return { ok: false, reason: `platform ${PLATFORM} unsupported` };
  const paths = entryPaths(appName);
  if (enabled === false) {
    const removed = await removeEntry(paths);
    return { ok: true, enabled: false, removed, entryPath: paths.entryPath || paths.appPath || "" };
  }
  const result = PLATFORM === "darwin"
    ? await materializeMac({ paths, url, dshBin, serverCwd, appName, windowSize, icon, log })
    : await materializeWin({ paths, url, dshBin, serverCwd, appName, windowSize, icon, log });
  return { ok: true, enabled: true, ...result };
}

async function removeEntry(paths) {
  let removed = [];
  if (PLATFORM === "darwin") {
    await rm(paths.appPath, { recursive: true, force: true }).catch(() => {});
    removed.push(paths.appPath);
  } else if (PLATFORM === "win32") {
    for (const p of [paths.cmdPath, paths.lnkPath]) {
      await rm(p, { force: true }).catch(() => {});
      removed.push(p);
    }
    // ico/ps1 缓存保留（下次开启复用）
  }
  return removed;
}

// ── macOS：.app 物化（幂等）───────────────────────────────────────────────
async function materializeMac({ paths, url, dshBin, serverCwd, appName, windowSize, icon, log }) {
  const execName = appName.replace(/[^A-Za-z0-9]/g, "") || "DSHDesktop";
  const iconId = normalizeIcon(icon);
  const version = "2.4.3";
  const [w, h] = String(windowSize).split(/[x,]/);

  // 优先原生壳：编译进 .app 的独立进程，Dock 显示自己的图标（不再是 Chrome 窗口）。
  const native = await buildNativeShell({ paths, execName, log }).catch(() => null);

  const plist = macPlist({
    appName,
    execName,
    version,
    native: native && {
      hash: native.hash,
      url,
      dshBin,
      serverCwd,
      width: w || 1480,
      height: h || 920,
      bootTimeout: BOOT_TIMEOUT_S + 30,
    },
  });

  const entries = [
    [path.join("Contents", "Info.plist"), plist, 0o644],
    [path.join("Contents", "PkgInfo"), "APPL????\n", 0o644],
  ];
  if (!native) {
    entries.unshift([
      path.join("Contents", "MacOS", execName),
      macLauncher({ url, dshBin, serverCwd, windowSize, appName, version }),
      0o755,
    ]);
  }

  let changed = Boolean(native?.compiled);
  for (const [rel, content, mode] of entries) {
    if (await writeIfChanged(path.join(paths.appPath, rel), content, mode)) changed = true;
  }

  // 图标（按选择）：尽力而为
  try {
    const iconSrc = path.join(pkgRoot, "assets-appicons", ICONS[iconId].file);
    const iconDest = path.join(paths.appPath, "Contents", "Resources", "AppIcon.icns");
    const [src, dest] = await Promise.all([readFile(iconSrc), readFile(iconDest).catch(() => null)]);
    if (!dest || !dest.equals(src)) {
      await mkdir(path.dirname(iconDest), { recursive: true });
      await copyFile(iconSrc, iconDest);
      changed = true;
    }
  } catch { /* 无图标不影响功能 */ }

  await utimes(paths.appPath, new Date(), new Date()).catch(() => {});
  return { changed, icon: iconId, entryPath: paths.appPath, execPath: paths.execPath, native: Boolean(native) };
}

/** 编译 macOS 原生壳（mac/main.swift → 可执行文件）。需要 Xcode CLT；失败返回 null。 */
let swiftcAvailable;
async function buildNativeShell({ paths, execName, log }) {
  const srcPath = path.join(pkgRoot, "mac", "main.swift");
  const source = await readFile(srcPath, "utf8").catch(() => null);
  if (source === null) return null;

  if (swiftcAvailable === undefined) {
    swiftcAvailable = await new Promise((resolve) => {
      execFile("xcrun", ["-f", "swiftc"], { timeout: 15_000 }, (error) => resolve(!error));
    });
  }
  if (!swiftcAvailable) {
    log?.info?.("[bloub-mood desktop] 无 Xcode CLT，回退浏览器窗口模式");
    return null;
  }

  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
  const execDir = path.dirname(paths.execPath);
  const marker = path.join(execDir, `.native-${hash}`);

  // 已编译且源未变 → 跳过（实例配置走 Info.plist，单独更新）
  if (await readFile(marker).then(() => true, () => false)) {
    return { hash, compiled: false };
  }

  const tmpOut = `${paths.execPath}.build`;
  try {
    await new Promise((resolve, reject) => {
      execFile(
        "xcrun",
        ["--sdk", "macosx", "swiftc", "-O", "-module-name", execName, "-o", tmpOut, srcPath],
        { timeout: 240_000 },
        (error, _stdout, stderr) => (error ? reject(new Error(String(stderr || error.message).slice(0, 400))) : resolve())
      );
    });
    await mkdir(execDir, { recursive: true });
    await rm(paths.execPath, { force: true });
    await rename(tmpOut, paths.execPath);
    await chmod(paths.execPath, 0o755);
    for (const f of await readdir(execDir).catch(() => [])) {
      if (f.startsWith(".native-") && f !== `.native-${hash}`) {
        await rm(path.join(execDir, f), { force: true });
      }
    }
    await writeFile(marker, "");
    log?.info?.("[bloub-mood desktop] 原生壳编译完成（独立 App 进程）");
    return { hash, compiled: true };
  } catch (error) {
    await rm(tmpOut, { force: true }).catch(() => {});
    log?.warn?.(`[bloub-mood desktop] 原生壳编译失败，回退浏览器窗口：${error?.message ?? error}`);
    return null;
  }
}

function macLauncher({ url, dshBin, serverCwd, windowSize, appName, version }) {
  const [w, h] = String(windowSize).split(/[x,]/);
  const size = `${w || 1480},${h || 920}`;
  return [
    "#!/bin/bash",
    `# ${appName} — 由 dsh-bloub-mood 桌面启动 v${version} 生成`,
    "# 共享同一个 `dsh web` 后端：活着就复用，没起来就后台拉起，然后打开桌面窗口。",
    "# 删除安全：bloub mood 设置页开关会重新生成。",
    "",
    `URL=${shellQuote(url)}`,
    `DSH_BIN=${shellQuote(dshBin)}`,
    `SERVER_CWD=${shellQuote(serverCwd)}`,
    `WINDOW_SIZE=${shellQuote(size)}`,
    `APP_NAME=${shellQuote(appName)}`,
    'LOG_DIR="$HOME/.dsh/logs"',
    'LOG="$LOG_DIR/desktop-entry.log"',
    `BOOT_TIMEOUT=${BOOT_TIMEOUT_S}`,
    "",
    'log() { printf \'[%s] %s\\n\' "$(date \'+%F %T\')" "$*" >>"$LOG"; }',
    "probe() { curl -sf -o /dev/null --max-time 2 \"$URL\" 2>/dev/null; }",
    "",
    "resolve_browser() {",
    `  for c in ${CHROMIUM_BROWSERS_MAC.map((b) => shellQuote(b)).join(" ")}; do`,
    '    [ -d "/Applications/$c.app" ] && { echo "$c"; return 0; }',
    "  done",
    '  echo ""',
    "}",
    "",
    "open_window() {",
    '  local b; b="$(resolve_browser)"',
    '  log "open window: browser=${b:-default-browser} url=$URL"',
    '  if [ -n "$b" ]; then',
    '    open -na "$b" --args --app="$URL" --window-size="$WINDOW_SIZE"',
    "  else",
    '    open "$URL"',
    "  fi",
    "}",
    "",
    'mkdir -p "$LOG_DIR"',
    'log "=== $APP_NAME launched (pid $$) ==="',
    "",
    "if probe; then",
    '  log "backend already up: $URL"',
    "  open_window",
    "  exit 0",
    "fi",
    "",
    'log "backend down — starting: ${DSH_BIN} web (cwd: $SERVER_CWD)"',
    'if [ -x "$DSH_BIN" ]; then',
    '( cd "$SERVER_CWD" 2>/dev/null || cd "$HOME"',
    '  nohup "$DSH_BIN" web >>"$LOG" 2>&1 & )',
    "else",
    '( cd "$SERVER_CWD" 2>/dev/null || cd "$HOME"',
    '  nohup dsh web >>"$LOG" 2>&1 & )',
    "fi",
    "",
    'for i in $(seq 1 "$BOOT_TIMEOUT"); do',
    "  sleep 1",
    "  probe && break",
    "done",
    "",
    "if probe; then",
    '  log "backend up after ${i}s: $URL"',
    "  open_window",
    "  exit 0",
    "fi",
    "",
    'log "ERROR: backend not ready within ${BOOT_TIMEOUT}s ($URL)"',
    `osascript -e "display alert \\"$APP_NAME\\" message \\"后端 ${BOOT_TIMEOUT_S} 秒内未就绪，详见 ~/.dsh/logs/desktop-entry.log\\" as critical" >/dev/null 2>&1 || true`,
    "exit 1",
    "",
  ].join("\n");
}

function macPlist({ appName, execName, version, native }) {
  const esc = escapeXml;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
  <key>CFBundleDisplayName</key><string>${esc(appName)}</string>
  <key>CFBundleExecutable</key><string>${esc(execName)}</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleIdentifier</key><string>dev.dsh.bloub-mood.desktop</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>${esc(appName)}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${esc(version)}</string>
  <key>CFBundleVersion</key><string>${esc(version)}</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.developer-tools</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>${native ? `
  <key>DshBackendURL</key><string>${esc(native.url)}</string>
  <key>DshBin</key><string>${esc(native.dshBin)}</string>
  <key>DshServerCwd</key><string>${esc(native.serverCwd)}</string>
  <key>DshWindowWidth</key><string>${native.width}</string>
  <key>DshWindowHeight</key><string>${native.height}</string>
  <key>DshBootTimeout</key><string>${native.bootTimeout}</string>
  <key>DshShellSourceHash</key><string>${native.hash}</string>` : ""}
</dict>
</plist>
`;
}

// ── Windows：开始菜单 .cmd + 桌面 .lnk + .ico ─────────────────────────────
async function materializeWin({ paths, url, dshBin, serverCwd, appName, windowSize, icon, log }) {
  const iconId = normalizeIcon(icon);
  const version = "2.4.3";
  let changed = false;

  // 1) 启动器 .cmd（开始菜单，可搜索）
  const cmd = winLauncher({ url, dshBin, serverCwd, windowSize, appName });
  if (await writeIfChanged(paths.cmdPath, cmd, "utf8")) changed = true;

  // 2) .ico 图标（PNG-in-ICO 容器，Vista+）
  try {
    const png = await readFile(path.join(pkgRoot, "assets-appicons", `${iconId}.png`));
    const ico = pngToIco(png);
    const existing = await readFile(paths.icoPath).catch(() => null);
    if (!existing || !existing.equals(ico)) {
      await mkdir(paths.cacheDir, { recursive: true });
      await writeFile(paths.icoPath, ico);
      changed = true;
    }
  } catch (error) {
    log?.warn?.(`[bloub-mood desktop] ico 生成失败：${error?.message ?? error}`);
  }

  // 3) 桌面 .lnk 快捷方式（PowerShell WScript.Shell）
  try {
    await mkdir(paths.cacheDir, { recursive: true });
    const ps1 = [
      'param([string]$TargetPath, [string]$LnkPath, [string]$IconPath, [string]$Description)',
      '$ws = New-Object -ComObject WScript.Shell',
      '$lnk = $ws.CreateShortcut($LnkPath)',
      '$lnk.TargetPath = $TargetPath',
      "$lnk.WorkingDirectory = [Environment]::GetFolderPath('Desktop')",
      '$lnk.IconLocation = $IconPath + ",0"',
      '$lnk.Description = $Description',
      '$lnk.Save()',
      '',
    ].join("\r\n");
    await writeIfChanged(paths.ps1Path, ps1, "utf8");
    const lnkExists = await stat(paths.lnkPath).then(() => true, () => false);
    // lnk 不存在或图标变了都重建（lnk 内容无法廉价比对，图标变更时强制重建）
    if (!lnkExists || changed) {
      await new Promise((resolve, reject) => {
        execFile(
          "powershell.exe",
          [
            "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", paths.ps1Path,
            "-TargetPath", paths.cmdPath,
            "-LnkPath", paths.lnkPath,
            "-IconPath", paths.icoPath,
            "-Description", `${appName} (dsh web)`,
          ],
          { timeout: 30_000 },
          (error) => (error ? reject(error) : resolve())
        );
      });
      changed = true;
    }
  } catch (error) {
    log?.warn?.(`[bloub-mood desktop] 快捷方式创建失败：${error?.message ?? error}`);
  }

  return { changed, icon: iconId, entryPath: paths.entryPath };
}

function winLauncher({ url, dshBin, serverCwd, windowSize, appName }) {
  const [w, h] = String(windowSize).split(/[x,]/);
  const size = `${w || 1480},${h || 920}`;
  // dshBin 若是 node.exe（CLI shim 链），回退裸 `dsh`（PATH 上必有，因为插件就是用它装的）
  const useAbsolute = dshBin && !/node(\.exe)?$/i.test(dshBin);
  const startCmd = useAbsolute ? `"${dshBin}" web` : `dsh web`;
  const lines = [
    "@echo off",
    "setlocal EnableExtensions",
    `rem ${appName} — dsh-bloub-mood 桌面启动（Windows）`,
    `set "URL=${url}"`,
    `set "SIZE=${size}"`,
    `set "LOG=%USERPROFILE%\\.dsh\\logs\\desktop-entry.log"`,
    'if not exist "%USERPROFILE%\\.dsh\\logs" mkdir "%USERPROFILE%\\.dsh\\logs"',
    "",
    "rem ── 后端活着就直接开窗 ──",
    "where curl >nul 2>nul || goto :open",
    'curl -sf -o NUL --max-time 2 "%URL%" && goto :open',
    "",
    "rem ── 后端没起来：后台拉起 dsh web ──",
    `echo [%date% %time%] starting: ${startCmd} >>"%LOG%"`,
    `start "dsh-web" /B cmd /c "${startCmd} >>"%LOG%" 2>&1"`,
    "",
    "set /a TRIES=0",
    ":wait",
    "timeout /t 2 /nobreak >NUL",
    'curl -sf -o NUL --max-time 2 "%URL%" && goto :open',
    "set /a TRIES+=1",
    "if %TRIES% lss 60 goto :wait",
    `echo [%date% %time%] ERROR: backend not ready >>"%LOG%"`,
    `powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework;[System.Windows.MessageBox]::Show('后端 120 秒内未就绪，详见 ~/.dsh/logs/desktop-entry.log','${appName}')" >nul 2>nul`,
    "exit /b 1",
    "",
    ":open",
    "where msedge >nul 2>nul && (start \"\" msedge --app=\"%URL%\" --window-size=%SIZE% & exit /b 0)",
    "where chrome >nul 2>nul && (start \"\" chrome --app=\"%URL%\" --window-size=%SIZE% & exit /b 0)",
    'start "" "%URL%"',
    "exit /b 0",
    "",
  ];
  return lines.join("\r\n");
}

/** 把 256px PNG 封装成单图像 ICO（PNG-compressed entry，Vista+ 原生支持）。 */
function pngToIco(png) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count
  const entry = Buffer.alloc(16);
  entry.writeUInt8(0, 0); // width 256 → 0
  entry.writeUInt8(0, 1); // height 256 → 0
  entry.writeUInt8(0, 2); // palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(6 + 16, 12); // data offset
  return Buffer.concat([header, entry, png]);
}

// ── HTTP 路由工厂 ─────────────────────────────────────────────────────────
export function createDesktopRoutes({ getConfig, setEnabled, setIcon, log = console } = {}) {
  const handler = async (request, response) => {
    const pathname = String(request.url || "").split("?")[0];
    try {
      if (request.method === "GET" && pathname === "/desktop-entry/api/state") {
        const cfg = getConfig();
        const paths = entryPaths(cfg.appName);
        return sendJson(response, 200, {
          enabled: cfg.enabled,
          icon: cfg.icon,
          icons: iconList(),
          platform: PLATFORM,
          supported: SUPPORTED,
          entryPath: paths.entryPath || paths.appPath || "",
          url: cfg.url,
          appName: cfg.appName,
        });
      }

      if (request.method === "POST" && (pathname === "/desktop-entry/api/enabled" || pathname === "/desktop-entry/api/icon")) {
        const body = await readJsonBody(request);
        if (pathname.endsWith("/enabled")) {
          const enabled = body?.enabled === true;
          const result = await setEnabled(enabled);
          return sendJson(response, 200, { ok: result.ok !== false, enabled, entryPath: result.entryPath || "", removed: result.removed || [], error: result.error });
        }
        const icon = normalizeIcon(body?.icon);
        if (body?.icon !== icon) {
          return sendJson(response, 400, { ok: false, error: `未知图标：${String(body?.icon)}` });
        }
        const result = await setIcon(icon);
        return sendJson(response, 200, { ok: result.ok !== false, icon, changed: result.changed, entryPath: result.entryPath || "", error: result.error });
      }

      const iconMatch = /^\/desktop-entry\/icon\/([a-z0-9_-]+)\.png$/.exec(pathname);
      if (request.method === "GET" && iconMatch) {
        const icon = normalizeIcon(iconMatch[1]);
        if (iconMatch[1] !== icon) return sendJson(response, 404, { error: "not found" });
        const bytes = await readFile(path.join(pkgRoot, "assets-appicons", `${icon}.png`));
        response.writeHead(200, {
          "content-type": "image/png",
          "cache-control": "no-store",
          "content-length": bytes.length,
        });
        response.end(bytes);
        return;
      }

      return sendJson(response, 404, { error: "not found" });
    } catch (error) {
      log?.warn?.(`[bloub-mood desktop] route error: ${error?.message ?? error}`);
      return sendJson(response, 500, { ok: false, error: error?.message ?? String(error) });
    }
  };
  return { handler };
}

// ── 小工具 ────────────────────────────────────────────────────────────────
async function writeIfChanged(file, content, mode) {
  const buffer = Buffer.from(content);
  let previous = null;
  try {
    previous = await readFile(file);
  } catch { /* 不存在 */ }
  if (previous !== null && previous.equals(buffer)) {
    if (mode) await chmod(file, mode).catch(() => {});
    return false;
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buffer);
  if (mode) await chmod(file, mode).catch(() => {});
  return true;
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1 << 20) throw new Error("body too large");
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  response.end(body);
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
