# 内置SVG转PNG/JPEG

脚本位于本Skill的 `scripts/export-image.mjs`。首次在Skill目录运行 `npm ci`，使用随包lockfile安装Playwright；复用已安装Chrome，或安装Playwright Chromium。运行期不连接外部图标/字体CDN。

```sh
node /absolute/path/agent-tech-diagram/scripts/export-image.mjs /absolute/path/diagram.svg --out /absolute/path/diagram.png --width 1200 --scale 2 --background transparent
node /absolute/path/agent-tech-diagram/scripts/export-image.mjs /absolute/path/diagram.svg --out /absolute/path/diagram.jpg --width 1200 --background white
```

替换成实际绝对路径。PNG支持透明/白底；JPEG使用白底。宽度按根SVG的有效viewBox等比计算高度，scale控制输出像素倍率；按SVG画布紧贴裁切，不增加系统预览工具的方形留白。SVG内部已有空白不自动删掉，以免裁切标题/图例。用户指定画布时保持比例，不以导出器偷偷改变构图。

导出器在禁用页面脚本的隔离浏览器中运行，阻止外部请求，拒绝活动标签、DOCTYPE/ENTITY和外部资源。仅允许内嵌图像与内部引用。正常文字如“<script>”须由SVG正确转义，不当作活动代码；自带外部字体或图片的SVG须先做自包含处理，不能漏图后报告成功。

动画导出PNG/JPEG是静态截图，不等于动效验收。输出报告包含目标尺寸、scale、文件大小、文本元素/foreignObject数量及资源隔离信息；先保留SVG源，再核对栅格图的实际文字、边界、图标、主题和透明度。导出成功不代表内容/图型语义已通过。

本机无Chrome/Chromium时明确报错，不伪造PNG；可用--browser指定真实可执行路径。限制为SVG及递归内嵌SVG累计最多10MB、递归最多4层/128个SVG文档、单边最多16384px、实际输出面积最多4000万像素，用于避免误输入耗尽本机资源；超限改导出参数，不删业务内容。

## 按使用场景交付（用户确认）

支持SVG的知识库/内容容器直接交付自包含SVG，无需同时生成PNG。目标明确不能使用SVG或用户要求图片时，才导出PNG/JPEG。PPT素材按用户要求使用静态SVG或PNG，不放HTML交互动画；实际是否支持SVG以目标容器为准。用户最新确认：不支持HTML动画或GIF；SVG可按需使用原生轻量流向提示，PNG/JPEG/PPT保持静态。知识库不支持SVG时直接生成PNG；PNG应从原始静态SVG导出，不能以截图证明动效已验收。
