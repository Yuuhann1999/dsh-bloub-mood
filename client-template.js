// dsh-bloub-mood — browser half (client plugin bundle).
//
// 动态心情图标：按会话状态（running / pendingInteraction / completed / idle / sleepy）
// 切换 favicon 和界内 logo 为 bloub 动画 SVG。
//
// 可配置（设置 → 心情图标 / Mood）：
// - 形状（8 种）与颜色（12 种，运行时替换 SVG 身体色，素材以 encre 内嵌）
// - 主字标文字（默认 "Yuuhann"）与徽章文字（默认 "工作台"，留空隐藏徽章）
// 表情固定映射会话状态，不开放配置。
//
// 与 React 共存三铁律：内联 style 隐藏（活过 className 重写）、孤儿清扫（防累积）、
// attribute 监听（自愈）。设置注入仿 dsh-dream-skin：settings.section + item slots。
//
// 此文件是模板：占位符 /*__ASSETS__*/ 由 build.mjs 替换为嵌套素材对象。

window.__ModuleLoader__.load({
	id: "dsh-bloub-mood",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let jsxRuntime = require("react/jsx-runtime");

		//#region 内嵌素材（build.mjs 生成）：EMBEDDED[shape][mood] = svg 文本（encre 墨色）
		var EMBEDDED = /*__ASSETS__*/ {};
		/** 引擎原生剧本 GIF（build.mjs 注入 base64）：SCRIPT_GIFS[shape][mood] = dataURL */
		var SCRIPT_GIFS = /*__SCRIPT_GIFS__*/ {};
		//#endregion

		//#region 常量与配置
		var SHAPES = [
			{ id: "cercle", zh: "圆形" },
			{ id: "galet", zh: "卵石" },
			{ id: "squircle", zh: "圆角方" },
			{ id: "capsule", zh: "胶囊" },
			{ id: "triangle", zh: "三角" },
			{ id: "hexagone", zh: "六边形" },
			{ id: "nuage", zh: "云朵" },
			{ id: "goutte", zh: "水滴" },
		];
		var COLORS = [
			{ id: "encre", zh: "墨黑", hex: "#0a0a0c" },
			{ id: "brun", zh: "棕色", hex: "#8b5e3c" },
			{ id: "rouge", zh: "红色", hex: "#e8483f" },
			{ id: "orange", zh: "橙色", hex: "#f08a24" },
			{ id: "ambre", zh: "琥珀", hex: "#f0b429" },
			{ id: "vert", zh: "绿色", hex: "#3ecf8e" },
			{ id: "turquoise", zh: "青绿", hex: "#2fbfa0" },
			{ id: "bleu", zh: "蓝色", hex: "#3b93f0" },
			{ id: "violet", zh: "紫色", hex: "#8b5cf6" },
			{ id: "rose", zh: "玫粉", hex: "#e152b0" },
			{ id: "gris", zh: "灰色", hex: "#a3a3a3" },
			{ id: "creme", zh: "奶油", hex: "#f1efe9" },
		];
		/** 素材源色（encre）及其大写变体——换色时一并替换 */
		var SOURCE_BODY_COLOR = "#0a0a0c";

		var SLEEPY_AFTER_MS = 2 * 60 * 1000;
		/** 16 表情（中文标签 + EMBEDDED 键） */
		var EXPRESSIONS = [
			{ id: "neutre", zh: "平静" },
			{ id: "attentif", zh: "专注" },
			{ id: "surpris", zh: "惊讶" },
			{ id: "excite", zh: "兴奋" },
			{ id: "heureux", zh: "开心" },
			{ id: "hilare", zh: "大笑" },
			{ id: "colere", zh: "生气" },
			{ id: "triste", zh: "难过" },
			{ id: "effraye", zh: "害怕" },
			{ id: "mefiant", zh: "怀疑" },
			{ id: "confus", zh: "困惑" },
			{ id: "curieux", zh: "好奇" },
			{ id: "fier", zh: "得意" },
			{ id: "timide", zh: "羞怯" },
			{ id: "blase", zh: "无趣" },
			{ id: "somnolent", zh: "困倦" },
		];
		/** mood → 表情（状态机映射，固定） */
		var MOOD_EXPR = {
			idle: "neutre",
			running: "attentif",
			interaction: "curieux",
			completed: "fier",
			sleepy: "somnolent",
		};

		var WHALE_PATH_PREFIX = "M22.9168";
		var WORDMARK_WHALE_PREFIX = "M23.0584";
		var SIZE_BOOST = 1.25;
		var BADGE_GAP = 5;

		/** i18n：注册到客户端 locale 服务（apply 里 register/bind），跟随 DSH 界面语言实时切换 */
		var LOCALE_NS = "bloubMood";
		var t = function (key) { return key; };
		var ZH_DICT = {
			"nav": "心情图标",
			"state.on": "已启用", "state.off": "已停用",
			"plugin.aria": "启用心情图标",
			"alt.preview": "预览",
			"title.expr": "表情", "title.shape": "形状", "title.color": "颜色", "title.text": "文字",
			"ph.wordmark": "主字标（默认 Yuuhann）",
			"ph.badge": "徽章（留空隐藏）",
			"ph.heroTitle": "首页标题（留空用默认）",
			"ph.heroBadge": "首页徽章（留空隐藏）",
			"dt.title": "桌面启动", "dt.aria": "启用桌面启动", "dt.iconTitle": "图标",
			"dt.icon.classic": "经典黑球", "dt.icon.joy": "大笑鹅卵石", "dt.icon.excite": "兴奋胶囊",
			"dt.launch": "双击即用",
			"dt.hint.off": "开启后生成桌面入口，双击即用。",
			"dt.loading": "连接宿主服务…",
			"dt.unreach": "宿主服务不可达，重启 dsh web 后重试",
			"dt.unsup": "当前平台不支持（仅 macOS / Windows）",
			"shape.cercle": "圆形", "shape.galet": "卵石", "shape.squircle": "圆角方", "shape.capsule": "胶囊",
			"shape.triangle": "三角", "shape.hexagone": "六边形", "shape.nuage": "云朵", "shape.goutte": "水滴",
			"color.encre": "墨黑", "color.brun": "棕色", "color.rouge": "红色", "color.orange": "橙色",
			"color.ambre": "琥珀", "color.vert": "绿色", "color.turquoise": "青绿", "color.bleu": "蓝色",
			"color.violet": "紫色", "color.rose": "玫粉", "color.gris": "灰色", "color.creme": "奶油",
			"expr.neutre": "平静", "expr.attentif": "专注", "expr.surpris": "惊讶", "expr.excite": "兴奋",
			"expr.heureux": "开心", "expr.hilare": "大笑", "expr.colere": "生气", "expr.triste": "难过",
			"expr.effraye": "害怕", "expr.mefiant": "怀疑", "expr.confus": "困惑", "expr.curieux": "好奇",
			"expr.fier": "得意", "expr.timide": "羞怯", "expr.blase": "无趣", "expr.somnolent": "困倦",
		};
		var EN_DICT = {
			"nav": "Mood",
			"state.on": "Enabled", "state.off": "Disabled",
			"plugin.aria": "Enable mood icons",
			"alt.preview": "Preview",
			"title.expr": "Expression", "title.shape": "Shape", "title.color": "Color", "title.text": "Text",
			"ph.wordmark": "Wordmark (default Yuuhann)",
			"ph.badge": "Badge (empty to hide)",
			"ph.heroTitle": "Home title (empty for default)",
			"ph.heroBadge": "Home badge (empty to hide)",
			"dt.title": "Desktop launch", "dt.aria": "Enable desktop launch", "dt.iconTitle": "Icon",
			"dt.icon.classic": "Classic orb", "dt.icon.joy": "Laughing pebble", "dt.icon.excite": "Excited capsule",
			"dt.launch": "Double-click to launch",
			"dt.hint.off": "Creates a desktop entry; double-click to launch.",
			"dt.loading": "Connecting…",
			"dt.unreach": "Host service unreachable; restart dsh web",
			"dt.unsup": "Unsupported platform (macOS / Windows only)",
			"shape.cercle": "Circle", "shape.galet": "Pebble", "shape.squircle": "Squircle", "shape.capsule": "Capsule",
			"shape.triangle": "Triangle", "shape.hexagone": "Hexagon", "shape.nuage": "Cloud", "shape.goutte": "Drop",
			"color.encre": "Ink", "color.brun": "Brown", "color.rouge": "Red", "color.orange": "Orange",
			"color.ambre": "Amber", "color.vert": "Green", "color.turquoise": "Teal", "color.bleu": "Blue",
			"color.violet": "Violet", "color.rose": "Pink", "color.gris": "Gray", "color.creme": "Cream",
			"expr.neutre": "Calm", "expr.attentif": "Focused", "expr.surpris": "Surprised", "expr.excite": "Excited",
			"expr.heureux": "Happy", "expr.hilare": "Hilarious", "expr.colere": "Angry", "expr.triste": "Sad",
			"expr.effraye": "Scared", "expr.mefiant": "Skeptical", "expr.confus": "Confused", "expr.curieux": "Curious",
			"expr.fier": "Proud", "expr.timide": "Shy", "expr.blase": "Bored", "expr.somnolent": "Sleepy",
		};

		/** 配置（localStorage 持久化） */
		var LS_KEY = "dsh-bloub-mood:config";
		var DEFAULT_CONFIG = {
			enabled: true,     // 总开关：false = 完全恢复官方原样
			defaultExpr: "neutre", // 默认表情（16 选 1，空闲时的初始表情）
			shape: "cercle",
			color: "encre",
			wordText: "Yuuhann",
			badgeText: "工作台",
			heroHeadline: "",   // 首页标题（空 = 保留原生 "探索未至之境"）
			heroBadge: "预览版", // 首页徽章（空 = 隐藏）
		};

		function loadConfig() {
			var c = { ...DEFAULT_CONFIG };
			try {
				var raw = localStorage.getItem(LS_KEY);
				if (raw) {
					var saved = JSON.parse(raw);
					for (var k in DEFAULT_CONFIG) {
						if (saved[k] !== undefined && saved[k] !== null) c[k] = saved[k];
					}
				}
			} catch (e) {}
			if (!SHAPES.some(function (s) { return s.id === c.shape; })) c.shape = DEFAULT_CONFIG.shape;
			if (!COLORS.some(function (s) { return s.id === c.color; })) c.color = DEFAULT_CONFIG.color;
			var exprIds = ["neutre","attentif","surpris","excite","heureux","hilare","colere","triste","effraye","mefiant","confus","curieux","fier","timide","blase","somnolent"];
			if (exprIds.indexOf(c.defaultExpr) < 0) c.defaultExpr = DEFAULT_CONFIG.defaultExpr;
			return c;
		}
		var config = loadConfig();
		function saveConfig() {
			try {
				localStorage.setItem(LS_KEY, JSON.stringify(config));
			} catch (e) {}
		}

		/** 当前 mood（模块级） */
		var currentMood = "idle";

		/** 手动表情（点击图标随机切换；null=自动模式）。状态变化时自动退出。 */
		var manualExpr = null;

		/** 宿主 DOM 原值账本：插件停用/卸载时精确恢复，不依赖 React 重渲染。 */
		var originalTexts = [];
		var originalStyles = [];
		var originalAttrs = [];

		function rememberText(el) {
			if (originalTexts.some(function (row) { return row.el === el; })) return;
			originalTexts.push({ el: el, value: el.textContent });
		}

		function setHostText(el, value) {
			rememberText(el);
			if (el.textContent !== value) el.textContent = value;
		}

		function restoreHostText(el) {
			var row = originalTexts.find(function (item) { return item.el === el; });
			if (row && el.textContent !== row.value) el.textContent = row.value;
		}

		function rememberStyle(el, property) {
			if (originalStyles.some(function (row) { return row.el === el && row.property === property; })) return;
			originalStyles.push({
				el: el,
				property: property,
				value: el.style.getPropertyValue(property),
				priority: el.style.getPropertyPriority(property),
			});
		}

		function setHostStyle(el, property, value, priority) {
			rememberStyle(el, property);
			if (el.style.getPropertyValue(property) !== value || el.style.getPropertyPriority(property) !== (priority || "")) {
				el.style.setProperty(property, value, priority || "");
			}
		}

		function removeHostStyle(el, property) {
			rememberStyle(el, property);
			if (el.style.getPropertyValue(property)) el.style.removeProperty(property);
		}

		function rememberAttr(el, name) {
			if (originalAttrs.some(function (row) { return row.el === el && row.name === name; })) return;
			originalAttrs.push({ el: el, name: name, had: el.hasAttribute(name), value: el.getAttribute(name) });
		}

		function setHostAttr(el, name, value) {
			rememberAttr(el, name);
			if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
		}

		function restoreHostDom() {
			for (var i = originalTexts.length - 1; i >= 0; i -= 1) {
				var text = originalTexts[i];
				if (text.el.isConnected) text.el.textContent = text.value;
			}
			for (var j = originalAttrs.length - 1; j >= 0; j -= 1) {
				var attr = originalAttrs[j];
				if (!attr.el.isConnected) continue;
				if (attr.had) attr.el.setAttribute(attr.name, attr.value);
				else attr.el.removeAttribute(attr.name);
			}
			for (var k = originalStyles.length - 1; k >= 0; k -= 1) {
				var style = originalStyles[k];
				if (!style.el.isConnected) continue;
				if (style.value) style.el.style.setProperty(style.property, style.value, style.priority);
				else style.el.style.removeProperty(style.property);
			}
			originalTexts = [];
			originalAttrs = [];
			originalStyles = [];
		}
		//#endregion

		//#region 素材体系（双轨：单表情 SVG 壳 + 剧本 bodyMorph 帧动画）
		var dataUrlCache = {};

		/**
		 * 素材 → data URL。手动表情（manualExpr 传入 16 表情 id）只用单表情轨道；
		 * 自动状态走剧本轨道（有 SCRIPTS 数据时 d:path() 连续形变，无则回退单表情）。
		 */
		function assetDataUrl(mood, manualExpr) {
			var expr = manualExpr || MOOD_EXPR[mood] || "neutre";
			// idle 状态尊重 defaultExpr（用户设置的默认表情）
			if (!manualExpr && mood === "idle" && config.defaultExpr) expr = config.defaultExpr;
			var key = config.shape + "|" + config.color + "|" + mood + "|" + expr;
			if (dataUrlCache[key] !== undefined) return dataUrlCache[key];
			var table = EMBEDDED[config.shape] || EMBEDDED.cercle;
			var svg = table[expr] || table.neutre;
			if (!svg && EMBEDDED.cercle) svg = EMBEDDED.cercle[expr] || EMBEDDED.cercle.neutre;
			if (!svg) return (dataUrlCache[key] = null);
			// 剧本轨道（仅自动状态）：sleepy GIF 只有三个点，会让 logo 本体消失，因此使用完整困倦 SVG
			if (!manualExpr && mood !== "sleepy" && SCRIPT_GIFS) {
				var gtab = SCRIPT_GIFS[config.shape] || SCRIPT_GIFS.cercle;
				var gif = gtab[mood] || gtab.idle;
				if (gif) {
					// GIF 不能字符串换色 —— 换色时回退 SVG 表情轨道
					if (config.color === "encre") return (dataUrlCache[key] = gif);
				}
			}
			if (config.color !== "encre") {
				var hex = (COLORS.find(function (c) { return c.id === config.color; }) || {}).hex || SOURCE_BODY_COLOR;
				svg = svg.split(SOURCE_BODY_COLOR).join(hex);
			}
			return (dataUrlCache[key] = "data:image/svg+xml," + encodeURIComponent(svg));
		}
		function invalidateAssets() {
			dataUrlCache = {};
		}
		//#endregion

		//#region favicon
		var faviconLink = null;
		var faviconOriginalHref = null;
		var faviconOriginalType = null;
		var faviconOriginalHadType = false;
		var faviconCreated = false;
		var faviconCaptured = false;

		function ensureFaviconLink() {
			if (faviconLink !== null && document.head.contains(faviconLink)) return faviconLink;
			var link = document.querySelector('link[rel~="icon"]');
			if (link === null) {
				link = document.createElement("link");
				link.setAttribute("rel", "icon");
				document.head.appendChild(link);
				faviconCreated = true;
			}
			faviconLink = link;
			if (!faviconCaptured) {
				faviconOriginalHref = link.getAttribute("href");
				faviconOriginalHadType = link.hasAttribute("type");
				faviconOriginalType = link.getAttribute("type");
				faviconCaptured = true;
			}
			return link;
		}

		function setFaviconUrl(url) {
			var link = ensureFaviconLink();
			var type = url.indexOf("data:image/gif") === 0 ? "image/gif" : "image/svg+xml";
			if (link.getAttribute("type") !== type) link.setAttribute("type", type);
			if (link.getAttribute("href") !== url) link.setAttribute("href", url);
		}

		function setFavicon(mood) {
			if (typeof document === "undefined") return;
			var url = assetDataUrl(mood);
			if (!url) return;
			setFaviconUrl(url);
		}
		//#endregion

		//#region whale hunter（FishLogo + BrandWordmark，自愈式）
		var styleEl = null;
		function injectStyles() {
			if (styleEl !== null || typeof document === "undefined") return;
			styleEl = document.getElementById("dsh-bloub-mood-styles");
			if (styleEl === null) {
				styleEl = document.createElement("style");
				styleEl.id = "dsh-bloub-mood-styles";
				styleEl.textContent =
					"img.dsh-bloub-mood-logo { object-fit: contain; display: inline-block; pointer-events: auto; }\n" +
					"img.dsh-bloub-mood-logo, svg image.dsh-bloub-mood-logo { cursor: pointer; }\n" +
					"svg image.dsh-bloub-mood-logo { pointer-events: all; }\n" +
					".dsh-bloub-mood-logo:active { opacity: 0.75; }";
				document.head.appendChild(styleEl);
			}
		}

		/** 点击随机表情（事件委托：img 或 SVG image 都命中）。 */
		function handleLogoClick(ev) {
			if (!config.enabled) return;
			var t = ev.target;
			var el = null;
			if (t && t.closest) el = t.closest(".dsh-bloub-mood-logo");
			if (el === null && t && t.classList && t.classList.contains("dsh-bloub-mood-logo")) el = t;
			// 点击目标是我们 img 的小容器（brand 按钮 / fishHitbox span）：向下找注入元素。
			// 只对button/span等小容器生效——div/body大容器向下搜会误伤空白点击。
			if (el === null && t && t.querySelector && (t.tagName === "BUTTON" || t.tagName === "SPAN")) {
				var inner = t.querySelector("img.dsh-bloub-mood-logo, svg image.dsh-bloub-mood-logo");
				if (inner !== null) el = inner;
			}
			if (el === null) return;
			randomizeExpression();
		}

		/** 随机切表情（点击 logo 触发；Slot 版品牌图标也复用） */
		function randomizeExpression() {
			if (!config.enabled) return;
			var pool = EXPRESSIONS.map(function (x) { return x.id; }).filter(function (e) { return e !== manualExpr; });
			manualExpr = pool[Math.floor(Math.random() * pool.length)];
			applyMoodEverywhere(currentMood);
		}

		function isWhaleSvg(svg) {
			if (svg.tagName !== "svg") return false;
			var paths = svg.querySelectorAll("path");
			for (var i = 0; i < paths.length; i += 1) {
				var d = paths[i].getAttribute("d");
				if (d && d.indexOf(WHALE_PATH_PREFIX) === 0) return true;
			}
			return false;
		}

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

		function sweepOrphans() {
			var imgs = document.querySelectorAll("img.dsh-bloub-mood-logo");
			for (var i = 0; i < imgs.length; i += 1) {
				var img = imgs[i];
				// Slot 渲染的 img（React 生命周期管理）不走鲸鱼手术的父子校验
				if (img.closest("[data-slot]") !== null) continue;
				var next = img.nextElementSibling;
				var attached = next !== null && next.tagName === "svg" && isWhaleSvg(next);
				if (!attached && img.parentNode !== null) img.parentNode.removeChild(img);
			}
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
				var size = measureSize(svg);
				img = document.createElement("img");
				img.className = "dsh-bloub-mood-logo";
				img.alt = "";
				img.setAttribute("aria-hidden", "true");
				img.style.width = size.h * SIZE_BOOST + "px";
				img.style.height = size.h * SIZE_BOOST + "px";
				parent.insertBefore(img, svg);
			}
			if (svg.style.display !== "none") setHostStyle(svg, "display", "none", "important");
			if (img.getAttribute("src") !== url) img.setAttribute("src", url);
			// GIF（316 viewBox 主体63%）比 SVG（250 viewBox 80%）小 ~20%：
			// GIF 放大 width/height + 负 margin 抵消布局膨胀（视觉对齐 SVG、容器不变）
			var isGif = url.indexOf("data:image/gif") === 0;
			var nativeH = parseFloat(svg.getAttribute("height")) || size.h;
			var boost = isGif ? SIZE_BOOST * 1.264 : SIZE_BOOST;
			var wantPx = Math.round(nativeH * boost * 10) / 10;
			var wNow = parseFloat(img.style.width) || 0;
			if (Math.abs(wNow - wantPx) > 0.5) {
				img.style.width = wantPx + "px";
				img.style.height = wantPx + "px";
				var extra = wantPx - nativeH * SIZE_BOOST;
				img.style.marginLeft = -extra / 2 + "px";
				img.style.marginRight = -extra / 2 + "px";
			}
		}

		/** BrandWordmark 手术：⚫ <wordText> [<badgeText>]（徽章文字留空则隐藏徽章） */
		function replaceWordmark(svg, mood) {
			var url = assetDataUrl(mood);
			if (!url) return;
			var gs = svg.querySelectorAll("g");
			var whaleG = null;
			var badgeG = null;
			for (var i = 0; i < gs.length; i += 1) {
				var cp = gs[i].getAttribute("clip-path") || gs[i].getAttribute("clipPath") || "";
				if (cp.indexOf("whale-clip") !== -1 && whaleG === null) whaleG = gs[i];
				if (cp.indexOf("badge-clip") !== -1 && badgeG === null) badgeG = gs[i];
			}
			if (whaleG === null) return;

			// ① 鲸鱼 → 动图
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
			if (whaleG.style.display !== "none") setHostStyle(whaleG, "display", "none", "important");
			var cur = img.getAttribute("href");
			if (cur !== url) {
				img.setAttribute("href", url);
				img.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
				// GIF（316 viewBox 主体 63%）放大到与 SVG（250 viewBox 80%）视觉一致: 23 * 1.264 ≈ 29
				var isGif = url.indexOf("data:image/gif") === 0;
				img.setAttribute("width", isGif ? "29" : "23");
				img.setAttribute("height", isGif ? "29" : "23");
				img.setAttribute("x", isGif ? "-3" : "0");
			}

			// ② 主字标（隐藏原字母 path，插入配置文字）
			var kids = svg.children;
			for (var k = 0; k < kids.length; k += 1) {
				var node = kids[k];
				if (node.tagName === "path" && node.parentNode === svg) {
					if (node.style.display !== "none") setHostStyle(node, "display", "none", "important");
				}
			}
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
				svg.insertBefore(text, whaleG);
			}
			if (text.textContent !== config.wordText) text.textContent = config.wordText;

			// ③ 徽章（文字留空 → 隐藏底板+文字）
			var badgeRect = svg.querySelector("rect");
			var badgeText = svg.querySelector("text.dsh-bloub-mood-badge");
			if (!config.badgeText) {
				if (badgeRect !== null && badgeRect.style.display !== "none") setHostStyle(badgeRect, "display", "none", "important");
				if (badgeText !== null && badgeText.parentNode !== null)
					badgeText.parentNode.removeChild(badgeText);
				return;
			}
			if (badgeG !== null) {
				var bpaths = badgeG.querySelectorAll("path");
				for (var b = 0; b < bpaths.length; b += 1) {
					if (bpaths[b].style.display !== "none") setHostStyle(bpaths[b], "display", "none", "important");
				}
			}
			if (badgeRect === null) return;
			var wordW = 7 * 15 * 0.58;
			try {
				if (text.getBBox && typeof text.getBBox === "function") {
					var bb = text.getBBox();
					if (bb && bb.width > 0) wordW = bb.width;
				}
			} catch (e) {}
			var unitsPerChar = config.badgeText.charCodeAt(0) > 255 ? 9 : 5.2;
			var pad = 4.5;
			var bw = config.badgeText.length * unitsPerChar + pad * 2;
			var bx = 28 + wordW + BADGE_GAP;
			if (badgeRect.style.display === "none") removeHostStyle(badgeRect, "display");
			if (badgeRect.getAttribute("x") !== String(bx)) setHostAttr(badgeRect, "x", bx);
			if (badgeRect.getAttribute("width") !== String(bw)) setHostAttr(badgeRect, "width", bw);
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
				svg.appendChild(badgeText);
			}
			if (badgeText.textContent !== config.badgeText)
				badgeText.textContent = config.badgeText;
			var cx = bx + bw / 2;
			if (badgeText.getAttribute("x") !== String(cx))
				badgeText.setAttribute("x", String(cx));
		}

		/**
		 * 首页 hero 文字替换（探索未至之境 / 预览版）。
		 * 直接改 textContent：字体/颜色/布局全保留原生。compare-before-set 防自愈循环。
		 * heroHeadline 为空 → 保留原文（不干预）；heroBadge 为空 → 隐藏徽章。
		 */
		function replaceHeroText() {
			var heads = document.querySelectorAll(".pXSMma_headlineText");
			for (var i = 0; i < heads.length; i += 1) {
				if (config.heroHeadline) setHostText(heads[i], config.heroHeadline);
				else restoreHostText(heads[i]);
			}
			var badges = document.querySelectorAll(".pXSMma_previewBadge");
			for (var j = 0; j < badges.length; j += 1) {
				var el = badges[j];
				if (!config.heroBadge) {
					if (el.style.display !== "none") setHostStyle(el, "display", "none", "important");
				} else {
					if (el.style.display === "none") removeHostStyle(el, "display");
					setHostText(el, config.heroBadge);
				}
			}
		}

		/**
		 * 还原一切为官方原样：移除注入的 img/text，显示原生鲸鱼/字母/徽章，
		 * 还原首页文字与 favicon。enabled=false 时由 huntAll 调用（含 observer 自愈）。
		 */
		function teardownAll() {
			teardownBrandSlots();
			if (typeof document === "undefined") return;
			// 移除注入的 <img>（FishLogo 位）
			var imgs = document.querySelectorAll("img.dsh-bloub-mood-logo");
			for (var i = 0; i < imgs.length; i += 1) {
				if (imgs[i].parentNode !== null) imgs[i].parentNode.removeChild(imgs[i]);
			}
			// wordmark 内部：移除注入的 image/text，还原字母/鲸鱼/徽章
			var marks = document.querySelectorAll("svg");
			for (var j = 0; j < marks.length; j += 1) {
				var svg = marks[j];
				if (!isWordmarkSvg(svg)) continue;
				var inners = svg.querySelectorAll("image.dsh-bloub-mood-logo, text.dsh-bloub-mood-word, text.dsh-bloub-mood-badge");
				for (var k = 0; k < inners.length; k += 1) {
					if (inners[k].parentNode !== null) inners[k].parentNode.removeChild(inners[k]);
				}
			}
			// 设置页导航：移除注入图片，原齿轮由原值账本恢复。
			var navIcons = document.querySelectorAll("img.dsh-bloub-nav-icon");
			for (var n = 0; n < navIcons.length; n += 1) {
				if (navIcons[n].parentNode !== null) navIcons[n].parentNode.removeChild(navIcons[n]);
			}
			// Oil 品牌区：移除注入的字标/徽章 span（img 已由上方统一清理，
			// 被隐藏的 oilBrandIcon/oilBrandText 由 restoreHostDom 账本还原）
			var oilMarks = document.querySelectorAll(
				"span.oilBrand span.dsh-bloub-mood-word, span.oilBrand span.dsh-bloub-mood-badge",
			);
			for (var o = 0; o < oilMarks.length; o += 1) {
				if (oilMarks[o].parentNode !== null) oilMarks[o].parentNode.removeChild(oilMarks[o]);
			}
			// 精确还原 FishLogo、wordmark、Hero 与导航宿主节点。
			restoreHostDom();
			// favicon 还原
			restoreFaviconOfficial();
			// 注入的样式表移除
			if (styleEl !== null) {
				if (styleEl.parentNode !== null) styleEl.parentNode.removeChild(styleEl);
				styleEl = null;
			}
		}

		/** favicon 还原为官方 /favicon.svg */
		function restoreFaviconOfficial() {
			if (faviconLink === null || !faviconCaptured) return;
			if (faviconCreated) {
				if (faviconLink.parentNode !== null) faviconLink.parentNode.removeChild(faviconLink);
			} else {
				if (faviconOriginalHref !== null) faviconLink.setAttribute("href", faviconOriginalHref);
				else faviconLink.removeAttribute("href");
				if (faviconOriginalHadType) faviconLink.setAttribute("type", faviconOriginalType);
				else faviconLink.removeAttribute("type");
			}
			faviconLink = null;
			faviconOriginalHref = null;
			faviconOriginalType = null;
			faviconOriginalHadType = false;
			faviconCreated = false;
			faviconCaptured = false;
		}

