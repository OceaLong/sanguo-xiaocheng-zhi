# 运行架构

玩家看到的 Android 窗口由 Godot 绘制。宿主另建一个透明 WebView，在设备内执行打包的 JavaScript 规则。游戏没有远程战役服务器。网页调试版从另一份 HTML 入口加载同一套规则，测试与战役模拟直接调用规则模块。

## 一次出征怎样落盘

```mermaid
sequenceDiagram
    participant G as Godot 场景
    participant A as Android 宿主
    participant W as 本地 WebView
    participant D as 战役规则
    participant P as 私有存档
    G->>A: campaignAction（命令、画面 revision）
    A->>W: 在主线程转交玩家输入
    W->>D: 核对当前画面、目标、资源与队伍
    D-->>W: 更新军令和战役状态
    W->>P: 通过 GameBridge 同步提交战局与时钟
    W->>A: 发布带新 revision 的快照
    G->>A: campaignFrame（已显示的 revision）
    A-->>G: 返回变化后的画面
```

行军抵达后，前台心跳或恢复会话触发规则推进。交战、战损和逐回合记录由战役层生成；回放按保存的战报呈现。失效画面的操作会被忽略。写盘失败时，会话恢复到已提交的状态。由此可用同一组战役输入验证开销、奖励与重启续玩。

## 修改入口

| 改动 | 从哪里读起 | 验证什么 |
| --- | --- | --- |
| 行军、结算、跨季 | [战役域](../../web/domain/campaign)、[武将域](../../web/domain/officers) | 确定性战例、旧存档兼容、重复操作 |
| 存档与离线时间 | [会话](../../web/platform/session.js)、[迁移](../../web/platform/save-migration.js)、[Android 存储桥](../../android/src/cn/chuanling/bingzhi/GameBridge.java) | 失败回滚、恢复时钟、奖励仅发放一次 |
| 新增玩家指令或面板 | [入口调度](../../web/app.js)、[原生画面描述](../../web/native/native-presentation.js)、[Godot 桥](../../native3d/campaign_link.gd) | 两个客户端的入口、陈旧 revision、返回路径 |
| 地图、武将、战斗镜头 | [主场景](../../native3d/main.tscn)、[战役客户端](../../native3d/campaign_client.gd)、[场景资源](../../native3d/art) | 真正进入对应场景，检查比例、点按和回放 |
| 安装与打包 | [宿主](../../android/src/cn/chuanling/bingzhi/CampaignRuntime.java)、[构建脚本](../../android/build.py) | 模块路径、启动入口、签名、无网络运行 |

战役域仅依赖规则和数据，不访问 DOM、Android 桥或渲染场景。新增跨层行为时，先在规则层确定状态变化，再从相应适配层暴露给界面。Android 由 [LocalPages](../../android/src/cn/chuanling/bingzhi/LocalPages.java) 将本地域名映射到 APK 的离线资源。浏览器从 [index.html](../../web/index.html) 启动，Android 规则从 [campaign-native.html](../../web/campaign-native.html) 启动。

游戏发行号、存档格式版本和画面 revision 各有独立用途。调整发行号时保留旧存档读取规则，画面 revision 随运行中的快照推进。

## 跨平台与联网边界

| 目标 | 当前状态 | 约定 |
| --- | --- | --- |
| Android 离线版 | 随 1.0.0 发布 | Godot 展示、本机 JavaScript 结算、Java 宿主提交本地存档 |
| iOS 离线版 | 接口和验收规范已预留 | 复用规则与场景，原生宿主提供生命周期、时钟和可靠存储。[iOS 接入](../../ios/README.md) |
| 服务端 | v1 HTTP 契约草案，可在 CI 校验 | 服务端校验玩家身份并负责在线结算，客户端提交意图和预期版本。[服务端接入](../../services/server/README.md) |

[宿主选择](../../web/platform/host.js) 优先采用启动前注入的 `window.CampaignPlatform`，其次选择 Android 的 `NativeGame` 桥，浏览器使用 localStorage。同一套宿主契约要求 `clock()` 返回非负的整毫秒时间，`store.read()` 返回已提交的数据或空值，`store.write(raw)` 同步确认写入。写入失败时保留最近成功提交的状态。

本地存储契约与 HTTP 协议各自演进。产品版本 `1.0.0` 描述一次发行；HTTP `v1` 描述接口兼容范围；战役状态版本用于并发控制。依赖升级、存档迁移和不兼容的接口变更分别评审。跨端修改应附共享战例，并说明离线、旧客户端与失败重试行为。
