# 代码绘图模型 v1

本页的version1 nodes/edges契约用于15核心图型。新增架构全景使用独立kind契约，见[architecture-panorama.md](architecture-panorama.md)，不传给核心describeContract/validateModel。正式入口读取JSON；所有事实由调用者提供，程序不猜业务事实。证据字段校验不代表来源真实或建模正确。

## 共用字段

`version:1,type,title,question,scope,sources:{sourceID:{text,location}},nodes:[],edges:[],groups:[],composition:{density:'low|medium|high',focus:[nodeID],direction:'RIGHT|DOWN',readingWidth:1200,canvas?:{width,height}}`。

每个node/edge/group必须有唯一id、evidence:[sourceID]；node/group有label；node有kind。可带`assumption:true`，必须顶层`allowAssumptions:true`，标题与元素标记假设。source必须有非空text/location。程序不核验外部文件、网页或内容真实性，正式绘制前仍对照来源审查。

节点可带description、technology、english、details:[string]、icon（本地通用ID）、status；group可用parent引用父边界（禁止环），node.group引用直接所属group.id。关系有from/to/kind/label，可带protocol/fromCard/toCard。全图type约束如下；与图型不相关的专属字段拒绝，防止静默忽略语义。

布局参数不含坐标；代码负责测字、布局与主题。focus只能引用现有节点；用户固定canvas过小或目标readingWidth导致必要文字低于10px时返回容量错误，不缩字凑合。密度只影响间距/信息组织，不删除内容。声明lockText:[string]时，每条必须确实呈现在可见文字中。

## 图型字段与门禁

| type | 节点与关系契约 |
|---|---|
| flowchart | kind=start/process/decision/end；唯一start、至少一个end；所有节点从start可达且能到达end；decision至少两个有唯一label的出边；edge kind=flow。 |
| activity | 同流程，另有fork/join；所有process/decision/fork/join有group泳道；fork至少两出、join至少两入；判断与并行分别绘制。 |
| state | kind=initial/state/final；唯一initial且至少final；普通转换label必须非空，edge kind=transition；scope说明生命周期对象。 |
| c4 | 顶层level=context/container/component/deployment及boundary（内部根group ID）；各level允许kind：context为person/software-system；container为person/software-system/container；component为person/software-system/container/component；deployment为deployment-node/container。description必需；container/component必须technology；内部目标：context的software-system、container的container、component的component至少一个且必须位于boundary内，其他非person元素必须external:true并在boundary外。component只允许一个boundary根，scope说明被放大容器，内部不得存在container。deployment需environment，deployment-node/container均需instances正整数；部署容器必须在deployment-node kind的group内，部署group可parent形成层级。edge kind=uses且label必填；context协议可省略，其他level协议必填（进程内显式in-process）。 |
| domain-model | 顶层context；group kind=aggregate且唯一root成员；节点kind=root/entity/value-object，group必填；edge kind=association/id-reference/composition且两端基数必填；跨聚合只能id-reference，需reference字段说明标识；禁止attributes/methods。 |
| event-storming | 节点kind=command/event/query，group必填；command需pair:[eventID]非空数组指定一个或多个同组event，每event只归属一个command；query不配业务event；不使用edges，不绘因果/时间轴；group是盘点领域。 |
| context-map | 节点kind=core/supporting/generic，description必填；edge kind=integration，有pattern（ACL/Conformist/Customer-Supplier/OHS/Published-Language/Partnership/Shared-Kernel）；from为上游to为下游；对称模式双向，ACL在下游注记。 |
| sequence | 节点kind=participant/actor，description必填；edge kind=sync/async/return，自调用使用同端点；每消息order为唯一正整数且label必填；可选fragments:[{id,label,kind:'alt|loop|opt|par',start,end,operands:[{guard,start,end}],evidence}]，start/end引用消息order；alt/par至少两个operand、opt/loop恰一个；operand连续覆盖片段中的全部消息、彼此不重叠，guard非空，不补造分支。片段可完全嵌套但不允许交叉重叠，同范围片段拒绝；子片段必须完整落在父片段的某一个operand内。 |
| class | kind=class/interface/abstract/enumeration；attributes/methods字符串列表，必须显式提供（可空）；edge kind=inheritance/realization/association/dependency/aggregation/composition；组合/聚合from为整体，继承/实现to为父/接口。 |
| er | kind=table；fields:[{name,type,key:'PK|FK|PK+FK|',references?:{table,field}}]，至少一PK；每个FK/PK+FK引用现有PK/PK+FK字段并对应一条关系；edge kind=relationship且fromField为from表的FK列、toField为to表的被引用主键列，必须与该FK.references一致；fromCard/toCard为0..1/1/0..*/1..*，label必填；多对多不能用两端多值关系直接表达。 |
| usecase | 节点kind=actor/usecase；usecase必须group系统边界，actor不得有group；edge kind=association/include/extend；include/extend仅用例间，to为被包含/扩展用例，标签由kind明确显示，无时序。 |
| dfd | 节点kind=external/process/store；process需number且编号唯一；edge kind=data，label必填且至少一端process；每process至少一入一出。 |
| network-topology | 顶层topology='logical|physical'；节点kind=host/router/switch/firewall/service，address必填且group安全域必填；edge kind=primary/backup且protocol/ports/label必填，direction='forward|both'显式指定。 |
| gantt | 节点kind=task/milestone；start/end为严格YYYY-MM-DD，end>=start；milestone同日；group泳道必填；edge kind=dependency无环，dependencyType可为FS/SS/FF/SF（默认FS），lag为±36500内整数日历天。task闭区间、milestone零工期，检查实际日期是否符合依赖，不自动改期。可选criticalPath:true且scheduleMode:asap时，必须提供与网络最早排期一致的日期，机械计算早/晚开始、总时差及零时差关键任务；不接受手工critical标记，不推断工作日历或资源约束。 |
| roadmap | 顶层periods:[string]非空去重；节点kind=initiative/milestone，period必须在periods，group泳道必填；不用精确日期、不使用edges，避免虚构依赖。 |

