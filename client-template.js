// dsh-bloub-mood — browser half (client plugin bundle).
//
// 动态心情图标：按会话状态（running / pendingInteraction / completed / idle / sleepy）
// 切换 favicon 和侧边栏 logo 为 bloub 动画 SVG（素材内嵌，data URL 加载）。
//
// 此文件是模板：占位符 /*__ASSETS__*/ 由 build.mjs 替换为内嵌素材对象。

window.__ModuleLoader__.load({
	id: "dsh-bloub-mood",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");

		//#region 内嵌素材（build.mjs 生成）
		var EMBEDDED = /*__ASSETS__*/ {};
		//#endregion

		//#region 配置
		/** 状态 → 素材键 */
		var STATE_KEYS = {
			running: "running", // 专注
			interaction: "interaction", // 好奇
			completed: "completed", // 得意
			idle: "idle", // 平静
			sleepy: "sleepy", // 困倦
		};

		/** 空闲多久后进入 sleepy（毫秒） */
		var SLEEPY_AFTER_MS = 10 * 60 * 1000;

		/** 当前 mood（模块级，MutationObserver 兜底用） */
		var currentMood = "idle";
		//#endregion

		//#region 素材 → data URL
		var dataUrlCache = {};
		function assetDataUrl(key) {
			if (dataUrlCache[key] !== undefined) return dataUrlCache[key];
			var svg = EMBEDDED[key];
			if (!svg) return (dataUrlCache[key] = null);
			return (dataUrlCache[key] = "data:image/svg+xml," + encodeURIComponent(svg));
		}
		//#endregion

		//#region favicon 操作
		var faviconLink = null;
		var faviconOriginalHref = null;

		function ensureFaviconLink() {
			if (faviconLink !== null && document.head.contains(faviconLink)) return faviconLink;
			var link = document.querySelector('link[rel~="icon"]');
			if (link === null) {
				link = document.createElement("link");
				link.setAttribute("rel", "icon");
				document.head.appendChild(link);
			}
			faviconLink = link;
			if (faviconOriginalHref === null) faviconOriginalHref = link.getAttribute("href");
			return link;
		}

		function setFavicon(mood) {
			if (typeof document === "undefined") return;
			var url = assetDataUrl(mood);
			if (!url) return;
			var link = ensureFaviconLink();
			link.setAttribute("type", "image/svg+xml");
			if (link.getAttribute("href") !== url) link.setAttribute("href", url);
		}
		//#endregion

		//#region 侧边栏 logo 替换（DOM 直插 + MutationObserver 兜底）
		var styleEl = null;
		function injectStyles() {
			if (styleEl !== null || typeof document === "undefined") return;
			styleEl = document.createElement("style");
			styleEl.id = "dsh-bloub-mood-styles";
			styleEl.textContent =
				// 隐藏原生 FishLogo / BrandWordmark 图形（保留容器布局）
				".hHd-Xa_brand > svg { display: none !important; }" +
				// 替换动画图样式
				".dsh-bloub-mood-logo { height: 26px; width: 26px; object-fit: contain; display: inline-block; pointer-events: none; }";
			document.head.appendChild(styleEl);
		}

		var logoImg = null;
		function upsertLogo(mood) {
			if (typeof document === "undefined") return;
			injectStyles();
			var brand = document.querySelector(".hHd-Xa_brand");
			if (brand === null) return;
			var url = assetDataUrl(mood);
			if (!url) return;
			if (logoImg === null || !brand.contains(logoImg)) {
				logoImg = document.createElement("img");
				logoImg.className = "dsh-bloub-mood-logo";
				logoImg.alt = "";
				logoImg.setAttribute("aria-hidden", "true");
				brand.insertBefore(logoImg, brand.firstChild);
			}
			if (logoImg.getAttribute("src") !== url) logoImg.setAttribute("src", url);
		}

		function applyMoodEverywhere(mood) {
			currentMood = mood;
			setFavicon(mood);
			upsertLogo(mood);
		}
		//#endregion

		//#region 状态推导
		function identity(v) {
			return v;
		}

		function deriveMood(state) {
			var ids = state.ids;
			var running = false;
			var interaction = false;
			var completed = false;
			for (var i = 0; i < ids.length; i += 1) {
				var row = state.byId[ids[i]];
				if (row === void 0) continue;
				if (row.running === true) running = true;
				if (row.pendingInteraction !== void 0) interaction = true;
				if (row.completed === true) completed = true;
			}
			if (interaction) return "interaction";
			if (running) return "running";
			if (completed) return "completed";
			return "idle";
		}
		//#endregion

		//#region 插件组件
		function BloubMood(props) {
			var state = props.useSessions(identity);
			var mood = deriveMood(state);

			var lastActiveRef = react.useRef(Date.now());
			react.useEffect(
				function () {
					if (mood !== "idle") lastActiveRef.current = Date.now();
				},
				[mood],
			);

			react.useEffect(
				function () {
					if (typeof document === "undefined") return;

					function tick() {
						var idleLong = mood === "idle" && Date.now() - lastActiveRef.current > SLEEPY_AFTER_MS;
						applyMoodEverywhere(idleLong ? "sleepy" : mood);
					}

					tick();
					var timer = window.setInterval(tick, 60 * 1000);
					return function () {
						window.clearInterval(timer);
					};
				},
				[mood],
			);

			return null;
		}

		function apply(ctx) {
			ctx.slots.inject("shell.overlay", () =>
				ctx.slots.register(
					{ name: "shell.overlay", id: "dsh-bloub-mood", order: 100001 },
					BloubMood,
				),
			);

			// 布局晚于插件加载 / React 重渲染把 img 干掉时兜底
			if (typeof document !== "undefined") {
				var mo = new MutationObserver(function () {
					var brand = document.querySelector(".hHd-Xa_brand");
					if (brand === null) return;
					if (logoImg === null || !brand.contains(logoImg)) {
						logoImg = null;
						upsertLogo(currentMood);
					}
				});
				mo.observe(document.documentElement, { childList: true, subtree: true });
			}
		}
		//#endregion

		exports.apply = apply;
		exports.inject = [];
		return module.exports;
	},
});
