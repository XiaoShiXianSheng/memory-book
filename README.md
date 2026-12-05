# 回忆纪念册 · Memory Book

把两个人的聊天记录和照片，在本机变成一本会动、可打印、可分享的回忆册。

- 纯前端：聊天解析、实况图还原、PDF 排版、海报绘制全部在浏览器本地完成，聊天记录与照片不上传、不保存。
- 支持 iPhone 实况图（同名 .HEIC + .MOV 自动配对），视频解码失败也不丢素材。
- 可安装 PWA（manifest + Service Worker），加到主屏后全屏离线可用。

线上体验（参赛用）：https://yrsbdies26it.app.qmuse.pub/
备用地址（静态托管）：https://memorybook-dpa5s13faec6.edgeone.dev/

---

## 给 AI 协作者（GPT / Claude / 其他模型）的入口

如果你是被要求"再实现一版做对照"的模型，请按顺序读：

1. `docs/GPT-BRIEF.md` —— 完整的产品需求、P0 功能清单、视觉规范、9 条自测清单、对照评分表。**这是唯一的需求源。**
2. `index.html` —— 当前基准实现（单文件，约 100KB），重点看这几处：
   - 聊天解析：搜索 `parseChat`
   - 实况图配对：搜索 `heic`
   - 视频首帧兜底：搜索 `loadeddata` / `broken`
   - 海报绘制与版式：搜索 `buildPoster`
   - 保存链路三级降级：搜索 `canShare`
3. `docs/作品说明.md` —— 参赛口径的说明（差异化、技术实现、已知边界），可用于对齐"什么算做完"。

约定（务必遵守）：

- **不要引入任何外部请求**：字体、图标、图片全部本地或内联。当前实现用 `font.css` + `fonts/*.woff2`（思源宋体子集，3 个字重共 484KB）。
- **不要上传数据**：全部逻辑跑在浏览器里，没有后端。
- 单文件交付优先：新增/修改请落在 `index.html`；如果确实需要拆分，请在 PR 描述里说明理由与目录结构。
- 改完请自查 `docs/GPT-BRIEF.md` 末尾的 9 条自测清单，并逐条给结论。

## 目录

```
index.html          单文件应用（含 CSS/JS 内联）
font.css            字体 @font-face（指向 fonts/）
fonts/              思源宋体子集 woff2（400/600/700）
manifest.json       PWA 清单
sw.js               Service Worker（cache-first）
docs/GPT-BRIEF.md   给模型的需求说明与评分表
docs/作品说明.md     参赛作品说明
docs/cover.jpg      16:9 参赛封面
```
