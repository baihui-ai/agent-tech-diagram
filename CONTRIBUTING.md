# Contributing to `agent-tech-diagram`

感谢你关注并参与 `agent-tech-diagram`！本项目是一个面向 AI Agent 与工程团队的确定性技术绘图 Skill & CLI 引擎，遵循 **Apache License 2.0** 开源协议。

## 核心设计原则（提交 PR 前请先确认）

1. **事实与视觉彻底解耦**：绝不为了排版美观而篡改、删减或编造源模型中的业务事实、字段、条件或关系。
2. **绝不静默缩字或缩放（No Silent Scaling）**：超出画布预算时应通过重排或返回结构化 `actionableAdvice` 失败，而非偷偷缩小字号或整体 `scale`。
3. **默认浏览器无关与跨平台一致**：渲染与测字应优先基于内置开源字体（`assets/fonts/`）+ `fontkit` + `@resvg/resvg-js`，不强制要求用户环境安装特定系统字体或下载 Chromium。
4. **开源合规与零敏感信息**：
   - 新增第三方字体、图标或依赖前，必须确认其许可证与 Apache-2.0 兼容，并将对应许可证文件完整放入 `assets/` 或 `references/third-party/`，同步更新 `README.md` 第三方声明表；
   - 严禁提交公司内部专有业务信息、私人本机绝对路径（如 `/Users/...`）或密钥。

## 本地开发与验证

环境要求：**Node.js >= 22**。

```bash
# 安装依赖
npm ci

# 1. 运行快速回归（单元测试 + 素材校验 + 15 图型契约 + 画廊，213 项检查）
npm run test:quick

# 2. 校验 docs/examples 下全部示例 SVG 静态视觉门禁
node scripts/check-visual-gates.mjs ./docs/examples

# 3. 零浏览器快速渲染验证
node scripts/ppt-render.mjs evals/pipeline/cases/flowchart.json --out /tmp/demo --png --verify static
```

如改动涉及全主题视觉规则或核心布局器，请在提交前补充或更新 `scripts/tests/*.test.mjs` 中的单元测试，并在必要时运行 `npm test` 执行全量回归。

## 提交与 Pull Request 规范

- Commit 信息建议采用约定式提交（Conventional Commits）：`feat:`、`fix:`、`docs:`、`test:`、`chore:`。
- 提交 PR 时请附带：
  1. 变更动机与影响范围；
  2. 本地 `npm run test:quick` 通过输出；
  3. 若涉及视觉渲染改动，附上修改前后的 SVG / PNG 截图对比。

## 报告问题

如遇到渲染重叠、断词异常、超时或契约误报，请在 [GitHub Issues](https://github.com/baihui-ai/agent-tech-diagram/issues) 中提供：
- 最小可复现的脱敏 JSON / `.mmd` 模型；
- 运行命令与参数（`--style`、`--outline`、`--width` 等）；
- 报错 `report.json` 或异常截图。
