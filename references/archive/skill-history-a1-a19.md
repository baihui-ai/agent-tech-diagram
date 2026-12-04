# 规则演进归档：不作为新图默认

本页保留旧主SKILL原文，只用于核对历史接口；新图以当前SKILL、当前type context及专项契约为准。80%、8.6/7.2、旧朝向/待审状态等均是历史，不得重新激活。

---
name: agent-tech-diagram
description: "生成业务架构全景、架构、领域模型、事件盘点、上下文映射、UML、C4、ER、流程、DFD、网络、甘特和Roadmap图，先核对内容再绘制SVG/图片。支持十二种风格，默认考拉橙色；内置技术图标、风格预览和SVG转PNG/JPEG。"
metadata:
  version: "1.9"
---

# agent-tech-diagram

把已有事实和建模结论画清楚；绘图不代替业务分析。先解决架构分层、聚合、类型和关系问题，再处理美观。

## 先加载最小上下文

1. 选择图型：`domain-model`、`event-storming`、`context-map`、`c4`、`sequence`、`class`、`activity`、`state`、`usecase`、`gantt`、`roadmap`、`er`、`flowchart`、`dfd`、`network-topology`；业务能力分层全景选择独立 `architecture-panorama`。
2. 运行 `node <本Skill绝对路径>/scripts/context.mjs TYPE [--style STYLE]`，只读取本次图型的门禁、共用构图规则与选定风格。默认 **koala-orange 考拉橙色风**；不再由图型改默认。
3. 只有遇到建模歧义、复杂符号或需要评审细则时，读取输出中指定的图型长参考。需要更多视觉细则时只读 style-catalog 的所选项。不要一次加载全部行业文档、主题参数、图标SVG与样图。

context是短规范，不是事实校验器。来源引用存在、语法正确、图片成功生成都不能单独证明内容正确。

## 从内容到成图

1. **事实与范围**：明确读者问题、图型/层级、范围；从用户原文/已读代码/文档提取对象、类型、归属、关系方向、条件和锁定文字，记录来源。区分确认事实、推断、提案、未知与机械计算，不把猜测当事实。
2. **门禁与建模**：按选定图型检查最小信息与不变量。缺关键项或存在矛盾先输出缺口及原因，不绘制；不能根据常见架构补技术/协议/聚合边界。用户明确授权假设时逐项标记，图中可见，不伪装现状。
3. **关系模型与复核**：保存 `diagrams/<name>.model.json`（15核心图型使用版本1契约；架构全景使用独立层次契约）与简短 `<name>.model.md`（范围、来源、关键取舍、缺口）。字段见 `references/model-contract.md` 或context输出。超过15节点、跨边界关系或复杂分支时增加一次独立内容复核；已有事实充分便继续，只有实际缺失或冲突才询问。领域模型不混成ER/类图；无序事件盘点不加流程连线。内容复核见 `references/content-quality.md`。
4. **构图决策**：在模型中记录读者应理解什么、首要信息/必要细节、低中高密度及理由、主视觉/手段、阅读路径、画布/方向/目标阅读尺寸、文字保护与容量。完整规则见 `references/composition.md`，十二风格共用。
5. **代码绘制**：核心模型先运行 `diagram.mjs validate`，通过后默认运行 `ppt-render.mjs`（`--out` 是目录）；架构全景用独立 `gallery/architecture-panorama.mjs INPUT --out BASE`，PPT入口也会按kind自动分流；旧自定义尺寸模型仍可显式用 `diagram.mjs render`；程序负责测字、布局、符号、主题和本地资源，模型不生成大段SVG坐标。15核心图型与新增架构全景分别按各自契约验证，Mermaid仅支持契约列出的流程子集，其他图型使用JSON，不转成普通流程图。校验或布局失败先修正真实问题，不绕过门禁手写“通过”图。失败报告与候选SVG只用于诊断。
6. **验证与导出**：读回SVG并实际渲染；核对内容覆盖、方向、边界、主次、长字、重叠、箭头/线交叉与裁切。知识库支持SVG时直接交付SVG；PPT使用静态SVG或PNG；默认交付静态内容；用户要求时可选SVG原生流向提示，不提供HTML动画或GIF。用户要求图片或目标不支持SVG时运行内置SVG转图片脚本，保留SVG并打开PNG/JPEG核对。交付实际路径、密度/风格及真实验证边界。

