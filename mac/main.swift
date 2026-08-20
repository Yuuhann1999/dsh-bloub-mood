// dsh-bloub-mood 桌面启动 — macOS 原生壳（main.swift）
//
// 编译进 DSH Desktop.app 的可执行文件：一个真正的独立 App 进程，
// Dock 显示自己的图标与名字（不再是「Chrome 下的网页窗口」）。
//
// 实例配置全部读自身 Info.plist（由宿主物化时写入）：
//   DshBackendURL   后端地址（如 http://127.0.0.1:3080）
//   DshBin          dsh 命令（绝对路径或 "dsh"）
//   DshServerCwd    冷启动后端的工作目录
//   DshWindowWidth / DshWindowHeight / DshBootTimeout
//
// 行为：窗口加载后端 URL；连不上则用 zsh -lc 拉起 `dsh web` 并每 2 秒重试
// （至多 DshBootTimeout 秒，然后展示错误页可手动重试）；外部域名链接转默认浏览器。

import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var retryTimer: Timer?
    var deadline: Date = .distantPast
    var spawnTried = false
    var loadedOnce = false

    let info: [String: Any] = Bundle.main.infoDictionary ?? [:]

    var url: URL {
        URL(string: (info["DshBackendURL"] as? String) ?? "http://127.0.0.1:3080")!
    }
    var bootTimeout: TimeInterval {
        TimeInterval((info["DshBootTimeout"] as? String) ?? "150") ?? 150
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let w = TimeInterval((info["DshWindowWidth"] as? String) ?? "1480") ?? 1480
        let h = TimeInterval((info["DshWindowHeight"] as? String) ?? "920") ?? 920

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: w, height: h),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = (info["CFBundleName"] as? String) ?? "DSH Desktop"
        window.minSize = NSSize(width: 960, height: 600)
        window.center()

        web = WKWebView(frame: .zero)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = .windowBackgroundColor
        window.contentView = web
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        buildMenu()
        load()
    }

    // ── 加载与重试 ────────────────────────────────────────────────────────
    func load() {
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 5)
        req.timeoutInterval = 5
        web.load(req)
    }

    @objc func reload(_ sender: Any?) {
        load()
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = navigationAction.request.url else { decisionHandler(.cancel); return }
        // 新窗口（target=_blank）→ 转默认浏览器
        if navigationAction.targetFrame == nil {
            NSWorkspace.shared.open(u)
            decisionHandler(.cancel)
            return
        }
        // 后端同源放行；其它 http(s) 域名转默认浏览器
        if let scheme = u.scheme, scheme == "http" || scheme == "https" {
            if u.host == url.host && u.port == url.port {
                decisionHandler(.allow)
            } else {
                NSWorkspace.shared.open(u)
                decisionHandler(.cancel)
            }
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loadedOnce = true
        retryTimer?.invalidate()
        retryTimer = nil
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        failRetry()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        failRetry()
    }

    func failRetry() {
        guard !loadedOnce else { return }
        trySpawnBackend()
        if retryTimer == nil {
            deadline = Date().addingTimeInterval(bootTimeout)
            retryTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
                guard let self = self else { return }
                if Date() > self.deadline {
                    self.retryTimer?.invalidate()
                    self.retryTimer = nil
                    self.showError()
                    return
                }
                self.load()
            }
        }
    }

    /// 后端不在：用登录 shell 拉起 `dsh web`（继承 nvm 等 PATH），日志追加到 ~/.dsh/logs/
    func trySpawnBackend() {
        guard !spawnTried else { return }
        spawnTried = true
        var dsh = (info["DshBin"] as? String) ?? "dsh"
        // 记录的绝对路径失效（如 nvm 换 node 版本、dsh 重装到新位置）→
        // 回退登录 shell PATH 里的裸 `dsh`，保证升级后依然能冷启动最新版
        if dsh.hasPrefix("/") && !FileManager.default.fileExists(atPath: dsh) {
            dsh = "dsh"
        }
        let cwd = (info["DshServerCwd"] as? String) ?? NSHomeDirectory()
        let q = { (s: String) -> String in "'" + s.replacingOccurrences(of: "'", with: "'\\''") + "'" }

        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/zsh")
        p.arguments = ["-lc", "\(q(dsh)) web"]
        p.currentDirectoryURL = URL(fileURLWithPath: cwd)

        let logPath = NSHomeDirectory() + "/.dsh/logs/desktop-entry.log"
        try? FileManager.default.createDirectory(
            atPath: (logPath as NSString).deletingLastPathComponent,
            withIntermediateDirectories: true
        )
        if let handle = FileHandle(forWritingAtPath: logPath) {
            handle.seekToEndOfFile()
            p.standardOutput = handle
            p.standardError = handle
        } else {
            p.standardOutput = FileHandle.nullDevice
            p.standardError = FileHandle.nullDevice
        }
        do { try p.run() } catch { /* 已尽力，交给重试循环 */ }
    }

    func showError() {
        let u = url.absoluteString
        let html = """
        <html><head><meta charset="utf-8"></head>
        <body style="margin:0;height:100vh;display:flex;flex-direction:column;gap:14px;
                     align-items:center;justify-content:center;background:#16181d;color:#eee;
                     font-family:-apple-system,'PingFang SC',sans-serif">
          <div style="font-size:20px;font-weight:600">无法连接后端</div>
          <div style="font-size:13px;opacity:.55">\(u)</div>
          <button onclick="location.href='\(u)'" style="margin-top:8px;padding:8px 22px;border:none;
                 border-radius:9px;background:#4f6ef7;color:#fff;font-size:14px;cursor:pointer">重试</button>
        </body></html>
        """
        web.loadHTMLString(html, baseURL: nil)
    }

    // ── JS 弹窗 / 新窗（防崩溃的最小实现）────────────────────────────────
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedBy frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedBy frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "好")
        alert.addButton(withTitle: "取消")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    // ── 窗口 / 菜单 ──────────────────────────────────────────────────────
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { window.makeKeyAndOrderFront(nil) }
        if !loadedOnce { load() }
        return true
    }

    func buildMenu() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem(title: window.title, action: nil, keyEquivalent: "")
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "关于 \(window.title)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "退出", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        let editItem = NSMenuItem(title: "编辑", action: nil, keyEquivalent: "")
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "剪切", action: Selector(("cut:")), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: Selector(("copy:")), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: Selector(("paste:")), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: Selector(("selectAll:")), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        let viewItem = NSMenuItem(title: "显示", action: nil, keyEquivalent: "")
        let viewMenu = NSMenu(title: "显示")
        viewMenu.addItem(withTitle: "重新加载", action: #selector(reload(_:)), keyEquivalent: "r")
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        NSApplication.shared.mainMenu = mainMenu
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
