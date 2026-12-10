# 图拾 · ChatImageShelf

[![Verify](https://github.com/AiFLYF/chat-image-shelf/actions/workflows/verify.yml/badge.svg)](https://github.com/AiFLYF/chat-image-shelf/actions/workflows/verify.yml)
[![Release](https://img.shields.io/github/v/release/AiFLYF/chat-image-shelf?include_prereleases&sort=semver)](https://github.com/AiFLYF/chat-image-shelf/releases/latest)
[![License: MIT](https://img.shields.io/github/license/AiFLYF/chat-image-shelf)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)](extension/manifest.json)

[English documentation](README.en.md)

Chrome / Edge 的 Manifest V3 扩展。在当前会话旁打开侧栏，收集 ChatGPT 与 Gemini 的生成图片，预览原图、逐张下载或批量导出 ZIP。

<p align="center">
  <img src="docs/images/panel.png" width="420" alt="图拾侧栏：收集任务指标与会话图库（演示数据）">
</p>

**发布阶段：公开测试版。** 自动化测试覆盖图库与打包等关键流程。ChatGPT 和 Gemini 的登录态兼容性随站点更新而变化，仍需按发布检查单实测。

## 功能

- 扫描当前会话及滚动时加载的历史消息，弱网下会等待迟到的图片，通过站点的官方保存流程获取原图。ChatGPT 支持多图组和手动点图收集。
- 以图片为单位保存断点。支持暂停、重试失败项，以及停止后清理当前会话的本地缓存。侧栏可设置每张图最多尝试 1–10 次，默认 3 次，弱网推荐 5 次。
- 在图库中查看分辨率、格式、大小，预览或下载单张原图。旧缓存会在打开图库时按需补记尺寸。
- 在同一会话内按 SHA-256 去重。不同编码的相似图片会分别保留。
- ZIP 在独立线程打包，保留原始图片字节。大批量任务按 512 MiB 图片数据或 10,000 张分包；单张图片上限为 64 MiB。

## 安装与使用

运行扩展无需安装依赖。推荐使用近期的桌面版 Chrome 或 Edge，扩展声明的最低 Chromium 版本为 120。

1. 解压仓库源码，或解压单独的浏览器安装包。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启「开发者模式」。
3. 点「加载已解压的扩展程序」。使用源码时选择 `extension/`；使用安装包时选择解压后包含 `manifest.json` 的目录。
4. 打开 ChatGPT 或 Gemini 的具体会话，点击工具栏上的扩展图标，在侧栏点「开始收集」。
5. 收集到的图片可逐张下载。扫描结束或暂停后，可点「导出 ZIP」。

侧栏支持中英文。首次启动时跟随浏览器界面语言，英语环境显示英文，其他语言回退到中文。也可在侧栏顶部指定中文或 English，设置保存在当前浏览器配置文件。

从旧版升级时，请更新原扩展目录中的内容，再点击「重新加载」，以保留扩展身份及现有缓存。需要清理时，可用侧栏的「清理」或「停止并清理」。详见 [使用说明](docs/USAGE.md)。

## 隐私与权限

图片、会话标识和任务状态保存在浏览器本地的扩展存储中。扩展代码没有遥测、上传接口或远程脚本依赖。原图请求使用当前登录的网页会话。

| 权限 | 用途 |
| --- | --- |
| `sidePanel` | 在会话旁打开工作台 |
| `scripting` | 在用户启动收集后运行站点适配器 |
| `downloads` | 保存原图与 ZIP |
| `unlimitedStorage` | 缓存原图和断点，支持大批量任务 |
| ChatGPT 与 Gemini 的站点权限 | 识别当前会话，并执行官方保存流程 |

## 开发、测试与打包

运行扩展、单元测试与打包只需 Node.js 22 和 Python 3，均使用自带模块，无需第三方依赖。

```bash
node --test "tests/*.test.cjs"
python3 scripts/package.py   # Windows 下可用 python 或 py -3
```

可选的 ESLint 静态检查与真实 Chromium 布局测试通过 npm 开发依赖提供（不影响扩展运行时）：

```bash
npm ci
npm run lint
npx playwright-core install chromium   # 仅布局测试需要
npm run layout
node scripts/screenshot.cjs            # 重新生成产品截图（使用本机 Chrome/Edge）
```

安装包生成在 `dist/`。GitHub Actions 在 push 和 pull request 时运行 lint、单元测试、打包，并在独立 job 中运行布局测试。

### 自动发布

推送 `v*` 标签会触发 `Release` 工作流：自动 lint、测试、打包，并创建附带安装 ZIP 的 GitHub Release（优先使用 CHANGELOG 对应版本段落作为说明）。含 `-` 后缀的标签（如 `v1.4.0-beta.1`）会标记为 pre-release。完成提交后发布新版只需：

```bash
git tag v1.3.3 && git push origin v1.3.3
```

真实登录态验收仍应按[发布检查单](docs/RELEASE-CHECKLIST.md)执行；验收未完成时建议先使用 pre-release 标签。

| 路径 | 内容 |
| --- | --- |
| `extension/` | 可直接加载的扩展，以及图标资源 |
| `tests/` | 可复现的图库、图像格式及 ZIP 回归测试 |
| `scripts/package.py` | 校验扩展并生成安装 ZIP |
| `docs/` | 使用说明和发布检查单 |
| `.github/workflows/verify.yml` | 持续集成 |

## 已知限制与反馈

当前只面向生成图片。分享页、用户上传附件与站点未加载的历史消息不在自动收集范围内。ChatGPT 扫描到 0 张时，可尝试侧栏的「点图收集」。提交问题时请附浏览器及版本、扩展版本、站点、侧栏状态和可复现步骤，并去除私密会话信息。

## 许可

本项目采用 [MIT 许可证](LICENSE)。当前扩展未分发到浏览器商店。