所有图型保留完整label/description/technology/details/必要基数与协议。unknown kind、字段或特征必须报错，不能转为普通流程框。支持范围内图型可以组合主题，仍须对真实复杂案例做视觉与事实复核。

## Mermaid受限入口

仅flowchart/graph RIGHT(LR)/DOWN(TD/TB)，一行一个显式节点（`id[文字]`、`id{判断}`、`id([开始或结束])`）或关系`id --> id`/`id -->|条件| id`；节点先定义。圆角语法根据拓扑唯一入度0节点为start、出度0为end，中间圆角拒绝；不自动猜业务。配套同名`.metadata.json`提供共用目标/来源/构图，`evidence`为所有语句的来源ID数组。拒绝subgraph、隐式节点、链式边、样式、指令、HTML、click、注释及未支持语法；提供逐行定位，不降级丢内容。

## 兼容性与极端容量

保留现有context、preview、export脚本的参数与默认输出；正式模型version必须为1，未知版本/字段报定位错误，不猜迁移。UTF-8中文、XML特殊字符和锁定文字保留；控制字符/任意HTML拒绝。单图最多200节点、1000边、50边界、每文本4000字符、输入4MiB、边界深度8；越界报容量错误，不截取前N项。所有样式必须适配浅/深底和有效字号。长单词不切开，必要时扩大节点；固定画布不足报出需要/可用尺寸，不能静默增大。浏览器/字体依赖缺失需明确报错；SVG默认也执行浏览器验收；显式--verify static可不依赖浏览器，但报告为static-check-only，不能同时输出PNG。目标PNG尺寸沿用现有16384边/4000万像素上限。

元素ID跨nodes/edges/groups/fragments命名空间唯一；network ports为非空字符串，代码原样显示（例如TCP/443，不推断实际网络可达性）。ER关系方向约定为引用方from到被引用方to，基数分别描述各端对象数。

构图兼容选项：composition.showTitle=false仅隐藏大标题，保留必要图型/层级元信息；aspectRatio:[宽,高]会在自由画布上按内容扩展成指定比例，若同时指定canvas须一致；minFontSize:10..32设置目标阅读宽度下最小有效字号，满足不了返回可读性容量冲突，不缩字。默认三项均不强制。

## 说明、提示、角色与消息返回

可选顶层`caption:{title,text?,focus?:[标题内重点词],evidence,assumption?}`；`notes:[{id,kind,text,evidence,assumption?,anchor?,trigger?,impact?}]`最多12条，kind采用本地提示类型（见context/visual-components），anchor可引用节点、边界或关系，risk必须同时提供trigger与impact。说明与提示同样适用来源/文本限制，不能伪造风险或完成状态。

