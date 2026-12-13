# 等山醒来 · Snowlake

[进入雪湖](https://cogniflux.me/snowlake/) · [下载离线版](https://github.com/Amorkriz/snowlake/releases/latest) · [素材说明](ASSETS.md)

沿雪岸走到旧相机旁，看一段 15 秒的短片。去码头解开木船，向湖心划去，回头看船尾的波纹。天色暗下来时，可以回松林点火，也可以飞过树梢看极光。

[![等山醒来实机画面](docs/preview.jpg)](https://cogniflux.me/snowlake/)

这是一个在浏览器中实时渲染的 Three.js / WebGL 2 场景，支持桌面和触屏。人物由分段网格和关节驱动。近景松枝按树冠分布，远景使用简化树木和贴在起伏地形上的雪山全景。湖面反射来自实时镜像相机，投石与划船会扰动水面。

## 漫游指南

| 操作 | 效果 |
| --- | --- |
| W A S D / Shift | 移动，按住 Shift 快走 |
| 拖动 / 滚轮 | 环顾，调整距离或视野 |
| V / F | 切换第一人称和跟拍，切换自由飞行 |
| 空格 / Q | 飞行时上升或下降 |
| E / 点按情境提示 | 投石、登船、靠岸、点火、敲风铃、播放短片 |
| W S / A D | 划船时前进后退，左右转向 |
| M / 1 到 6 / R | 打开地图，直达地点，返回雪岸 |
| C | 观看 15 秒实时运镜，点击画面可退出 |
| T / G / B | 切换昼夜、风雪、声音 |
| P / U / H | 保存无界面照片、隐藏界面、查看帮助 |

触屏设备使用左下角摇杆移动，在右侧滑动环顾，双指捏合调节远近。首次交互后才能播放声音。

## 本地运行

使用 Node.js 20 或更新版本和 npm。在仓库目录中执行以下命令。

```sh
npm ci
npm start
```

打开 [本地预览](http://127.0.0.1:4173/snowlake/)。预览服务器只监听本机，设置 `PORT` 可更换端口。

- `npm run build` 生成 `dist/`。将其中的文件部署到静态目录，保留 `assets/` 结构及 URL 末尾的斜杠。入口页应允许重新验证，带内容指纹的资源可长期缓存。
- `npm run build:offline` 生成 `offline/snowlake.html`。双击可离线运行，无需本地服务。
- `npm test` 构建两个版本，用 Playwright 在本机 Chrome 中检查桌面、触屏模拟和离线交互。也可用 `CHROME_PATH` 指定浏览器可执行文件。
- `SNOWLAKE_URL=https://example.org/snowlake/ node tests/smoke.mjs` 可对部署后的页面运行桌面和触屏检查。

## 修改场景

- [src/world.js](src/world.js) 中的 `terrain`、`forest` 和 `mountains` 负责场景，`garment` 和 `pose` 负责角色，`tick` 和 `placeCam` 负责移动与镜头，`directed` 控制运镜，`present` 完成后期处理。
- [src/index.html](src/index.html) 包含界面、地图面板、触屏按钮、操作说明和美术提示词。
- [scripts/build.mjs](scripts/build.mjs) 按白名单打包资源，生成相对链接和内容指纹。线上版本优先加载 WebP，原始 PNG 只在需要时下载，短片在操作相机时加载。
- 运行时无需 API 密钥、云账号或第三方 CDN。已安装依赖后可以离线构建。

## 许可

项目代码采用 [MIT 许可](LICENSE)。图片、音频、短片和第三方素材的来源与使用范围见 [ASSETS.md](ASSETS.md)。