## 所有风格共用的硬规则

- 密度综合内容量、关系复杂度、画布和用途，不机械数节点；高密度靠分组、字级与布局，不整体缩字或删除必需信息。
- 用户指定尺寸/比例/密度优先。固定画布无法完整可读时，说明具体冲突，给扩画布/分图/调整阅读方式选项并等待选择，不偷偷改约束。
- 先用位置、尺度、字重、留白和边界建立主次，再少量强调；普通说明不逐项着色。主体可以偏置、成对对比或整个分组，不强制一个中心大框。
- 图型语义与锁定内容不能因视觉取舍丢失。同层可比节点保持对齐；必要类型文字、基数、图例与C4标题保留。明确要求与硬约束冲突时指出冲突，不静默覆盖。
- SVG显式width/height/viewBox；系统无衬线中文回退字体，无外部字体依赖。程序按真实字形测量，估字宽只用于初排；保留必要页边与标题间隔，锁定长词先扩框/重排，必要换行但不截断。
- 按真实阅读宽度计算有效字号，新图默认compact/ppt-readable主16px、说明/成员/边条件12px（无profile的历史compact保留8.6/7.2）。更高显式minFont仍尊重；只放大viewBox不等于更可读。未知目标尺寸如实记录，不能说已经验证。
- 仅作视觉参考的图片不自动迁移业务内容；用户明确要求模块转写时逐项记录图源、完整名称/说明与识读不确定项，公开教学不冒称企业生产。截图中的鲜红矩形若为标注，不作为默认节点样式。
- 不声明未执行的视觉、动画或全矩阵检查通过。主观内容价值需回到读者问题与来源核对，不能用“更紧凑”单一指标代替。

## 风格与图标

十二种：`koala-orange`（默认）、`koala`（橙蓝）、`sketch-orange`、`whiteboard`、`minimal`、`claude`、`tech`、`animated`、`sticky`、`modern-cards`、`pastel`、`cloud`。

默认考拉橙色为浅暖底框、黑字/黑色手绘线、重点浅橙底与醒目深橙文字、独立考拉阅读引导，无默认蓝色；用户明确去掉角色时执行。考拉不充当业务节点、不接业务箭头。十二风格的卡片默认手绘边框，可显式选择outline=normal规整线条；手绘使用柔和圆角、四边轻微弯曲的双笔复描，保留各自色板与标准图型符号；该外观参数独立于密度与图型语义。其他风格细则见 `references/style-catalog.md`；机器主题在 `assets/styles/themes.json`，由程序读取，无需把所有参数送入模型。

技术图标使用 `references/technology-icons.md` 和本地manifest。PG→PostgreSQL、k8s→Kubernetes；仅按明确技术选型匹配。未知技术保留名称并用通用类型形状，不冒用品牌；图标不替代名称/职责。按用户要求，技术图标默认读取提前准备的主题配色版本，保留识别轮廓与明暗细节，不沿用原品牌色；来源与原始素材保留追溯。

## 说明、状态与图标组件

规则见 `references/visual-components.md`。考拉在内容布局后优先填充主体包围范围内现有的宽裕空白（例如右上空洞），避开真实内容和连线；再检查右下、左下、下中、右中、上中空位（每位置正常尺寸再小档）；保持正立原姿态，不旋转/镜像头部、身体、手势或道具，不按焦点距离抢位，不遮文字/节点/箭头/边界；空间不足先调整留白，固定画布返回冲突，不随意藏掉角色。默认采用已确认的正立披风款，18种姿态按明确选择或内容主题适配；7业务状态仅按真实信息选择，不能凭装饰标“完成”。

空间足够且有依据时可加简短说明与重点词，冗长内容放正文；注意/重点/风险/约束/假设/待确认等提示配图标与名称并锚定对象。风险写触发条件和影响，来源存在不等于内容真实。UML标准关系符号不被美术图标替代；人员/应用/业务/轴承等图标辅助识别，不擅增领域对象或关系。

资源在 `assets/prepared-assets.json`：所有风格适配提前准备，运行时只选本地版本。技术/应用图标总表另见icons/manifest.json。图标可以醒目，但不遮内容、不把全图都变成重点。

## 内置命令

