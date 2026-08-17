// dsh-bloub-mood — browser half (client plugin bundle).
//
// 动态心情图标：按会话状态（running / pendingInteraction / completed / idle / sleepy）
// 切换 favicon 和界内鲸鱼 logo（侧栏 + 首页 hero + 任何 FishLogo 出现处）
// 为 bloub 动画 SVG（素材内嵌，data URL 加载）。
//
// 替换策略：签名匹配（whale hunter）——扫描所有 <svg>，path d 以
// M22.9168 开头（FishLogo 鲸鱼）即视为原生 logo，隐藏并注入等尺寸动图。
//
// 与 React 共存的三条铁律（踩坑总结）：
// 1. 隐藏原生 svg 用内联 style 而非 class——React 重渲染会整体重写 className，
//    但 FishLogo 不设 style prop，内联 display:none 能活过重渲染
// 2. 每次 hunt 先清扫孤儿 img（不紧邻鲸鱼的替换图一律删除）——React 重建
//    子树会让旧 img 与新 svg 错位，不清扫会不断累积黑球
// 3. MutationObserver 同时监听 childList + class/style attribute——React 的
//    className 重写属于 attribute 变更，只听 childList 会漏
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
		/** 空闲多久后进入 sleepy（毫秒） */
		var SLEEPY_AFTER_MS = 10 * 60 * 1000;

		/** 原生 FishLogo 鲸鱼 path 签名（d 属性开头） */
		var WHALE_PATH_PREFIX = "M22.9168";

		/**
		 * 视觉尺寸放大系数。原生鲸鱼是横向扁长形（viewBox 23.16×17.04），
		 * bloub 是等宽实心圆——同样高度下圆脸视觉体量偏小，以高度为基准放大。
		 */
		var SIZE_BOOST = 1.25;

		/** 当前 mood（模块级，observer 兜底用） */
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

		//#region whale hunter：签名匹配替换 + 孤儿清扫 + 自愈
		var styleEl = null;
		function injectStyles() {
			if (styleEl !== null || typeof document === "undefined") return;
			styleEl = document.createElement("style");
			styleEl.id = "dsh-bloub-mood-styles";
			styleEl.textContent =
				"img.dsh-bloub-mood-logo { object-fit: contain; display: inline-block; pointer-events: none; }";
			document.head.appendChild(styleEl);
		}

		/** 判断 svg 是否是原生鲸鱼 FishLogo（按 path 签名；不管隐藏态——自愈式） */
		function isWhaleSvg(svg) {
			if (svg.tagName !== "svg") return false;
			var paths = svg.querySelectorAll("path");
			for (var i = 0; i < paths.length; i += 1) {
				var d = paths[i].getAttribute("d");
				if (d && d.indexOf(WHALE_PATH_PREFIX) === 0) return true;
			}
			return false;
		}

		/** 计算替换尺寸：优先布局尺寸，回退 width/height 属性，最后 24px */
		function measureSize(svg) {
			try {
				var rect = svg.getBoundingClientRect();
				if (rect && rect.height >= 8 && rect.height <= 200) {
					return { w: rect.width || rect.height, h: rect.height };
				}
			} catch (e) {}
			var w = parseFloat(svg.getAttribute("width"));
			var h = parseFloat(svg.getAttribute("height"));
			if (w > 0 && h > 0) return { w: w, h: h };
			return { w: 24, h: 24 };
		}

		/**
		 * 清扫孤儿 img：任何不紧邻（后一个兄弟不是）鲸鱼 svg 的替换图一律删除。
		 * 处理：React 重建子树后旧 img 与新 svg 错位、反复折叠展开导致的累积。
		 * 相邻重复 img（[img1][img2][svg]）也在此自动去重——img1 的下一个兄弟
		 * 是 img2 而非鲸鱼，删除；img2 的下一个兄弟是鲸鱼，保留。
		 */
		function sweepOrphans() {
			var imgs = document.querySelectorAll("img.dsh-bloub-mood-logo");
			for (var i = 0; i < imgs.length; i += 1) {
				var img = imgs[i];
				var next = img.nextElementSibling;
				var attached =
					next !== null && next.tagName === "svg" && isWhaleSvg(next);
				if (!attached && img.parentNode !== null) {
					img.parentNode.removeChild(img);
				}
			}
		}

		/**
		 * 替换一个鲸鱼 svg（自愈式，可重复调用，compare-before-set 防抖动）：
		 * - img 紧贴 svg 之前；svg 的前兄弟若是我们的 img 则复用，否则新建
		 * - 隐藏用内联 style（活过 React className 重写）
		 * - src 跟随当前 mood
		 */
		function replaceWhale(svg, mood) {
			var url = assetDataUrl(mood);
			if (!url) return;
			var parent = svg.parentNode;
			if (parent === null) return;
			var prev = svg.previousElementSibling;
			var img =
				prev !== null && prev.classList && prev.classList.contains("dsh-bloub-mood-logo")
					? prev
					: null;
			if (img === null) {
				var size = measureSize(svg); // 隐藏前测量
				img = document.createElement("img");
				img.className = "dsh-bloub-mood-logo";
				img.alt = "";
				img.setAttribute("aria-hidden", "true");
				img.style.width = size.h * SIZE_BOOST + "px";
				img.style.height = size.h * SIZE_BOOST + "px";
				parent.insertBefore(img, svg);
			}
			if (svg.style.display !== "none")
				svg.style.setProperty("display", "none", "important");
			if (svg.getAttribute("data-bloub-hidden") !== "1")
				svg.setAttribute("data-bloub-hidden", "1");
			if (img.getAttribute("src") !== url) img.setAttribute("src", url);
		}

		/** 全量猎捕：先清扫孤儿，再替换全部鲸鱼（自愈：漏网/被擦除的都会补回） */
		function huntAll(mood) {
			if (typeof document === "undefined") return;
			injectStyles();
			sweepOrphans();
			var svgs = document.querySelectorAll("svg");
			for (var i = 0; i < svgs.length; i += 1) {
				var svg = svgs[i];
				if (isWhaleSvg(svg)) replaceWhale(svg, mood);
			}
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
						currentMood = mood;
						var idleLong = mood === "idle" && Date.now() - lastActiveRef.current > SLEEPY_AFTER_MS;
						var m = idleLong ? "sleepy" : mood;
						setFavicon(m);
						huntAll(m);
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

			if (typeof document !== "undefined") {
				// 微任务合并：observer 高频触发（含我们自己的 DOM 写入）只跑一次全量猎捕
				var huntQueued = false;
				function scheduleHunt() {
					if (huntQueued) return;
					huntQueued = true;
					Promise.resolve().then(function () {
						huntQueued = false;
						huntAll(currentMood);
					});
				}

				// childList：挂载/卸载；attributes(class,style)：React 重写 className、
				// 我们自己的内联隐藏写入。compare-before-set 保证第二次扫描空转，循环终止。
				var mo = new MutationObserver(scheduleHunt);
				mo.observe(document.documentElement, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ["class", "style"],
				});
				scheduleHunt(); // 首次
			}
		}
		//#endregion

		exports.apply = apply;
		// 使用 ctx.slots 服务，必须在 inject 里声明（缺了会 cannot get property "slots" without inject）
		exports.inject = ["slots"];
		return module.exports;
	},
});
