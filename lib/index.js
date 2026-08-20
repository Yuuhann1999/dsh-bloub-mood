/**
 * dsh-bloub-mood, node half.
 *
 * v2.2.0 起承担两件事：
 *  1. 桌面启动（Desktop Launch）：物化并维护 macOS「DSH Desktop.app」/
 *     Windows 开始菜单 + 桌面快捷方式，共用当前 `dsh web` 后端。逻辑在
 *     lib/desktop-entry.mjs；设置页开关与三图标选择走 /desktop-entry/* 路由。
 *  2. 原有的浏览器半边发现：exports["./client"] + package.json 的 dsh.client
 *     声明不变，表情/心情行为仍全部在浏览器半边（lib/client.js）。
 */

import {
	applyDesktopEntry,
	createDesktopRoutes,
	normalizeIcon,
	readDesktopSettings,
	writeDesktopSettings,
} from "./desktop-entry.mjs";

export const name = "dsh-bloub-mood";
// 桌面启动需要 webServer（/desktop-entry/* 路由 + 读取真实监听地址/端口）
export const inject = ["webServer"];

/** Host plugin body — 桌面启动入口 + 路由；表情系统在浏览器半边。 */
export function apply(ctx, config = {}) {
	const logger = typeof ctx.logger === "function" ? ctx.logger(name) : console;
	const desktop = config.desktopEntry || {};

	// 运行时配置（启动后可被持久化设置与设置页覆盖）
	const runtime = {
		enabled: desktop.enabled !== false,
		icon: normalizeIcon(desktop.icon),
		appName: desktop.appName || "DSH Desktop",
		windowSize: desktop.windowSize || "1480x920",
		url: desktop.url || `http://127.0.0.1:${ctx.webServer.port}`,
		dshBin: desktop.dshBin || process.argv[1] || "dsh",
		serverCwd: desktop.serverCwd || process.cwd(),
	};

	const materialize = () =>
		applyDesktopEntry({
			enabled: runtime.enabled,
			icon: runtime.icon,
			url: runtime.url,
			dshBin: runtime.dshBin,
			serverCwd: runtime.serverCwd,
			appName: runtime.appName,
			windowSize: runtime.windowSize,
			log: logger,
		});

	// 启动时：读持久化设置 → 决定是否物化入口
	(async () => {
		try {
			const settings = await readDesktopSettings();
			if (typeof settings.enabled === "boolean") runtime.enabled = settings.enabled;
			if (settings.icon) runtime.icon = normalizeIcon(settings.icon);
			const result = await materialize();
			if (result.ok === false) {
				logger.info(`[bloub-mood desktop] 平台不支持（${result.reason}），仅注册设置页`);
			} else {
				logger.info(
					`[bloub-mood desktop] ${runtime.enabled ? "桌面入口就绪" : "桌面入口已关闭"} → ${runtime.url}（${result.entryPath || ""}，图标 ${runtime.icon}）`
				);
			}
		} catch (error) {
			logger.warn?.(`[bloub-mood desktop] 初始化失败：${error?.message ?? error}`);
		}
	})();

	// 路由：状态 / 开关 / 图标
	const routes = createDesktopRoutes({
		getConfig: () => runtime,
		setEnabled: async (enabled) => {
			runtime.enabled = enabled;
			await writeDesktopSettings({ enabled, icon: runtime.icon });
			return materialize();
		},
		setIcon: async (icon) => {
			runtime.icon = normalizeIcon(icon);
			await writeDesktopSettings({ enabled: runtime.enabled, icon: runtime.icon });
			return materialize();
		},
		log: logger,
	});

	ctx.effect(
		() => ctx.webServer.register({ kind: "prefix", path: "/desktop-entry", handler: routes.handler }),
		"dsh-bloub-mood: /desktop-entry routes"
	);
}