需要Node.js 22或以上。首次在本Skill目录执行 `npm ci`，默认浏览器验证及PNG导出使用本地Chrome/Chromium；缺浏览器时可安装Playwright Chromium。仅显式 `--verify static` 可跳过浏览器，但只算静态结构检查，不等同完整成图验收。路径替换为实际绝对路径。

```sh
node <本Skill路径>/scripts/context.mjs domain-model --style koala-orange
node <本Skill路径>/scripts/diagram.mjs validate /absolute/diagram.model.json
node <本Skill路径>/scripts/ppt-render.mjs /absolute/diagram.model.json --out /absolute/diagram-output --style koala-orange
node <本Skill路径>/scripts/ppt-render.mjs /absolute/diagram.model.json --out /absolute/diagram-output --png
node <本Skill路径>/gallery/architecture-panorama.mjs /absolute/panorama.json --out /absolute/panorama --style koala-orange --outline hand-drawn
node <本Skill路径>/scripts/diagram.mjs render /absolute/diagram.model.json --out /absolute/custom-diagram --style koala-orange
node <本Skill路径>/scripts/diagram.mjs render /absolute/diagram.model.json --out /absolute/diagram.png --outline normal
node <本Skill路径>/scripts/preview-styles.mjs --out /absolute/output
node <本Skill路径>/scripts/preview-assets.mjs --out /absolute/icon-preview
node <本Skill路径>/scripts/export-image.mjs /absolute/diagram.svg --out /absolute/diagram.png --width 1200 --scale 2 --background transparent
node <本Skill路径>/scripts/export-image.mjs /absolute/diagram.svg --out /absolute/diagram.jpg --background white
node <本Skill路径>/scripts/check-assets.mjs --out /absolute/check-output
```

导出参数与资源隔离见 `references/export-image.md`。透明PNG、白底JPEG、倍率、缺依赖报错均须真实验证；PNG/PPT保持静态；SVG原生轻量动效使用下述显式适配入口。风格预览只比较固定示例部件，不证明所有图型已合规。

产物默认写当前项目 `diagrams/`，同图迭代沿用name，除非用户要求保留版本。只有研究/规范问题时直接解释，不强制出图。复验入口：`node <本Skill路径>/scripts/test-all.mjs --out /absolute/evaluation`，执行契约、资源/导出与15图型×12风格×两边框及特征矩阵，输出summary与画廊。评测只证明所列输入与当前实现；未执行项不能从覆盖账本改为通过。Token比较用measure-tokens.mjs，只计实际文本制品，不能当作模型调用账单或事实正确性证明。


## 分类画廊与复杂业务（Feature997）

画廊按内容正确性、图型、风格、排版、兼容性、极端场景分类；优先真实合理的业务分支/异常恢复/幂等/跨模块规则，不按节点数凑复杂度。生成模型时显式设置`composition.minFontSize:12`，主标签尽量16px，按最终阅读尺寸核验。宽不足优先纵向堆叠、模块换行和增加高度，紧凑先减留白与重复说明；锁定文字、方向、条件、基数保留，完整原文仍可查。长时序不能随意折行；不可读时明确分段/容量冲突。

```sh
node <本Skill路径>/gallery/build.mjs --matrix /absolute/evaluation/matrix --additional /absolute/additional-results.json
node <本Skill路径>/gallery/overview.mjs --out /absolute/overview --all-styles --outline both --width 2200 --compact
node <本Skill路径>/gallery/motion.mjs /absolute/diagram.svg /absolute/diagram.model.json /absolute/diagram.motion.svg
```

分类画廊构建读取已有报告，不重写机器结果；模型/来源/诊断和人工检查记录分开。`enterprise-overview`为独立多区域全景模板，不冒充C4/流程模型。SVG流向动效仅适用于明确执行/交互关系，不表达真实耗时、并发或完成；减少动态偏好下停止，PNG从原静态源生成。

100+节点只作独立容量压力测试，不默认作为业务复杂案例。200节点输入上限不保证任意单图都可读；201不得截取前200。分层视图保留原ID和跨图关系索引，不创建伪业务起终点。大量内容优先原尺寸可滚动图/总览与详图；缩略图不作为12px验收。

复杂业务可显式使用`composition.crossings:'bridge'`，仅在一般图安全、可区分的proper交叉上绘制跨线桥，图例明确“不连接”；默认仍拒绝未经处理的交叉。桥不得覆盖节点/文字/其他桥，源条件/边不因消交叉删除。

