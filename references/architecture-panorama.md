# 架构全景：业务能力分层与局部矩阵（A19）

用于回答“业务有哪些层、中心与能力，哪些能力同属一组，BI等支撑如何贯穿”。这是独立能力盘点视图，不是C4技术容器图、流程图、DDD聚合图或数据库ER图。不要从左右邻接、分类顺序或图标推导运行调用。第一版只接收 `relations:[]`，非空明确报不适用，不隐藏原关系后交付。

## 入口与输出

```sh
node scripts/context.mjs architecture-panorama --style koala-orange
node gallery/architecture-panorama.mjs /absolute/panorama.json --out /absolute/panorama --style koala-orange --outline hand-drawn
node scripts/ppt-render.mjs /absolute/panorama.json --out /absolute/panorama-ppt --png
```

独立入口的 `--out` 为文件basename；PPT入口的 `--out` 为目录，按本次报告查实际输出。PPT自动识别 `kind:"architecture-panorama"` 或兼容别名 `kind:"capability-map"`，不调用核心15图型的 `describeContract/validateModel`。

API：`renderPanorama(input,{out,width=1920,style,outline,qualityBrowser,showMascot})`。input可为模型或输入路径；调用者保留原事实模型，程序不改写业务内容。

第一版固定 **1920×1080**，节点名称16px、说明12px，实际测字后局部grid排版。默认 `koala-orange`、`hand-drawn`、批准正立披风角色；规整边框可显式 `outline:"normal"`。只交付静态SVG/PNG，不提供该视图的HTML、GIF或流向动效。height超出、明确更严的宽度/canvas/readingWidth约束、最小字号高于12等与该固定版冲突时必须拒绝并说明，不静默忽略、不缩字/scale/裁切。

`showMascot`优先级为API选项→`composition.showMascot`→true；false明确隐藏。角色在内容之后择安全空位，保持次要，不连接业务线或表示业务状态。没有大孔不强制放大。

## 输入层次

| 字段 | 含义与保护要求 |
| --- | --- |
| `id,title,subtitle,kind` | title与kind必填（也可用type:architecture-panorama）；顶层id/subtitle可选，建议提供可读范围说明；kind为architecture-panorama或capability-map |
| `sources` | 来源字典；出处location与内容text或summary可核对；可保留url、来源性质与其他源元信息 |
| `layers[]` | 原顺序的业务层 `{id,label,evidence,groups,centers?}` |
| `groups[]` | 层内中心/能力分组 `{id,label,evidence,columns?,items,visualSubsets?}`；columns为1..12且不大于本组项数的整数 |
| `items[]` | 能力卡 `{id,label,description?,evidence}`；完整展示label与已提供的description |
| `layer.centers[]` | 可选 `{id,label,groupIds,evidence}`，只引用本层连续的group；中心是分类父级，不是新增业务能力 |
| `group.visualSubsets[]` | 可选 `{label,itemIds,evidence}`，只标识本组原有成员范围，可跨行分段表达，如“黄金流程”；不删除/复制成员，不暗示额外因果 |
| `sidebar` | 可选 `{id,label,evidence,groups:[group]}`，用于BI等跨层支撑；侧栏标题不作为额外能力卡重复计数 |
| `relations` | 第一版只允许空数组或省略（视为空）；不支持有运行关系的能力全景输入 |
| `composition.showMascot` | 可选boolean，false去角色；其他显式画布/阅读约束与固定版冲突时拒绝 |

层、组、项、中心与可见子集都有evidence，来源ID必须存在；id和引用可核对，不能把不存在的组或能力列入中心/子集。来源字典、分类说明、原图识读元信息（如sourceBand、transcription、sourceClassification）保留追溯。普通元信息与会被显示的内容字段不同：未支持的details等业务内容字段应明确拒绝，不能接受后静默抹掉。