/** 设置页导航图标：把"心情图标 / Mood"行的齿轮换成黑球表情（DOM 后处理） */
		function navIconUrl() {
			var tbl = EMBEDDED[config.shape] || EMBEDDED.cercle;
			var iconSvg = tbl[config.defaultExpr] || tbl.neutre || (EMBEDDED.cercle && EMBEDDED.cercle.neutre);
			if (!iconSvg) return null;
			if (config.color !== "encre") {
				var hex2 = (COLORS.find(function (c) { return c.id === config.color; }) || {}).hex || SOURCE_BODY_COLOR;
				iconSvg = iconSvg.split(SOURCE_BODY_COLOR).join(hex2);
			}
			return "data:image/svg+xml," + encodeURIComponent(iconSvg);
		}

		function replaceSettingsNavIcon() {
			if (typeof document === "undefined") return;
			var cells = document.querySelectorAll('button[aria-current], button[class*="navCell"]');
			for (var i = 0; i < cells.length; i += 1) {
				var cell = cells[i];
				var label = cell.textContent || "";
				if (label.indexOf(t("nav")) < 0 && label.indexOf("心情图标") < 0 && label.indexOf("Mood") < 0) continue;
				var url = navIconUrl();
				if (url === null) continue;
				var existing = cell.querySelector("img.dsh-bloub-nav-icon");
				if (existing !== null) {
					// 已替换：src 跟随最新配置（表情/形状/颜色变化即时刷新）
					if (existing.getAttribute("src") !== url) existing.setAttribute("src", url);
					continue;
				}
				// 首次替换齿轮 svg
				var gear = cell.querySelector("svg");
				if (gear === null) continue;
				var icon = document.createElement("img");
				icon.className = "dsh-bloub-nav-icon";
				icon.src = url;
				icon.alt = "";
				icon.setAttribute("aria-hidden", "true");
				icon.style.cssText = "width:16px;height:16px;object-fit:contain;display:block;";
				setHostStyle(gear, "display", "none", "important");
				gear.parentNode.insertBefore(icon, gear.nextSibling);
			}
		}

		/** dsh-oil-creator 品牌接管：Oil 以 priority -1 整体替换 sidebar 槽，其品牌区
		 *  （span.oilBrand = 硬编码图标+文字）不渲染 sidebar.brand.mark 插槽，Slot 通道
		 *  失效——直接手术其 DOM：藏 Oil 图标/文字，注入 bloub 动图与自定义字标。
		 *  折叠栏（railBrand 内 compact 变体无文字）只换图标。React 重渲染由
		 *  MutationObserver 自愈（同鲸鱼手术）；隐藏走 setHostStyle 账本，停用时还原。 */
		function replaceOilBrand(mood) {
			var brands = document.querySelectorAll("span.oilBrand");
			for (var i = 0; i < brands.length; i += 1) {
				var brand = brands[i];
				var compact = brand.querySelector("span.oilBrandText") === null;
				var oilIcon = brand.querySelector("img.oilBrandIcon");
				var oilText = brand.querySelector("span.oilBrandText");
				if (oilIcon !== null && oilIcon.style.display !== "none") {
					setHostStyle(oilIcon, "display", "none", "important");
				}
				if (oilText !== null && oilText.style.display !== "none") {
					setHostStyle(oilText, "display", "none", "important");
				}

				var url = assetDataUrl(mood);
				if (!url) continue;
				var img = brand.querySelector("img.dsh-bloub-mood-logo");
				if (img === null) {
					img = document.createElement("img");
					img.className = "dsh-bloub-mood-logo";
					img.alt = "";
					img.setAttribute("aria-hidden", "true");
					img.style.cssText =
						"width:24px;height:24px;flex:none;border-radius:999px;object-fit:contain;display:inline-block;";
					brand.insertBefore(img, brand.firstChild);
				}
				if (img.getAttribute("src") !== url) img.setAttribute("src", url);

				if (compact) continue;
				var word = brand.querySelector("span.dsh-bloub-mood-word");
				if (word === null) {
					word = document.createElement("span");
					word.className = "dsh-bloub-mood-word";
					word.style.cssText =
						"min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
						"font-size:16px;font-weight:650;letter-spacing:-0.03em;line-height:1;color:inherit;";
					brand.appendChild(word);
				}
				if (word.textContent !== config.wordText) word.textContent = config.wordText;

				var badge = brand.querySelector("span.dsh-bloub-mood-badge");
				if (config.badgeText) {
					if (badge === null) {
						badge = document.createElement("span");
						badge.className = "dsh-bloub-mood-badge";
						badge.style.cssText =
							"flex:none;height:16px;line-height:16px;padding:0 6px;border-radius:999px;" +
							"font-size:10px;letter-spacing:0.02em;background:var(--dsw-alias-label-primary);" +
							"color:var(--dsw-alias-label-primary-inverted);";
						brand.appendChild(badge);
					}
					if (badge.textContent !== config.badgeText) badge.textContent = config.badgeText;
				} else if (badge !== null && badge.parentNode !== null) {
					badge.parentNode.removeChild(badge);
				}
			}
		}

		function huntAll(mood) {
			if (typeof document === "undefined") return;
			if (!config.enabled) {
				teardownAll();
				return;
			}
			injectStyles();
			sweepOrphans();
			replaceHeroText();
			replaceSettingsNavIcon();
			replaceOilBrand(mood);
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

		//#region 配置变更应用
		/** 应用当前显示（手动表情优先于状态 mood） */
		function applyMoodEverywhere(mood) {
			if (!config.enabled) {
				manualExpr = null;
				teardownAll();
				return;
			}
			ensureBrandSlots();
			if (manualExpr) {
				setFaviconManual(manualExpr);
				huntAllManual(manualExpr);
			} else {
				setFavicon(mood);
				huntAll(mood);
			}
			broadcastRefresh();
		}

		function setFaviconManual(expr) {
			var url = assetDataUrl("idle", expr);
			if (!url || typeof document === "undefined") return;
			setFaviconUrl(url);
		}

		function huntAllManual(expr) {
			if (typeof document === "undefined") return;
			if (!config.enabled) {
				teardownAll();
				return;
			}
			injectStyles();
			sweepOrphans();
			replaceHeroText();
			replaceSettingsNavIcon();
			var svgs = document.querySelectorAll("svg");
			for (var i = 0; i < svgs.length; i += 1) {
				var svg = svgs[i];
				if (isWordmarkSvg(svg)) replaceWordmarkManual(svg, expr);
				else if (isWhaleSvg(svg)) replaceWhaleManual(svg, expr);
			}
		}

		function replaceWhaleManual(svg, expr) {
			var url = assetDataUrl("idle", expr);
			if (!url) return;
			var prev = svg.previousElementSibling;
			var img = prev && prev.classList && prev.classList.contains("dsh-bloub-mood-logo") ? prev : null;
			if (img === null) { replaceWhale(svg, "idle"); return; }
			if (img.getAttribute("src") !== url) img.setAttribute("src", url);
			// 手动表情是 SVG 轨道 —— 尺寸回落到无 GIF 放大状态
			var nativeH = parseFloat(svg.getAttribute("height")) || 24;
			var wantPx = Math.round(nativeH * SIZE_BOOST * 10) / 10;
			if (Math.abs((parseFloat(img.style.width) || 0) - wantPx) > 0.5) {
				img.style.width = wantPx + "px";
				img.style.height = wantPx + "px";
				img.style.marginLeft = "0px";
				img.style.marginRight = "0px";
			}
		}

		function replaceWordmarkManual(svg, expr) {
			var url = assetDataUrl("idle", expr);
			if (!url) return;
			var img = svg.querySelector("image.dsh-bloub-mood-logo");
			if (img === null) { replaceWordmark(svg, "idle"); return; }
			if (img.getAttribute("href") !== url) {
				img.setAttribute("href", url);
				img.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
			}
			// 手动表情 = SVG 轨道：尺寸重置到原始 23×23（GIF 播放时是 29，不重置会底部裁切）
			img.setAttribute("width", "23");
			img.setAttribute("height", "23");
			img.setAttribute("x", "0");
		}

		function applyConfigChange() {
			invalidateAssets();
			applyMoodEverywhere(currentMood);
		}
		//#endregion

		//#region 品牌位 Slot（DSH ≥ 0.1.1：官方 sidebar.brand.mark / sidebar.brand.name）
		// 新版侧边栏移除了旧 whale-clip SVG 字标，改为官方 Slot：mark（logo 位，回退 FishLogo）
		// 与 name（文字位，回退 "DSH Local Build"+版本徽章）。注册 Slot 渲染 bloub 动图与
		// 自定义字标——React 原生渲染、抗重渲染；旧版（0.1.0）无此 Slot，inject 不触发，
		// 自动走下方旧 SVG 手术回退路径。
		var REFRESH_EVT = "dsh-bloub-mood:refresh";
		var slotsCtx = null;
		var brandSlotsSeen = false;
		var brandMarkDispose = null;
		var brandNameDispose = null;

		/** 心绪/配置变化 → 广播给 Slot 组件重渲染 */
		function broadcastRefresh() {
			if (typeof window !== "undefined" && window.dispatchEvent) {
				try { window.dispatchEvent(new Event(REFRESH_EVT)); } catch (e) {}
			}
		}

		function useBloubRefresh() {
			var st = react.useState(0);
			react.useEffect(function () {
				var h = function () { st[1](function (n) { return n + 1; }); };
				window.addEventListener(REFRESH_EVT, h);
				return function () { window.removeEventListener(REFRESH_EVT, h); };
			}, []);
			return st[0];
		}

		/** 品牌图标：bloub 动图（随会话状态/点击切换），点击随机换表情 */
		function BloubBrandMark(props) {
			useBloubRefresh();
			if (!config.enabled) return null;
			var size = (props && props.size) || 24;
			var url = assetDataUrl(currentMood);
			if (!url) return null;
			return jsxRuntime.jsx("img", {
				className: "dsh-bloub-mood-logo",
				src: url,
				alt: "",
				onClick: function (e) {
					e.stopPropagation();
					e.preventDefault();
					randomizeExpression();
				},
				style: { width: size + "px", height: size + "px", display: "block", objectFit: "contain" },
			});
		}

		/** 品牌名：主字标 + 胶囊徽章（替代 "DSH Local Build"） */
		function BloubBrandName() {
			useBloubRefresh();
			if (!config.enabled) return null;
			return jsxRuntime.jsxs(react.Fragment, { children: [
				jsxRuntime.jsx("span", {
					style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
					children: config.wordText,
				}),
				config.badgeText
					? jsxRuntime.jsx("span", {
							style: {
								flex: "none",
								height: "16px",
								lineHeight: "16px",
								padding: "0 6px",
								borderRadius: "999px",
								fontSize: "10px",
								letterSpacing: "0.02em",
								background: "var(--dsw-alias-label-primary)",
								color: "var(--dsw-alias-label-primary-inverted)",
							},
							children: config.badgeText,
						})
					: null,
			] });
		}

		/* 官方模式（仿 dsh-client-ui-brand-official）：嵌套 inject，每个槽位一层，
		   声明感知——无论先于/后于 sidebar 声明者激活都能装上，声明坍塌时整体撤出。
		   注意：这两个 Slot 的 registerOptions 为 []，除 name/id 外不要带任何参数。 */
		function registerBrandSlots() {
			if (!slotsCtx || brandMarkDispose !== null) return;
			slotsCtx.slots.inject("sidebar.brand.mark", function () {
				return slotsCtx.slots.inject("sidebar.brand.name", function () {
					// priority: -1 —— single 槽允许按优先级遮蔽共存（lowest renders），
					// 压过其它 priority 0 占位者（如 @xmanrui/dsh-im 的 z5）
					brandMarkDispose = slotsCtx.slots.register({ name: "sidebar.brand.mark", id: SETTINGS_ID, priority: -1 }, BloubBrandMark);
					brandNameDispose = slotsCtx.slots.register({ name: "sidebar.brand.name", id: SETTINGS_ID, priority: -1 }, BloubBrandName);
					return function () { teardownBrandSlots(); };
				});
			});
		}

		function teardownBrandSlots() {
			if (brandMarkDispose !== null) { try { brandMarkDispose(); } catch (e) {} brandMarkDispose = null; }
			if (brandNameDispose !== null) { try { brandNameDispose(); } catch (e) {} brandNameDispose = null; }
		}

		/** 停用后重新启用：Slot 声明仍在（属主固定注册），直接重挂我们的占用 */
		function ensureBrandSlots() {
			if (!config.enabled || !brandSlotsSeen || !slotsCtx) return;
			if (brandMarkDispose === null) registerBrandSlots();
		}
		//#endregion

		//#region 设置页 UI（bloub 风格：分组标题 + 4列网格卡片 + 实时大预览）
		var SETTINGS_ID = "bloub-mood";
		var ACCENT = "var(--dsw-alias-state-info-primary, #3b93f0)";
		var BORDER = "var(--dsw-alias-border-l1, rgba(0,0,0,0.12))";
		var ui = {
			section: { display: "flex", flexDirection: "column", gap: "22px" },
			group: { display: "flex", flexDirection: "column", gap: "10px" },
			title: { fontSize: "13px", fontWeight: 600, opacity: 0.85 },
			hint: { fontSize: "12px", opacity: 0.55, lineHeight: 1.6 },
			row: { display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" },
			// 预览区：大图 + 说明
			previewWrap: {
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: "8px",
				padding: "18px 0 6px",
			},
			previewImg: { width: "128px", height: "128px", objectFit: "contain" },
			previewLabel: { fontSize: "12px", opacity: 0.6 },
			// 4 列网格卡片（bloub 同款）
			grid: {
				display: "grid",
				gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
				gap: "8px",
			},
			card: {
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: "6px",
				padding: "10px 4px 8px",
				borderRadius: "12px",
				cursor: "pointer",
				border: "1.5px solid transparent",
				background: "transparent",
				color: "inherit",
				font: "inherit",
			},
			cardImg: { width: "40px", height: "40px", objectFit: "contain" },
			cardLabel: { fontSize: "12px", lineHeight: 1, opacity: 0.8 },
			iosSwitch: {
				track: {
					width: "51px",
					height: "31px",
					borderRadius: "999px",
					border: "none",
					padding: "2px",
					cursor: "pointer",
					display: "inline-flex",
					alignItems: "center",
					transition: "background 0.2s ease",
					boxSizing: "border-box",
					flexShrink: 0,
				},
				knob: {
					width: "27px",
					height: "27px",
					borderRadius: "50%",
					background: "#fff",
					boxShadow: "0 2px 4px rgba(0,0,0,0.25)",
					transition: "transform 0.2s ease",
					display: "block",
				},
			},
			toggleRow: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "10px",
				paddingBottom: "8px",
				borderBottom: "1px solid " + BORDER,
			},
			input: {
				height: "30px",
				padding: "0 10px",
				borderRadius: "8px",
				fontSize: "13px",
				width: "200px",
				border: "1px solid " + BORDER,
				background: "transparent",
				color: "inherit",
			},
		};

		/** 任意形状+颜色的缩略图 data URL（设置卡片用；不复用 assetDataUrl 的 config 依赖） */
		var thumbCache = {};
		function thumbUrl(shape, colorId, exprOrMood) {
			var key = shape + "|" + colorId + "|" + (exprOrMood || "neutre");
			if (thumbCache[key] !== undefined) return thumbCache[key];
			var table = EMBEDDED[shape] || EMBEDDED.cercle;
			// 表情 id 直接命中；mood 名映射到表情
			var svg = table[exprOrMood] || table[MOOD_EXPR[exprOrMood]] || table.neutre;
			if (!svg) return (thumbCache[key] = null);
			if (colorId && colorId !== "encre") {
				var hex = (COLORS.find(function (c) { return c.id === colorId; }) || {}).hex || SOURCE_BODY_COLOR;
				svg = svg.split(SOURCE_BODY_COLOR).join(hex);
			}
			return (thumbCache[key] = "data:image/svg+xml," + encodeURIComponent(svg));
		}

		function BloubMoodSection({ renderSlot }) {
			return jsxRuntime.jsx("div", {
				style: ui.section,
				children: renderSlot("settings.bloubMood.item", {}),
			});
		}

		/** 桌面启动区块：单行「标题 + 开关」，三个 bloub 形象图标（预览即实际生成图） */
		var DESKTOP_ICONS = ["classic", "joy", "excite"];

		function DesktopLaunchBlock() {
			var st = react.useState(null); // null = 加载中
			var desktop = st[0];
			var setDesktop = st[1];
			var busyState = react.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			var errState = react.useState("");
			var err = errState[0];
			var setErr = errState[1];

			react.useEffect(function () {
				var alive = true;
				fetch("/desktop-entry/api/state", { cache: "no-store" })
					.then(function (r) { return r.json(); })
					.then(function (s) { if (alive) setDesktop(s); })
					.catch(function () { if (alive) setDesktop({ unreachable: true }); });
				return function () { alive = false; };
			}, []);

			if (desktop === null) {
				return jsxRuntime.jsx("div", { style: ui.hint, children: t("dt.loading") });
			}
			if (desktop.unreachable) {
				return jsxRuntime.jsx("div", { style: ui.hint, children: t("dt.unreach") });
			}
			if (!desktop.supported) {
				return jsxRuntime.jsx("div", { style: ui.hint, children: t("dt.unsup") });
			}

			function post(path, body) {
				setBusy(true);
				setErr("");
				return fetch(path, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				})
					.then(function (r) { return r.json(); })
					.then(function (result) {
						if (result.error) throw new Error(result.error);
						return result;
					})
					.finally(function () { setBusy(false); });
			}

			var onToggle = function () {
				var next = !desktop.enabled;
				post("/desktop-entry/api/enabled", { enabled: next })
					.then(function (result) {
						setDesktop(function (d) { return { ...d, enabled: next, entryPath: result.entryPath || d.entryPath }; });
					})
					.catch(function (e) { setErr(e && e.message ? e.message : String(e)); });
			};

			var onPick = function (id) {
				return function () {
					post("/desktop-entry/api/icon", { icon: id })
						.then(function () {
							setDesktop(function (d) { return { ...d, icon: id }; });
						})
						.catch(function (e) { setErr(e && e.message ? e.message : String(e)); });
				};
			};

			return jsxRuntime.jsxs("div", { style: ui.group, children: [
				jsxRuntime.jsxs("div", {
					style: ui.toggleRow,
					children: [
						jsxRuntime.jsx("span", {
							style: { fontSize: "13px", fontWeight: 600, opacity: 0.85 },
							children: t("dt.title"),
						}),
						jsxRuntime.jsx("button", {
							type: "button",
							role: "switch",
							"aria-checked": desktop.enabled,
							"aria-label": t("dt.aria"),
							disabled: busy,
							onClick: onToggle,
							style: {
								...ui.iosSwitch.track,
								opacity: busy ? 0.6 : 1,
								background: desktop.enabled ? "var(--dsw-alias-state-success-primary, #2fb26b)" : "var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.15))",
							},
							children: jsxRuntime.jsx("span", {
								style: { ...ui.iosSwitch.knob, transform: desktop.enabled ? "translateX(20px)" : "translateX(0)" },
								children: null,
							}),
						}),
					],
				}),
				desktop.enabled
					? jsxRuntime.jsxs("div", { style: ui.group, children: [
							jsxRuntime.jsx("div", { style: ui.title, children: t("dt.iconTitle") + " · " + (t("dt.icon." + desktop.icon) || desktop.icon) }),
							jsxRuntime.jsx("div", {
								style: { ...ui.grid, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
								children: DESKTOP_ICONS.map(function (id) {
									var selected = desktop.icon === id;
									var label = t("dt.icon." + id) || id;
									return jsxRuntime.jsxs(
										"button",
										{
											type: "button",
											"aria-pressed": selected,
											disabled: busy,
											onClick: onPick(id),
											key: id,
											style: {
												...ui.card,
												border: selected ? "1.5px solid var(--dsw-alias-border-focus, rgba(0,0,0,0.45))" : "1.5px solid transparent",
												background: selected ? "var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.06))" : "transparent",
												opacity: busy ? 0.6 : 1,
											},
											children: [
												jsxRuntime.jsx("img", {
													style: { ...ui.cardImg, width: "48px", height: "48px", borderRadius: "10px" },
													src: "/desktop-entry/icon/" + id + ".png",
													alt: label,
												}),
												jsxRuntime.jsx("span", { style: ui.cardLabel, children: label }),
											],
										},
									);
								}),
							}),
							desktop.entryPath
								? jsxRuntime.jsx("div", {
										style: ui.hint,
										children: t("dt.launch") + " · " + desktop.entryPath.replace(/^\/Users\/[^/]+/, "~"),
									})
								: null,
						] })
					: jsxRuntime.jsx("div", { style: ui.hint, children: t("dt.hint.off") }),
				err ? jsxRuntime.jsx("div", { style: { fontSize: "12px", color: "var(--dsw-alias-state-danger-primary, #d54545)" }, children: "⚠️ " + err }) : null,
			] });
		}

		function BloubMoodRow() {
			var shapeState = react.useState(config.shape);
			var shape = shapeState[0];
			var setShape = shapeState[1];
			var colorState = react.useState(config.color);
			var color = colorState[0];
			var setColor = colorState[1];
			var wordState = react.useState(config.wordText);
			var wordText = wordState[0];
			var setWordText = wordState[1];
			var badgeState = react.useState(config.badgeText);
			var badgeText = badgeState[0];
			var setBadgeText = badgeState[1];
			var heroHeadState = react.useState(config.heroHeadline);
			var heroHeadline = heroHeadState[0];
			var setHeroHeadline = heroHeadState[1];
			var heroBadgeState = react.useState(config.heroBadge);
			var heroBadge = heroBadgeState[0];
			var setHeroBadge = heroBadgeState[1];
			var defExprState = react.useState(config.defaultExpr || "neutre");
			var defaultExpr = defExprState[0];
			var setDefaultExpr = defExprState[1];
			var enabledState = react.useState(config.enabled);
			var enabled = enabledState[0];
			var setEnabled = enabledState[1];

			function commit(patch) {
				Object.assign(config, patch);
				saveConfig();
				applyConfigChange();
			}

			// 名称走 locale 字典（跟随界面语言）
			var shapeZh = t("shape." + shape) || shape;
			var colorZh = t("color." + color) || color;
			var exprZh = t("expr." + defaultExpr) || defaultExpr;

			return jsxRuntime.jsxs("div", {
				style: ui.group,
				children: [
					// 顶栏：启用开关（iOS 风格滑动）
					jsxRuntime.jsxs("div", {
						style: ui.toggleRow,
						children: [
							jsxRuntime.jsx("span", {
								style: { fontSize: "13px", fontWeight: 600, opacity: 0.85 },
								children: enabled ? t("state.on") : t("state.off"),
							}),
							jsxRuntime.jsx("button", {
								type: "button",
								role: "switch",
								"aria-checked": enabled,
								"aria-label": t("plugin.aria"),
								onClick: function () {
									var next = !enabled;
									setEnabled(next);
									commit({ enabled: next });
								},
								style: {
									...ui.iosSwitch.track,
									background: enabled ? "var(--dsw-alias-state-success-primary, #2fb26b)" : "var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.15))",
								},
								children: jsxRuntime.jsx("span", {
									style: {
										...ui.iosSwitch.knob,
										transform: enabled ? "translateX(20px)" : "translateX(0)",
									},
									children: null,
								}),
							}),
						],
					}),
					// 预览：当前配置的动图大图（表情=专注）+ 全表情小排
					jsxRuntime.jsx("div", {
						style: ui.previewWrap,
						children: jsxRuntime.jsx("img", {
							style: ui.previewImg,
							src: thumbUrl(shape, color, defaultExpr),
							alt: t("alt.preview"),
						}),
					}),
					// 表情：16 网格（默认初始表情；点击图标随机切换仍全量可用）
					jsxRuntime.jsx("div", { style: ui.title, children: t("title.expr") + " · " + exprZh }),
					jsxRuntime.jsx("div", {
						style: { ...ui.grid, gridTemplateColumns: "repeat(8, minmax(0, 1fr))" },
						children: EXPRESSIONS.map(function (x) {
							var selected = defaultExpr === x.id;
							return jsxRuntime.jsxs(
								"button",
								{
									type: "button",
									"aria-pressed": selected,
									onClick: function () {
										setDefaultExpr(x.id);
										commit({ defaultExpr: x.id });
									},
									style: {
										...ui.card,
										padding: "8px 2px 6px",
										gap: "4px",
										borderColor: selected ? ACCENT : "transparent",
										background: selected ? "var(--dsw-alias-bg-layer-2, rgba(0,0,0,0.04))" : "transparent",
									},
									children: [
										jsxRuntime.jsx("img", {
											style: { width: "30px", height: "30px", objectFit: "contain" },
											src: thumbUrl(shape, color, x.id),
											alt: t("expr." + x.id) || x.id,
										}),
										jsxRuntime.jsx("span", { style: { ...ui.cardLabel, fontSize: "11px" }, children: t("expr." + x.id) || x.id }),
									],
								},
								x.id,
							);;
							}),
						}),

					// 形状：4列网格，每卡片 = 真实形状缩略图 + 标签
					jsxRuntime.jsx("div", { style: ui.title, children: t("title.shape") + " · " + shapeZh }),
					jsxRuntime.jsx("div", {
						style: ui.grid,
						children: SHAPES.map(function (s) {
							var selected = shape === s.id;
							return jsxRuntime.jsxs(
								"button",
								{
									type: "button",
									"aria-pressed": selected,
									onClick: function () {
										setShape(s.id);
										commit({ shape: s.id });
									},
									style: {
										...ui.card,
										borderColor: selected ? ACCENT : "transparent",
										background: selected ? "var(--dsw-alias-bg-layer-2, rgba(0,0,0,0.04))" : "transparent",
									},
									children: [
										jsxRuntime.jsx("img", {
											style: ui.cardImg,
											src: thumbUrl(s.id, color, "idle"),
											alt: "",
										}),
										jsxRuntime.jsx("span", { style: ui.cardLabel, children: t("shape." + s.id) || s.id }),
									],
								},
								s.id,
							);
						}),
					}),

					// 颜色：4列网格，每卡片 = 染色圆脸缩略图 + 标签
					jsxRuntime.jsx("div", { style: ui.title, children: t("title.color") + " · " + colorZh }),
					jsxRuntime.jsx("div", {
						style: ui.grid,
						children: COLORS.map(function (c) {
							var selected = color === c.id;
							return jsxRuntime.jsxs(
								"button",
								{
									type: "button",
									"aria-pressed": selected,
									onClick: function () {
										setColor(c.id);
										commit({ color: c.id });
									},
									style: {
										...ui.card,
										borderColor: selected ? ACCENT : "transparent",
										background: selected ? "var(--dsw-alias-bg-layer-2, rgba(0,0,0,0.04))" : "transparent",
									},
									children: [
										jsxRuntime.jsx("img", {
											style: ui.cardImg,
											src: thumbUrl(shape, c.id, "idle"),
											alt: "",
										}),
										jsxRuntime.jsx("span", { style: ui.cardLabel, children: t("color." + c.id) || c.id }),
									],
								},
								c.id,
							);
						}),
					}),

					// 文字
					jsxRuntime.jsx("div", { style: ui.title, children: t("title.text") }),
					jsxRuntime.jsxs("div", {
						style: ui.row,
						children: [
							jsxRuntime.jsx("input", {
								style: ui.input,
								value: wordText,
								placeholder: t("ph.wordmark"),
								maxLength: 20,
								onChange: function (e) {
									setWordText(e.target.value);
								},
								onBlur: function () {
									commit({ wordText: wordText || DEFAULT_CONFIG.wordText });
								},
							}),
							jsxRuntime.jsx("input", {
								style: ui.input,
								value: badgeText,
								placeholder: t("ph.badge"),
								maxLength: 12,
								onChange: function (e) {
									setBadgeText(e.target.value);
								},
								onBlur: function () {
									commit({ badgeText: badgeText });
								},
							}),
							jsxRuntime.jsx("input", {
								style: ui.input,
								value: heroHeadline,
								placeholder: t("ph.heroTitle"),
								maxLength: 20,
								onChange: function (e) {
									setHeroHeadline(e.target.value);
								},
								onBlur: function () {
									commit({ heroHeadline: heroHeadline });
								},
							}),
							jsxRuntime.jsx("input", {
								style: ui.input,
								value: heroBadge,
								placeholder: t("ph.heroBadge"),
								maxLength: 12,
								onChange: function (e) {
									setHeroBadge(e.target.value);
								},
								onBlur: function () {
									commit({ heroBadge: heroBadge });
								},
							}),
						],
					}),
					// ── 桌面启动（v2.2.0）：单行标题+开关 + 三图标（区块自带分隔线） ──
					jsxRuntime.jsx("div", {
						style: { borderTop: "1px solid " + BORDER, marginTop: "18px", paddingTop: "14px" },
						children: jsxRuntime.jsx(DesktopLaunchBlock, {}),
					}),
				],
			});
		}
		//#endregion

		//#region 插件主体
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

					// 状态变化 → 退出手动表情（点击随机模式）
					manualExpr = null;

					function tick() {
						var idleLong = mood === "idle" && Date.now() - lastActiveRef.current > SLEEPY_AFTER_MS;
						var m = idleLong ? "sleepy" : mood;
						currentMood = m;
						applyMoodEverywhere(m);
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
			// i18n：注册双语词典并绑定翻译（跟随 DSH 界面语言，切换实时生效）
			ctx.effect(
				function () { return ctx.locale.register(LOCALE_NS, { zh: ZH_DICT, en: EN_DICT }); },
				"dsh-bloub-mood: dictionaries",
			);
			t = ctx.locale.bind(LOCALE_NS);

			// 品牌位 Slot（DSH ≥ 0.1.1）：logo 与字标换成 bloub；旧版无此 Slot 自动跳过
			slotsCtx = ctx;
			ctx.slots.inject("sidebar.brand.mark", function () {
				brandSlotsSeen = true;
				registerBrandSlots();
				return function () {
					teardownBrandSlots();
					brandSlotsSeen = false;
				};
			});

			ctx.slots.inject("shell.overlay", () =>
				ctx.slots.register(
					{ name: "shell.overlay", id: "dsh-bloub-mood", order: 100001 },
					BloubMood,
				),
			);

			// 设置页分区：左导航 label（跟随语言），右侧配置行
			ctx.slots.inject("settings.section", () =>
				ctx.slots.register(
					{
						name: "settings.section",
						id: SETTINGS_ID,
						order: 30,
						label: () => t("nav"),
						locale: LOCALE_NS,
						children: { "settings.bloubMood.item": { kind: "list", scope: "root" } },
					},
					BloubMoodSection,
				),
			);
			ctx.slots.inject("settings.bloubMood.item", () =>
				ctx.slots.register(
					{ name: "settings.bloubMood.item", id: SETTINGS_ID, order: 10, locale: LOCALE_NS },
					BloubMoodRow,
				),
			);

			if (typeof document !== "undefined") ctx.effect(function () {
				var active = true;
				var huntQueued = false;
				function scheduleHunt() {
					if (!active || huntQueued) return;
					huntQueued = true;
					Promise.resolve().then(function () {
						huntQueued = false;
						if (active) applyMoodEverywhere(currentMood);
					});
				}

				var mo = new MutationObserver(scheduleHunt);
				mo.observe(document.documentElement, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ["class", "style"],
				});
				document.addEventListener("click", handleLogoClick, true);
				scheduleHunt();
				return function () {
					active = false;
					mo.disconnect();
					document.removeEventListener("click", handleLogoClick, true);
					manualExpr = null;
					teardownAll();
				};
			});
		}
		//#endregion

		exports.apply = apply;
		// 使用 ctx.slots / ctx.locale 服务，必须在 inject 里声明
		exports.inject = ["slots", "locale"];
		return module.exports;
	},
});
