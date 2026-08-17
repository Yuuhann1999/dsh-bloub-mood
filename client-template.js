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

		/** BrandWordmark（展开侧栏的 鲸鱼+文字+RC徽章 横版组合）里鲸鱼 path 签名 */
		var WORDMARK_WHALE_PREFIX = "M23.0584";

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

		/** 判断 svg 是否是 BrandWordmark（鲸鱼+文字+RC徽章 组合，viewBox 0 0 182 24） */
		function isWordmarkSvg(svg) {
			if (svg.tagName !== "svg") return false;
			if (svg.getAttribute("viewBox") !== "0 0 182 24") return false;
			var paths = svg.querySelectorAll("path");
			for (var i = 0; i < paths.length; i += 1) {
				var d = paths[i].getAttribute("d");
				if (d && d.indexOf(WORDMARK_WHALE_PREFIX) === 0) return true;
			}
			return false;
		}

		/**
		 * 改造 BrandWordmark：⚫ Yuuhann [工作台]
		 * - 鲸鱼 g[clipPath*=whale-clip] 隐藏，原位放 SVG <image> 动图
		 * - 字母 path（svg 直接子级的 path）全部隐藏，同位放 SVG <text> "Yuuhann"
		 * - HARNESS 徽章：字母 path 隐藏，rect 缩窄并平移到紧挨文字，内插反色
		 *   <text> "工作台"（3 汉字，字号 9，底板宽度自适应）
		 * SVG viewBox 0 0 182 24。排版参数由原版 path 坐标反推。
		 */
		var WORD_TEXT = "Yuuhann";
		var BADGE_TEXT = "工作台";
		/** 徽章与主文字的间距（viewBox 单位） */
		var BADGE_GAP = 5;

		function replaceWordmark(svg, mood) {
			var url = assetDataUrl(mood);
			if (!url) return;
			// 定位鲸鱼 g 和徽章 g
			var gs = svg.querySelectorAll("g");
			var whaleG = null;
			var badgeG = null;
			for (var i = 0; i < gs.length; i += 1) {
				var cp = gs[i].getAttribute("clip-path") || gs[i].getAttribute("clipPath") || "";
				if (cp.indexOf("whale-clip") !== -1 && whaleG === null) whaleG = gs[i];
				if (cp.indexOf("badge-clip") !== -1 && badgeG === null) badgeG = gs[i];
			}
			if (whaleG === null) return;

			// ① 鲸鱼 → 黑球动图（SVG <image>，CSS 动画照常播放）
			var img = svg.querySelector("image.dsh-bloub-mood-logo");
			if (img === null) {
				var ns = "http://www.w3.org/2000/svg";
				img = document.createElementNS(ns, "image");
				img.setAttribute("class", "dsh-bloub-mood-logo");
				img.setAttribute("x", "0");
				img.setAttribute("y", "0.5");
				img.setAttribute("width", "23");
				img.setAttribute("height", "23");
				img.setAttribute("preserveAspectRatio", "xMidYMid meet");
				svg.insertBefore(img, whaleG.parentNode === svg ? whaleG : svg.firstChild);
			}
			if (whaleG.style.display !== "none")
				whaleG.style.setProperty("display", "none", "important");
			var cur = img.getAttribute("href");
			if (cur !== url) {
				img.setAttribute("href", url);
				img.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
			}

			// ② 原字母 path（svg 直接子级的 path，不含 g/defs 内的）全部隐藏
			var kids = svg.children;
			for (var k = 0; k < kids.length; k += 1) {
				var node = kids[k];
				if (node.tagName === "path" && node.parentNode === svg) {
					if (node.style.display !== "none")
						node.style.setProperty("display", "none", "important");
				}
			}

			// ③ 插入 "Yuuhann" 主文字（fill=currentColor，加粗，风格参考原版字标）
			var text = svg.querySelector("text.dsh-bloub-mood-word");
			if (text === null) {
				var ns2 = "http://www.w3.org/2000/svg";
				text = document.createElementNS(ns2, "text");
				text.setAttribute("class", "dsh-bloub-mood-word");
				text.setAttribute("x", "28");
				text.setAttribute("y", "19");
				text.setAttribute("fill", "currentColor");
				text.setAttribute("font-size", "15");
				text.setAttribute("font-weight", "680");
				text.setAttribute("letter-spacing", "0.2");
				text.setAttribute("dominant-baseline", "auto");
				text.textContent = WORD_TEXT;
				svg.insertBefore(text, whaleG);
			}
			if (text.textContent !== WORD_TEXT) text.textContent = WORD_TEXT;

			// ④ 徽章改造：HARNESS 字母隐藏 → rect 缩窄+平移到紧挨主文字 → 反色"工作台"
			//    （badgeG 内的字母 path 隐藏；徽章 g 本身保留——clipPath 跟着 rect 走没意义但无害）
			if (badgeG !== null) {
				var bpaths = badgeG.querySelectorAll("path");
				for (var b = 0; b < bpaths.length; b += 1) {
					if (bpaths[b].style.display !== "none")
						bpaths[b].style.setProperty("display", "none", "important");
				}
			}
			var badgeRect = svg.querySelector("rect");
			var badgeText = svg.querySelector("text.dsh-bloub-mood-badge");
			if (badgeRect !== null) {
				// 主文字实测宽度（getBBox 真浏览器可用；jsdom 回退估算：字数×字号×0.58）
				var wordW = 7 * 15 * 0.58;
				try {
					if (text.getBBox && typeof text.getBBox === "function") {
						var bb = text.getBBox();
						if (bb && bb.width > 0) wordW = bb.width;
					}
				} catch (e) {}
				var pad = 4.5; // 徽章左右内边距
				var bw = BADGE_TEXT.length * 9 + pad * 2; // 3 汉字×字号9 + 两侧padding
				var bx = 28 + wordW + BADGE_GAP;
				if (badgeRect.getAttribute("x") !== String(bx))
					badgeRect.setAttribute("x", String(bx));
				if (badgeRect.getAttribute("width") !== String(bw))
					badgeRect.setAttribute("width", String(bw));
				if (badgeText === null) {
					var ns3 = "http://www.w3.org/2000/svg";
					badgeText = document.createElementNS(ns3, "text");
					badgeText.setAttribute("class", "dsh-bloub-mood-badge");
					badgeText.setAttribute("y", "16.2");
					badgeText.setAttribute("fill", "var(--dsw-alias-label-primary-inverted)");
					badgeText.setAttribute("font-size", "9");
					badgeText.setAttribute("font-weight", "600");
					badgeText.setAttribute("letter-spacing", "0.5");
					badgeText.setAttribute("text-anchor", "middle");
					badgeText.textContent = BADGE_TEXT;
					svg.appendChild(badgeText);
				}
				if (badgeText.textContent !== BADGE_TEXT) badgeText.textContent = BADGE_TEXT;
				var cx = bx + bw / 2; // 底板水平中心
				if (badgeText.getAttribute("x") !== String(cx))
					badgeText.setAttribute("x", String(cx));
			}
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
		 * 清扫孤儿：任何不紧邻（后一个兄弟不是）鲸鱼 svg 的替换 img 一律删除。
		 * wordmark 里的替换是 SVG <image>（在 svg 内部），不算孤儿。
		 * 相邻重复 img（[img1][img2][svg]）也在此自动去重。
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
			// wordmark 里的孤儿 <image>/<text>：所在 svg 已不是 wordmark 则删
			var inners = document.querySelectorAll(
				"svg image.dsh-bloub-mood-logo, svg text.dsh-bloub-mood-word, svg text.dsh-bloub-mood-badge",
			);
			for (var k = 0; k < inners.length; k += 1) {
				var im = inners[k];
				var root = im.closest("svg");
				if (root === null || !isWordmarkSvg(root)) {
					if (im.parentNode !== null) im.parentNode.removeChild(im);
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

		/** 全量猎捕：先清扫孤儿，再替换 FishLogo 与 BrandWordmark（自愈式） */
		function huntAll(mood) {
			if (typeof document === "undefined") return;
			injectStyles();
			sweepOrphans();
			var svgs = document.querySelectorAll("svg");
			for (var i = 0; i < svgs.length; i += 1) {
				var svg = svgs[i];
				if (isWordmarkSvg(svg)) {
					replaceWordmark(svg, mood);
				} else if (isWhaleSvg(svg)) {
					replaceWhale(svg, mood);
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
