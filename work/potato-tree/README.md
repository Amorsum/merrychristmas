# Amorsum 圣诞工坊

在解压目录中的 work/potato-tree 下运行。建议使用 Node.js 24 和 Chrome。

```
npm ci
npm run build
npm test
npm start
```

访问 http://127.0.0.1:5738/。如端口被占用，可设置环境变量 PORT。每次修改 dist 源文件后重新执行 npm run build，再刷新浏览器。构建产物为 ../../outputs/potato-tree.html，直接打开支持物理、图库、透明图片和手绘抠图，智能识别需通过网页访问。

## 交互

- 挂件超过 64 个时，点击左下角计数旁的“恢复 64”可移除额外挂件。前 64 个挂件、图库、便笺、照片和场景设置都会保留。

- 留影默认没有水印。勾选水印会同步更新预览和 PNG，关闭留影窗口后恢复默认。
- 通过滚轮、双指或右下角加减按钮缩放至 60%–200%，点击百分比还原。画布获得焦点后也可用加减键和 0 键。
- 点击树上的图片挂件可让它晃动，拖动后松手可回摆。要重新抠图或换主体，在“换挂件”弹窗中再次点击已选中的图片，或点“抠图 / 换主体”。多选模式下点图片下方的“编辑”。保存单个主体会同步更新使用它的挂件。新图片的源文件和选区随图库保存在本机 IndexedDB，旧图只能在已保存的画面内编辑。
- 新挂件从上方依次落下，关闭摇晃或启用系统减少动态效果时直接就位。
- 启动预览后运行 `node interaction-test.mjs` 可检查缩放、留影和重复编辑。

## 代码入口

- dist/main.js 负责渲染、相机、拖动和切换队形。dist/slots.js 生成一条连接树干上下金属箍的锥形螺旋线，环带、装饰珠和物理挂点共用这条曲线的采样坐标，dist/suspension.js 负责 Rapier 刚体、挂线、摇晃及休眠。
- dist/ornament-editor.js 处理替换和多选，dist/ornament-library.js 管理 IndexedDB 和旧数据迁移，dist/ornament-models.js 创建模型及拾取轮廓。
- dist/winter.js 负责绘制雪景并驱动飘雪和彩带。dist/cutout.js 实现整图识别、拖框提取、补选和手绘。
- dist/recognition.js 先尝试模块 Worker，若浏览器无法加载或运行，再尝试普通 Worker、页面主线程。主线程使用临时的同源 iframe，计算时页面可能短暂停顿。重新框选或关闭编辑器时释放当前识别环境。网络、校验、内存及计算超时错误会直接提示，仍可使用“保留”手绘或保留原图。照片始终在本机处理。
- dist/segment.js 运行 RTMDet 和 SlimSAM，需要 WebAssembly SIMD、BigInt64Array 和 Web Crypto。模型按需下载，每块 2 MiB，最后一块除外。请在 HTTPS 或本机回环地址上测试。build-segment.mjs 在构建时生成带内容哈希的 segment-module-*.mjs 和 segment-classic-*.mjs。普通版本打包了 ONNX Runtime 的浏览器加载器，升级运行库时需复查该构建步骤。保留旧版脚本供已打开的页面使用。assets/v2/NOTICE.txt 记录来源，保持第三方许可文件随包发布。

## 发布与测试

构建后执行 `node recognition-test.mjs`。它使用本地文件、生成的图片和正式网页的安全策略，在 Chrome 手机模拟模式下验证三种执行方式、动态模块加载失败、缺少 SIMD、下载失败、手绘与取消。无须启动预览服务。

线上版使用构建生成的 work/server-deploy/index.html，并将 work/potato-tree/assets 目录放在其旁边。网页按需读取 assets/v2/jingle-bell-rock-v1.bin，该文件是用户视频中的 AAC 音轨，使用 M4A 容器。离线版内嵌同一音轨。示例服务器位于 work/server-deploy/merrychristmas.py，默认只监听 127.0.0.1 的 8012 端口。正式访问使用 HTTPS。静态资源缓存一年，更新模型、运行库或 Worker 时更换版本路径，保持入口 HTML 禁用长缓存。

npm test 验证物理、迁移、均分、新增和重置。浏览器回归可在启动预览后运行 node browser-test.mjs 和 node regression.mjs。需另在 work/potato-qa 下准备 street.jpg（至少三名可辨识行人）、objects.jpg（居中物品）、team.jpg、solo.jpg 和 dog.jpg。仓库不分发测试照片。测试截图保存在同一目录。SITE 环境变量可指定以斜杠结尾的测试站点。
