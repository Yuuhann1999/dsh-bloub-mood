import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const template = await readFile(new URL("../client-template.js", import.meta.url), "utf8");

const FACE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="-125 -125 250 250"><rect x="-80" y="-80" width="160" height="160" fill="#0a0a0c"/></svg>';
const GIF_IDLE = "data:image/gif;base64,SUQ=";
const GIF_SLEEPY = "data:image/gif;base64,U0xFRVA=";
const FACE_SVG_URL = "data:image/svg+xml," + encodeURIComponent(FACE_SVG);

function clientSource() {
  const embedded = JSON.stringify({ cercle: { neutre: FACE_SVG } });
  const gifs = JSON.stringify({
    cercle: {
      idle: GIF_IDLE,
      running: "data:image/gif;base64,UlVO",
      interaction: "data:image/gif;base64,SU5URVI=",
      completed: "data:image/gif;base64,RE9ORQ==",
      sleepy: GIF_SLEEPY,
    },
  });
  return template
    .replace("/*__ASSETS__*/ {}", `/*__ASSETS__*/ ${embedded}`)
    .replace("/*__SCRIPT_GIFS__*/ {}", `/*__SCRIPT_GIFS__*/ ${gifs}`);
}

function findElement(node, predicate) {
  if (node === null || node === undefined || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const children = node.props?.children;
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    const found = findElement(child, predicate);
    if (found !== null) return found;
  }
  return null;
}

async function flushDom() {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await Promise.resolve();
}

async function createHarness(savedConfig = {}, { officialBrand = false } = {}) {
  const dom = new JSDOM(
    `<!doctype html>
      <html>
        <head><link rel="icon" href="/official.png" type="image/png"></head>
        <body>
          <div class="pXSMma_headlineText">官方标题</div>
          <span class="pXSMma_previewBadge">官方徽章</span>
          <button aria-current="page">
            <span>心情图标 / Mood</span>
            <span class="settings-icon"><svg id="settings-gear"><path d="gear"/></svg></span>
          </button>
          <button id="logo-host">
            <svg id="whale" width="24" height="24"><path d="M22.9168 whale"/></svg>
          </button>
        </body>
      </html>`,
    { runScripts: "outside-only", url: "http://127.0.0.1:3080/" },
  );
  const { window } = dom;
  window.localStorage.setItem(
    "dsh-bloub-mood:config",
    JSON.stringify({ enabled: true, ...savedConfig }),
  );

  let now = 1_000_000;
  const intervals = [];
  window.Date.now = () => now;
  window.setInterval = (callback) => {
    intervals.push(callback);
    return intervals.length;
  };
  window.clearInterval = () => {};

  let definition;
  window.__ModuleLoader__ = { load(value) { definition = value; } };
  window.eval(clientSource());

  const componentEffects = [];
  const contextEffects = [];
  const components = new Map();
  let localeZh = {};
  const registrations = officialBrand
    ? [
        { name: "sidebar.brand.mark", priority: 0, registrant: "official" },
        { name: "sidebar.brand.name", priority: 0, registrant: "official" },
      ]
    : [];
  const react = {
    useEffect(callback) {
      const dispose = callback();
      if (typeof dispose === "function") componentEffects.push(dispose);
    },
    useRef(initial) {
      return { current: initial };
    },
    useState(initial) {
      return [initial, () => {}];
    },
  };
  const jsxRuntime = {
    jsx(type, props, key) {
      return { type, props: props ?? {}, key };
    },
    jsxs(type, props, key) {
      return { type, props: props ?? {}, key };
    },
  };
  const client = definition.factory((id) => {
    if (id === "react") return react;
    if (id === "react/jsx-runtime") return jsxRuntime;
    throw new Error(`unexpected require: ${id}`);
  });
  const ctx = {
    effect(callback) {
      const dispose = callback();
      if (typeof dispose === "function") contextEffects.push(dispose);
    },
    locale: {
      register(_namespace, dictionaries) {
        localeZh = dictionaries.zh;
        return () => {};
      },
      bind() {
        return (key) => localeZh[key] ?? key;
      },
    },
    slots: {
      inject(_name, callback) {
        return callback();
      },
      register(meta, component) {
        const priority = meta.priority ?? 0;
        const duplicate = registrations.find(
          (entry) => entry.name === meta.name && entry.priority === priority,
        );
        if (duplicate) {
          throw new Error(
            `single slot "${meta.name}" already has a registration at priority ${priority}`,
          );
        }
        registrations.push({ ...meta, priority });
        components.set(meta.name, component);
        return () => {};
      },
    },
  };

  client.apply(ctx);
  const Overlay = components.get("shell.overlay");
  Overlay({
    useSessions(selector) {
      return selector({
        ids: ["session-1"],
        byId: {
          "session-1": {
            id: "session-1",
            displayTitle: "Session",
            running: false,
            blank: false,
            updatedAt: now,
          },
        },
        current: "session-1",
        phase: "ready",
        subagentsByParent: {},
        jobsBySession: {},
        currentAddress: undefined,
      });
    },
  });
  await flushDom();

  return {
    window,
    intervals,
    advance(ms) {
      now += ms;
    },
    disable() {
      const SettingsRow = components.get("settings.bloubMood.item");
      const tree = SettingsRow();
      const toggle = findElement(tree, (node) => node.props?.role === "switch");
      assert.ok(toggle, "设置页应包含启停开关");
      toggle.props.onClick();
    },
    settingsTree() {
      return components.get("settings.bloubMood.item")();
    },
    registrationPriority(name) {
      return registrations.find((entry) => entry.name === name && entry.id === "bloub-mood")?.priority;
    },
    async dispose() {
      for (const cleanup of componentEffects.reverse()) cleanup();
      for (const cleanup of contextEffects.reverse()) await cleanup();
      await flushDom();
    },
    close() {
      dom.window.close();
    },
  };
}

