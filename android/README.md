# Android 工程

正式版为 **1.0.0**。应用 ID 为 `cn.chuanling.bingzhi`，Android 清单和 Godot 正式导出预设的 `versionCode` 均为 **1**。安装包适用于 ARM64、API 26 及以上设备，目标 API 35。Godot 负责可见窗口，透明 WebView 运行 APK 内的离线战役规则。

## 从源码构建

安装 Python 3、JDK 17、Android SDK Platform 35、Build Tools 36.0.0、Godot 4.7.2 及同版本 Android 导出模板。先在 Godot 编辑器的 Android 导出设置中配置 SDK 和 JDK，然后在仓库根目录运行以下命令。

```sh
export ANDROID_HOME=/path/to/android-sdk
export JAVA_HOME=/path/to/jdk-17
export GODOT_BIN=/path/to/godot
npm ci
sdkmanager "platforms;android-35" "build-tools;36.0.0"
npm run build:android
```

默认产物为 `dist/sanguo-xiaocheng-zhi-1.0.0.apk`。构建脚本编译 Java 宿主，导入 Godot 资源，用 Release 引擎模板导出正式预设，再组装离线规则并检查 APK 内的资源、启动器、版本、签名及 ZIP 对齐。也可直接运行 `python3 android/build.py`。

## 本地安装与签名

在空白设备或独立 AVD 使用 `adb install dist/sanguo-xiaocheng-zhi-1.0.0.apk`，随后从桌面打开「三国小城志」。旧测试版 1.5.4 使用构建号 12，Android 会拒绝用本版覆盖它。要保留已有进度，请保留原设备安装，在独立环境试用。Android 的多个用户共享同一应用版本。[Android 版本规则](https://developer.android.com/studio/publish/versioning)

开发构建在 `android/.local-signing/` 创建本机密钥。正式发行方使用自己的签名，通过 `SANGUO_KEYSTORE`、`SANGUO_KEY_ALIAS` 和 `SANGUO_SIGNING_PASSWORD` 传入构建进程。仓库不存私钥和口令，Fork 的本地构建会获得独立签名。

## 发布自检

1. 运行 `npm run check` 和 `npm run test:native`。从干净检出构建 APK，以该产物验证冷启、出征、战报与读档。
2. 用 SDK 的 `aapt2 dump badging` 核对应用名、包名、版本和 ABI，再用 `apksigner verify --verbose --print-certs` 验签。
3. 对完成验收的文件计算 SHA-256，使用同一提交建立 `vX.Y.Z` 标签并将 APK 附在 Release。公开下载后比对字节和摘要。

[1.0.0 安装包摘要与离线整季验收](../docs/releases/1.0.0-android.json)