公开教学图标明公开教学，官方产品能力标明官方产品范围，不能写成某企业真实生产拓扑。用户要求转写截图时保留可辨名称/短说明、图源与识读不确定项；归纳版和完整转写版分别命名，不以较少卡片冒充完整原图。

## 局部整齐的具体边界

1. **层边界与标题**：业务层自上而下，边界与标题可辨；侧栏独立成区，不圈入无关业务层。层标题、中心标题、能力名称和说明建立层级，不能把所有文字当同一权重。
2. **中心与组**：中心覆盖来源给出的连续组，组标题与内容对齐。组间有间隔或边界，不能靠颜色独自解释归属；为了摆齐不可交换明确阅读顺序、跨组移动能力或新增不存在的中心。
3. **组内局部列宽**：按本组真实字形、列数和必要内边距计算列宽；同列/同行局部协调，不以全图最长标签撑宽全部短框。内容紧包与居中保留，局部对齐不等于每张卡全图同宽。
4. **行节奏**：同一组使用一致的行间隔与说明间距；某行因完整说明增高时，同行对齐并保留下一行间隔，不截断说明。不机械把所有文字边界取整到8px制造空槽。
5. **阅读顺序**：层序、组序、项序及中心/子集索引必须可核对。多列按已确定的行列读序摆放，不能因矩阵换列改变业务成员归属。
6. **留白与角色**：区分组间隔、标题区、跨层说明、装饰安全孔与无意义空槽；不规定统一占满率。考拉/图标配合名称且避让，不占能力正文，不为角落偏好额外拉长画布。

这些规则作用于能力全景的分类布局。流程判断菱形/起止、UML类关系端点、领域聚合边界、ER基数以及甘特时间轴仍遵循各自契约，不统一换成能力矩阵卡片。原字段、标签、条件与关系不能为了“齐”删除或换义。

## 最小输入例

下例为明确声明的合成能力清单，只说明结构，不宣称真实企业现状；`sources`提供的是显式输入依据。

```json
{
  "id": "example-panorama",
  "title": "合成能力盘点",
  "subtitle": "教学输入：商品与订单两组能力，不表示运行调用",
  "kind": "architecture-panorama",
  "sources": {
    "input": {
      "text": "教学清单：业务运营层包含商品组的商品创建、订单组的订单查询。",
      "location": "explicit-synthetic-input"
    }
  },
  "layers": [{
    "id": "operations",
    "label": "业务运营",
    "evidence": ["input"],
    "groups": [
      {"id": "catalog", "label": "商品", "columns": 1, "evidence": ["input"],
       "items": [{"id": "create-product", "label": "商品创建", "evidence": ["input"]}]},
      {"id": "orders", "label": "订单", "columns": 1, "evidence": ["input"],
       "items": [{"id": "query-order", "label": "订单查询", "evidence": ["input"]}]}
    ]
  }],
  "relations": [],
  "composition": {"showMascot": true}
}
```

## 质量与评测状态

输入校验不证明业务事实真实；出图成功不证明整体协调。验收分别检查来源/原文覆盖、层/中心/组/项与索引归属、实际16/12、局部grid边界/标题/列宽/行节奏/读序、无遮挡裁切、角色次要与SVG/PNG真实1920×1080。复杂参考需实际查看，不能只看参数枚举。

12风格×2边框需要按新实现分别评测；长中英名、多列说明、密集侧栏、稀疏层、无安全角色孔、坏引用、非空relations与画布/字号冲突应有明确正反例。不把“失败了”当作正确拒绝，需核对失败原因；不把任意容量不足当作业务内容应删除。

A18冻结回归通过只覆盖A18版本及列明用例。A19新增正式入口与整齐规范需新冻结、新测试和新的视觉检查；新增矩阵未完成前状态仍为待评，不复用旧结果宣称A19全通过。

当前全景卡只承载名称与说明，不接收item.icon；若传入非空未支持内容字段会明确拒绝，避免静默丢失。已注册的C4等技术图入口继续保留其图标能力。