test("品牌 Slot 使用较低优先级覆盖官方注册", async (t) => {
  const harness = await createHarness({}, { officialBrand: true });
  t.after(() => harness.close());

  assert.equal(harness.registrationPriority("sidebar.brand.mark"), -1);
  assert.equal(harness.registrationPriority("sidebar.brand.name"), -1);
});

test("手动表情激活时停用插件会立即恢复官方 logo", async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());

  const logo = harness.window.document.querySelector("img.dsh-bloub-mood-logo");
  assert.ok(logo, "启用后应注入 logo");
  logo.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true }));
  await flushDom();

  harness.disable();
  await flushDom();

  assert.equal(harness.window.document.querySelector("img.dsh-bloub-mood-logo"), null);
  assert.notEqual(harness.window.document.querySelector("#whale").style.display, "none");
});

test("点击按钮内的 logo 不会吞掉宿主按钮事件", async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const { document } = harness.window;
  let hostClicks = 0;
  document.querySelector("#logo-host").addEventListener("click", () => { hostClicks += 1; });

  document.querySelector("img.dsh-bloub-mood-logo")
    .dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true, cancelable: true }));
  await flushDom();

  assert.equal(hostClicks, 1);
});

test("停用插件会恢复 Hero、设置导航和 favicon 的原始内容", async (t) => {
  const harness = await createHarness({ heroHeadline: "自定义标题", heroBadge: "自定义徽章" });
  t.after(() => harness.close());
  const { document } = harness.window;

  assert.equal(document.querySelector(".pXSMma_headlineText").textContent, "自定义标题");
  assert.equal(document.querySelector(".pXSMma_previewBadge").textContent, "自定义徽章");
  assert.ok(document.querySelector("img.dsh-bloub-nav-icon"));

  harness.disable();
  await flushDom();

  assert.equal(document.querySelector(".pXSMma_headlineText").textContent, "官方标题");
  assert.equal(document.querySelector(".pXSMma_previewBadge").textContent, "官方徽章");
  assert.ok(document.querySelector("#settings-gear"));
  assert.equal(document.querySelector("img.dsh-bloub-nav-icon"), null);
  assert.equal(document.querySelector('link[rel~="icon"]').getAttribute("href"), "/official.png");
  assert.equal(document.querySelector('link[rel~="icon"]').getAttribute("type"), "image/png");
});

test("空闲超过两分钟后使用完整困倦 SVG，且 DOM 变化不会刷回空闲", async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const { document } = harness.window;

  harness.advance(119_000);
  harness.intervals[0]();
  assert.equal(document.querySelector("img.dsh-bloub-mood-logo").getAttribute("src"), GIF_IDLE);

  harness.advance(2_000);
  harness.intervals[0]();
  const sleepyLogo = document.querySelector("img.dsh-bloub-mood-logo");
  assert.equal(sleepyLogo.getAttribute("src"), FACE_SVG_URL);
  assert.equal(sleepyLogo.style.width, "30px");
  assert.equal(sleepyLogo.style.marginLeft, "0px");

  document.body.className = "host-updated";
  await flushDom();

  assert.equal(document.querySelector("img.dsh-bloub-mood-logo").getAttribute("src"), FACE_SVG_URL);
});

test("插件 dispose 会清理 DOM、observer 和 document click handler", async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const { document } = harness.window;

  await harness.dispose();
  assert.equal(document.querySelector("img.dsh-bloub-mood-logo"), null);

  document.body.className = "after-dispose";
  const fakeLogo = document.createElement("img");
  fakeLogo.className = "dsh-bloub-mood-logo";
  document.body.appendChild(fakeLogo);
  fakeLogo.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true }));
  await flushDom();

  assert.equal(document.querySelector('link[rel~="icon"]').getAttribute("href"), "/official.png");
});
