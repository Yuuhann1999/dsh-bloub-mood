# dsh-bloub-mood

**动态心情图标** — 让 DeepSeek Harness (DSH) 的 favicon 和侧边栏 logo 随会话状态变成会动的 bloub 表情。

灵感来自 [bloub](https://bloub.vercel.app/)（bloub, avatar SVG animé）：一个可自定义形状/表情/颜色的 SVG 头像生成器。本插件把它的表情动画接到 DSH 的会话状态机上——**你在标签页上扫一眼，就知道 agent 在干活、在等你、还是做完了**。

## 状态 → 表情映射

| DSH 状态 | 触发条件 | bloub 表情 | 动画 |
|---|---|---|---|
| 执行中 | 会话 `running` | 专注 (attentif) | 眼睛转圈 |
| 等你输入 | `pendingInteraction`（提问/审批） | 好奇 (curieux) | 歪头看你 |
| 完成待读 | `completed`（回合结束未点开） | 得意 (fier) | 骄傲脸 |
| 空闲 | 以上都不是 | 平静 (neutre) | 呼吸 |
| 困倦（彩蛋） | 空闲超 10 分钟 | 困倦 (somnolent) | 打瞌睡 |

优先级：等你输入 > 执行中 > 完成待读 > 空闲。多个会话任一命中即触发。

## 安装

```bash
dsh plugin --profile web add github:<你的用户名>/dsh-bloub-mood
```

然后重启 `dsh web`，刷新页面即可。

## 特性

- **favicon 动画**：`<link rel=icon>` 指向内嵌 CSS 动画 SVG 的 data URL，标签页图标会动（Chrome/Edge/Firefox 支持 SVG favicon 动画）
- **侧边栏 logo 动画**：原生 FishLogo/BrandWordmark 隐藏，同一素材以 `<img>` 注入（CSS 动画在 img 中照常播放）
- **零网络请求**：全部素材（5 个 ~16KB 动画 SVG）构建时内嵌进 client.js，单文件自包含
- **即插即用**：纯客户端插件，无宿主侧行为，无配置

## 换皮肤 / 改映射

素材来自 bloub（圆形 · 墨色 · 动画版）。想换形状/颜色/表情：

1. 去 [bloub.vercel.app](https://bloub.vercel.app/) 配置形状+颜色，导出「下载 SVG 动图」
2. 按下表命名放进 `assets/`：

   | 文件名 | 状态 |
   |---|---|
   | `idle.svg` | 空闲 |
   | `thinking.svg` | 执行中 |
   | `curious.svg` | 等你输入 |
   | `proud.svg` | 完成待读 |
   | `sleepy.svg` | 困倦彩蛋 |

3. `node build.mjs` 重新生成 `lib/client.js`
4. 重启 `dsh web`

改状态映射/空闲阈值：编辑 `client-template.js` 顶部的 `STATE_KEYS` / `SLEEPY_AFTER_MS` 后重新 build。

## 致谢

- [bloub](https://bloub.vercel.app/) — 表情素材生成器（bloub, avatar SVG animé）
- [dsh-web-attention-badge](https://github.com/Luaphes/dsh-web-attention-badge) — 插件结构参考（状态→favicon 机制的先例）

## License

MIT
