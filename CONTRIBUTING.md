# 参与《三国小城志》

想修 Bug，可以直接提交一个带复现步骤的 PR。准备修改战斗规则、存档结构、资源格式，或投入时间制作角色和场景时，先提 Issue 约定目标与验收方式。[提交缺陷、提案或素材](https://github.com/OceaLong/sanguo-xiaocheng-zhi/issues/new/choose)

## 从 Fork 到合入

1. Fork 仓库，从最新 `main` 建立描述改动的短期分支，例如 `fix/march-receipt`。有写权限的协作者可以在本仓库开分支。
2. 一份 PR 聚焦一个玩家行为或工程问题。说明现状、修改后的行为和验证方式。改玩法要给可复现战例；改资源要给运行画面和来源。
3. 以 `main` 为目标提交 PR。在描述里关联相关 Issue，列出运行过的命令及结果。提交前看一遍文件列表，排除本机签名、私有存档、原始私人照片和调试缓存。
4. 维护者与贡献者在 PR 中核对结果、处理意见。由维护者在两项 CI 检查通过、审查讨论解决后合入。版本标签与 Android 签名由维护者管理。[治理规则](GOVERNANCE.md)

## 按改动运行检查

根目录使用 Node.js 22.13+（22.x）或 24+，从 `npm ci` 开始。浏览器测试先运行 `npx playwright install chromium`。

| 改动 | 本地检查 |
| --- | --- |
| 规则、平台适配或界面逻辑 | `npm run check`，含 ESLint、Node 回归和 Chromium 测试 |
| Godot 场景、角色、镜头或输入 | `npm run test:native`，需要 Python 3 和 Godot 4.7.2，可用 `GODOT_BIN` 指定引擎 |
| Android 桥、打包或资源路径 | `npm run build:android`，在空白设备上核对冷启动及受影响流程 |
| 游戏数值 | 在 `tests/` 增加可重复的战例。涉及赛季平衡时用 `node tools/measure-monthly-campaign.mjs` 对比变化 |
| 文档与美术 | 检查链接、署名和资源授权。画面改动请附同一镜头的前后图，标明平台和分辨率 |

JavaScript 采用 ES modules，战役域与平台和界面的依赖方向由 ESLint 检查。用 EditorConfig 统一换行和缩进。涉及规则、存档或 UI 修复时加能重现问题的回归。生成缓存、APK 和私钥放在 Git 排除目录。[技术架构](docs/development/architecture.md) · [Android 构建](android/README.md)

## 跨端改动

新增玩法先在共享规则层给出可重复的输入和结果，再接客户端或服务端。更改本地宿主接口时更新其契约测试；更改 HTTP 字段、鉴权、军令重试或冲突语义时同步改 OpenAPI、示例与回归。iOS、服务端未落地的实现，在 PR 与文档中标为规划，交付时分别记录实际环境。[iOS 接入](ios/README.md) · [服务端规范](services/server/README.md)

## 代码与素材

自有代码与代码投稿适用 Apache-2.0，第三方组件保留原许可。作品投稿请附可公开核对的来源、许可、署名和项目分发权限。人物或委托作品需确认相应使用权。[授权范围与投稿规则](docs/development/rights.md) · [社区行为准则](CODE_OF_CONDUCT.md)