目标宽度变小时，先按新宽度/readingWidth重排并检查最小12px，再导出PNG；不要只把宽SVG缩成窄PNG。仅缩viewBox或导出像素不能代替重排，尤其PPT插入后还要按实际展示尺寸核验。

### 模型名称、领域色带、曲线与重点圈

领域模型默认选择 `composition.domainLabels:"names-only"`：卡片只有英文模型名和中文名，聚合根以 R 角标标识，值对象用虚线边框，聚合边界和跨聚合 ID 引用仍保留。英文必须来自模型来源，不能临时翻译冒充已确认命名；字段、方法或额外职责放正文，不能输入后隐藏。多领域教学总览另用 `gallery/domain-landscape.mjs`，当前模板限定8个限界上下文、56个对象；不宣称适用任意领域划分。

事件盘点可以显式选择 `eventColumns:2,eventColorMode:"domain-role"`，按领域交错摆放，命令、事件、查询保留类型文字与明暗差异。每个命令和它的全部候选事件作为完整单元；互斥候选不暗示同时发生，无来源的因果不连箭头。此色彩选项按用户要求覆盖单一橙色色板，其他内容仍沿用主题。当前事件盘点不等于含策略、参与者、外部系统、热点的完整事件风暴。

一般架构/流程可以显式选 `composition.lineStyle:"curved"`：安全转折改用二次曲线，保留端点、方向、关系与必要直线段；空间不足保留直角，不穿过节点、文字、跨线桥或标题。`focusDecoration:"ring"` 配合 `focus:["nodeId"]` 对C4、流程/活动图中的实际系统或处理节点加重点椭圆。布局先为圈留空间，箭头仍接真实节点边缘；圈仅代表阅读重点，不代表额外系统/聚合/安全边界，不用于替换判断菱形、起止符号或人物符号。默认少量圈注，由内容重要性决定，不把所有节点都圈起来。

完整覆盖入口：`gallery/evaluate-catalog.mjs` 读取声明图型注册表，核验15核心图型和两个独立模板的12风格×两边框，另验上述功能和可选SVG动效。结果区分通过、失败、未执行和不适用；BPMN、决策表/树、完整事件风暴等未实现能力单列缺口，不能作为通过项。



### 内容适配与自适应紧凑排版

新图默认在事实模型派生视图中选择 `composition.nodeSizing:"compact",fontProfile:"ppt-readable",minFontSize:12`，节点主字16px、说明/边条件12px。各节点按自身内容、标准轮廓内接区和必要内边距定宽高，不让最长处理节点撑大所有判断框；短主名称一行，完整的长判断问句可自然换行；说明可换行，内容居中。类/ER等比较表可保合理共享宽；时序参与方各自测量但生命线保持居中，甘特横条长度保真实工期。所有图优先使用适用的横向分层/分列以免无必要长图，不强行折叠时间轴。历史adaptive仍按原统一框宽规则，旧comfortable/省略字段保持兼容。
同一张图的节点标题字号一致，描述/类型等辅助字号一致；全图字号可随内容量和明确阅读要求调整，重点用颜色、字重、圈注表示，不单独放大某个标题。框体不机械统一成固定像素值或一律减半，先实际测字，缩留白和间距；明确指定的minFontSize仍遵守，不能删锁文或截字。旧模型省略nodeSizing保持comfortable兼容；用户要求原疏朗版可显式选择comfortable。预览倍率和源图尺寸独立。


### 默认生成宽度：1920px

新图默认通过 `scripts/ppt-render.mjs INPUT --out DIRECTORY --png` 生成。SVG的width/viewBox与PNG真实像素宽度均为1920px，PPT整页宽度；高度按完整内容自动确定。不再以屏幕80%决定源宽，也不伪造显示器宽度来凑1920。默认字体主16px、说明12px（ppt-readable），图框按内容测量，各图型合理利用横向空间减少长图，不整体scale或拉大字号填满画布。

呈现模型写入targetWidth/readingWidth/maxWidth=1920（readingWidth为实际阅读坐标宽），记录PPT整页像素模式；只允许1920以内的合法布局。targetWidth是精确目标，与maxWidth上限不同；原输入显式更严格maxWidth、其他canvas.width或targetWidth冲突时明确失败、保留原文，不静默删除约束。显式aspectRatio无法在目标宽内容纳内容时同样报容量冲突。

