# QMuse CLI 导入与发布（GPT 对照版）

> 目标：把 GPT 版本单独导入 QMuse，生成独立体验地址，与 Doubao 现有版本并排比较。**不要覆盖 Doubao 的应用，不要导入到 Doubao 已绑定的项目目录。**

## 版本来源

- Git 仓库：`XiaoShiXianSheng/memory-book`
- GPT 分支：`feat/memory-book-editorial-v2`
- 导入目录：仓库内的 `qmuse-react/`（不是仓库根目录）
- 对照基线：`main` 分支 / 当前 Doubao 线上应用
- GPT 版本 PR：`https://github.com/XiaoShiXianSheng/memory-book/pull/2`

## 1. 准备环境

要求 Node.js 20+。在本地克隆仓库并切换 GPT 分支：

```bash
git clone https://github.com/XiaoShiXianSheng/memory-book.git
cd memory-book
git fetch origin
git switch feat/memory-book-editorial-v2
git pull --ff-only origin feat/memory-book-editorial-v2
```

安装 QMuse CLI：

```bash
npm install -g @qmuse/qmuse-cli@latest
qmuse --version
qmuse login
qmuse whoami
qmuse space list
```

按终端提示在浏览器完成登录和确认码验证。确认账号、空间正确后继续。

## 2. 本地构建检查

```bash
cd qmuse-react
npm install
npm run build
```

必须确认构建成功。当前目录使用 Vite + React，`vite.config.js` 已设置 `base: './'`，用于兼容非根路径部署。仓库目前没有提交 `package-lock.json`，所以首次安装使用 `npm install`，不要使用 `npm ci`。

## 3. 导入为一个全新的 QMuse 应用

仍在 `qmuse-react/` 目录执行：

```bash
qmuse import . --title "时光有迹｜GPT对照版"
```

**重要安全规则：**
- 这是 GPT 对照版第一次导入，必须创建一个新的独立 QMuse 应用。
- 不要选择、绑定或覆盖 Doubao 已有的“回忆纪念册”应用。
- 不要添加 `--force`。
- 不要把项目绑定信息复制到 Doubao 项目的本地目录。
- 若 CLI 提示当前目录已绑定到其他应用、即将覆盖平台修改、或目标应用不是新建的 GPT 对照版，立即停止并把提示发给项目负责人确认。
- 导入成功后保留 `.qmuse/project.json`，后续更新必须在同一目录操作。

## 4. 预览与发布

导入完成后按 CLI 自动打开的应用页面检查预览。先验证：
- 首页标题、封面图、字体、图片均正常加载；
- “开始制作”和“体验示例”入口可点击；
- 桌面与手机窄屏布局没有横向溢出；
- 生成流程、聊天解析、照片导入、主题切换、PDF/海报导出等核心功能可正常工作；
- 聊天内容和照片仍只在浏览器本地处理，不因发布而上传。

确认预览通过后，在 QMuse 应用页面按平台正常流程生成/发布版本，并记录：
- 新 GPT 对照版的应用名称；
- 发布版本号；
- 独立体验 URL；
- 实际测试设备和结果。

不要把原有 Doubao 地址当成 GPT 地址。两版必须是两个独立应用、两个独立 URL。

## 5. 后续更新

在同一个本地 `qmuse-react/` 项目目录中：

```bash
git pull --ff-only origin feat/memory-book-editorial-v2
npm install
npm run build
qmuse import .
```

CLI 检测到平台端有更新时，可能询问是否用本地源码覆盖。先核对差异和目标应用；未经负责人明确确认，不使用 `--force`。

## 6. 回报格式

完成后回报以下信息，不要只说“发布成功”：

1. `qmuse whoami` 显示的账号/空间（可隐藏个人隐私）；
2. 导入时创建的应用名称及应用 ID；
3. 构建是否成功；
4. QMuse 导入任务是否成功；
5. 预览检查结果；
6. 发布版本号与 GPT 独立体验 URL；
7. 尚未通过的测试项。

## 当前已知限制

GPT 分支的 React 首页和样式已更新，但尚未在真实 QMuse 环境完成 CLI 导入、真实浏览器预览和发布验收。**不能把代码已提交或 CLI 导入成功等同于已发布、已验收。**支付宝小程序适配目前只有规划文档，不是已编译的小程序包。
