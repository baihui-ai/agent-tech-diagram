# SVG 视觉风格规范（LLM 手写 SVG 专用）

> 供按需加载。目标：LLM 直接手写 SVG 时套用统一的视觉语言。
> 原有五套风格：**minimal（简洁风）/ claude（Claude 风）/ tech（科技炫酷风）/ animated（动画风）/ sticky（便签风）**。
> 新增考拉橙蓝与经典黑白橙见 [sketch-styles.md](sketch-styles.md)；十二种风格共同执行 [composition.md](composition.md) 的密度、视觉层次与内容价值规则。
> 先读「通用质量规则」，再按需求加载对应风格节。

---

完整十二种风格及统一默认见 [style-catalog.md](style-catalog.md)；本页保留原五种风格细则，不再按图型覆盖默认。

## 0. 通用 SVG 质量规则（所有风格必读）

先执行 [构图规则](composition.md)，再按本页输出 SVG。图型语义硬约束优先；本页尺寸是起点，不替代目标阅读尺寸下的实际检查。

### viewBox 与尺寸
- 始终显式设置 `viewBox="0 0 W H"`，不写 `width/height` 像素值（由外层容器缩放），或写 `width="100%"`。
- **长宽比服从内容与使用场景**：用户指定的比例/方向优先；否则按构图规则选择横、竖或方形。16:9 仅适合部分宽屏展示，不是所有图的默认硬约束。扩展画布后须按实际显示宽度复核可读性。
- 画布留白：四周至少 24px padding；内容不贴边。
- 节点标准尺寸基准：矩形节点宽 160-200、高 48-64；节点间距水平 ≥ 60、垂直 ≥ 40（防重叠的最小间距）。

### 对齐与视觉平铺（美观的硬规则）
- **同层级、同语义且需要比较的节点统一尺寸**；图型明确要求统一卡片时继续执行。不同层级可按重点和内容调整尺度，避免全图等重。节点对齐到隐形网格（建议 20 或 40px 网格），同行节点顶部对齐、同列节点中心对齐。
- **间距一致**：同层级的水平间距取同一值，垂直间距取同一值；成组元素等距平铺，不靠肉眼随意摆放。
- 主视觉可偏置或由对比两侧共同构成；按阅读路径组织重心。标题是否生成遵守图型与用户要求，不为装饰预留标题带。
- 颜色克制：一张图主色 + 强调色 ≤ 3 种（语义配色图如事件风暴除外，但也须出自所选风格色板的映射）。
- **元素类型文字标注**：图中元素有不同语义类型时（如命令/事件、Entity/ValueObject、Container/外部系统），每个节点上必须有小字类型标注（10-11px、次要色、放在名称上方或下方一行），不能只靠颜色/形状区分——颜色会随风格主题变化，文字标注不丢语义。

### 文字不溢出（关键）
- 宽度估算：**中文每字 ≈ 1em，英文/数字每字符 ≈ 0.55em**（system-ui 基准）。节点文字宽度 = 字符数 × em × font-size，盒子内宽须 ≥ 文字宽 + 2×12px 内边距。
- 例：`font-size:14`，「数据校验服务」= 6 字 × 14 = 84px，盒宽至少 84+24 = 108px。
- 超长处理：锁定文字完整保留，先换行（`<tspan>`，行高 1.3em）、扩节点或重排；只在不改变语义时压缩非锁定说明。禁止整体缩字硬塞；必要文字在实际阅读尺寸下不低于 10px，无法满足固定画布时反馈容量冲突。
- 短节点标签可设 `text-anchor="middle"` 居中，单行用 `dy="0.35em"` 补偿；多行、分组标题或细节列表按阅读路径选择对齐方式，整体文字块留足内边距。

### 箭头 marker 定义（统一模板）
```svg
<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5"
        markerWidth="7" markerHeight="7" orient="auto-start-reverse">
  <path d="M 0 0 L 10 5 L 0 10 z" fill="CURRENT_COLOR"/>
</marker>
```
- 连线 `marker-end="url(#arrow)"`；双向箭头用 `orient="auto-start-reverse"` + `marker-start`。
- 连线终点在节点边缘处收短 2px（`refX="9"` 已含箭头补偿，别让箭头插进节点里）。
- 虚线约定：异步/可选/引用关系用 `stroke-dasharray="6 4"`；实线 = 主流程。

