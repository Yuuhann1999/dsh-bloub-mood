// dsh-bloub-mood — browser half (client plugin bundle).
//
// 动态心情图标：按会话状态（running / pendingInteraction / completed / idle / sleepy）
// 切换 favicon 和界内鲸鱼 logo（侧栏 + 首页 hero + 任何 FishLogo 出现处）
// 为 bloub 动画 SVG（素材内嵌，data URL 加载）。
//
// 替换策略：签名匹配（whale hunter）——扫描所有 <svg>，path d 以
// M22.9168 开头（FishLogo 鲸鱼）即视为原生 logo，隐藏并注入等尺寸动图。
// 不依赖 CSS 哈希类名，DSH 升级不破。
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

		//#region whale hunter：签名匹配替换界内鲸鱼 logo
		var styleEl = null;
		function injectStyles() {
			if (styleEl !== null || typeof document === "undefined") return;
			styleEl = document.createElement("style");
			styleEl.id = "dsh-bloub-mood-styles";
			styleEl.textContent =
				"svg.dsh-bloub-mood-hidden { display: none !important; }" +
				"img.dsh-bloub-mood-logo { object-fit: contain; display: inline-block; pointer-events: none; }";
			document.head.appendChild(styleEl);
		}

		/** 已注入的替换 img 集合（弱引用宿主 svg） */
		var replaced = new WeakMap(); // svg element -> our img

		/** 判断 svg 是否是原生鲸鱼 FishLogo */
		function isWhaleSvg(svg) {
			if (svg.tagName !== "svg") return false;
			// 已被我们处理过
			if (svg.classList.contains("dsh-bloub-mood-hidden")) return false;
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
		 * 视觉尺寸放大系数。原生鲸鱼是横向扁长形（viewBox 23.16×17.04，
		 * 高度小宽度大），bloub 是等宽实心圆——同样高度下圆脸视觉体量偏小。
		 * 以高度为基准放大，宽度取同值保持圆形不变形。
		 */
		var SIZE_BOOST = 1.45;

		/** 替换一个鲸鱼 svg：隐藏它，紧邻插入动图 img */
		function replaceWhale(svg, mood) {
			var url = assetDataUrl(mood);
			if (!url) return;
			var parent = svg.parentNode;
			if (parent === null) return;
			var existing = replaced.get(svg);
			if (existing && existing.parentNode === parent) {
				// 已有替换，只更新 src
				if (existing.getAttribute("src") !== url) existing.setAttribute("src", url);
				svg.classList.add("dsh-bloub-mood-hidden");
				return;
			}
			var size = measureSize(svg);
			var img = document.createElement("img");
			img.className = "dsh-bloub-mood-logo";
			img.alt = "";
			img.setAttribute("aria-hidden", "true");
			// 以原高度为基准放大（见 SIZE_BOOST 注释），宽度同值保持圆形
			img.style.width = size.h * SIZE_BOOST + "px";
			img.style.height = size.h * SIZE_BOOST + "px";
			img.setAttribute("src", url);
			// 紧贴 svg 前插入（保持布局位置）
			parent.insertBefore(img, svg);
			svg.classList.add("dsh-bloub-mood-hidden");
			replaced.set(svg, img);
		}

		/** 全量扫描并替换当前文档里的鲸鱼 */
		function huntAll(mood) {
			if (typeof document === "undefined") return;
			injectStyles();
			var svgs = document.querySelectorAll("svg");
			for (var i = 0; i < svgs.length; i += 1) {
				var svg = svgs[i];
				if (isWhaleSvg(svg)) replaceWhale(svg, mood);
			}
			// 已替换的：src 跟随最新 mood（WeakMap 无法遍历，靠 data 属性登记）
			var imgs = document.querySelectorAll("img.dsh-bloub-mood-logo");
			var url = assetDataUrl(mood);
			if (url) {
				for (var j = 0; j < imgs.length; j += 1) {
					if (imgs[j].getAttribute("src") !== url) imgs[j].setAttribute("src", url);
				}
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

			// React 渲染晚于插件加载 / 重挂载时兜底：DOM 一变就重新猎捕
			if (typeof document !== "undefined") {
				var mo = new MutationObserver(function () {
					huntAll(currentMood);
				});
				mo.observe(document.documentElement, { childList: true, subtree: true });
				// 首次扫一遍（此时布局可能还没出来，observer 会补）
				huntAll(currentMood);
			}
		}
		//#endregion

		exports.apply = apply;
		// 使用 ctx.slots 服务，必须在 inject 里声明（缺了会 cannot get property "slots" without inject）
		exports.inject = ["slots"];
		return module.exports;
	},
});