可选`mascotState`选择本地18种已批准正立披风姿态或auto。新ppt-readable仅koala-orange展示披风，其他11主题不展示考拉（旧输入showMascot:true也不覆盖）；`composition.showMascot:false`同时隐藏角色与可选主题装饰。旧无profile沿主题原规则，216份批准主题素材继续保留。角色在布局完成后先核小主体邻近安全位，再找真实主体留白或安全边角；不旋转/镜像，不接业务线，不侵占受保护业务边界，不为固定角落撑高尾部。非橙主题装饰仅在已有安全位可选，不新增业务节点、状态或画布空间。

sequence的return消息可带`replyTo:同步消息ID`，必须引用更早且端点反向的sync消息，并遵守alt分支；由此绘制明确的激活结束。未提供replyTo的短激活条仅作调用标记，不代表实际耗时，图例会说明。

JSON入口不接受坐标/任意SVG/任意外部资源，图标、边框、字体回退由本地程序管理。CLI render的--out可为无后缀、.svg或.png；.png或--target png直接交付静态PNG，--png额外导出PNG；拒绝GIF/HTML等未支持目标。

时序参与方可用group/parent声明嵌套边界，group数组不必父先子后；程序按层级绘制背景，避免父背景遮子组。保持nodes给定顺序，各组后代参与方必须连续，空组或非连续成员返回明确布局冲突，不能把无关生命线圈入边界。消息跨边界不改变参与方归属。

连线端点按实际图型轮廓检查：菱形、椭圆、流程胶囊连接实际边缘，初/终态与并行条连接对应符号；不能把落在外接矩形边缘误判成连接成功。装饰斜线/折角不替换标准轮廓。


## 可选跨线桥（复杂业务）

一般图以及本轮用户明确授权的gantt/context-map可显式composition.crossings='bridge'，默认reject不变；sequence/event-storming/roadmap不得使用该模式。gantt保留全部任务、真实日期与依赖类型/时差/方向；context-map保留上下游方向、关系模式及ACL在下游的注记。桥不表示接点、AND等待或新业务关系，不把上下文关系改成运行流；原输入显式reject不可被展示策略覆盖。

按用户本轮明确确认统一：真实节点外的垂直proper交叉都可用同样严格的显式安全桥，包括两关系共有起点或终点的情形；共有业务端点不豁免节点外的无标记交叉。真实共同节点轮廓内部的接入仍允许，不能拿含说明文字的大包围盒或圆/菱形的矩形角落冒充节点内部。共线/重合/T接点不伪装过桥。每一交叉需唯一pair+segment+坐标记录，半径6px、端/折点余量至少8px、桥中心间隔至少20px且各桥背景隔离包围区再留2px互不重叠；弧与6px背景隔离区不得碰节点、标签、组标题或第三边。拥挤时增加布局间距或仍报冲突。SVG主path含真实曲拱，全部边之后覆盖背景隔离+同线型弧，图例说明“交叉不连接”。浏览器继续核对真实文字/曲线/端点；并非所有任意网络都会成功。

当前用户绘图规范使用12px最小有效字号，生成模型显式minFontSize:12；API保留10..32旧契约用于兼容旧数据，不据此放宽当前用户的新图要求。


补充组合选项：domain-model 使用 `domainLabels:"names-only"` 显示来源英文名+中文名，拒绝会被隐藏的description/details/status/technology。event-storming使用 `eventColumns:1..4` 和 `eventColorMode:"theme"|"domain-role"`；同组配对不可拆散。一般图可用 `lineStyle:"orthogonal"|"curved"`，不适用时拒绝。C4/flowchart/activity支持 `focusDecoration:"ring"`，仅圈明确focus中的系统/处理节点，留足空间且不改变边界语义。


`composition.nodeSizing:"comfortable"|"adaptive"`：省略保留旧疏朗兼容。adaptive按全图必要标题/不可断词测量统一普通框宽，高度按行数变化；主字单行、描述可换行，普通内容居中，同图主/辅字号各自统一。特殊语义形状保持其标准；类/ER成员列对齐，标题居中。不是SVG整体scale，也不保证严格减半；源minFontSize显式要求仍有效。