### font-size 层级

下表为 viewBox 内起点；最终按构图规则核对缩放后的有效字号。字号层级与节点大小配合，不通过统一缩小所有字实现高密度。

| 层级 | 大小 | 用途 |
|---|---|---|
| 标题 | 20-24px / 600 | 图标题 |
| 节点主标签 | 13-14px / 500 | 节点名 |
| 次要说明 | 11-12px / 400 | 类型、说明、连线标签 |
| 脚注 | 10px / 400 | 图例、注释（不低于 10px） |

### 其他
- 字体栈统一（中西文回退）：`font-family="system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"`。
- 不用外部字体、不用 `<foreignObject>`（兼容性差）。
- 连线优先横平竖直折线（orthgonal），转弯半径 8px 或直接直角；斜线仅用于极简两点直连。
- **连线不相交（所有流程类图的硬规则）**：画线前规划通道——回流线走画布外缘，多线汇入同一节点时在不同高度分别汇入后共用末段；确实无法避免交叉时，用跳线（交叉处画小半圆拱）表达跨越。发现交叉优先调整节点位置。
- 图例（legend）放右上角或底部，说明线型/颜色语义。

---

## 1. 简洁风 minimal

> 对标：C4 官网图、Google Cloud 架构图、论文插图。白底、黑白灰 + 单一强调色。
> 适用：文档插图、技术方案评审、用户明确选择简洁表达的场景；未指定风格统一使用考拉橙色。

### 色板

| 用途 | Hex |
|---|---|
| 背景 | `#FFFFFF` |
| 主文字 | `#1F2328` |
| 次要文字 | `#6B7280` |
| 节点填充 | `#FFFFFF`（描边 `#D1D5DB`）或 `#F9FAFB` |
| 强调色（仅一种） | `#2563EB`（蓝，首选）或 `#059669`（绿） |
| 强调色浅底 | `#EFF6FF` |
| 连线 | `#9CA3AF`，关键路径用强调色 |

### 规范
- 圆角 `rx="8"`；**无阴影**或极轻 `filter`（`feDropShadow dy=1 stdDeviation=2 flood-opacity=0.08`）。
- 线宽：节点描边 1.5px，连线 1.5px，强调 2px。
- 间距基准 8px 网格（8/16/24/32/48）。

### SVG 片段示例
```svg
<svg viewBox="0 0 480 240" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif">
  <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M0 0 L10 5 L0 10 z" fill="#9CA3AF"/></marker></defs>
  <rect width="480" height="240" fill="#FFFFFF"/>
  <rect x="40" y="88" width="150" height="56" rx="8" fill="#FFF" stroke="#D1D5DB" stroke-width="1.5"/>
  <text x="115" y="122" text-anchor="middle" font-size="14" font-weight="500" fill="#1F2328">订单服务</text>
  <rect x="290" y="88" width="150" height="56" rx="8" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.5"/>
  <text x="365" y="122" text-anchor="middle" font-size="14" font-weight="500" fill="#2563EB">支付网关</text>
  <line x1="190" y1="116" x2="288" y2="116" stroke="#9CA3AF" stroke-width="1.5" marker-end="url(#arr)"/>
  <text x="240" y="106" text-anchor="middle" font-size="11" fill="#6B7280">HTTP</text>
</svg>
```

---

## 2. Claude 风 claude

> 对标：Anthropic / Claude 品牌视觉。暖米白底、赭橙主色、衬线标题感、克制排版。
> 适用：面向 Claude 生态的文档、分享材料、想要「温润书卷气」的场景。

### 色板

| 用途 | Hex |
|---|---|
| 背景 | `#F5F1EA`（暖米白） |
| 卡片/节点底 | `#FDFBF7` |
| 主色（赭橙） | `#D97757` |
| 主色深（hover/强调文字） | `#C2542F` |
| 主文字（暖黑） | `#2B2118` |
| 次要文字 | `#8A7B6B` |
| 描边 | `#E3DCD0` |

