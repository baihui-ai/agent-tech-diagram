# 历史研究：非当前交付能力

用户最终确认不提供HTML动画或GIF。以下保留旧研究，不作为本Skill当前生成要求。

## 4. 动画风 animated

> 在以上任一风格基础上叠加 SVG 内嵌动画。用于演示「数据在流动」的叙事场景。

### 技术选型：SMIL vs CSS @keyframes

| 维度 | SMIL（`<animate>` / `<animateMotion>`） | CSS `@keyframes` |
|---|---|---|
| 浏览器支持 | Chrome/Firefox/Safari/Edge 全支持（IE 不支持，已无妨） | 全支持 |
| 独立 .svg 文件 / `<img>` 引用 | **可用**（自包含，首选） | 不可用（`<img>` 内不跑外部/内联 CSS 动画；内嵌 `<style>` 在多数浏览器可行但不可靠） |
| 沿路径运动 | `animateMotion` 原生支持 | `offset-path`，Safari 17+/Firefox 122+ 才稳定 |
| 链式时序 | `begin="a.end"` 原生 | 手算 `animation-delay` |
| `prefers-reduced-motion` 无障碍 | 需 JS | `@media` 一行搞定 |
| 性能 | 一般 | transform/opacity 走合成器，更流畅 |

**决策**：产出独立 .svg 文件 → SMIL；嵌入 HTML 页面 → CSS @keyframes（记得加 `prefers-reduced-motion` 兜底）。不确定时用 SMIL。

### 常用动画模式

| 模式 | 实现 | 用途 |
|---|---|---|
| 虚线流动 | `stroke-dasharray` + 动画 `stroke-dashoffset` | 数据流方向（最常用） |
| 路径绘制 | `stroke-dasharray = 路径总长`，offset 从总长 → 0 | 连线「生长」出场 |
| 节点脉冲 | 动画 `opacity` 或外层圆环 `r` 扩散 + 淡出 | 活跃节点心跳 |
| 沿路径移动 | `animateMotion` + `mpath` | 数据包/消息流转 |

### SMIL 片段示例（虚线流动 + 数据包 + 节点脉冲）
```svg
<svg viewBox="0 0 480 200" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,'PingFang SC',sans-serif">
  <rect width="480" height="200" fill="#0D1117"/>
  <rect x="40" y="72" width="140" height="52" rx="10" fill="#161B22" stroke="#30363D"/>
  <text x="110" y="103" text-anchor="middle" font-size="14" fill="#E6EDF3">生产者</text>
  <rect x="300" y="72" width="140" height="52" rx="10" fill="#161B22" stroke="#30363D"/>
  <text x="370" y="103" text-anchor="middle" font-size="14" fill="#E6EDF3">消费者</text>
  <circle cx="370" cy="72" r="5" fill="#22D3EE">
    <animate attributeName="opacity" values="1;0.2;1" dur="1.6s" repeatCount="indefinite"/></circle>
  <path id="p1" d="M180 98 H300" fill="none" stroke="#22D3EE" stroke-width="1.5" stroke-dasharray="6 4">
    <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.8s" repeatCount="indefinite"/></path>
  <circle r="4" fill="#A78BFA">
    <animateMotion dur="2s" repeatCount="indefinite"><mpath href="#p1"/></animateMotion></circle>
</svg>
```

### CSS @keyframes 等价写法（嵌 HTML 时）
```svg
<style>
  .flow { stroke-dasharray: 6 4; animation: dash 0.8s linear infinite; }
  @keyframes dash { to { stroke-dashoffset: -20; } }
  @media (prefers-reduced-motion: reduce) { .flow { animation: none; } }
</style>
<path class="flow" d="M180 98 H300" fill="none" stroke="#22D3EE" stroke-width="1.5"/>
```

### 动画约束
- 同时动画元素 ≤ 10 个；`dur` 取 0.8s / 1.6s / 2s 等整齐值；一律 `repeatCount="indefinite"` 循环。
- 动画只用于「强调流向/活跃状态」，不为装饰而动画。
- 静态降级：动画删掉后图必须依然成立（虚线流动 → 静态虚线 + 箭头）。

---