`composition.maxWidth` 是200..16384的整数源图宽度硬上限（ceil计），不能大于它的固定canvas静默缩放；超限返回WIDTH_BUDGET。历史显式screen-render入口从真实显示宽度计算80%，effective=min(screenBudget,input.maxWidth如有)，把当次数值传入模型。该入口保留原事实/source快照与预算来源；旧直接render API未指定maxWidth时保持兼容。未知显示环境需显式screen-width，不能借headless viewport猜用户设备。


### A16 compact视图（历史兼容，当前默认见A18）

nodeSizing可选compact，历史两档由当时试读确认：节点name8.6、description/type/attributes/methods与edge说明7.2；minFontSize显式7.2，明确更高值仍尊重。其他图型层级标题可更大，旧adaptive/comfortable值域与行为不变。compact采用源字体/框体重测和独立布局，不缩放整个成图；原业务事实完整保存。当前A17按15图型基础、复杂类图/退款及既有长业务代表逐项实际评测；不能以enum合法性冒充任意业务图型均能自动最优布局。compact普通框改为按各自内容测宽高，class/ER比较表可保共享宽，timeline横条长度仍由时间决定；历史adaptive统一宽规则只用于历史模式。


### A17.11 默认输出1920px

新图用ppt-render.mjs，固定targetWidth/readingWidth/maxWidth=1920，高度auto。targetWidth是精确源SVG宽度（同时width属性/viewBox），PNG实际宽也必须1920；普通maxWidth仍只是上限。默认不再读屏幕80%。显式canvas.width/targetWidth/maxWidth与页宽冲突须报错，不静默覆盖；aspectRatio不能把target撑破。无target的旧API维持兼容。


### A18 默认可读PPT视图

ppt-render派生composition为`fontProfile:"ppt-readable",nodeSizing:"compact",minFontSize:12,targetWidth:1920,readingWidth:1920,maxWidth:1920`。主标题16px、说明/成员/边条件12px；按实际浏览器字形和标准形状内接区测量，短名不折行，长流程判断可自然换行但文字完整。目标一屏1920×1080，不通过整体缩放、缩字、删文或裁切伪造满足。默认普通框仅内容必要宽高、居中；process短框低圆角，不能混同start/end胶囊。显式更大字号仍尊重，无profile旧8.6/7.2保持兼容。


## A19 独立架构全景入口

`kind:"architecture-panorama"|"capability-map"`使用层次结构`layers[].groups[].items[]`，可选`centers/visualSubsets/sidebar`，逐项evidence与完整sources保留。它不是本页核心`type`枚举的新节点模型；`context.mjs architecture-panorama`返回独立schemaSummary，正式PPT入口自动分流至`gallery/architecture-panorama.mjs`。第一版`relations:[]`，非空明确不适用。完整字段、局部grid边界/标题/列宽/行节奏与输入例见[architecture-panorama.md](architecture-panorama.md)。

新整齐规范不改变核心模型事实：允许同语义组的局部列对齐和清楚阅读顺序，不允许删字段、改关系、全图最长框统一拉伸，或把流程/UML/ER标准形状替换为能力卡片。A18冻结通过与A19新规范待评分别记录，不共用绿灯。

新PPT发布入口同时执行一屏高度门禁：默认完整页源SVG宽1920、源高度向上取整不超过1080，启用PNG时真实PNG高也不超过1080。高度仍按内容计算，不用空白撑满；超高候选继续其它保留完整内容的排版，所有候选均不合格则返回HEIGHT_BUDGET并保留诊断，不发布generation成功产物。旧screen API未传pageHeight时维持原宽度预算语义；真实小图仍按其已声明可用宽高验证。实际高度、PNG高、maxHeight和逐候选结果可追溯；不靠整体缩放、缩字或删内容达标。

实际端点不能借额外图形冒充：普通框须有唯一语义主轮廓并容纳实际节点文字字形，手绘的受控双线和胶囊内线按原生成结构验证；hatch/fold等装饰不当主轮廓。不信SVG自报data-text-box。原生圆/菱形/用例椭圆/人物/并行条/甘特/开放存储按受信kind核轮廓结构与原生尺寸；人物保持原头部、身体、手臂、双腿轮廓及相对位置，不能以小线或同包围盒矩形代替。主轮廓必须有实际可见且不被透明、clip/mask或退化CTM掩盖的描边，实心并行条保完整填充；时序生命线保原半透明显示。透明/可见微框均不得抢先冒充真实节点，让断线伪通过。
