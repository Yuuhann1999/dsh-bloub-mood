/**
 * dsh-bloub-mood, node half.
 *
 * 纯 UI 插件：空的 apply 让插件出现在 host cordis.yml / Loader；
 * 浏览器半边通过 exports["./client"] + package.json 的 dsh.client 声明被发现。
 * assets/ 目录的静态资源由 client.js 通过 /plugins/dsh-bloub-mood/assets/ 引用。
 */

/** Host plugin body — no host-side behavior for this surface plugin. */
export function apply() {}