候选全部验证后以整代目录发布，DIRECTORY/report.json原子指向本次实际图片；失败不返回旧图。放入PPT按页宽100%使用；高度根据内容确定，若另要求固定页面高度须按该约束排版。源SVG/PNG固定本次尺寸，不随窗口变化重画。旧screen-render和独立组合模板的屏幕预算接口仅供显式历史兼容，不再是本Skill默认入口；diagram旧文件接口也保留。

迭代时使用最初事实模型或报告sourceModel；output.model是本次派生视图，不把上一代屏幕上限误当用户最新1920要求。更改呈现参数不改业务facts；仍需完整事实/文字/标准端点检查。


#### 有限排版重试与失败解释

预算内绘图必须在同一个候选上同时通过几何、真实SVG宽度与浏览器检查。关系交叉或WIDTH_BUDGET失败可继续既有3个候选，逐次留诊断；其他错误不被吞掉。曲线检查独立重算时使用相同选择策略、主题与边框，仍验证实际Q路径及控制点。全部候选失败只能说明当前搜索未找到合格布局，不得声称内容物理上一定放不下。严格交叉拒绝与开启跨线桥后的预算拒绝要分别解释；先绕线/曲线/跨线桥，必要时业务拆图，不通过整体缩小字号或删关系绕过门禁。


#### 类图与复杂流程的纵向预算布局

有maxWidth的class/flowchart在常规候选不能合格时，最后候选可采用纵向分组与左右书页通道。按原分组保持成员/层次，类字段和方法全部显示；退款等无源分组的流程不增加业务边界。排序兼顾起点、向下主路径与真实反馈；安全相邻主流程优先底到顶短竖线，长分支/回流走独立通道，条件标签留真实白带，不把不同目标或条件不完整的平行关系合并；同目标共享末端仍遵守A18汇线门禁。

measure字体、普通宽度与全部原文不变；增加端口高度时同时重算普通内容居中，特殊形状按真实轮廓端点。优先寻找左右无交叉路径，不自动将crossings=reject改bridge。报告presentation说明实际DOWN与来源方向提示、通道/直连边/搜索工作。搜索有总工作上限，不能在合法密图上卡死或删边求解；无合格布局仍真实拒绝。此策略不是全部任意图的可排性承诺，也不改变无maxWidth旧入口。

两复杂案例全风格专项入口：`node gallery/evaluate-screen.mjs --complex-pair --screen-width 1470 --out /absolute/pair-evaluation`，两图×12主题×两边框48格预期均为实际成图。完整600组合包含该48格；检查原模型事实、实际字>=12px、源/PNG宽及几何，不把历史拒绝当本次成功。


### 历史紧凑双档与多列（A16，仅旧profile兼容）

用户通过真实字号样张确认compact节点主文字8.6px、说明文字7.2px，覆盖先前统一12或8.6下限；新视图显式设置`nodeSizing:"compact",minFontSize:7.2`，旧adaptive/comfortable仍保持原规则。主字/类型/字段方法/边条件按实际角色测字，同角色全图一致；图标题、组头属于独立层级可更大。不是对整张SVG或PNG套.6 scale。

类图优先按原分组内部2/3列和panel多栏排布，在屏80%预算内用节点宽高、留白/标签和通道实际重排，完整类字段方法/标准marker保留；原组成员/来源不变，不暗开bridge。已验证无交叉多列优于全单列，但不是任意图可排承诺。复杂流程在全关系/条件不丢的前提下选择可读的compact策略，当前退款是紧凑book单列对照，不能把它称为多列。

字号、框和间距以约60%紧凑目标按测字取舍，报告真实宽高/面积/节点面积/线长：占高变小不等于每条线更短。compact的页脚角色组件和预留区同步压缩以避免大块空白，几何与裁切仍真实检查。显式大字号按比例增行距，空边模型和密集图搜索都有安全出口；搜索pop、route调用、预处理网格均设资源预算。

`gallery/evaluate-screen.mjs --compact-pair`执行新compact两图48主题/轮廓，`--include-compact`一次执行compact48+baseline600共648。正式前先小样/独立审查，冻结后精确核节点8.6/说明7.2、来源与全部可见文字、源/PNG宽、真实多列、实际路径/marker、无整体scale；历史结果不重标当前通过。


### 内容决定图框与多列（当前约定）

