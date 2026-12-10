# 三国小城志

Android 横屏离线策略游戏。玩家从栖鹭府起兵，在三十日军期内调遣两支军队争夺三十处领地。五星武将小城可以入营、编队和参战，战后可以从军报逐回合查看他的行动。

**[下载正式版 1.0.0（ARM64 APK）](https://github.com/OceaLong/sanguo-xiaocheng-zhi/releases/download/v1.0.0/sanguo-xiaocheng-zhi-1.0.0.apk)** · [玩法指南](docs/gameplay.md) · [参与共创](CONTRIBUTING.md)

Android 8.0 及以上设备需要 OpenGL ES 3 和能运行 ES 模块的系统 WebView。正式版的 Android 构建号从 1 起算。已安装旧测试包 1.5.4（构建号 12）的设备不能直接覆盖安装。要保留原战役，可在另一台设备或独立模拟器体验正式版。

## 技术栈与源码

| 层 | 技术 | 入口与职责 |
| --- | --- | --- |
| 原生 3D 客户端 | Godot 4.7.2、GDScript、Godot Shader Language | [native3d](native3d) 绘制地形、武将、军阵、回放和 HUD，处理玩家输入 |
| 战役规则 | 原生 JavaScript ES modules | [web/domain](web/domain) 计算军令、战斗、培养、奖励与跨季继承 |
| 客户端适配 | WebView、JavaScript、JSON 快照 | [web/native](web/native) 将战役状态投影到 Godot；[web/ui](web/ui) 提供浏览器调试界面 |
| Android 宿主与存储 | Java、Android SDK 35、SharedPreferences | [android/src](android/src) 管理生命周期、离线资源、时钟与存档；[web/platform](web/platform) 负责会话与迁移 |
| 构建与验证 | Python 3、JDK 17、Node.js、ESLint、Playwright、GitHub Actions | [Android 构建](android/README.md) · [自动化检查](.github/workflows/checks.yml) |

[架构与一次出征的数据流](docs/development/architecture.md) · [战役与武将设计](docs/design/campaign.md) · [正式版记录](CHANGELOG.md)

## 本地开发

在仓库根目录使用 Node.js 22.13 或更高的受支持 LTS 版本。依赖按锁文件安装。

```sh
npm ci
npx playwright install chromium
npm run check
```

调试浏览器版时运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory web`，打开 [本机战役](http://127.0.0.1:8000/)。该入口使用浏览器自己的本地存档。安装 Godot 4.7.2 后可运行 `npm run test:native`。运行完整 Android 游戏与打包所需的 SDK、模板和签名设置见 [Android 工程](android/README.md)。

## 平台规划

当前可安装的是 Android 离线版。iOS 已定义宿主接入、共享存储契约与验收用例；服务端已定义在线战役的 v1 HTTP 协议。两者均处于接入设计阶段。[iOS 接入规范](ios/README.md) · [服务端边界](services/server/README.md) · [OpenAPI 契约](contracts/server/v1/openapi.json)

## 社区

缺陷、玩法提案和美术投稿使用对应 Issue 模板。改动通过 Pull Request 审查和自动检查后合入主分支。自有源码使用 Apache-2.0，游戏素材与人物肖像另行授权。项目维护者管理正式签名与发布。[共创流程](CONTRIBUTING.md) · [治理规则](GOVERNANCE.md) · [社区行为准则](CODE_OF_CONDUCT.md) · [授权范围](docs/development/rights.md)
