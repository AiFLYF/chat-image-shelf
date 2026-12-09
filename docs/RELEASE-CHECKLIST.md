# 发布检查单

[English checklist](RELEASE-CHECKLIST.en.md)

## 自动化验证

- [ ] 运行 `npm ci && npm run lint`（可选开发依赖）。
- [ ] 运行 `node --test "tests/*.test.cjs"` 或 `npm test`。
- [ ] 运行 `python3 scripts/package.py`（Windows 下可用 `python` 或 `py -3`），解压安装包并检查 `manifest.json` 位于解压目录根部。
- [ ] 仓库版本、扩展清单版本和 GitHub Release 标签一致。
- [ ] 检查公开内容，排除私人会话、下载的原图、浏览器配置和本地凭据。

## 登录态浏览器验收

在自有测试会话中验证，记录浏览器和版本、扩展版本、通过或失败结果。自动化模拟测试无法代替这一部分。

| 场景 | 通过标准 |
| --- | --- |
| 中英文切换 | 首次按浏览器界面语言显示中英文，手动切换立即生效并在重开侧栏后保留 |
| Chrome 和 Edge 安装 | 工具栏图标与侧栏正常加载，扩展管理页无启动错误 |
| ChatGPT 自动和手动收集 | 自动识别生成图，点图也能获取原图，并排除用户上传图 |
| Gemini 自动收集 | 能通过目标会话的官方按钮获取原图 |
| 单张与 ZIP 导出 | 文件能正常打开，ZIP 解压后与单张下载的字节一致，10 张及以上导出成功 |
| 大量图片与旧会话 | 可翻页、查看尺寸，重复项计数准确，历史会话可加载的部分能扫描 |
| 断点恢复 | 暂停或关闭后，可重新进入会话继续；已成功项不会重新下载 |
| 清理与换会话 | 只删除当前会话的缓存；浏览器已下载的文件保留；会话之间数据隔离 |
| 失败重试 | 断网、切换会话或关闭会话页后，任务状态可辨识，失败项可重新获取 |

## GitHub 发布

推送 `v*` 标签会触发 `Release` 工作流自动 lint、测试、打包并发布附带安装 ZIP 的 GitHub Release；含 `-` 后缀的标签自动标记为 pre-release。若真实浏览器验收尚未完成，请使用 pre-release 标签（如 `v1.3.3-beta.1`），并在说明中注明未验证的场景。也可在 Actions 页面手动重跑该工作流。公开仓库与浏览器商店上架是两个独立步骤。

## 可选侧栏布局验证

运行 `npm ci` 安装开发依赖，再执行 `npx playwright-core install chromium` 下载浏览器，然后运行 `npm run layout`（即 `node tests/sidebar-layout.browser.cjs`）。测试在真实 Chromium 中渲染侧栏，模拟扩展 API，检查中英文和浅深色下的窄面板布局，不需要登录账号。可通过 `CHAT_IMAGE_TEST_CHROMIUM` 指定已有 Chromium 可执行文件。CI 在独立 job 中自动执行该测试。

扩展管理页的 Service Worker 可能在空闲后显示「无效」或 inactive。请用工具栏按钮能否打开侧栏和扩展管理页是否报告注册错误来判断故障。