所有图型优先利用可用宽度、合理分组分列，减少无必要长图；保持时序/日程等固有轴语义。框体按实际内容与标准形状的安全文字区决定大小，短判断不被全图最长处理框撑大；主字16px、说明12px（ppt-readable）保持同角色一致，描述可换行。必要的组内对齐可保留，不能硬套全图统一最大框。菱形等标准轮廓缩小时重新测量文字内接与边端点，不裁文字或删条件求紧凑。


最新固定源宽1920px覆盖此前80%规则。合理使用横向空间降低高度、减少换行；按内容缩框去冗余，不缩小整张图或机械拉大短框。

当前1920×1080为一屏排版验收目标。先重排分组、列数、真实通道和内容留白，不降低16/12字号、不删原文、不整体缩放伪造一屏；仍不能容纳须如实返回容量结果。考拉优先填现成留白，不能仅因固定角落偏好新增底部长尾；保持正立披风原姿态，拒绝遮挡或跨越语义边界。甘特依赖优先局部短连线，跨panel才走独立外围通道；次要线可适度透明，箭头、日期、条件及所有关系保持可辨。


### A18.9 全部图型与风格的共同视觉规范

适用所有图型与12种风格，不能只改示例：考拉先填主体内现有安全留白（含右上空洞），按可用区域适当放大，拥挤时缩小；保持批准正立披风原姿态，不遮文字、节点、边、箭头、分组或重点圈，不为固定左下角新增尾部。

连线先尊重各图型语义；具有相同真实目标、方向及兼容线型的流程支线，可以在完整条件之后汇入公共末端干线，用明确汇合点标识。不同目标不能混并；汇线不表示AND等待，不新增业务节点。不同目标的长并行线采用主题适配的浅色与适度透明，文字保持全不透明，箭头清晰；不可只依赖颜色判别，原端点与条件完整保留。时序、日程依赖、UML不同关系等不因外观相似随意合并，适用性必须按语义验证并如实记不适用。

最终修改后全部用例必须新生成、新评测：全部图型、全部风格、两种边框、复杂业务、容量和阴性/兼容场景；之前预评估与历史图片不计为当前通过。检查实际SVG/PNG的清晰度、来源及内容完整性、连线归属、汇线合法性、角色位置/大小和无碰撞，不只检查参数枚举。

用户强调最终目的为整体协调：以上规则服务于内容层次、视觉平衡与阅读顺序，不机械扩大考拉或强制填满每处留白。主体优先、角色次要；有空间不等于必须放到最大，同目标允许汇线也不等于任何关系必须汇线。需目检主体突出、装饰不抢、路径好追、疏密舒适；技术指标合格不等于审美通过。


## A19 架构全景与局部整齐规范

业务能力全景使用 `architecture-panorama` 上下文，输入kind可为 `architecture-panorama` 或 `capability-map`。它不是C4容器图、调用流程、DDD模型或数据库图，不转成核心nodes/edges。契约见 `references/architecture-panorama.md`：层、中心、组、能力项及BI等侧栏保留明确归属，逐项evidence关联来源；第一版relations非空明确报不适用，不丢关系后继续出图。

整齐是可核对的层次与局部节奏：层边界/标题、中心标签、组内局部列宽、行间隔与阅读顺序一致。短词仍紧包；允许以组/列局部对齐，不让全图最长标签撑宽全部卡片。原文、字段、条件、成员和关系不能为整齐删除或换义，流程/UML/ER等标准符号不强改成统一矩阵卡片。

留白先辨别用途：关系通道、组间间隔、时间轴空白与角色可用孔不同于无意义空槽；不规定全图统一占满率。图标有名称，状态符号按文字解释；考拉次要且避让，空间不足不硬放大。线色只辅助追踪关系，状态以文字为准；调色板可复用，同色不能反推同目标。

正式入口 `node gallery/architecture-panorama.mjs INPUT --out BASE [--style STYLE] [--outline hand-drawn|normal]`，第一版固定1920×1080、16/12、考拉橙色手绘正立披风，仅SVG/PNG；也可通过默认 `ppt-render.mjs` 按kind分流。历史screen80与旧API保留显式兼容，不是新默认。A18冻结回归已通过的证据只覆盖A18列明用例；A19新增全景/整齐规范须按新源另评，未完成不能声称新全矩阵通过。
