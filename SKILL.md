---
name: agent-tech-diagram
description: "生成架构全景、C4、流程、领域模型、事件盘点、UML、ER、时序、日程、四周发散思维导图等19种技术图；先核内容再以代码生成SVG/PNG与离线交互脑图。十二种风格，默认考拉橙色手绘、正立披风。"
metadata:
  version: "1.13"
---

# 内容优先的技术图

适用于新增/修改技术图、业务能力全景及图示评审。用户明确要求优先；本页是当前默认，历史说明仅在排查旧产物时查 `references/archive/skill-history-a1-a19.md`，不预读历史或全部素材。

## 最小工作流

0. **首次依赖检查**：若 Skill 目录尚无 `node_modules/`（如通过 `npx skills add` 安装），先在 Skill 目录执行一次 `npm ci --omit=optional`（零浏览器依赖，几秒完成）。
1. **先核事实与提取内容**：明确读者问题、范围与来源；按 `context.mjs` 的 `extraction` 与 `references/content-extraction-guide.md` 从需求/源码提取业务内容。**DDD 严守三步递进**：先全量穷举领域事件（绝不只挑 3–7 个重要事件）→ 再按不变量与身份/可互换性拆领域模型（聚合根/实体/值对象）→ 最后划限界上下文与映射；**流程图详略得当**（可省略琐碎低层细节，但重要节点、判断与异常出口绝不省）。区分确认事实、推断、假设与未知，不编造业务事实。
2. **选对视图**：15 核心图型与能力全景先运行 `node scripts/context.mjs TYPE [--style STYLE]`，只读本次契约、提取步骤与所选主题；领域模型默认英文名+中文名（`names-only`）；事件风暴按领域分组，不擅加时间轴或因果线。专项规范按需查下表。
3. **先核模型，再代码出图**：完整保留全部节点、关系、条件、边界与锁定文字；出图前可运行 `node scripts/content-lint.mjs INPUT.json` 复核语义遗漏或冗余告警（`contentWarnings` 仅作核查/追问提示，**绝不允许为了消除告警而编造未证实内容**）；由正式代码排版/测字/渲染，不手工输出大段 SVG 坐标。核心输入以 JSON 事实模型为主；Mermaid 仅支持受限 `flowchart` 语法并须配 `.metadata.json`（见 `references/mermaid-support.md`）。
4. **交付真实产物与诊断**：以当次 `report.json` 交付同代 SVG/PNG 与模型；失败时不返回旧图或 `candidate`，优先阅读 `report.json` 的 `actionableAdvice` 定位超宽节点/标签或分组拆分建议。
5. **真图自检**：用真实浏览器检查文字、轮廓、端点、裁切与碰撞，再人工看 PNG 检查留白、比例、阅读顺序与追线负担；明确问题直接修复，只把确有两个合理取舍的少量图交用户判断。

## 画布、字体与排版默认

- **画布**：新 PPT 源宽 **1920px**，一屏目标 `1920×1080`，发布入口同步校验源 SVG 与真实 PNG 高度不超过 `1080px`；`architecture-panorama` 默认 `1920px` 宽、自然紧凑高度（`<=1080`），仅显式指定 `composition.canvas: { width: 1920, height: 1080 }` 时锁定 16:9。小图仅在调用方提供真实图像区 viewport 时自然缩小，不再默认 80%。
- **字号与中文排版**：主标题/节点名 **16px**、说明/成员/边条件 **12px**，同角色一致、按真实浏览器字形量测，不缩字、删文或整体 scale 伪造一屏。中文默认启用原生按词断行 + 避头尾禁则 + 防单字孤行，避免拆词与标点落行首/开括号落行尾。
- **局部整齐与留白**：同层边界与组标题对齐，可比卡片采用稳定列宽/行距，不让全图最长标题撑宽所有短框；区分关系通道、时间轴留白与无意义空槽，不强行塞满画布。
- **图型结构要点**：
  - **C4 / 网络 / 类 / 活动 / 流程 / ER**：按业务分区/泳道/边界排布，保留全部字段、条件、UML/ER 端点与真实轮廓接点；小中图优先短直连，避免无意义兜圈绕线。
  - **甘特图**：共享日期轴、右端末刻度覆盖最晚任务、交替行斑马导引带，双侧保留任务表与完整依赖索引。
  - **时序 / 路线图 / 用例 / 上下文图**：时序标签置顶且返回虚线连续；路线图隐藏冗余 `[initiative]` 与卡片重复期号；用例角色仅从系统面向侧出线且不穿头部；上下文图自动去重 `ACL · ACL`。

## 连线、主次与风格

默认 `koala-orange` + `outline=hand-drawn`（可选 `outline=normal`）。12 主题仅改变视觉表现，不改变事实、方向、类型或标准符号。

