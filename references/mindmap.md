# Mind Map (`mindmap`) 图型规范

用于梳理系统能力树、技术架构分解、排障清单、知识图谱与评审议题；通过 **四周自适应发散布局 (`four-way`)** 解决传统单向右向树在多节点时极窄极长、16:9 屏幕利用率低的问题。

## 四种布局模式

| 模式 | 适用场景 | 空间策略 |
| --- | --- | --- |
| `auto`（默认） | 通用推荐 | 分支 `>= 4` 或（`3` 分支且节点 `>= 18`）选 `four-way`；`>= 2` 分支且节点 `>= 9` 选 `balanced`；其余选 `tree-right` |
| `four-way` | 节点较多（20~400 节点）的 16:9 全景脑图 | 根节点居中；左右翼水平树 + 上下翼「左通道总线 + L2 横排 + L3 竖列紧排」混合布局 + 节点级四角避让，零穿线零重叠 |
| `balanced` | 2~4 分支对称展示 | 根节点居中，左右双翼按子树高度均衡分配 |
| `tree-right` | 经典向右展开大纲 | 所有分支沿右侧依次纵向展开 |
| `top-down` | 组织结构 / 模块拆解树 | 根节点居顶，所有一级分支水平并排、子项竖列紧排 |

## 双产物安全与全展开导出契约

每次通过 `ppt-render.mjs` 或 `gallery/mindmap.mjs` 渲染，默认同时输出三件套：
1. **`diagram.svg`**（纯矢量静态图，0 `<script>`、0 `<image>`、0 `<marker>`，100% 通过 `inspectSvg`）：**默认强制全部展开**。
2. **`diagram.png`**（零浏览器 `fontkit` + `@resvg/resvg-js` 高清导出）：**默认强制全部展开**，忽略 JSON 中的初始 `collapsed`（仅显式传 `--respect-collapsed` 时按折叠态快照导出）。
3. **`diagram.html`**（单文件 100% 离线交互查看器）：尊重 JSON 初始 `collapsed`，支持点击 `−`/`+N` 展开收起、实时切换 4 种布局、关键词搜索（自动展开折叠祖先）、缩放平移、快捷键（`E`/`1`/`2`/`3`/`F`/`/`/`Space`）以及前端一键**导出全展开 PNG**。

## 图标与优先级徽章（93 个本地零外链图标）

- **12 个脑图高频语义图标**：`zap`, `layers`, `filter`, `gauge`, `git-branch`, `activity`, `key`, `code`, `sparkles`, `flame`, `compass`, `sliders`（支持别名如 `bolt`, `trace`, `ai`, `route`）
- **58 个通用语义图标**：全部 `FAMILY_ICONS`（如 `shield`, `lock`, `clock`, `cpu`, `gateway`, `database`, `queue`, `warning`, `check-circle`, `target`, `gear`, `report`, `audit`, `clipboard`, `lightbulb`）
- **23 个技术栈图标**：`java`, `redis`, `mysql`, `postgresql`, `apachekafka`, `rabbitmq`, `docker`, `kubernetes`, `prometheus`, `grafana`, `nginx`, `spring`, `python`, `nodejs`, `react`, `typescript`, `elasticsearch`, `mongodb`, `git`, `linux`, `alipay`, `wechat`, `wechatpay`
- **优先级 / 状态徽章**：`badge` 或 `priority` 支持 `"P0"` / `"P1"` / `"P2"` / `"done"` / `"wip"` / `"risk"` 或 `{ "text": "...", "tone": "danger|warning|info|success|neutral|purple" }`

## CLI 用法

```bash
# 统一入口（原子发布目录，同时产出 diagram.svg + diagram.png + diagram.html + report.json）
node scripts/ppt-render.mjs mindmap.json --out out-dir --png
node scripts/ppt-render.mjs mindmap.json --out out-dir --style minimal --outline normal --layout four-way --png

# 独立入口
node gallery/mindmap.mjs mindmap.json --out out-dir/mindmap --style koala-orange --outline hand-drawn
```