### 规范
- 标题用衬线栈：`font-family="Georgia, 'Times New Roman', 'Songti SC', 'SimSun', serif"`，节点正文仍用无衬线栈。
- 圆角 `rx="10"`（比 minimal 略圆润）；阴影极轻或无。
- 线宽 1.5px；连线用 `#C9BFAE` 暖灰，箭头用主色 `#D97757`。
- 强调手法：节点顶部 3px 主色条，或节点名用主色，避免大面积填充橙色。

### SVG 片段示例
```svg
<svg viewBox="0 0 480 240" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif">
  <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M0 0 L10 5 L0 10 z" fill="#D97757"/></marker></defs>
  <rect width="480" height="240" fill="#F5F1EA"/>
  <text x="40" y="44" font-size="20" font-weight="600" fill="#2B2118" font-family="Georgia,'Songti SC',serif">检索流程</text>
  <rect x="40" y="88" width="150" height="58" rx="10" fill="#FDFBF7" stroke="#E3DCD0" stroke-width="1.5"/>
  <rect x="40" y="88" width="150" height="4" rx="2" fill="#D97757"/>
  <text x="115" y="124" text-anchor="middle" font-size="14" font-weight="500" fill="#2B2118">查询解析</text>
  <rect x="290" y="88" width="150" height="58" rx="10" fill="#FDFBF7" stroke="#E3DCD0" stroke-width="1.5"/>
  <text x="365" y="124" text-anchor="middle" font-size="14" font-weight="500" fill="#2B2118">向量召回</text>
  <line x1="190" y1="117" x2="288" y2="117" stroke="#C9BFAE" stroke-width="1.5" marker-end="url(#arr)"/>
</svg>
```

---

## 3. 科技炫酷风 tech