- **线条清晰度与对比度**：主连线 `>= 1.8px`（甘特 `1.6/1.8px`）、不透明度 `>= 0.90`、全 12 主题合成对比度 `>= 4.5:1`（暗色 `tech >= 5.0:1`）；箭头宽 `>= 11.9px`，带色条标签保持 `>= 5.4px` 色条净距。
- **稠密图辅助着色**：`edges >= 12` 时启用确定性跨区/按目标多色追踪（线、箭头、桥前景、标签色签同源绑定）；线色仅辅助追线，不代表业务状态或同色必同目标。
- **语义分层**：为关键节点角色（如起止胶囊、防火墙、外部系统、接口/枚举/抽象类、里程碑）提供高对比微弱底色，不逐节点滥用重点圈；`domain-model` 聚合框用 `10 6` 长虚线区分值对象短虚线；标题/副标题/图例逐行居中且图例适度退后（`0.74`）。
- **跨线与汇合**：保留源中显式 `lineStyle` 与 `crossings`（`bridge` / `reject`），不按图型静默覆盖；复杂流程同目标兼容支线可汇入明确公共末段（条件留在汇合前，不表示 AND 等待）。

## 图标、装饰与考拉

- **技术图标**：仅按明确技术/业务名称映射本地预制资源并保留准确名称，不临时下载/重画，不套近似品牌；未支持图标字段明确拒绝。
- **考拉与装饰**：新 PPT 仅 `koala-orange` 展示正立披风考拉（小图按比例收缩至 `64–88px`），其余主题在既有大块安全孔可放 1 个轻量主题图标或中性几何装饰（`72–104px`、`opacity 0.34–0.38`），不扩画布、不遮内容；`composition.showMascot: false` 同时抑制考拉与装饰。

## 正式入口与按需规范

从 Skill 实际安装目录解析依赖，不依赖个人绝对路径：

```sh
node scripts/ppt-render.mjs INPUT.json --out OUTPUT_DIRECTORY --png
node scripts/ppt-render.mjs INPUT.mmd --out OUTPUT_DIRECTORY --style koala-orange --png
node scripts/check-visual-gates.mjs OUTPUT_DIRECTORY
node scripts/test-all.mjs --quick
```

PPT 入口原子发布同代 SVG/PNG/模型/报告；`scripts/export-image.mjs INPUT.svg --out OUTPUT.png` 内置栅格化；`scripts/build-compare-gallery.mjs` 可一键生成前后对比画廊。基础交付静态，不支持 GIF/HTML 动画。

| 视图 / 主题 | 入口或按需参考 |
| --- | --- |
| 内容提取方法论与语义自检 | `references/content-extraction-guide.md`（全 18 图型需求/源码提取指南 + DDD 三步推导）、`scripts/content-lint.mjs` |
| 架构全景（能力分层/局部矩阵/侧栏） | `context.mjs architecture-panorama`；`gallery/architecture-panorama.mjs` 或 `ppt-render.mjs` 自动分流；`references/architecture-panorama.md` |
| 思维导图（四周发散/图标徽章/离线展开收起） | `context.mjs mindmap`；`gallery/mindmap.mjs` 或 `ppt-render.mjs` 自动分流（默认全展开 SVG/PNG + 离线交互 HTML）；`references/mindmap.md` |
| 企业数字化总览 / 多领域对象全景 | `gallery/overview.mjs`（`references/content-extraction-guide.md`）；`gallery/domain-landscape.mjs`（`references/ddd-diagrams.md`） |
| C4 / DDD / UML / 流程日程网络 | `references/c4-architecture.md`、`ddd-diagrams.md`、`uml-diagrams.md`、`pm-and-other-diagrams.md` |
| Schema / 组合 / 主题 / 图标 | `references/model-contract.md`、`composition.md`、`style-catalog.md`、`visual-components.md`、`technology-icons.md` |
| Mermaid 输入矩阵 | `references/mermaid-support.md` |
| 底层审计不变量与评测规程 | `references/audit-invariants.md` |
| 模块分层与运行时打包说明 | `references/architecture-map.md`、`.skillignore` |

> **零浏览器与汇报视图开关**：引擎默认使用纯 Node/Rust 浏览器无关模式（`fontkit` 精确测宽 + `@resvg/resvg-js` 导 PNG，无需 Chromium；若在 `assets/fonts/` 放入自定义字体则自动优先加载；如需浏览器 DOM 像素复检可传 `--verify browser`）。做汇报/文档配图时可设 `composition.showMeta: false` 隐藏顶部冗长图例说明；`domain-landscape` 可设 `composition.showReferenceIndex: false` 隐藏底部索引卡片墙。
>
> `architecture-panorama` 使用独立 schema，第一版不支持运行关系，非空 `relations` 须明确拒绝，不能删边继续生成。底层几何/桥接/改色审计细节详见 `references/audit-invariants.md`。
