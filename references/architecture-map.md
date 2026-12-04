# `agent-tech-diagram` 架构地图与打包说明

本文档说明 `scripts/` 与 `gallery/` 的模块分层及运行时最小分发边界，不改变任何既有文件路径以保持 100% 向后兼容。

## 1. 模块职责分层

| 分层 | 代表文件 | 职责 |
|---|---|---|
| **CLI 与发布入口** | `scripts/ppt-render.mjs`、`scripts/screen-render.mjs`、`scripts/diagram.mjs`、`scripts/context.mjs`、`scripts/export-image.mjs`、`gallery/architecture-panorama.mjs`、`gallery/overview.mjs`、`gallery/domain-landscape.mjs` | 原子目录发布（`generation-<uuid>`）、参数与模型校验、按需上下文输出、PNG 栅格导出 |
| **模型与输入契约** | `scripts/model.mjs`、`scripts/content-lint.mjs`、`scripts/mermaid-input.mjs`、`scripts/screen-budget.mjs`、`scripts/failure-advice.mjs` | 15 核心图型 Schema 校验、41 条非阻塞语义内容质检（含 `architecture-panorama`）、Mermaid 解析、一屏预算与失败可操作建议 |
| **排版、测字与路由** | `scripts/typography.mjs`、`scripts/cjk-wrap.mjs`、`scripts/layout.mjs`、`scripts/compact-layout.mjs`、`scripts/one-screen-*.mjs`、`scripts/panel-*.mjs`、`scripts/er-port-layout.mjs`、`scripts/flow-port-layout.mjs`、`scripts/usecase-perimeter-*.mjs`、`scripts/compact-calendar.mjs`、`scripts/relational-label-plan.mjs` | 真实浏览器测字、中文原生按词与避头尾断行、ELK/libavoid/端口网格/日历排布与标签贴线 |
| **渲染与视觉策略** | `scripts/svg.mjs`、`scripts/style-kit.mjs`、`scripts/dependency-ink.mjs`、`scripts/event-colors.mjs`、`scripts/c4-route-signature.mjs`、`scripts/gantt-route-paint-policy.mjs`、`scripts/default-route-paint-policy.mjs`、`scripts/visual-parts.mjs`、`scripts/semantic-icons.mjs`、`gallery/template-ppt.mjs`、`gallery/architecture-panorama-renderer.mjs` | 12 主题渲染、WCAG 对比度计算、稠密图确定性着色、按需 `<marker>`、装饰图标与考拉吉祥物 |
| **审计、评测与画廊** | `scripts/quality.mjs`、`scripts/actual-endpoint-audit.mjs`、`scripts/actual-bridge-footprint.mjs`、`scripts/edge-label-audit.mjs`、`scripts/*-paint-audit.mjs`、`scripts/check-visual-gates.mjs`、`scripts/check-contracts.mjs`、`scripts/check-assets.mjs`、`scripts/test-all.mjs`、`scripts/build-compare-gallery.mjs`、`gallery/check.mjs` | 真实浏览器 DOM/轮廓/碰撞审计、996/995 视觉严门禁静态检查、统一测试入口与前后对比画廊生成 |

## 2. 运行时最小打包说明（`.skillignore`）

- 仓库根目录下保留全部设计参考图（`assets/*-reference.png`、`assets/event-storming-cn-grouped.png`、`assets/domain-model-cn-er.jpg`）与展示页（`showcase/`），供文档链接与历史追溯。
- 发布/打包运行时 Skill 时，`.skillignore` 会自动排除上述开发期参考大图与 `showcase/`（可缩减包体积 50%+），同时**完整保留**：
  - `assets/icons/`、`assets/illustrations/`、`assets/mascots/`、`assets/prepared-assets.json`、`assets/themes.json`
  - `references/third-party/`（`libavoid-js` LGPL 与 `wasi-runtime` 合规声明及源码清单）
