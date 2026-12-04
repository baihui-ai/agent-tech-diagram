# Mermaid 输入支持矩阵（与 `scripts/mermaid-input.mjs` 1:1 对齐）

本 Skill 核心输入以 JSON 事实模型为主；`scripts/mermaid-input.mjs` 提供受限但严格的 Mermaid 流程图入口，所有输入仍须通过完整语义、来源与浏览器视觉门禁。

## 1. 受支持图型与首行语法

- **仅支持图型**：`flowchart`（输出模型的 `type` 固定为 `flowchart`，`groups: []`）。
- **首行（必填）**：`flowchart LR` / `flowchart TD` / `flowchart TB` / `graph LR` / `graph TD` / `graph TB`
  - `LR` 映射为 `composition.direction: "RIGHT"`，`TD`/`TB` 映射为 `"DOWN"`。
- **容量上限**：单文件 `<= 4 MiB`、节点 `<= 200`、关系 `<= 1000`。

## 2. 受支持语句语法

| 类型 | 语法 | 映射语义 | 限制 |
|---|---|---|---|
| 处理节点 | `id[标签]` 或 `id["标签"]` | `kind: "process"` | `id` 须匹配 `[A-Za-z][A-Za-z0-9_-]{0,79}`；标签不可含 `[]{}<>`、内部引号或换行 |
| 判断节点 | `id{条件?}` | `kind: "decision"` | 同上 |
| 起止胶囊 | `id([开始或结束])` | 无入边且有出边 → `start`；有入边且无出边 → `end` | 同时有入边和出边，或既无入边也无出边的孤立节点均会报 `MERMAID_ROUND` |
| 有向流转 | `A --> B` 或 `A -->|条件说明| B` | `kind: "flow"` | `A`/`B` 必须先显式定义；条件不可含 `\|` / `<` / `>` |

> 不支持 `subgraph`、`sequenceDiagram`、`classDiagram`、`erDiagram`、`gantt`、`style`/`classDef`、注释行或一行多语句；复杂图型请直接使用 JSON 事实模型。

## 3. 必需元数据文件

通过 CLI 传入 `foo.mmd` 时，同目录必须存在同名 `foo.metadata.json`（`<= 4 MiB`），例如：

```json
{
  "title": "订单退款流程",
  "question": "满足哪些条件才会触发渠道退款？",
  "scope": "已支付订单的部分退款分支",
  "evidence": ["S_REFUND_SPEC"],
  "sources": {
    "S_REFUND_SPEC": { "location": "docs/refund.md", "summary": "退款规则说明" }
  }
}
```

- 必须提供非空 `evidence` 数组；
- 元数据中不得包含 `nodes`、`edges`、`groups`，也不得将 `type` 设为除 `flowchart` 以外的值；
- 若元数据声明了 `composition.direction`，须与 `.mmd` 首行方向一致。

## 4. 常见错误码对照

| 错误码 | 触发原因 | 修正方式 |
|---|---|---|
| `MERMAID` | `.mmd` 输入为空或仅含空白行 | 提供包含首行图头及节点/边语句的合法 Mermaid 内容 |
| `MERMAID_METADATA` | 缺同目录 `.metadata.json`、JSON 无效、缺非空 `evidence`、或元数据包含 `nodes/edges/groups`/非 `flowchart` `type` | 补齐 `.metadata.json` 的非空 `evidence` 并移除越权字段 |
| `MERMAID_LINE_<N>` | 首行方向非法、节点未先定义、节点重名、使用未支持的 Mermaid 语法，或单图超过 `200` 节点 / `1000` 边 | 先声明全部节点再写 `-->`，改用受支持语法，或按子域拆分超大规模图 |
| `MERMAID_DIRECTION` | 元数据 `composition.direction` 与 `.mmd` 首行方向冲突 | 统一二者方向或移除元数据中的 `direction` |
| `MERMAID_ROUND` | `([...])` 圆角节点既不是纯起点也不是纯终点（含同时有入出边或孤立无边） | 中间步骤改用 `[...]` 处理节点，并确保所有起止节点连入主流程 |
| `CAPACITY` | `.mmd` 源文件或 `.metadata.json` 体积超过 `4 MiB` | 精简冗余文本或按业务子域拆分为多张图 |
