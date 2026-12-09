<div align="center">

# agent-tech-diagram

[English](README.md) | **简体中文**

**AI 提炼结构化事实，确定性代码完成布局、走线、排版、渲染与视觉质检。**

一个面向 **AI Agent** 与工程团队的确定性技术绘图 Skill & CLI 引擎——内置 **全图型需求/源码双源内容提取方法论 + DDD 三步推导链 + 41 条本地语义内容质检**，支持 **19 种软件工程图型（含四周自适应发散与离线可折叠思维导图）× 12 套视觉主题 × 手绘/规整双轮廓**、开箱内置 **JetBrains Mono + 思源黑体**、纯 Node/Rust 浏览器无关渲染、原生中文按词断行、正交避障路由与可选 SVG 原生流向动效，**较让大模型直出 SVG 节省 50%–94% 输出 Token，二次换肤与修改 0 Token**。

[![CI](https://github.com/baihui-ai/agent-tech-diagram/actions/workflows/ci.yml/badge.svg)](https://github.com/baihui-ai/agent-tech-diagram/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![Diagram Types](https://img.shields.io/badge/Diagram_Types-19-FF6A00.svg)](#完整能力矩阵)
[![Content Lint](https://img.shields.io/badge/Content_Lint-41_Rules-8B5CF6.svg)](#内容提取方法论与语义质检)
[![Themes](https://img.shields.io/badge/Themes-12_%C3%97_2_Outlines-4C6EF5.svg)](#12-套主题风格--双轮廓)
[![Tests](https://img.shields.io/badge/Quick_Regression-221%2F221_PASS-22C55E.svg)](#测试与质量门禁)

[设计思想](#核心设计思想) · [内容提取与质检](#内容提取方法论与语义质检) · [为什么省 Token](#为什么极度省-token) · [真实 SVG 画廊](#真实-svg-效果画廊) · [完整能力](#完整能力矩阵) · [快速上手](#快速上手) · [CLI 速查](#全量-cli-速查) · [架构与文档](#架构分层与文档导航)

</div>

<p align="center">
  <img src="docs/examples/pipeline-architecture.motion.svg" alt="agent-tech-diagram 核心架构流水线（含原生 SVG 流向动效）" width="100%" />
  <br />
  <sub>
    ▲ 上图由 <code>agent-tech-diagram</code> 自身生成（C4 Container · <code>koala-orange</code> · 手绘轮廓 · 实时流向动效）：
    紧凑事实 JSON 仅 <b>693 tokens</b>，渲染产物 SVG 为 <b>7,013 tokens</b>（直出对比省 <b>90.1%</b> / <b>10.1×</b>）。
    <a href="docs/examples/pipeline-architecture.svg">查看静态原图</a> ·
    <a href="docs/examples/pipeline-architecture.motion.svg">单独打开动效 SVG</a>
  </sub>
</p>

## 快速安装

一行命令安装为 **AI Agent Skill**（支持 **Claude Code、Cursor、Codex、Antigravity、OpenCode** 等，仅需 **Node.js >= 22**，无需安装 Chrome / Playwright）：

```bash
# 1. 通过 Agent Skills CLI 一键全局安装
npx skills add baihui-ai/agent-tech-diagram -g

# 2. 首次安装轻量零浏览器依赖（跳过可选 Playwright，几秒完成）
(cd ~/.agents/skills/agent-tech-diagram && npm ci --omit=optional)
```

也可以直接克隆作为独立 **CLI** 使用：

```bash
git clone https://github.com/baihui-ai/agent-tech-diagram.git && cd agent-tech-diagram && npm ci --omit=optional
node scripts/ppt-render.mjs evals/pipeline/cases/flowchart.json --out ./out/demo --png
```

---

## 核心设计思想

### 第一性原理：把「语义理解」留给 AI，把「几何与渲染」留给确定性代码

传统 AI 画技术图有两条常见路径——**让大模型手写 SVG / Mermaid** 或 **调用多模态文生图模型**，但它们在工程交付中普遍存在结构性缺陷：

| 对比维度 | 大模型直接手写 SVG | 多模态文生图（Raster） | `agent-tech-diagram`（语义与渲染解耦） |
| :--- | :--- | :--- | :--- |
| **文字准确性** | 易溢出卡片、叠字、中文生硬断词 | 中文极易乱码、变形、漏字 | **真实浏览器字体测宽 + 中文原生按词避头尾断行，100% 精准** |
| **布线与可读性** | 心算坐标极易穿框、标签压线、跨线混乱 | 连线语义断裂、箭头指向错乱 | **ELK / libavoid 正交避障、6px 跨线拱桥、色条净距与真轮廓端点** |
| **输出 Token 成本** | 单图 10k–100k+ 输出 Token，极易撞上限 | 每次重绘整张高分辨率图 | **仅输出紧凑 JSON（0.7k–8k tokens），减少 50%–94%** |
| **修改文案 / 换主题** | 整图重新生成，极易把原本对的布局改坏 | 只能抽卡重来 | **本地 0-Token 重渲染，12 主题 × 双轮廓秒切，布局 100% 确定** |
| **质量保障** | 肉眼祈祷、无自动化验收 | 无法程序校验 | **无头 Chrome DOM 零碰撞 / 零截断 / WCAG 对比度硬门禁** |
| **可维护性** | 几万行坐标难以 Diff 与二次编辑 | 不可编辑位图 | **源码级 JSON 可 Git Diff、可追踪证据链 `sources/evidence`** |

### 六大架构原则

1. **事实与视觉彻底解耦（Semantic IR First）**  
   输入模型只声明「有什么节点、归属哪个边界、彼此什么关系、依据来自哪里（`sources` / `evidence`）」。视觉主题、线框风格、图标、坐标、折线路由与图例全部交由本地代码，**绝不为了画面好看而删减业务字段、条件或隐瞒来源矛盾**。
2. **确定性布局与正交避障（Deterministic Layout & Routing）**  
   针对不同工程图型匹配专用布局器——通用有向图与 C4 使用 `ELK` + `libavoid` 正交避障，时序图/甘特图/路线图/用例图/ER/上下文图各自具备语义感知布局器；简单图优先短直连，稠密图（`edges >= 12`）自动启用确定性多色追踪与 6px 跨线拱桥隔离，保证同样输入永远产出同样结果。
3. **中文排版是一等公民（CJK-First Typography）**  
   彻底告别按字符硬切。基于 Node.js 原生 `Intl.Segmenter('zh-CN', { granularity: 'word' })` 按中文词组语义换行，内置**避头尾禁则**（标点不落行首、开括号不落行尾）、**防单字孤行**、英文复合词无损折行，并配合真实浏览器字形宽度测算动态撑开容器，绝不靠整体缩放（`scale`）或缩字伪造一屏。
4. **真实浏览器 DOM 硬门禁（Real-Browser Visual Gates）**  
   静态算术估算无法兜底真实字体渲染差异。每一张交付图都在无头 Chrome / Playwright 中实际加载 DOM，逐项验证：节点与文字零重叠、卡片与画布零截断、边标签零压线、真实轮廓端点接点误差、以及全 12 主题 WCAG 对比度（浅色 ≥ `4.5:1`，暗色 `tech` ≥ `5.0:1`）。
5. **失败可操作自愈，绝不静默降级（Fail Loudly with `actionableAdvice`）**  
   遇到不支持的字段立即报错而非静默忽略；遇到超出 1920×1080 一屏预算时拒绝偷偷缩字，而是在 `report.json` 中返回结构化 **`actionableAdvice`**（精确指出超宽/超高像素、最拥挤分组、最长文本 Top-3 节点/边及拆图建议），让 Agent 一轮完成定点修复。
6. **原子交付与按需上下文（Atomic Release & Progressive Context）**  
   发布目录使用 `generation-<uuid>` 原子落盘同代 SVG / PNG / 模型 JSON / 质检报告，失败时绝不污染既有成品；Agent 侧通过 `scripts/context.mjs <type> --style <style>` 按需拉取当前图型的最小契约，避免把 18 种图型规范一次性塞进提示词。

---

## 内容提取方法论与语义质检

只解决“画得好看”还不够——技术图真正的价值在于**内容准、无遗漏、不冗余、不编造**。引擎在画前与画中建立了两道内容质量防线（完整手册见 [`references/content-extraction-guide.md`](references/content-extraction-guide.md)）：

### 两条最高优先级红线

1. **内容绝不能编造（Zero Fabrication）**：PRD、技术方案、源码或对话中未给出的事件、状态、异常分支、字段、协议、表、角色、依赖或里程碑，**一律不得杜撰**。检索清单与 `contentWarnings` 仅用于回查来源或向用户追问，绝不允许为了“消除告警”而编造内容。
2. **有代码从代码核，无代码从 PRD/方案提**：写技术方案时代码往往尚未编写，此时完全基于 PRD、业务规则与设计构想正向提取；已有代码库或线上配置时，再结合源码/DDL/配置交叉核验，消除文档漂移。

### DDD 三步递进推导链（同一份 PRD 实战示例）

避免跳过业务事实直接拍脑袋画类图、表结构或微服务边界。引擎在 `scripts/context.mjs` 与方法论中固化了**三步递进提取顺序**，并针对**流程图**明确「详略得当：可省略 DTO/打日志等琐碎微步，但核心状态变更、关键判断、跨角色交接与重要异常/驳回/超时出口绝不省」：

```text
Step 1: 全量事件风暴 (event-storming)
   └─ 先穷举【全部】领域事件（主路径/失败拒绝/取消补偿/定时超时/外部回调），绝不只抽 3-7 个重要事件；
      全量盘点完后再用 composition.focus 标记枢轴事件作为边界锚点
        │
        ▼  按强一致性业务不变量 + 事务边界 + 身份/可互换性反推
Step 2: 领域模型 (domain-model)
   └─ 拆出 聚合根(root) / 实体(entity) / 值对象(value-object)，跨聚合强制 id-reference
        │
        ▼  在事件与领域模型完成后，按 6 维硬信号（一词多义/枢轴交接/变化速率/数据主权/团队归属/战略分类）切割
Step 3: 限界上下文与上下文映射 (context-map)
   └─ 标注 Core / Supporting / Generic 与上下游 ACL / OHS / Published-Language / Customer-Supplier 模式
```

<details>
<summary><b>🔎 展开查看：同一份无代码 B2B 采购 PRD 经三步推导生成的真实 0 告警 SVG 链路</b></summary>
<br />

**Step 1 · 全量事件风暴**（12 个完整事件全量穷举 + 查询单贴，枢轴事件标亮）：
![DDD Step 1 - 全量事件风暴](docs/examples/ddd-step1-event-storming.svg)

**Step 2 · 领域模型**（由 Step 1 反推 3 个小聚合 + `root`/`entity`/`value-object` + 跨聚合 `orderId` 引用）：
![DDD Step 2 - 领域模型](docs/examples/ddd-step2-domain-model.svg)

**Step 3 · 限界上下文映射**（在 Step 1 & 2 之后收敛出 1 核心域 + 3 支撑域 + 1 通用域与集成模式）：
![DDD Step 3 - 上下文映射](docs/examples/ddd-step3-context-map.svg)

</details>

### 41 条本地确定性语义质检（`scripts/content-lint.mjs`）

引擎内置零外部依赖、零抛错、毫秒级（`< 2 ms`）的语义内容质检器，覆盖 **15 种核心图型 + `architecture-panorama`** 共 **41 条高置信度规则**，并已自动透传至 `diagram.mjs validate`（`<400B` 短摘要）、`diagram.mjs render`、`ppt-render.mjs`、`screen-render.mjs` 与 `gallery/architecture-panorama.mjs` 的成败双分支 `report.json`：

- **典型检出能力**：事件风暴 UI/数据库技术噪音、查询冒充事件、中英文祈使事件与缺异常事件提醒；领域模型上帝聚合（`> 8` 成员）与零值对象提醒；上下文映射缺 `core` 核心域、孤立上下文与 `Shared-Kernel` 滥用；流程图全同目标假判断、相邻重复步、$O(V+E)$ 去回边前向跨泳道乒乓（自动过滤正常审批驳回回流环）；用例 CRUD 碎片化（中英文含驼峰与 kebab-case）与 UI 点击步骤；状态机无守卫二义转换；时序高频同步碎调用；C4 空泛边标签与纯网络基建容器；ER `col1/col2/col3` 违反 1NF 重复组列；能力全景流程化步骤句等。
- **真实语料误报率评测**：在 50 个真实存量与复杂评测模型上实测 **`warn` 级误报率为 0.0%（0 / 50）**，精准命中 ER 空壳表、18+ 容器 C4 过载、20 任务甘特缺里程碑、32 消息时序缺 `alt` 分支等真实语义提醒。

```bash
# 画前/画后毫秒级语义自检（支持 .json 与受限 .mmd，默认非阻塞输出 contentWarnings）
node scripts/content-lint.mjs order-flow.json

# CI 或严格模式：存在 warn 级语义反模式时返回退出码 1（仅 info 时退出 0）
node scripts/content-lint.mjs order-flow.json --strict
```

---

## 为什么极度省 Token？

节省 Token 不是靠"少画信息"，而是从 **输出侧、迭代侧、纠错侧、输入侧** 四个维度彻底消灭无效 Token：

```text
传统方式（LLM 直出 SVG）:
  [加载冗长绘图规范] ──▶ [输出 15k~120k Token 坐标与路径] ──▶ [重叠/乱版] ──▶ [整图重写 ×3] ──▶ [换主题再重写]
                                                                                     总计轻松消耗 60k~300k+ Token

agent-tech-diagram:
  [context.mjs 按需契约] ─▶ [输出 0.7k~6k 紧凑 JSON] ─▶ [本地确定性引擎 0-Token 布局/测字/渲染/DOM 验收]
                                                              ├─ 换 12 主题 / 双轮廓 ──▶ 0 Token
                                                              ├─ 改文案 / 加流向动效  ──▶ 0 Token
                                                              └─ 导出高分 PNG / 对比画廊 ─▶ 0 Token
```

### 真实 `js-tiktoken (gpt-4o)` 实测对比

以下数据全部使用 `js-tiktoken`（`gpt-4o` 分词器）对本仓库 [`docs/examples/`](docs/examples/) 中的真实产物实测统计，对比同一张图的 **事实 JSON 模型** 与 **最终渲染 SVG**：

| 案例与图型 | 视觉预览 | 格式化 JSON Tokens | 紧凑 JSON Tokens | 渲染 SVG Tokens | 相比直出 SVG 节省 | 压缩倍数 |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: |
| **本页首图** · C4 核心流水线（手绘橙） | [查看](docs/examples/pipeline-architecture.svg) | 1,072 | **693** | 7,013 | **-84.7% ~ -90.1%** | **6.5× ~ 10.1×** |
| **C4 容器图** · 中复杂度（手绘橙） | [查看](docs/examples/c4-koala-orange.svg) | 2,878 | **2,129** | 36,962 | **-92.2% ~ -94.2%** | **12.8× ~ 17.4×** |
| **C4 暗色架构** · 高复杂（暗黑科技） | [查看](docs/examples/c4-tech-dark.svg) | 10,649 | **7,771** | 119,121 | **-91.1% ~ -93.5%** | **11.2× ~ 15.3×** |
| **DDD 上下文图** · 24 域极限复杂度 | [查看](docs/examples/context-map-extreme.svg) | 8,197 | **6,050** | 50,146 | **-83.7% ~ -87.9%** | **6.1× ~ 8.3×** |
| **UML 类图** · 15 类复杂继承关系 | [查看](docs/examples/class-cloud.svg) | 3,529 | **2,380** | 10,865 | **-67.5% ~ -78.1%** | **3.1× ~ 4.6×** |
| **项目甘特图** · 20 任务含依赖路径 | [查看](docs/examples/gantt-complex.svg) | 6,700 | **4,927** | 16,076 | **-58.3% ~ -69.4%** | **2.4× ~ 3.3×** |
| **UML 时序图** · 32 条消息交互 | [查看](docs/examples/sequence-complex.svg) | 5,589 | **3,828** | 11,749 | **-52.4% ~ -67.4%** | **2.1× ~ 3.1×** |
| **UML 用例图** · 5 角色 25 用例 | [查看](docs/examples/usecase-extreme.svg) | 8,966 | **6,458** | 19,395 | **-53.8% ~ -66.7%** | **2.2× ~ 3.0×** |
| **ER 数据模型** · 多表主外键关系 | [查看](docs/examples/er-modern-cards.svg) | 3,970 | **2,942** | 5,723 | **-30.6% ~ -48.6%** | **1.4× ~ 1.9×** |

> [!NOTE]
> **透明基准说明**：
> 1. `C4` 等含预制技术图标与手绘双轮廓的图型，其独立可分享 SVG 内嵌了自包含 Base64 矢量图标（`data:image/svg+xml;base64,...`），单图 SVG 可达 37k–119k tokens——不仅昂贵，而且已超出多数大模型的单次输出上限；而本引擎的 JSON 模型仅需 2.1k–7.8k tokens，让复杂架构图得以稳定一次生成。
> 2. 即便是完全不含内嵌图标的纯几何图型（如 24 域上下文图、UML 类图、甘特图、时序图、用例图），单次输出依然稳定节省 **52%–88%** Token。
> 3. **多轮迭代收益更显著**：一个典型的「初版出图 → 换暗色主题 → 改 2 处节点文案 → 叠加流向动效 → 导高清 PNG」工作流，手写 SVG 需要多轮整图重写，而 `agent-tech-diagram` 仅首轮消耗 JSON Token，后续 4 步全部 **0 Token**。
> 4. **输入侧同样瘦身**：主入口 [`SKILL.md`](SKILL.md) 精简至 **7.9 KB**，画图时仅通过 `node scripts/context.mjs <type>` 注入单个图型契约与提取方法，大幅降低每轮对话的系统提示词占用。

---

## 真实 SVG 效果画廊

以下全部为引擎直接渲染并通过视觉与语义门禁（0 `content-lint` 告警）的**真实生产业务场景矢量 SVG**（覆盖 AI Harness、Java 微服务大促秒杀、微信支付与库存扣减、复杂审批状态机、OIDC+RBAC 登录鉴权、集团 ERP/人事财务与联合排期，内置 `JetBrains Mono + 思源黑体`，零浏览器毫秒级出图），可在页面中无损放大查看文字细节、手绘轮廓、正交布线与跨线拱桥。

### 1. 四周自适应思维导图、AI Agent Harness 与 Java 微服务高并发架构

#### LLM Runtime (L2) 能力架构思维导图（`mindmap` · 70 节点四周发散 16:9 布局 · 93 个本地零外链图标 · `P0`/`P1`/`P2` 徽章 · 默认全展开 SVG/PNG + 离线交互展开/收起 HTML）
![LLM Runtime L2 思维导图 - 四周发散自适应布局](docs/examples/mindmap-llm-runtime.svg)

#### AI Agent Harness 核心运行架构（`c4` · `tech` 暗色主题 · 编排 / 上下文 / MCP / 沙箱 / 门禁）
![AI Agent Harness 核心运行架构 - tech 暗色](docs/examples/ai-harness-c4-tech.svg)

#### 亿级大促秒杀与全链路交易 Java 微服务架构（`c4` · 16 容器 / 3 嵌套分层 · Spring Cloud / Dubbo / Flink / Redis 7 / MySQL Sharding / RocketMQ 5 / ES 8）
![亿级大促秒杀 Java 微服务容器架构 - tech 暗色](docs/examples/java-flash-sale-c4-tech.svg)

#### 电商高并发交易 Java 微服务容器架构（`c4` · `cloud` 浅色主题 · Spring Cloud Gateway / Dubbo / MySQL / Redis / RocketMQ / 微信支付）
![电商交易 Java 微服务架构 - cloud 主题](docs/examples/java-ecommerce-c4-cloud.svg)

#### 集团人事（HR）与业财一体化（FICO）业务协同总览（`enterprise-overview` · `koala-orange` 手绘）
![集团人事与业财一体化业务总览 - koala-orange 手绘](docs/examples/hr-finance-enterprise-overview.svg)

#### AI 驱动的现代电商、人事财务与 ERP 数字化能力全景（`architecture-panorama` · `cloud` 主题）
![AI + 电商 + 人事财务 + ERP 能力全景图 - cloud 主题](docs/examples/ai-ecommerce-erp-panorama.svg)

---

### 2. 微信支付与库存扣减、售后仲裁流程与复杂审批状态机（含原生流向动效 ✨）

> 支持 **7 类执行流图型**（`c4`、`sequence`、`flowchart`、`activity`、`state`、`dfd`、`network-topology`）通过 `gallery/motion.mjs` 叠加原生 CSS 流向提示（`.flow-cue`），自动尊重 `prefers-reduced-motion: reduce`，不影响原图标签、箭头与虚线语义；PNG/PPT 默认保持静态清晰。

#### 企业复杂审批流状态机（含原生 SVG 流向动效 ✨ · 草稿 / 审批中 / 前加签 / 后加签 / 转交 / 撤回 / 退回挂起 / 终态）
![企业复杂审批流状态机 - 原生 SVG 流向动效](docs/examples/approval-workflow-state.motion.svg)

#### 电商微信支付下单与库存扣减核心流程（`flowchart` · `koala-orange` 手绘 · Redis Lua 预扣 / 15m 延迟关单 / 回调验签实扣 / 原路退款）
![微信支付下单与库存扣减流程图 - koala-orange 手绘](docs/examples/wechat-pay-inventory-flowchart.svg)

#### 大促秒杀 + 锁券 + 预占库存 + 微信支付 + RocketMQ 事务补偿全链路时序（`sequence` · 8 角色 20 消息 + `opt`/`alt` · `cloud` 主题）
![大促秒杀与微信支付事务补偿时序图 - cloud 主题](docs/examples/distributed-seckill-sequence-high.svg)

<details>
<summary><b>🔎 展开查看更多交易与鉴权高复杂执行流（17 节点售后退货质检仲裁流程 · 微信支付时序 · OAuth2/OIDC + RBAC 鉴权时序）</b></summary>
<br />

**全渠道售后退款、WMS 拦截、退货质检与客服仲裁流程（17 节点 / 20 边 / 5 级决策 · `koala-orange` 手绘）**：
![全渠道售后拦截质检仲裁流程](docs/examples/omnichannel-refund-flowchart-high.svg)

**微信支付下单、库存预占实扣与超时补偿时序（`koala-orange` 规整）**：
![微信支付与库存扣减时序图](docs/examples/wechat-pay-inventory-sequence.svg)

**OAuth2 / OIDC 登录签发与网关 RBAC 鉴权时序（含 `alt` Allow / 403 Deny · `cloud` 主题）**：
![OIDC 登录与 RBAC 鉴权时序图](docs/examples/auth-oidc-rbac-sequence.svg)

</details>

---

### 3. 领域驱动设计（DDD）与高复杂集团 ERP 全域建模

#### 大型制造与零售集团 14 限界上下文地图（`context-map` · OMS/SRM/WMS/MES/FICO/司库/HRIS/费控/MDM/QMS/TMS/IAM/BPM/OpenAPI · 20 条跨系统集成）
![集团 ERP + 电商 + 人事财务 14 限界上下文地图 - koala-orange 手绘](docs/examples/group-erp-hr-context-map-high.svg)

#### 集团全域业务领域对象全景（`domain-landscape` · 6 大业务域 / 12 聚合 / 36 领域对象 · `showReferenceIndex: false` 清爽模式）
![集团全域 6 域 36 对象领域全景 - koala-orange 手绘](docs/examples/enterprise-domain-landscape-high.svg)

<details>
<summary><b>🔎 展开查看：电商订单/库存预占/履约三聚合领域模型 & 事件风暴工作坊全景</b></summary>
<br />

**电商订单、库存预占与履约发货领域模型（三聚合 + 跨聚合 `orderId` ID 引用 · `koala-orange` 手绘）**：
![电商订单与履约领域模型](docs/examples/ecommerce-order-domain.svg)

**事件风暴工作坊全景（`event-storming` · `minimal` 主题 · 按领域分组）**：
![事件风暴工作坊全景图 - minimal 主题](docs/examples/event-storming-minimal.svg)

</details>

---

### 4. 企业级 16 表 ER 数据模型、联合排期甘特图、UML 与网络拓扑

#### 大型企业业财一体 ER 模型（`er` · 16 生产表 / 17 外键 / 4 Schema：组织人事 · 预算费控 · BPM 加签审批 · 采购总账 · `modern-cards`）
![企业业财一体 16 表 ER 数据模型 - modern-cards 主题](docs/examples/erp-finance-bpm-er-high.svg)

#### 集团业财 ERP + AI 审单平台 Q2-Q3 联合交付总排期（`gantt` · 4 泳道 / 14 任务里程碑 / 10 跨阶段 FS 依赖 · `koala-orange`）
![集团业财 ERP + AI 平台联合交付甘特图 - koala-orange](docs/examples/enterprise-program-gantt-high.svg)

<details>
<summary><b>📐 展开查看：UML 类图 / 用例图 / 网络拓扑图高清矢量样图</b></summary>
<br />

**UML 类图（15 类复杂继承/组合/依赖 · `cloud` 主题）**：
![UML 类图 - cloud 主题](docs/examples/class-cloud.svg)

**UML 用例图（完整 `«include»`/`«extend»` 不截断 · `koala-orange`）**：
![UML 用例图 - koala-orange](docs/examples/usecase-extreme.svg)

**网络拓扑图（分层安全域 / 防火墙 / 主备逻辑链路 · `whiteboard` 白板手绘主题）**：
![网络拓扑图 - whiteboard 白板手绘风](docs/examples/network-topology-whiteboard.svg)

</details>

---

## 完整能力矩阵

### 19 种软件工程图型

#### 15 种核心语义图（统一事实模型 Schema · `scripts/ppt-render.mjs` / `scripts/diagram.mjs`）

| 分类 | 图型 ID | 典型场景 | 引擎专项能力 |
| :--- | :--- | :--- | :--- |
| **架构与网络** | `c4` | C4 Context / Container / Component 系统架构 | 边界框、技术栈图标、外部系统微弱底色、协议标签与流向动效 |
| | `network-topology` | VPC / DMZ / 防火墙 / 多机房网络拓扑 | 防火墙/网关语义底色、分区隔离、流向动效 |
| **领域驱动 (DDD)** | `domain-model` | 聚合根、实体、值对象、领域服务 | 默认 `names-only` 中英双名、聚合框长虚线 (`10 6`) 区分值对象短虚线 |
| | `event-storming` | 命令、事件、策略、读模型盘点 | 按领域分组卡片与标准事件色板，不擅加虚假时间轴 |
| | `context-map` | 限界上下文与上下游协作（ACL/OHS/CF/SK） | 自动去重 `ACL · ACL`、支持 24+ 上下文高密度多色追踪 |
| **行为与流程** | `flowchart` | 业务流程图、审批流、系统主流程 | 起止胶囊语义底色、泳道分区、同目标兼容支线汇合、支持受限 Mermaid 输入 |
| | `activity` | UML 活动图、并发分叉/汇合与泳道 | 泳道对齐、端口网格避障、原生分支路由 |
| | `state` | 订单/任务/设备状态机流转 | 起止态、Guard/Action 标签、状态对双向连线防重叠、流向动效 |
| | `sequence` | 服务间同步/异步调用时序 | 生命线、激活条、消息标签置顶不遮线、返回虚线连续 |
| | `dfd` | 0/1 级数据流图（外部实体/处理/数据存储） | 标准 DFD 符号、源点配对避障、流向动效 |
| **结构与数据** | `class` | UML 类图（接口/抽象类/枚举/泛型/继承组合） | 完整保留可见性与成员列表、接口/抽象类/枚举语义底色 |
| | `er` | 数据库表结构与主外键基数（1:1 / 1:N / M:N） | 鸦爪基数端点、高密度面板排布、表字段零截断 |
| | `usecase` | 系统边界、角色（Actor）与用例（Include/Extend） | 角色外周排布、仅从系统面向侧出线且绝不穿透标题栏 |
| **项目管理** | `gantt` | 项目排期、关键路径与跨任务依赖 | 共享日期轴、右端末刻度覆盖最晚任务、斑马行导引带、双侧任务索引 |
| | `roadmap` | 季度/阶段产品与技术路线图 | 里程碑高亮、自动隐藏冗余 `[initiative]` 与卡片重复期号 |

#### 4 种独立全景与交互树模板（`gallery/` 专用引擎）

| 模板类型 | 入口脚本 | 典型用途 |
| :--- | :--- | :--- |
| `mindmap` | `gallery/mindmap.mjs`（`ppt-render.mjs` 自动分流） | 四周自适应发散思维导图（`four-way` / `balanced` / `tree-right` / `top-down`），93 本地图标与优先级徽章，默认全展开 SVG/PNG + 单文件离线交互 HTML（展开/收起、实时切布局、搜索高亮、折叠态一键导出全展开 PNG） |
| `architecture-panorama` | `gallery/architecture-panorama.mjs`（`ppt-render.mjs` 自动分流） | 企业业务架构能力全景（分层 / 局部矩阵 / 侧栏；默认 1920 宽紧凑高，显式 `canvas: 1920×1080` 锁 16:9） |
| `domain-landscape` | `gallery/domain-landscape.mjs` | 多领域对象全景图（大跨度业务域对象一览，含 `1:N` 语义标注） |
| `enterprise-overview` | `gallery/overview.mjs` | 企业数字化总览与顶层能力蓝图 |

---

### 12 套主题风格 × 双轮廓

12 套主题仅改变视觉语言，**绝不篡改业务事实、方向、类型或标准符号**；所有主题均可自由组合 `--outline hand-drawn`（手绘双轮廓）或 `--outline normal`（规整几何轮廓）：

| 主题 ID | 风格名称 | 背景色 | 强调色 | 默认轮廓 | 典型适用场景 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `koala-orange` *(默认)* | 考拉橙色风 | `#FFFFFF` | `#FF6A00` | 手绘 | 技术方案评审、PPT 汇报、博客配图（含正立披风考拉） |
| `koala` | 考拉橙蓝风 | `#FFFFFF` | `#FF6A00` | 手绘 | 橙蓝双色层次清晰的架构与流程演示 |
| `sketch-orange` | 经典黑白橙 | `#FFFFFF` | `#F04A2A` | 手绘 | 高对比黑白稿件 + 橙色焦点强调 |
| `whiteboard` | 图标手绘白板 | `#FFFFFF` | `#C44732` | 手绘 | 团队白板讨论、工作坊、网络与架构草图 |
| `minimal` | 简洁风 | `#FFFFFF` | `#2563EB` | 规整 | 正式 PRD、RFC、学术与工程文档 |
| `claude` | Claude 风 | `#F5F1EA` | `#D97757` | 规整 | 暖纸米色背景、长文阅读友好 |
| `tech` | 科技炫酷风 | `#0D1117` | `#22D3EE` | 规整 | 暗色主题演示、深色文档站点（暗色对比度 ≥ `5.0:1`） |
| `animated` | 动画风 | `#FFFFFF` | `#2563EB` | 规整 | 配合 `gallery/motion.mjs` 展示动态执行流 |
| `sticky` | 便签风 | `#FFFFFF` | `#B08C00` | 规整 | 事件风暴、头脑风暴、需求卡片墙 |
| `modern-cards` | 现代卡片架构 | `#F7F9FC` | `#4C6EF5` | 规整 | SaaS 产品架构、数据模型、现代化卡片文档 |
| `pastel` | 柔和彩块 | `#FFFFFF` | `#486D88` | 规整 | 多分区/多域柔和色块区分 |
| `cloud` | 云架构图标 | `#FFFFFF` | `#1473E6` | 规整 | 云原生微服务、基础设施与能力全景 |

> 可随时在输入模型的 `composition.showMascot: false` 中关闭考拉与角落轻量装饰，满足极简/对外发布规范。

---

### 视觉清晰度与排版硬门禁标准

- **字号与防缩字**：标题/节点名 **16px**、说明/成员/条件 **12px**，同角色严格一致，按真实 Chrome 字形度量，拒绝整体 `scale` 缩字塞屏。
- **中文原生断词**：`Intl.Segmenter('zh-CN', { granularity: 'word' })` + 避头尾禁则 + 防单字孤行 + 英文连字符无损折行。
- **连线高可读**：主连线 ≥ `1.8px`（甘特 `1.6/1.8px`）、不透明度 ≥ `0.90`、全主题 WCAG 合成对比度 ≥ `4.5:1`（`tech` ≥ `5.0:1`）、箭头宽 ≥ `11.9px`、带色条边标签保持 ≥ `5.4px` 净距。
- **稠密图追踪**：`edges >= 12` 自动触发确定性多色追踪，连线、箭头、6px 拱桥前景与边标签色签同源绑定。
- **零幻觉图标**：内置 Devicon / RemixIcon / Simple Icons 预制图标库（带 SHA-256 完整性校验），未匹配时保留纯文本技术名，绝不套用近似品牌或联网下载。

---

## 快速上手

### 1. 环境要求与安装（浏览器无关 · 开箱即用）

- **Node.js `>= 22`**（依赖原生 `Intl.Segmenter` 与 ESM 特性）
- **无需安装 Chrome / Playwright Chromium**：默认采用纯 Node/Rust 浏览器无关引擎（`fontkit` 精确字宽测量 + `@resvg/resvg-js` 毫秒级 SVG→PNG 渲染 + 纯 JS 几何防碰撞门禁），在 Docker / Linux / CI / 无头 Agent 沙箱内开箱即跑。
- **内置双开源字体（跨平台像素一致）**：[`assets/fonts/`](assets/fonts/README.md) 已开箱内置 **JetBrains Mono（英文/代码/端口）+ 思源黑体 Noto Sans CJK SC 精简全量常用汉字子集（中文，覆盖全部 6,763 个 GB2312 汉字与符号，共 8,326 码点）**，均为 **SIL OFL 1.1** 开源协议；也支持通过环境变量 `AGENT_TECH_DIAGRAM_FONT` 替换为自定义字体。
- **可选浏览器像素复检**：仅在运行全量 DOM 回归测试或显式传入 `--verify browser` 时按需使用本机 Chrome/Edge 或可选依赖 `playwright`。

```bash
git clone https://github.com/baihui-ai/agent-tech-diagram.git
cd agent-tech-diagram
npm ci

# 直接零浏览器渲染 SVG + PNG（单图约 100ms）：
node scripts/ppt-render.mjs evals/pipeline/cases/flowchart.json --out ./out/demo --png

# 如需运行含浏览器 DOM 像素门禁的完整回归（213 项检查）：
npm run test:quick
```

> **精简汇报视图开关**：
> - `composition.showMeta: false`：隐藏标题下方的长图例与范围说明行，直接输出极简汇报级大图；
> - `composition.showReferenceIndex: false`（`domain-landscape`）：隐藏底部跨上下文引用索引卡片墙，只保留清爽的上下文与聚合结构。

### 2. 一键作为 AI Agent Skill 安装

支持 **Claude Code、Cursor、Codex、Antigravity、OpenCode** 等兼容 Agent Skills 规范的工具：

```bash
# 方式 A（推荐）：通过 Agent Skills CLI 一键安装
npx skills add baihui-ai/agent-tech-diagram -g
# 首次安装轻量零浏览器依赖（跳过可选 Playwright）：
(cd ~/.agents/skills/agent-tech-diagram && npm ci --omit=optional)

# 方式 B：从本地 git clone 目录手动软链
ln -s /path/to/agent-tech-diagram ~/.agents/skills/agent-tech-diagram
```

Agent 会自动加载精简的 [`SKILL.md`](SKILL.md)（7.9 KB），并在需要画图时按 **最小上下文闭环** 自动执行：
1. 调用 `node scripts/context.mjs <type> --style <style>` 只读取当前图型的最小契约与提取步骤（`contract.extraction`）；
2. 按双源与零编造红线将需求/源码事实整理为结构化 JSON（带 `sources` / `evidence`）；
3. 可选运行 `node scripts/content-lint.mjs` 复核语义遗漏/冗余告警（仅回查或向用户追问，绝不编造）；
4. 调用 `node scripts/ppt-render.mjs` 生成并完成浏览器 DOM 验收；
5. 若触发容量预算，读取 `report.json` 中的 `actionableAdvice` 定点精简后重跑。

> **运行时打包瘦身**：仓库根目录的 [`.skillignore`](.skillignore) 在打包 Skill 分发包时会自动排除开发期参考大图、`showcase/` 与 `docs/`，将运行时包体积缩减 50%+，同时完整保留核心引擎、主题素材、技术图标与第三方开源合规文件。

### 3. 最小可运行示例

#### 方式 A：标准 JSON 事实模型（推荐，支持全部 15 核心图型）

保存为 `order-flow.json`：

```json
{
  "version": 1,
  "type": "flowchart",
  "title": "订单支付与履约主流程",
  "question": "用户提交订单后如何经过风控、支付与履约完成闭环？",
  "scope": "下单到履约的核心业务链路",
  "sources": {
    "s1": { "text": "订单中心业务流程说明", "location": "docs/order-spec.md" }
  },
  "nodes": [
    { "id": "start", "label": "提交订单", "kind": "start", "evidence": ["s1"] },
    { "id": "risk", "label": "风控校验", "kind": "decision", "evidence": ["s1"] },
    { "id": "pay", "label": "扣款与账务记账", "kind": "process", "evidence": ["s1"] },
    { "id": "reject", "label": "拦截并提示原因", "kind": "process", "evidence": ["s1"] },
    { "id": "end", "label": "通知仓配履约", "kind": "end", "evidence": ["s1"] }
  ],
  "edges": [
    { "id": "e1", "from": "start", "to": "risk", "label": "订单快照", "evidence": ["s1"] },
    { "id": "e2", "from": "risk", "to": "pay", "label": "通过", "evidence": ["s1"] },
    { "id": "e3", "from": "risk", "to": "reject", "label": "命中规则", "evidence": ["s1"] },
    { "id": "e4", "from": "pay", "to": "end", "label": "支付成功", "evidence": ["s1"] }
  ]
}
```

一键渲染为 1920px PPT 宽幅矢量 SVG + 高分 PNG（自动执行 Chrome DOM 验收）：

```bash
# 默认 koala-orange 手绘风格
node scripts/ppt-render.mjs order-flow.json --out ./out/order-flow --png

# 0-Token 切换暗色科技风 + 规整轮廓（无需再调 LLM！）
node scripts/ppt-render.mjs order-flow.json --out ./out/order-flow-dark --style tech --outline normal --png

# 0-Token 叠加原生 SVG 实时流向动效
node gallery/motion.mjs \
  ./out/order-flow/generation-*/diagram.svg \
  ./out/order-flow/generation-*/diagram.model.json \
  ./out/order-flow/order-flow.motion.svg
```

#### 方式 B：受限 Mermaid 流程图输入（`.mmd` + `.metadata.json`）

适用于已有简单 `flowchart` 草稿快速升级为高颜值确定性 SVG（详见 [`references/mermaid-support.md`](references/mermaid-support.md)）：

```bash
node scripts/ppt-render.mjs flow.mmd --out ./out/flow --style modern-cards --outline normal --png
```

---

## 全量 CLI 速查

| 命令 | 用途 | 常用参数 |
| :--- | :--- | :--- |
| `node scripts/context.mjs <type> [--style <id>]` | 输出单图型最小契约与主题摘要（省 Input Token） | `--style koala-orange` |
| `node scripts/diagram.mjs validate <input>` | 静态校验 JSON / Mermaid 事实模型（附简洁语义告警摘要） | 支持 `.json` / `.mmd` |
| `node scripts/content-lint.mjs <input>` | 纯本地零依赖语义内容质检（15 核心图型 + 能力全景，41 条反模式规则） | `--strict`（存在 `warn` 时退出 1） |
| `node scripts/diagram.mjs render <input> --out <path>` | 基础图型渲染（自定义画布/阅读宽度） | `--style` `--outline hand-drawn\|normal` `--png` `--verify browser\|static` |
| `node scripts/ppt-render.mjs <input> --out <dir> --png` | **推荐正式交付入口**：1920×1080 一屏预算 + 原子发布 + DOM 验收（`mindmap` 自动分流输出全展开 SVG/PNG + 离线交互 HTML） | `--style` `--outline` `--png` `--crossings bridge\|reject` `--layout` `--respect-collapsed` |
| `node gallery/mindmap.mjs <in.json> --out <base>` | 四周自适应发散思维导图（4 布局 + 93 本地图标 + 离线交互展开收起 + 默认全展开 PNG） | `--style` `--outline normal\|hand-drawn` `--layout` `--respect-collapsed` `--no-interactive` |
| `node scripts/screen-render.mjs <input> --out <dir>` | 自定义屏幕/文档视口预算渲染 | `--page-width` `--page-height` `--style` `--png` |
| `node gallery/architecture-panorama.mjs <in> --out <base>` | 业务架构能力全景（默认紧凑高 / 显式 16:9） | `--style` `--outline` `--png` |
| `node gallery/domain-landscape.mjs <in> --out <base>` | 多领域对象全景图 | `--style` `--outline` `--png` |
| `node gallery/overview.mjs <in> --out <base>` | 企业数字化总览图 | `--style` `--outline` `--png` |
| `node gallery/motion.mjs <in.svg> <in.model.json> <out.motion.svg>` | 为 7 类执行流图型叠加轻量原生 SVG 动效 | 静态原图不变，输出独立 `.motion.svg` |
| `node scripts/export-image.mjs <in.svg> --out <out.png>` | 离线安全 SVG → PNG / JPEG 栅格导出 | `--scale` `--format png\|jpeg` |
| `node scripts/check-visual-gates.mjs <svg-or-dir>` | 纯静态视觉严门禁审计（字号/对比度/线宽/色条净距/断词） | 支持单文件或目录批量扫描 |
| `node scripts/build-compare-gallery.mjs --eval <summary.json> --out <dir>` | 生成离线前后对比 & 实时 SVG 动效切换 HTML 画廊 | 支持快捷键 `M` 切换动效 |
| `npm run test:quick` / `npm test` | 统一测试入口（快速 221 项回归 / 全量 15×12×2 矩阵） | `--out <dir>` |

---

## 结构化失败自愈诊断（`actionableAdvice`）

当输入模型超出 1920×1080 单页可读预算或存在显式约束冲突时，`ppt-render.mjs` / `screen-render.mjs` 不会静默缩字或交付破损图，而是在 `report.json` 中输出机器可读的 `actionableAdvice`：

```json
{
  "ok": false,
  "actionableAdvice": [
    {
      "code": "HEIGHT_OVERFLOW",
      "overflowPx": 184,
      "maxHeight": 1080,
      "minActualHeight": 1264,
      "maxGroup": { "id": "core", "label": "核心交易域", "count": 9 },
      "summary": "最小候选高度 1264px 超出高度预算 1080px（超出 184px）。",
      "suspects": [
        { "kind": "node", "id": "settlement", "chars": 64, "preview": "清结算中心 · 处理跨境多币种清分对账与异常挂账恢复…" }
      ],
      "suggestions": [
        "最大分组「核心交易域」含 9 个节点，建议按子域/阶段拆分为多张图或精简每组节点数。",
        "优先精简最长文本元素（如 节点 settlement，64 字符）以减少纵向折行高度。",
        "若非单页 PPT 16:9 约束场景，可改用 scripts/diagram.mjs 或提高显式 pageHeight / 画布高度。"
      ]
    }
  ]
}
```

AI Agent 读取该字段即可定向精简最长节点或拆图，无需盲猜重绘，避免多轮无效试错浪费 Token。

---

## 架构分层与文档导航

### 五层模块化架构

| 层级 | 核心文件 | 职责 |
| :--- | :--- | :--- |
| **1. CLI 与原子发布** | `scripts/ppt-render.mjs`、`screen-render.mjs`、`diagram.mjs`、`context.mjs`、`export-image.mjs`、`gallery/*.mjs` | 原子目录发布（`generation-<uuid>`）、按需上下文输出、PNG 栅格导出与全景模板分流 |
| **2. 模型契约与诊断** | `scripts/model.mjs`、`content-lint.mjs`、`mermaid-input.mjs`、`screen-budget.mjs`、`failure-advice.mjs` | 15 核心图型 Schema 校验、41 条语义内容质检、Mermaid 受限解析、一屏预算与 `actionableAdvice` |
| **3. 排版、断词与路由** | `scripts/typography.mjs`、`cjk-wrap.mjs`、`layout.mjs`、`mindmap-layout.mjs`、`one-screen-*.mjs`、`panel-*.mjs` | 真实字形测宽、中文原生按词与避头尾断行、ELK / libavoid 正交避障、四周发散思维导图布局与节点级角区避让 |
| **4. 渲染与视觉策略** | `scripts/svg.mjs`、`mindmap-svg.mjs`、`mindmap-html.mjs`、`style-kit.mjs`、`dependency-ink.mjs`、`gallery/motion.mjs` | 12 主题 × 双轮廓、WCAG 对比度、稠密图多色追踪、93 个纯矢量脑图图标与单文件离线交互 HTML |
| **5. 审计、评测与画廊** | `scripts/quality.mjs`、`check-visual-gates.mjs`、`check-contracts.mjs`、`check-assets.mjs`、`test-all.mjs`、`build-compare-gallery.mjs` | 真实浏览器 DOM/轮廓/碰撞审计、纯静态门禁扫描、统一测试入口与离线对比动效画廊 |

### 测试与质量门禁

```bash
# 1. 日常快速回归（单元测试 + 素材完整性 + 契约 + 画廊，221 项断言，约 12-15s）
npm run test:quick

# 2. 全量正式回归（含 15 图型 × 12 主题 × 双轮廓完整矩阵）
npm test

# 3. 单独校验全部预制资产 SHA-256 与 SVG 安全规范
npm run check

# 4. 对任意输出目录执行纯静态视觉严门禁审计
node scripts/check-visual-gates.mjs ./docs/examples
```

### 深入文档索引

| 文档 | 内容说明 |
| :--- | :--- |
| [`SKILL.md`](SKILL.md) | AI Agent Skill 主入口规范、最小工作流与默认排版原则 |
| [`references/content-extraction-guide.md`](references/content-extraction-guide.md) | **全 18 图型从需求与源码提取内容的方法论**、DDD 三步推导链与流程图详略/去冗余法则 |
| [`references/architecture-map.md`](references/architecture-map.md) | 五层模块架构地图与 `.skillignore` 运行时打包说明 |
| [`references/model-contract.md`](references/model-contract.md) | 核心 JSON 事实模型完整字段契约与证据链规范 |
| [`references/mermaid-support.md`](references/mermaid-support.md) | Mermaid 受限流程图输入语法矩阵与错误码对照 |
| [`references/style-catalog.md`](references/style-catalog.md) | 12 套主题色板、轮廓规则与视觉风格目录 |
| [`references/composition.md`](references/composition.md) | 画布预算、阅读宽度、跨线策略与多图拆分指南 |
| [`references/c4-architecture.md`](references/c4-architecture.md) | C4 Context / Container / Component 专项建模规范 |
| [`references/ddd-diagrams.md`](references/ddd-diagrams.md) | 领域模型、事件风暴、上下文图与多域全景专项规范 |
| [`references/uml-diagrams.md`](references/uml-diagrams.md) | UML 类图、时序图、活动图、状态图、用例图专项规范 |
| [`references/pm-and-other-diagrams.md`](references/pm-and-other-diagrams.md) | 甘特图、路线图、ER、流程图、DFD、网络拓扑专项规范 |
| [`references/mindmap.md`](references/mindmap.md) | 思维导图（`mindmap`）四周自适应发散布局、93 本地图标与离线交互 HTML 指南 |
| [`references/architecture-panorama.md`](references/architecture-panorama.md) | 业务架构能力全景独立 Schema 与分层/矩阵配置指南 |
| [`references/audit-invariants.md`](references/audit-invariants.md) | 底层浏览器 DOM、真轮廓端点、跨线桥接与改色审计不变量 |
| [`references/export-image.md`](references/export-image.md) | 离线安全 SVG → PNG / JPEG 栅格导出规范 |
| [`references/technology-icons.md`](references/technology-icons.md) | 预制技术图标库、别名解析与 SHA-256 完整性校验 |

---

## 开源协议与第三方声明

本项目主代码采用 **[Apache License 2.0](LICENSE)** 开源协议，完整条款与版权归属声明见 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE)。

第三方依赖与预制素材完整保留其原始许可证与声明：

| 组件 / 素材 | 许可证 | 说明与合规文档 |
| :--- | :--- | :--- |
| `libavoid-js` | LGPL-2.1-or-later | 未修改的独立 npm 依赖，正交避障路由；详见 [`references/third-party/libavoid-js/`](references/third-party/libavoid-js/) |
| WASI Runtime | Apache-2.0 / MIT | 合规声明与清单详见 [`references/third-party/wasi-runtime/`](references/third-party/wasi-runtime/) |
| `@resvg/resvg-js` | MPL-2.0 | 浏览器无关 Rust SVG→PNG 高性能栅格渲染引擎 |
| `fontkit` | MIT | 纯 Node 字体解析与精确字形宽度测量（支持内置字体与系统字体） |
| `JetBrains Mono` | SIL OFL 1.1 | 内置英文/数字/协议符号字体，许可证见 [`assets/fonts/OFL-JetBrainsMono.txt`](assets/fonts/OFL-JetBrainsMono.txt) |
| `Noto Sans CJK SC` | SIL OFL 1.1 | 内置中文无衬线黑体（8,326 码点 GB2312 精简子集），许可证见 [`assets/fonts/OFL-NotoSansCJK.txt`](assets/fonts/OFL-NotoSansCJK.txt) |
| `elkjs` | EPL-2.0 | 分层有向图确定性布局引擎 |
| `playwright`（可选） | Apache-2.0 | 可选的无头浏览器 DOM 像素复检与全量 CI 回归测试 |
| `z3-solver` | MIT | 约束求解辅助模块 |
| 预制技术图标库 | MIT / Apache-2.0 / CC0 | Devicon / RemixIcon / Simple Icons，各库许可证见 [`assets/icons/`](assets/icons/) |