> 对标：深色底 DevOps/监控大盘图、GitHub Dark (#0D1117)、霓虹强调。
> 适用：演示 PPT、大屏、营销页插图。**不用于打印与严肃评审**（深色打印效果差）。

### 色板

| 用途 | Hex |
|---|---|
| 背景 | `#0D1117` |
| 网格线 | `#1C2330` |
| 节点底 | `#161B22`（描边 `#30363D`） |
| 主文字 | `#E6EDF3` |
| 次要文字 | `#8B949E` |
| 霓虹强调 1（青） | `#22D3EE` |
| 霓虹强调 2（紫） | `#A78BFA` |
| 告警/关键路径 | `#F472B6` |

### 规范
- 发光效果（glow）：`filter` 用 `feGaussianBlur` 做彩色光晕，**只用在强调节点/关键路径**，全图发光会糊。
- 网格背景：`<pattern>` 画 24px 点阵或线阵，透明度 ≤ 0.5，克制。
- 圆角 `rx="10"`；描边 1.5px，强调描边 2px 用霓虹色；连线 `#3D4450`，强调连线用霓虹色 + glow。
- 同图霓虹色不超过 2 种（青 + 紫）；渐变仅用于强调元素（`linearGradient` 青→紫）。

### SVG 片段示例
```svg
<svg viewBox="0 0 480 240" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0 H0 V24" fill="none" stroke="#1C2330" stroke-width="0.5"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" fill="#22D3EE"/></marker>
  </defs>
  <rect width="480" height="240" fill="#0D1117"/>
  <rect width="480" height="240" fill="url(#grid)"/>
  <rect x="40" y="88" width="150" height="56" rx="10" fill="#161B22" stroke="#30363D" stroke-width="1.5"/>
  <text x="115" y="122" text-anchor="middle" font-size="14" fill="#E6EDF3">采集器</text>
  <rect x="290" y="88" width="150" height="56" rx="10" fill="#161B22" stroke="#22D3EE" stroke-width="2" filter="url(#glow)"/>
  <text x="365" y="122" text-anchor="middle" font-size="14" fill="#22D3EE">流处理</text>
  <line x1="190" y1="116" x2="288" y2="116" stroke="#22D3EE" stroke-width="1.5" marker-end="url(#arr)"/>
</svg>
```

---

## 4. 动画风 animated

保留原有视觉风格ID和色板：清晰静态关系、蓝色强调、节点层次。当前按用户确认只输出静态SVG/PNG，不加入播放控件、时间行为或GIF。适用时用箭头、标签、轻量色点表达重点，不能依靠运动才能读懂。历史动画技术研究归档于archive/animation-research.md，不是当前交付要求。

---

## 5. 便签风 sticky

> 对标：Event Storming 工作坊便利贴墙。事件风暴图的天然搭配，也适合头脑风暴、盘点类图。
> 参考实物：`../assets/event-storming-cn-grouped.png`（黄命令 / 绿事件 / 粉分组头）。

### 色板

| 用途 | Hex |
|---|---|
| 背景 | `#FFFFFF`（或极浅灰 `#FAFAFA`） |
| 命令便签 | 底 `#FFF3BF`，边 `#E8B004` |
| 事件便签 | 底 `#D3F9D8`，边 `#5C940D` |
| 分组标题条 | 底 `#FCE4EC`，边 `#AD1457` |
| 参与者便签 | 底 `#FFF9DB`，边 `#B08C00`（比命令更浅的黄，小尺寸） |
| 外部系统便签 | 底 `#FCE4EC`，边 `#C2255C`，虚线边 |
| 主文字 | `#343A40` |
| 类型小字标注 | `#868E96` |

### 规范
- 便签 = 正方形或近正方形（宽 ≈ 高，如 120×96），右上角**折角 dog-ear**：用深色小三角 path 表达（`M x y h -14 v 14 z` 类）。
- 可加极轻的 `transform="rotate(±0.8deg)"` 制造手工感——同一张图内角度交错但 ≤1°，避免歪到难读；正式交付可不旋转。
- 无边框阴影或极轻投影（`filter` 2px 偏移、10% 黑）。
- 文字：名称 13-14px/600 居中；类型标注（命令/事件）10-11px 放名称上方一行——**文字标注是必须项，颜色只是辅助**。
- 连线：便签风一般少连线（分组式不画线）；必须画时用 1.5px 灰色直箭头。

### SVG 片段示例（一张命令便签 + 一张事件便签 + 分组标题条）
```svg
<svg viewBox="0 0 560 220" xmlns="http://www.w3.org/2000/svg"
     font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif">
  <rect width="560" height="220" fill="#FFFFFF"/>
  <!-- 分组标题条 -->
  <rect x="24" y="20" width="512" height="40" rx="4" fill="#FCE4EC" stroke="#AD1457" stroke-width="1"/>
  <text x="280" y="45" text-anchor="middle" font-size="14" font-weight="600" fill="#880E4F">线索模块</text>
  <!-- 命令便签（黄） -->
  <g>
    <rect x="40" y="92" width="120" height="96" rx="3" fill="#FFF3BF" stroke="#E8B004" stroke-width="1.2"/>
    <path d="M146 92 h14 v14 z" fill="#E8B004" opacity="0.55"/>
    <text x="100" y="118" text-anchor="middle" font-size="10" fill="#868E96">命令</text>
    <text x="100" y="146" text-anchor="middle" font-size="13" font-weight="600" fill="#343A40">创建线索</text>
  </g>
  <!-- 事件便签（绿） -->
  <g>
    <rect x="190" y="92" width="120" height="96" rx="3" fill="#D3F9D8" stroke="#5C940D" stroke-width="1.2"/>
    <path d="M296 92 h14 v14 z" fill="#5C940D" opacity="0.55"/>
    <text x="250" y="118" text-anchor="middle" font-size="10" fill="#868E96">事件</text>
    <text x="250" y="146" text-anchor="middle" font-size="13" font-weight="600" fill="#343A40">线索已创建</text>
  </g>
</svg>
```

---

## 参考来源

- [C4 Model — 官方示例图（极简白底风格）](https://c4model.com/diagrams)
- [Google Cloud Architecture Diagramming Guide](https://cloud.google.com/architecture/diagrams)
- [AWS Architecture Icons & 风格指南](https://aws.amazon.com/architecture/icons/)
- [Style guide for AWS architecture diagrams](https://medium.com/@samjackgreen/style-guide-for-aws-architecture-diagrams-6fe7c1db8a7a)
- [CSSVG — Animated SVG: SMIL vs CSS vs React](https://cssvg.com/blog/animated-svg-guide)
- [MDN — SVG animation with SMIL](https://developer.mozilla.org/en-US/docs/Web/SVG/SVG_animation_with_SMIL)
