# 分类检查画廊

## A20 当前完整矩阵

主矩阵是18图型×12主题×2轮廓×5真实业务复杂度=2160格，使用90个独立事实模型；默认橙色手绘，原字号局部滚动、完整结构缩略可切换，SVG源图100%打开。无结果、失败和源码变化必须显式标记，不借历史图填格。画廊构建入口为项目根目录的 `tech-diagram-workspace/iteration-20/build-gallery.mjs`，读取本轮formal2160报告与可选的本轮catalog动效报告；不是下面旧build入口的结果重贴。

扩展paint为38场景×12主题×2轮廓=912例，单独验箭头/路线/条件背景/色签/字形的实际computed paint、alpha与可信主题，不替代2160主矩阵、原13汇线套件或其他兼容回归。每一成功格均检查真实页文字居中和原事实，主矩阵接受图须在1920×1080内保持16/12字号；不能把旧入口可增高当成本轮一屏通过。

当前新PPT只有koala-orange展示批准披风；非橙主题可选安全主题装饰，showMascot:false抑制两者。小主体邻近安全位优先，不靠远端大空白撑装饰。真实SVG动效单列展示，不把animated风格名当动画，不适用关系保留N/A，PNG保持静态。正式全量未完成时不宣称全矩阵通过。

以下离线build、screen预算和自由画布说明保留其原接口范围。

从已执行报告构建离线画廊：

```sh
node gallery/build.mjs --matrix /absolute/evaluation/matrix --additional /absolute/additional-results.json --out /absolute/gallery/index.html
node gallery/check.mjs --out /absolute/gallery-checks
```

additional采用`{results:[{type,case,input,model?,style,outline,expect,actual,status,report,output:{svg,png},motionSvg?,stress?,business?,split?,check}]}`。机器报告只读，人工状态/备注单独保存在浏览器并可导出JSON。标题、条件、原模型文本都可搜索；无模型共享检查明确显示证据范围。

六类为内容正确性、图型、风格、排版、兼容性、极端。复杂业务快捷键按分支/异常恢复/嵌套等明确case标记组织，不以节点数或高密度参数代替业务复杂度。合成业务示例不冒称用户生产系统，百节点合成压力仅放极端入口。

详情默认原尺寸局部滚动；适配缩略图只选图，不能作为12px验收。源SVG尺寸取真实报告，画面可增加高度，不强压成一个屏幕。URL保留筛选和原始搜索文字，Esc/关闭返回原触发按钮，零结果可清筛选。

## 独立全景模板

```sh
node gallery/overview.mjs --out /absolute/overview --all-styles --outline both --width 2200 --compact
```

enterprise-overview使用多区域、技术分层、中心重点与反馈关系；输入在scenarios/overview。独立schema与几何检查，不伪装成C4或流程图。宽度预算改变卡片列数并增加高度，字号不整体缩小。

## SVG原生动效

```sh
node gallery/motion.mjs /absolute/diagram.svg /absolute/diagram.model.json /absolute/diagram.motion.svg
```

仅执行/交互关系可添加方向提示，默认科技风；保留静态箭头、线型、文字、跨线桥。不推断真实并发、时间或完成状态，减少动态偏好下隐藏提示。PNG/PPT从原静态SVG生成；不提供HTML动画/GIF。

## 大图与拆分边界

`stress.mjs`提供101/150/200/201节点容量样例。201超过当前单图schema上限应拒绝，不截前200。高度超画布限制的101节点链也应明确拒绝单图。

`partitionModel`提供合法原模型的完整节点/关系索引与跨页映射；`partition.mjs INPUT OUT`的SVG阅读模板只支持无分支start/process/end顺序流程，保留原ID和原起终点，页内原关系表及跨页跳转均可查。它不是任意复杂图自动拆图引擎；分支、回流、UML或ER不能套成简单链，其图形模板明确拒绝，完整关系索引仍可由partitionModel取得。复杂业务优先使用完整图/明确领域视图，不能为了分页改变业务语义。

目标宽度变化应先重新布局，再导出PNG。例如全景从2200改1200应传`overview --width 1200`，允许高度增长；不能仅将2200宽SVG按1200缩小截图后宣称仍达到12px。独立SVG导出器只做栅格缩放，不替代图型重排和目标阅读字号核验。
